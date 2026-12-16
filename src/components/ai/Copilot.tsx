import { Voice } from './Voice';
import { DocumentNotes } from './DocumentNotes';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom';
import {
  ArrowUp, ArrowUpRight, CalendarDays, CalendarPlus, ClipboardCheck, FlaskConical,
  HeartPulse, Pill, Receipt, RotateCcw, Sparkles, Stethoscope, UserRound,
} from 'lucide-react';
import { useSession } from '../../context/SessionContext';
import { useAIActions } from '../../context/AIActionsContext';
import { useAppointments } from '../../context/AppointmentsContext';
import { usePatients } from '../../context/PatientsContext';
import { useDoctors } from '../../context/DoctorsContext';
import { useJourney } from '../../context/JourneyContext';
import { useBilling } from '../../context/BillingContext';
import { usePharmacy } from '../../context/PharmacyContext';
import { useLab } from '../../context/LabContext';
import { useClinicalState } from '../../context/clinical';
import { DRAFT_ROLES } from '../../data/accessRoles';
import { answerFor, canSummarizeVisits, identifyTopic, topics, type Answer, type Topic } from '../../lib/copilot';
import { todayKey } from '../../utils/date';
import { GlassButton } from '../ui/GlassButton';
import { GlassSelect } from '../ui/GlassSelect';
import { GlassModal } from '../ui/GlassModal';
import { BookingRequest } from '../calendar/BookingRequest';

const icons = {
  schedule: CalendarDays, approvals: ClipboardCheck, doctors: Stethoscope,
  patient: UserRound, booking: CalendarPlus, billing: Receipt, queue: HeartPulse,
  labs: FlaskConical, stock: Pill,
};

function BookingStep({ patientId }: { patientId?: string }) {
  const { role, workspaceId, isDemo } = useSession();
  const { patients } = usePatients();
  const [patient, setPatient] = useState(patientId ?? '');
  const navigate = useNavigate();
  if (!isDemo && workspaceId && DRAFT_ROLES.has(role.id)) {
    return (
      <div className="mt-4">
        <p className="text-xs text-app-muted mb-3">Draft booking sends your scheduling request to the configured AI service. Use synthetic data only.</p>
        <BookingRequest workspaceId={workspaceId} initialPatient={patientId} compact />
      </div>
    );
  }
  return (
    <div className="mt-4 space-y-3">
      <GlassSelect label="Patient" value={patient} onChange={e => setPatient(e.target.value)}
        options={[{ label: 'Select a patient', value: '' }, ...patients.map(p => ({ value: p.id, label: p.name + ' · ' + p.id }))]} />
      <GlassButton variant="primary" disabled={!patients.some(p => p.id === patient)}
        onClick={() => navigate('/appointments/new?patient=' + encodeURIComponent(patient))}>
        Review booking form <ArrowUpRight className="w-4 h-4" />
      </GlassButton>
    </div>
  );
}

type Turn = { question: string; topic?: Topic; answer: Answer; id: number };

