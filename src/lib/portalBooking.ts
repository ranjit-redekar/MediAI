import { freeSlots } from '../data/slots';
import type { Appointment, Doctor } from '../types';
import { addDays, fromDateKey, toDateKey } from '../utils/date';

export interface Slot {
  slotId: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  date: string;
  time: string;
  timeZone: string;
}

export interface Schedule {
  today: string;
  options: Slot[];
  pending: Slot[];
}

export function demoSchedule(
  doctors: Doctor[],
  appointments: Appointment[],
  patientId: string,
  pending: Slot[],
  now = new Date(),
): Schedule {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const taken = new Set(
    appointments
      .filter((a) => a.patientId === patientId && a.status === 'Scheduled')
      .map((a) => a.date + a.time),
  );
  const options = doctors
    .filter((d) => d.status !== 'Offline')
    .flatMap((d) =>
      Array.from(freeSlots(d, appointments, now))
        .filter((s) => !taken.has(s.date + s.time))
        .map((s) => ({
          ...s,
          slotId: d.id + s.date + s.time,
          doctorName: d.name,
          doctorId: d.id,
          specialty: d.specialty,
          timeZone,
        })),
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return { today: toDateKey(now), options, pending };
}

export function describe(s: Pick<Slot, 'date' | 'time'>) {
  const day = fromDateKey(s.date).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const h = Number(s.time.slice(0, 2));
  return day + ' at ' + (h % 12 || 12) + s.time.slice(2) + (h < 12 ? ' AM' : ' PM');
}

export function choice(input: string) {
  const words = input
    .toLowerCase()
    .replace(/[.,!?]/g, '')
    .trim();
  const match = words.match(
    /^(?:the |choose |select |i want )?(?:option |number )?(one|two|three|first|second|third|[123])(?: one| option)?(?: please)?$/,
  );
  return match
    ? ['one', 'two', 'three', 'first', 'second', 'third', '1', '2', '3'].indexOf(match[1]) % 3
    : -1;
}

const hours = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const datePattern =
  /\b(?:\d{4}-\d{2}-\d{2}|day after tomorrow|today|tomorrow|(?:next )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/;
const periodPattern = /\b(?:morning|afternoon|evening)\b/;
const timePattern = /\b(?:(before|after|from|by|at) )?(\d{1,2})(?::(\d\d))? *(am|pm)?\b/;

function splitSearch(input: string) {
  let text = input
    .toLowerCase()
    .replace(/[.,!?]/g, '')
    .replace(
      /\b(?:actually|instead|how about|what about|do you have|anything|sometime|please|can|could|you|i|would|like|want|need|to|see|book|schedule|appointment|with|a|an|the|for|on|in|show|me|available|slots|visit|doctor|dr|any)\b/g,
      ' ',
    )
    .replace(/\bnoon\b/g, '12 pm')
    .replace(/\b[a-z]+\b/g, (word) => (hours.includes(word) ? String(hours.indexOf(word) + 1) : word))
    .replace(/\s+/g, ' ')
    .trim();
  const day = text.match(datePattern)?.[0] ?? '';
  if (day) text = text.replace(datePattern, ' ');
  const period = text.match(periodPattern)?.[0] ?? '';
  if (period) text = text.replace(periodPattern, ' ');
  const time = text.match(timePattern)?.[0].trim() ?? '';
  if (time) text = text.replace(timePattern, ' ');
  const provider = text.replace(/\s+/g, ' ').trim();
  return { provider, day, period, time };
}

// Day and time corrections keep the current practitioner or specialty.
// A new practitioner starts a fresh search. An empty command clears all filters.
export function refineSearch(previous: string, input: string) {
  if (!input.trim() || /^(?:start over|all times|reset)$/i.test(input.trim())) return '';
  const answer = input.toLowerCase().replace(/[.,!?\s]/g, '');
  if ((answer === 'am' || answer === 'pm') && needsMeridiem(previous)) {
    const { provider, day, time } = splitSearch(previous);
    return [provider, day, time, answer].filter(Boolean).join(' ');
  }
  if (/^other times$/i.test(input.trim())) return splitSearch(previous).provider;
  const next = splitSearch(input);
  if (!previous || next.provider || (!next.day && !next.period && !next.time)) return input.trim();
  const current = splitSearch(previous);
  const replaceTime = !!(next.period || next.time);
  return [
    current.provider,
    next.day || current.day,
    replaceTime ? next.period : current.period,
    replaceTime ? next.time : current.time,
  ]
    .filter(Boolean)
    .join(' ');
}

function clinicDate(today: string, day: string) {
  if (!day || /^\d/.test(day)) return day;
  if (day === 'today') return today;
  if (day === 'tomorrow') return addDays(today, 1);
  if (day === 'day after tomorrow') return addDays(today, 2);
  const weekday = weekdays.indexOf(day.replace('next ', ''));
  const days = (weekday - fromDateKey(today).getDay() + 7) % 7;
  return addDays(today, days === 0 && day.startsWith('next ') ? 7 : days);
}

function timeFilter(time: string, period: string) {
  const match = time.match(timePattern);
  if (!match) return () => true;
  const [, relation, h, m = '00', suffix] = match;
  let hour = Number(h);
  const minute = Number(m);
  if (hour > 23 || minute > 59 || (suffix && (hour < 1 || hour > 12))) return () => false;
  const clock12 = !suffix && hour >= 1 && hour <= 12;
  const bounded = relation && relation !== 'at';
  if (clock12 && bounded && !period) return null;
  if (suffix || (clock12 && period)) {
    hour = (hour % 12) + (suffix === 'pm' || (!suffix && period !== 'morning') ? 12 : 0);
  }
  const target = hour * 60 + minute;
  return (value: string) => {
    const [hh, mm] = value.split(':').map(Number);
    const actual = hh * 60 + mm;
    switch (relation) {
      case 'after':
        return actual > target;
      case 'before':
        return actual < target;
      case 'from':
        return actual >= target;
      case 'by':
        return actual <= target;
      default:
        return clock12 && !period ? actual % 720 === target % 720 : actual === target;
    }
  };
}

export function needsMeridiem(query: string) {
  const { time, period } = splitSearch(query);
  return timeFilter(time, period) === null;
}

export function alternativeSearch(schedule: Schedule, query: string) {
  const { provider, day, period, time } = splitSearch(query);
  if (!provider || !(day || period || time) || needsMeridiem(query)) return '';
  return searchSlots(schedule, provider).length ? provider : '';
}

export function searchSlots(schedule: Schedule, input: string) {
  const { provider, day, period, time } = splitSearch(input);
  const terms = provider.match(/[\p{L}\p{M}\d]+/gu) ?? [];
  if (input.trim() && !terms.length && !day && !period && !time) return [];
  const date = clinicDate(schedule.today, day);
  const matchesTime = timeFilter(time, period);
  if (!matchesTime) return [];
  const pending = new Set(schedule.pending.map((p) => p.date + p.time));
  return schedule.options.filter((s) => {
    if (pending.has(s.date + s.time) || (date && s.date !== date)) return false;
    if (period === 'morning' && s.time >= '12:00') return false;
    if (period === 'afternoon' && (s.time < '12:00' || s.time >= '17:00')) return false;
    if (period === 'evening' && s.time < '17:00') return false;
    if (!matchesTime(s.time)) return false;
    const tokens: string[] =
      (s.doctorName + ' ' + s.specialty).toLowerCase().match(/[\p{L}\p{M}\d]+/gu) ?? [];
    return terms.every(
      (t) => tokens.includes(t) || (t.endsWith('ologist') && tokens.includes(t.slice(0, -3) + 'y')),
    );
  });
}
