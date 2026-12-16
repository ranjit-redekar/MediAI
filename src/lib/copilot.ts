import {receptionOrder} from './operations';
import type { Collections } from './clinicalStore';
import type { AccessRole } from '../types/access';
import type { Appointment } from '../types';
import type { AIAction } from '../types/aiActions';
import { canAccess, ownsAction } from '../data/accessRoles';
import { addDays } from '../utils/date';
import { stockStatus } from '../data/pharmacy';

export const topics = {
  approvals: { path: '/approvals', label: 'Review my pending drafts' },
  schedule: { path: '/appointments', label: 'Show today’s scheduled visits' },
  booking: { path: '/appointments/new', label: 'Prepare a booking' },
  doctors: { path: '/doctors', label: 'Find available doctors' },
  billing: { path: '/billing', label: 'Summarize outstanding invoices' },
  queue: { path: '/journey', label: 'Who is waiting at reception?' },
  labs: { path: '/laboratory', label: 'Show open lab orders' },
  stock: { path: '/pharmacy', label: 'Check low stock' },
  patient: { path: '/patients', label: 'Summarize this patient’s visits' },
} as const;
export type Topic = keyof typeof topics;
export type Workspace = Collections & { role: AccessRole; pending: AIAction[]; today: string; patientId?: string };
export type Answer = {
  title: string;
  body: string;
  rows?: { name: string; detail: string; path?: string }[];
  link?: { label: string; path: string };
  booking?: boolean;
  schedule?: { date: string; status: Appointment['status'] };
};

// Retrieval for paraphrases outside the explicit command vocabulary. Training
// examples and queries stay local. The output can only select a known report.
const examples: Record<Topic, string[]> = {
  approvals: ['what needs my signature', 'what needs my attention', 'what am I waiting to sign'],
  schedule: ['what is on my agenda', 'who is coming in today', 'who am I seeing tomorrow'],
  booking: ['set up a consultation', 'arrange a follow up', 'add a consultation to my diary'],
  doctors: ['which providers are free', 'who is free right now', 'available consultants'],
  billing: ['how much is due', 'money still due', 'how much do we need to collect'],
  queue: ['who has arrived', 'who is waiting', 'people in the lobby'],
  labs: ['pending samples', 'open pathology orders', 'which samples need processing'],
  stock: ['what is running low', 'which items need restocking', 'what needs reordering'],
  patient: ['summarize this chart', 'show the chart summary', 'previous encounters'],
};

function words(text: string) {
  return new Set((text.toLowerCase().match(/[a-z]+/g) ?? [])
    .filter(word => !/^(a|an|i|my|the|is|are|do|we|what|which|who|to|in|on|how|this|please|show|me|and)$/.test(word)));
}

const samples = (Object.keys(examples) as Topic[]).flatMap(topic =>
  examples[topic].map(text => ({ topic, tokens: words(text) })));

function nearestTopic(text: string) {
  const query = words(text);
  const scores = new Map<Topic, number>();
  for (const { topic, tokens } of samples) {
    const overlap = [...tokens].filter(word => query.has(word)).length;
    if (!overlap) continue;
    const score = overlap / Math.sqrt(tokens.size * query.size);
    scores.set(topic, Math.max(scores.get(topic) ?? 0, score));
  }
  const [first, second] = [...scores].sort((a,b) => b[1] - a[1]);
  return first && first[1] >= 0.75 && first[1] - (second?.[1] ?? 0) > 0.15 ? first[0] : undefined;
}

const patterns: [Topic, RegExp][] = [
  ['billing', /\b(invoices?|bill(?:ing|s)?|payments?|paid|overdue|unpaid|outstanding|owed|collected)\b/],
  ['stock', /\b(inventory|stock|medicines?|pharmacy|expired)\b/],
  ['labs', /\b(labs?|laboratory|tests?|specimens?)\b/],
  ['approvals', /\b(approvals?|drafts?|sign.off|review queue|my tasks|waiting on me)\b/],
  ['queue', /\b(reception|waiting room|waiting at|checked in|check.ins|arrivals?|in the building|patient queue)\b/],
  ['booking', /\b(book|reserve|prepare a booking|new appointment|schedule (a |an )?(visit|appointment)\b|make an appointment)\b/],
  ['doctors', /\b(doctors?|physicians?|clinicians?|specialists?|who is available)\b/],
  ['schedule', /\b(visits?|appointments?|schedule|scheduled|calendar|bookings?|no.shows?)\b/],
  ['patient', /\b(patient|history|records?|profile)\b/],
];