export function Copilot({ close }: { close: () => void }) {
  const { role, can, isDemo } = useSession();
  const { pathname } = useLocation();
  const { patients } = usePatients();
  const { doctors } = useDoctors();
  const { pending } = useAIActions();
  const { visits } = useJourney();
  const { appointments } = useAppointments();
  const { bills } = useBilling();
  const { medicines } = usePharmacy();
  const { tests } = useLab();
  const state = useClinicalState();
  const match = useMatch('/patients/:id');
  const patient = can('/patients') ? patients.find(p => p.id === match?.params.id) : undefined;
  const [text, setText] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const latest = turns.at(-1);
  const input = useRef<HTMLInputElement>(null);
  const lastMessage = useRef<HTMLDivElement>(null);
  const ready = isDemo || (state.loaded && !state.error);
  const suggestions = (Object.keys(topics) as Topic[])
    .filter(t => can(topics[t].path) && (t !== 'patient' || (patient && canSummarizeVisits(role))))
    .sort((a, b) => Number(pathname === topics[b].path || b === 'patient') - Number(pathname === topics[a].path || a === 'patient'));

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
    lastMessage.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [latest]);

  const ask = (question: string, topic = identifyTopic(question, latest?.topic)) => {
    if (!ready || !question.trim()) return;
    const answer = answerFor(topic, question, {
      role, pending, doctors, patients, visits, appointments, bills, medicines, labs: tests,
      today: state.data.today ?? todayKey(), patientId: patient?.id,
    }, latest?.answer.schedule);
    setTurns(old => [...old.slice(-7), { question, topic, answer, id: (latest?.id ?? 0) + 1 }]);
    setText('');
  };

  return (
    <GlassModal isOpen drawer title="MediAI Copilot" onClose={close}
      description={role.name + ' · ' + (patient ? patient.name + ' · ' + patient.id : 'Hospital workspace')}
      footer={
        <div className="w-full">
          {latest && <button type="button" onClick={() => { setTurns([]); setText(''); }}
            className="inline-flex items-center gap-1.5 mb-3 text-xs font-semibold text-app-muted focus-ring rounded">
            <RotateCcw className="w-3.5 h-3.5" /> New conversation
          </button>}
          <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); ask(text.trim()); }}>
            <input aria-label="Ask Copilot" ref={input} autoComplete="off" maxLength={300}
              className="glass-input border rounded-xl px-3 h-12 min-w-0 flex-1 focus-ring"
              value={text} onChange={e => setText(e.target.value)} placeholder="Ask about your workspace…" />
            <Voice fill={setText}/>
            <GlassButton type="submit" variant="primary" aria-label="Send question" disabled={!ready || !text.trim()} className="w-12 h-12 px-0">
              <ArrowUp className="w-5 h-5" />
            </GlassButton>
          </form>
          <p className="text-xs text-app-subtle mt-2">Typed questions stay on this device. Closing clears the chat.</p>
        </div>
      }>
      {!ready ? <p role="status">{state.error || 'Loading hospital records…'}</p> : (
        <div className="space-y-5">
          {!latest && (
            <div className="briefing p-5 rounded-2xl">
              <Sparkles className="w-6 h-6 mb-4" />
              <h3 className="text-xl font-semibold tracking-tight">What can I help you find?</h3>
              <p className="mt-1 text-sm opacity-90">Choose a shortcut or ask about the topics below. Answers use your loaded records.</p>
            </div>
          )}
          {canSummarizeVisits(role)&&<DocumentNotes/>}
          {turns.map(({ id, question, answer }) => (
            <div key={id} ref={id === latest?.id ? lastMessage : undefined} className="space-y-3 scroll-mt-4 break-words">
              <p className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-br-sm bg-primary/10 px-4 py-2.5 text-sm">{question}</p>
              <div className="reveal p-4 rounded-2xl border border-line bg-[var(--surface-1)]">
                <div aria-live="polite">
                  <h3 className="section-title flex items-center gap-2"><Sparkles className="w-4 h-4 shrink-0 text-violet-400" />{answer.title}</h3>
                  <p className="text-sm text-app-muted mt-1">{answer.body}</p>
                </div>
                {!!answer.rows?.length && <ul className="mt-3 divide-y divide-[var(--border)] text-sm">
                  {answer.rows.slice(0, 5).map((row, index) => {
                    const label = <span className="min-w-0"><span className="block font-medium">{row.name}</span><span className="text-xs text-app-muted">{row.detail}</span></span>;
                    return <li key={index} className="py-2">{row.path
                      ? <Link to={row.path} className="flex items-center justify-between gap-2 rounded focus-ring hover:text-primary-light">{label}<ArrowUpRight className="w-4 h-4 shrink-0" /></Link>
                      : label}</li>;
                  })}
                </ul>}
                {answer.rows && answer.rows.length > 5 && <p className="text-xs text-app-subtle">Showing 5 of {answer.rows.length}</p>}
                {answer.link && <Link to={answer.link.path} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-light focus-ring rounded">
                  {answer.link.label} <ArrowUpRight className="w-4 h-4" />
                </Link>}
                {answer.booking && id === latest?.id && <BookingStep patientId={patient?.id} />}
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {suggestions.map(t => {
              const Icon = icons[t];
              return <button key={t} className="flex items-center gap-2 border border-line rounded-xl p-3 text-sm text-left font-medium hover:border-primary/50 hover:bg-primary/5 transition-colors focus-ring"
                onClick={() => ask(topics[t].label, t)}>
                <Icon className="w-4 h-4 text-primary-light shrink-0" /> {topics[t].label}
              </button>;
            })}
          </div>
        </div>
      )}
    </GlassModal>
  );
}