export const canSummarizeVisits = (role: AccessRole) =>
  ['admin', 'doctor', 'assistant-doctor', 'nurse', 'pharmacist'].includes(role.id);

export function identifyTopic(question: string, previous?: Topic): Topic | undefined {
  const text = question.toLowerCase().trim();
  if (/\b(diagnose|treat|prescribe|dose|dosage|diagnosis|delete|cancel|send|refund|dispense|release|approve)\b/.test(text)) return;
  if (/\b(draft|prepare|make|create|schedule) (an? )?(new )?(booking|appointment|visit)\b/.test(text)) return 'booking';
  if (previous === 'schedule' && /^(and |what about )?(today|tomorrow|yesterday|completed|scheduled|cancelled|no.shows?)\??$/.test(text)) return previous;
  if (previous === 'billing' && /^(and |what about )?pending\??$/.test(text)) return previous;
  if (/\b(this patient|their history|patient history)\b/.test(text) && !/\b(book|appointment|schedule)\b/.test(text)) return 'patient';
  return patterns.find(([, pattern]) => pattern.test(text))?.[0] ?? nearestTopic(text);
}

export function answerFor(topic: Topic | undefined, question: string, data: Workspace, previous?: Answer['schedule']): Answer {
  if (!topic) return {
    title: 'Try a workspace question',
    body: 'I can summarize the lists below and help prepare a booking. I can’t give medical advice or carry out changes in chat.',
  };
  const { role, today } = data;
  const path = topics[topic].path;
  if (role.shell !== 'admin' || !canAccess(role, path)) return {
    title: 'Outside your workspace', body: 'Your current role does not have access to this section.',
  };
  const q = question.toLowerCase();
  const link = (label: string) => ({ label, path });
  const profile = (id: string) => canAccess(role, '/patients') ? '/patients/' + encodeURIComponent(id) : undefined;
  switch (topic) {
    case 'approvals': {
      const drafts = data.pending.filter(a => ownsAction(role, a));
      const individual = drafts.filter(a => a.requiresClinician || a.oneAtATime).length;
      return { title: `${drafts.length} pending drafts`, body: `${individual} for individual review · ${drafts.length - individual} eligible for batch review`,
        rows: drafts.map(a => ({ name: a.label, detail: a.patientName })), link: link('Open approvals') };
    }
    case 'schedule': {
      const followUp = /^(?:(?:and|what about) )?(today|tomorrow|yesterday|completed|scheduled|cancelled|no.shows?)\??$/.test(q.trim());
      const prior = followUp ? previous : undefined;
      if (/\b(week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d{4}-\d{2}-\d{2}/.test(q)) {
        return { title: 'Choose a calendar date', body: 'I can summarize yesterday, today or tomorrow here.', link: link('Open calendar') };
      }
      const date = q.includes('tomorrow') ? addDays(today, 1) : q.includes('yesterday') ? addDays(today, -1)
        : q.includes('today') ? today : prior?.date ?? today;
      const status = /completed|done/.test(q) ? 'Completed' : /cancelled|canceled/.test(q) ? 'Cancelled' : /no.show/.test(q) ? 'No-Show'
        : q.includes('scheduled') ? 'Scheduled' : prior?.status ?? 'Scheduled';
      const rows = data.appointments.filter(a => a.date === date && (!role.doctorId || a.doctorId === role.doctorId) && a.status === status)
        .sort((a,b) => a.time.localeCompare(b.time))
        .map(a => ({ name: a.time + ' · ' + a.patientName, detail: a.doctorName + ' · ' + a.type, path: profile(a.patientId) }));
      return { schedule: { date, status }, title: `${rows.length} ${status.toLowerCase()} visit${rows.length === 1 ? '' : 's'}`, body: `${role.doctorId ? 'Your schedule' : 'Hospital schedule'} · ${date}`, rows, link: link('Open appointments') };
    }
    case 'booking':
      return { title: 'Prepare a visit', body: 'Choose the patient and review the appointment details before saving. No slot has been reserved.', booking: true };
    case 'doctors': {
      const available = data.doctors.filter(d => d.status === 'Available');
      return { title: `${available.length} doctors marked available`, body: 'Directory status only. Check the calendar for a specific time.',
        rows: available.map(d => ({ name: d.name, detail: d.specialty, path: '/doctors/' + encodeURIComponent(d.id) })), link: link('Open directory') };
    }
    case 'billing': {
      const status = /overdue/.test(q) ? 'Overdue' : /\b(paid|collected)\b/.test(q) ? 'Paid' : /pending/.test(q) ? 'Pending' : undefined;
      const bills = data.bills.filter(b => status ? b.status === status : b.status !== 'Paid');
      const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
      return { title: money(bills.reduce((sum, b) => sum + b.total, 0)) + ' · ' + (status ?? 'Outstanding'),
        body: `${bills.length} ${status?.toLowerCase() ?? 'pending or overdue'} invoice${bills.length === 1 ? '' : 's'} · All dates`,
        rows: bills.map(b => ({ name: b.id + ' · ' + b.patientName, detail: b.status + ' · ' + money(b.total), path: '/billing?invoice=' + encodeURIComponent(b.id) })), link: link('Open billing') };
    }
    case 'queue': {
      const waiting = receptionOrder(data.visits.filter(v=>!role.doctorId || v.bookedDoctor?.id===role.doctorId));
      return { title: `${waiting.length} at reception`, body: (role.doctorId?'Your patients':'Hospital waiting list')+' · Urgent first, then arrival order',
        rows: waiting.map(v => ({ name: v.patientName, detail: v.bookedDoctor?.name ?? 'Reception', path: '/journey?visit=' + encodeURIComponent(v.id) })), link: canAccess(role,'/queue') ? {label:'Open queue',path:'/queue'} : link('Open Today') };
    }
    case 'labs': {
      const tests = data.labs.filter(t => t.status !== 'Completed' && (t.collectOn ?? t.orderedDate) <= today && (!role.doctorId || t.doctorId === role.doctorId));
      return { title: `${tests.length} open lab orders`, body: `${role.doctorId ? 'Your orders' : 'Hospital orders'} due by ${today}`,
        rows: tests.map(t => ({ name: t.testName, detail: t.id + ' · ' + t.status, path: profile(t.patientId) + '?tab=timeline' })), link: link('Open laboratory') };
    }
    case 'stock': {
      const status = /expired/.test(q) ? 'Expired' : /out of stock/.test(q) ? 'Out of Stock' : 'Low Stock';
      const items = data.medicines.filter(m => stockStatus(m) === status);
      return { title: `${status} · ${items.length} items`, body: 'Pharmacy inventory · Units on hand',
        rows: items.map(m => ({ name: m.name, detail: m.id + ' · ' + m.stock + ' units' })), link: link('Open inventory') };
    }
    case 'patient': {
      if (!canSummarizeVisits(role)) {
        return { title: 'Visit history unavailable', body: 'Recorded visit summaries are unavailable for your role.' };
      }
      const patient = data.patients.find(p => p.id === data.patientId);
      if (!patient) return { title: 'Choose a patient first', body: 'Open a patient profile and ask again to see their recorded visits.', link: link('Find a patient') };
      const history = [...(patient.medicalHistory ?? [])].sort((a,b) => b.date.localeCompare(a.date));
      return { title: patient.name, body: `${patient.id} · ${history.length} recorded visits · Newest first`,
        rows: history.map(r => ({ name: r.date, detail: r.diagnosis })), link: { label: 'View history', path: profile(patient.id) + '?tab=history' } };
    }
  }
}
