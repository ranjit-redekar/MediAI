import { ExternalEhr } from '../../components/setup/Connections';
import { useConnections } from '../../context/ConnectionsContext';
import { Patient360 } from './Patient360';
import React, { useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Calendar, Phone, Mail, Droplet, Brain, AlertTriangle,
  CheckCircle, Plus, MapPin, User, Activity, FlaskConical, Clock,
  Stethoscope, Heart, Thermometer, Wind, Weight, Sparkles,
  CalendarPlus, FileText, Pill, ShieldAlert, TrendingUp, ArrowRight, Pencil,
  ChevronDown, Video, UserRound
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts';
import { GlassCard } from '../../components/ui/GlassCard';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassBadge } from '../../components/ui/GlassBadge';
import { MedicalTimeline } from '../../components/timeline/MedicalTimeline';
import { usePatients } from '../../context/PatientsContext';
import { db } from '../../data';
import { cn } from '../../utils/cn';
import { todayKey, ageLabel } from '../../utils/date';
import { isDemo } from '../../lib/supabase';
import { useSession } from '../../context/SessionContext';
import { DRAFT_ROLES } from '../../data/accessRoles';
import type { Appointment, MedicalRecord, Patient } from '../../types';
import { useAIActions } from '../../context/AIActionsContext';
import { AIActionCard } from '../../components/ai/AIActionCard';
import { LabTrends } from '../../components/patients/LabTrends';
import { AllergyRow } from '../../components/patients/AllergyRow';
import { APPOINTMENT_STATUS, RISK_BAR, RISK_TEXT, riskLevel } from '../../utils/status';
import { useAppointments } from '../../context/AppointmentsContext';

type TabId = 'timeline' | 'overview' | 'history' | 'labs' | 'appointments';

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Overview', icon: <User className="w-4 h-4" /> },
  { id: 'timeline', label:'Patient 360°', icon:<Activity size={16}/> },
  { id: 'history', label: 'Medical History', icon: <Stethoscope className="w-4 h-4" /> },
  { id: 'labs', label: 'Lab Results', icon: <FlaskConical className="w-4 h-4" /> },
  { id: 'appointments', label: 'Appointments', icon: <Calendar className="w-4 h-4" /> },
];

export const PatientDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const {config,ready,error}=useConnections();
  const { getPatient, updatePatient } = usePatients();
  const patient = getPatient(id ?? '');
  const aiInsight = db.aiInsights.find(i => i.patientId === id);
  const { appointments } = useAppointments();
  const patientAppointments = appointments.filter(a => a.patientId === id);

  const [params, setParams] = useSearchParams();
  const activeTab = TABS.find(tab => tab.id === params.get('tab'))?.id ?? 'overview';
  const start = React.useRef<HTMLButtonElement>(null);
  const selectTab = (tab: TabId) => {
    const next = new URLSearchParams(params);
    if (tab === 'overview') next.delete('tab');
    else next.set('tab', tab);
    setParams(next, { replace: true });
    start.current?.scrollIntoView({ block: 'start' });
  };

  // Edit mode belongs to one patient: moving to another record leaves it, so a
  // half-typed draft can never be saved onto the wrong person.
  const [editingId, setEditingId] = useState<string | null>(null);
  const isEditingContact = !!patient && editingId === patient.id;
  const [contactDraft, setContactDraft] = useState({ phone: '', email: '', status: 'Active' as NonNullable<typeof patient>['status'] });

  /** The draft starts from the record as it is when editing begins. */
  const startContactEdit = () => {
    if (!patient) return;
    setContactDraft({ phone: patient.phone, email: patient.email, status: patient.status });
    setEditingId(patient.id);
  };

  const handleContactSave = () => {
    if (patient) updatePatient(patient.id, contactDraft);
    setEditingId(null);
  };

  if (!patient) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <GlassCard hover={false} padding="lg" className="max-w-md w-full text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center">
            <User className="w-7 h-7 text-app-subtle" />
          </div>
          <h2 className="text-lg font-semibold text-app">Patient not found</h2>
          <p className="text-sm text-app-muted mt-1.5">
            No record matches ID <span className="font-mono text-app">{id}</span>. It may have been removed.
          </p>
          <GlassButton variant="primary" className="mt-5" onClick={() => navigate('/patients')}>
            <ArrowLeft className="w-4 h-4" /> Back to Patients
          </GlassButton>
        </GlassCard>
      </div>
    );
  }

  const medicalRecords = patient.medicalHistory ?? [];

  const latestRecord = medicalRecords[0];
  const allLabResults = medicalRecords.flatMap(r =>
    (r.labResults || []).map(lab => ({ ...lab, date: r.date, diagnosis: r.diagnosis }))
  );
  const criticalLabs = allLabResults.filter(l => l.status === 'Critical');

  return (
    <div className="space-y-6">
      {/* Back */}
      <button
        onClick={() => navigate('/patients')}
        ref={start} className="flex items-center gap-2 text-app-muted hover:text-app transition-colors group focus-ring"
      >
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
        <span className="text-sm">Back to Patients</span>
      </button>

      <header className="sticky top-0 z-20 rounded-2xl border border-[var(--border)] bg-[var(--surface-solid)] shadow-sm p-3 sm:p-4 space-y-3 max-h-[48dvh] overflow-y-auto">
        <div className="flex items-center gap-3">
          <img src={patient.avatar} alt="" className="hidden sm:block w-12 h-12 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-app break-words min-w-0">{patient.name}</h1>
              {patient.status === 'Critical' && <GlassBadge variant="danger"><AlertTriangle className="w-4 h-4" /> Critical</GlassBadge>}
            </div>
            <p className="text-sm text-app-muted break-words">
              ID {patient.id} · {ageLabel(patient.age)} · {patient.gender}
              {patient.bloodGroup && <span className="inline-flex items-center gap-1 ml-2"><Droplet className="w-3.5 h-3.5 text-red-500" />{patient.bloodGroup}</span>}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {config.internal && <GlassButton variant="primary" size="sm" aria-label="Add Record" title="Add Record" onClick={() => navigate(`/patients/${patient.id}/records/new`)}>
              <FileText className="w-4 h-4" /><span className="hidden sm:inline">Add Record</span>
            </GlassButton>}
            <GlassButton variant="ghost" size="sm" aria-label="New Appointment" title="New Appointment" onClick={() => navigate(`/appointments/new?patient=${patient.id}`)}>
              <CalendarPlus className="w-4 h-4" /><span className="hidden xl:inline">New Appointment</span>
            </GlassButton>
            <GlassButton variant="ghost" size="sm" aria-label="Edit patient" title="Edit patient" onClick={() => navigate(`/patients/${patient.id}/edit`)}>
              <Pencil className="w-4 h-4" />
            </GlassButton>
          </div>
        </div>
        <div className="[&>*]:mt-0 [overflow-wrap:anywhere]">
          <AllergyRow allergies={patient.allergies} />
        </div>
        {(!config.internal || config.external) && <div className="flex gap-3 items-center flex-wrap text-xs text-app-muted">
          {!config.internal && <span>{error || (ready?'Built-in EHR · Read-only history':'Checking EHR settings…')}</span>}
          <ExternalEhr />
        </div>}
        <nav aria-label="Patient sections" className="flex overflow-x-auto [&>button]:shrink-0 [&>button]:flex-1 [&>button]:px-2 gap-1 rounded-xl bg-[var(--surface-2)] p-1">
          {TABS.map(tab => (
            <button
              key={tab.id}
              aria-current={activeTab === tab.id ? 'page' : undefined}
              aria-label={tab.id === 'labs' && criticalLabs.length ? `Lab Results, ${criticalLabs.length} critical` : tab.label}
              onClick={() => selectTab(tab.id)}
              className={cn('focus-ring flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs sm:text-sm font-semibold',
                activeTab === tab.id ? 'bg-primary text-white shadow-sm' : 'text-app-muted hover:text-app hover:bg-[var(--surface-3)]')}
            >
              <span className="hidden lg:inline">{tab.icon}</span>
              <span className="hidden md:inline">{tab.label}</span>
              <span className="md:hidden">{{ timeline:'360°', overview: 'Overview', history: 'History', labs: 'Labs', appointments: 'Visits' }[tab.id]}</span>
              {tab.id === 'labs' && criticalLabs.length > 0 && (
                <span className="px-1.5 rounded-full bg-red-600 text-white text-xs">{criticalLabs.length}</span>
              )}
              {tab.id === 'history' && <span className="hidden lg:inline tabular-nums">({medicalRecords.length})</span>}
            </button>
          ))}
        </nav>
      </header>

      {activeTab === 'overview' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-1)]">
          <div className="p-4 sm:p-5">
            <div className="flex flex-col md:flex-row gap-4 items-start">
              <div className="w-full flex-1 min-w-0">
                <h2 className="font-semibold text-app">Contact details</h2>
                <p className="text-app-muted text-sm mb-4">Registered {patient.registrationDate}</p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-white/10">
                      <Phone className="w-3.5 h-3.5 text-app-muted" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-app-muted">Phone</p>
                      {isEditingContact ? (
                        <input
                          value={contactDraft.phone}
                          onChange={(e) => setContactDraft(d => ({ ...d, phone: e.target.value }))}
                          className="w-full bg-[var(--surface-input)] border border-[var(--border-strong)] rounded-lg px-2 py-1 text-sm text-app"
                        />
                      ) : (
                        <p className="text-sm font-medium text-app break-words">{patient.phone}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-white/10">
                      <Mail className="w-3.5 h-3.5 text-app-muted" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-app-muted">Email</p>
                      {isEditingContact ? (
                        <input
                          value={contactDraft.email}
                          onChange={(e) => setContactDraft(d => ({ ...d, email: e.target.value }))}
                          className="w-full bg-[var(--surface-input)] border border-[var(--border-strong)] rounded-lg px-2 py-1 text-sm text-app"
                        />
                      ) : (
                        <p className="text-sm font-medium text-white truncate">{patient.email}</p>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-app-muted">Status</span>
                  {isEditingContact ? (
                    <select
                      value={contactDraft.status}
                      onChange={(e) => setContactDraft(d => ({ ...d, status: e.target.value as typeof contactDraft.status }))}
                      className="bg-[var(--surface-input)] border border-[var(--border-strong)] rounded-lg px-2 py-1 text-sm text-app"
                    >
                      {['Active', 'Inactive', 'Critical'].map(option => (
                        <option key={option} value={option} className="bg-[var(--surface-solid)]">
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <GlassBadge variant={patient.status === 'Critical' ? 'danger' : patient.status === 'Active' ? 'success' : 'default'}>
                      {patient.status}
                    </GlassBadge>
                  )}
                  <GlassButton
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (isEditingContact) {
                        handleContactSave();
                      } else {
                        startContactEdit();
                      }
                    }}
                  >
                    {isEditingContact ? 'Save' : 'Edit contact'}
                  </GlassButton>
                  {isEditingContact && (
                    <GlassButton
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </GlassButton>
                  )}
                </div>
              </div>

              {/* AI Risk Score */}
              {patient.aiRiskScore !== undefined && (
                <div className="flex-shrink-0 w-full md:w-36">
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/10 text-center">
                    <div className="flex items-center justify-center gap-1.5 mb-3">
                      <Brain className="w-4 h-4 text-violet-400" />
                      <span className="text-xs font-medium text-violet-300">AI Risk Score</span>
                      <Sparkles className="w-3 h-3 text-violet-400" />
                    </div>
                    <div className={`text-4xl font-bold mb-1 ${RISK_TEXT[riskLevel(patient.aiRiskScore)]}`}>
                      {patient.aiRiskScore}
                      <span className="text-lg text-white/30">/100</span>
                    </div>
                    <div className="h-2 bg-white/10 rounded-full overflow-hidden mb-2">
                      <div
                        className={`h-full rounded-full transition-all duration-1000 ${RISK_BAR[riskLevel(patient.aiRiskScore)]}`}
                        style={{ width: `${patient.aiRiskScore}%` }}
                      />
                    </div>
                    <span className={`text-xs font-medium ${RISK_TEXT[riskLevel(patient.aiRiskScore)]}`}>
                      {riskLevel(patient.aiRiskScore)} Risk
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Latest Vitals Strip */}
            {latestRecord?.vitals && (
              <div className="mt-6 pt-6 border-t border-white/10">
                <p className="text-xs text-app-muted mb-3 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5" />
                  Latest Vitals — {latestRecord.date}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  {latestRecord.vitals.bloodPressure && (
                    <VitalChip icon={<Heart className="w-3.5 h-3.5 text-red-400" />} label="BP" value={latestRecord.vitals.bloodPressure} unit="mmHg" />
                  )}
                  {latestRecord.vitals.heartRate && (
                    <VitalChip icon={<Activity className="w-3.5 h-3.5 text-pink-400" />} label="Heart Rate" value={latestRecord.vitals.heartRate.toString()} unit="bpm" />
                  )}
                  {latestRecord.vitals.temperature && (
                    <VitalChip icon={<Thermometer className="w-3.5 h-3.5 text-orange-400" />} label="Temp" value={latestRecord.vitals.temperature.toString()} unit="°F" />
                  )}
                  {latestRecord.vitals.oxygenSaturation && (
                    <VitalChip icon={<Wind className="w-3.5 h-3.5 text-cyan-400" />} label="O₂ Sat" value={latestRecord.vitals.oxygenSaturation.toString()} unit="%" normal={latestRecord.vitals.oxygenSaturation >= 95} />
                  )}
                  {latestRecord.vitals.weight && (
                    <VitalChip icon={<Weight className="w-3.5 h-3.5 text-indigo-400" />} label="Weight" value={latestRecord.vitals.weight.toString()} unit="kg" />
                  )}
                  {latestRecord.vitals.height && (
                    <VitalChip icon={<User className="w-3.5 h-3.5 text-violet-400" />} label="Height" value={latestRecord.vitals.height.toString()} unit="cm" />
                  )}
                  {latestRecord.vitals.bmi && (
                    <VitalChip icon={<Activity className="w-3.5 h-3.5 text-teal-400" />} label="BMI" value={latestRecord.vitals.bmi.toString()} unit="" normal={latestRecord.vitals.bmi < 30} />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab==='timeline' && <Patient360 key={patient.id} patient={patient}/>}
      {activeTab === 'overview' && (
        <OverviewTab
          patient={patient}
          aiInsight={aiInsight}
          medicalRecords={medicalRecords}
          appointments={patientAppointments}
        />
      )}

      {activeTab === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xl font-semibold text-white">Medical History</h3>
              <p className="text-white/50 text-sm">{medicalRecords.length} visits recorded</p>
            </div>
          </div>
          <MedicalTimeline records={medicalRecords} />
        </div>
      )}

      {activeTab === 'labs' && (
        <LabResultsTab key={patient.id} allLabResults={allLabResults} />
      )}

      {activeTab === 'appointments' && (
        <AppointmentsTab patientId={patient.id} appointments={patientAppointments} records={medicalRecords} />
      )}
    </div>
  );
};

// ─── Vital Chip ─────────────────────────────────────────────────────────────
const VitalChip: React.FC<{ icon: React.ReactNode; label: string; value: string; unit: string; normal?: boolean }> = ({
  icon, label, value, unit, normal = true
}) => (
  <div className="flex items-center gap-2 p-3 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors">
    <div className="p-1.5 rounded-lg bg-white/10">{icon}</div>
    <div className="min-w-0">
      <p className="text-xs text-white/40 leading-none mb-0.5">{label}</p>
      <p className={`text-sm font-semibold leading-none ${normal ? 'text-white' : 'text-amber-400'}`}>
        {value} <span className="text-xs font-normal text-white/40">{unit}</span>
      </p>
    </div>
  </div>
);

// ─── Overview Tab ─────────────────────────────────────────────────────────────
const OverviewTab: React.FC<{
  patient: Patient | undefined;
  aiInsight: ReturnType<typeof db.aiInsights.find>;
  medicalRecords: MedicalRecord[];
  appointments: Appointment[];
}> = ({ patient, aiInsight, medicalRecords, appointments }) => {
  // This patient's drafts, approvable right here — not a list of advice to act on elsewhere.
  const { allActions, draftFor } = useAIActions();
  const { role } = useSession();
  const canDraft = !isDemo && DRAFT_ROLES.has(role.id);
  const drafts = allActions.filter(a => a.patientId === patient?.id);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const runDraft = async () => {
    if (!patient) return;
    setDrafting(true);
    setDraftError(null);
    setDraftError(await draftFor(patient, aiInsight?.description));
    setDrafting(false);
  };
  // Future, still-scheduled visits, soonest first — not the first three in data order.
  const today = todayKey();
  const upcoming = appointments
    .filter(a => a.status === 'Scheduled' && a.date >= today)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
  const navigate = useNavigate();
  if (!patient) return null;

  // Current = what the latest visit left the patient on; older records may be stopped drugs.
  const uniqueMeds = [...new Set(medicalRecords[0]?.medications ?? [])];
  const conditions = [...new Set(medicalRecords.map(r => r.diagnosis).filter(Boolean))];
  const latestRecord = medicalRecords[0];
  const vitalsSeries = [...medicalRecords].reverse()
    .filter(r => r.vitals?.heartRate)
    .map(r => ({
      date: r.date.slice(5),
      hr: r.vitals?.heartRate ?? 0,
      o2: r.vitals?.oxygenSaturation ?? 0,
      weight: r.vitals?.weight ?? 0
    }));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Primary column */}
        <div className="lg:col-span-2 space-y-6">
          {/* With a live backend the card is always here, so any patient can be drafted for. */}
          {(aiInsight || !isDemo) && (
            <GlassCard className="relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-violet-500/10 to-fuchsia-500/5" />
              <div className="relative">
                <div className="flex items-center gap-2 mb-4">
                  <div className="p-2 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500">
                    <Brain className="w-4 h-4 text-white" />
                  </div>
                  <h3 className="font-semibold text-white">AI Clinical Analysis</h3>
                  <Sparkles className="w-4 h-4 text-violet-400 ml-1" />
                  {aiInsight && (
                    <GlassBadge variant={aiInsight.severity === 'Critical' ? 'danger' : aiInsight.severity === 'High' ? 'warning' : 'info'} size="sm" className="ml-auto">
                      {aiInsight.severity}
                    </GlassBadge>
                  )}
                  {canDraft && (
                    <GlassButton size="sm" variant="default" className={aiInsight ? '' : 'ml-auto'} disabled={drafting} onClick={runDraft}>
                      <Sparkles className="w-3.5 h-3.5" /> {drafting ? 'Drafting…' : drafts.length ? 'Redraft' : 'Draft with AI'}
                    </GlassButton>
                  )}
                </div>
                {aiInsight && (
                  <>
                    <p className="text-white/80 text-sm mb-4 leading-relaxed">{aiInsight.description}</p>
                    <div className="flex items-center gap-3 mb-4 p-2.5 rounded-xl bg-white/5">
                      <span className="text-xs text-white/50">AI Confidence</span>
                      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-400 rounded-full" style={{ width: `${aiInsight.confidence}%` }} />
                      </div>
                      <span className="text-sm font-semibold text-violet-400">{aiInsight.confidence}%</span>
                    </div>
                  </>
                )}
                {draftError && <p role="alert" className="text-sm text-red-400 mb-3">{draftError}</p>}
                {!isDemo && drafts.length === 0 && !drafting && !draftError && (
                  <p className="text-sm text-app-muted">
                    {canDraft ? 'No drafts yet. The AI reads this record and drafts the follow-up work for approval.' : 'No drafts yet. A doctor can ask the AI to draft this patient’s follow-up work.'}
                  </p>
                )}
                {drafts.length > 0 && (
                  <>
                    <p className="text-xs font-semibold uppercase tracking-wide text-app-subtle mb-2">Drafted for approval</p>
                    <div className="space-y-2">
                      {drafts.map((action, i) => <AIActionCard key={action.id} action={action} index={i} hidePatient />)}
                    </div>
                  </>
                )}
              </div>
            </GlassCard>
          )}

          {/* Trends after the drafts: reference, not the first thing to act on. */}
          {vitalsSeries.length > 1 && <HealthTrends data={vitalsSeries} />}

          {latestRecord && (
            <GlassCard>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-indigo-400" />
                  Most Recent Visit
                </h3>
                <span className="text-sm text-white/50">{latestRecord.date}</span>
              </div>
              <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 mb-4">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <Stethoscope className="w-4 h-4 text-indigo-400" />
                  <span className="font-semibold text-white">{latestRecord.diagnosis}</span>
                  {latestRecord.visitType && (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-white/10 text-white/60">{latestRecord.visitType}</span>
                  )}
                </div>
                <p className="text-sm text-white/60 italic">"{latestRecord.notes}"</p>
              </div>
              {latestRecord.symptoms.length > 0 && (
                <div className="mb-3">
                  <p className="text-xs text-white/40 mb-2">Symptoms Presented</p>
                  <div className="flex flex-wrap gap-2">
                    {latestRecord.symptoms.map((s, i) => (
                      <span key={i} className="px-2.5 py-1 rounded-full bg-white/10 text-white/70 text-xs">{s}</span>
                    ))}
                  </div>
                </div>
              )}
              {latestRecord.followUpDate && (
                <div className="flex items-center gap-2 pt-3 border-t border-white/10">
                  <Calendar className="w-4 h-4 text-amber-400" />
                  <span className="text-sm text-white/60">Follow-up scheduled:</span>
                  <span className="text-sm font-medium text-amber-400">{latestRecord.followUpDate}</span>
                </div>
              )}
            </GlassCard>
          )}

          {/* Visit Summary */}
          {medicalRecords.length > 0 && (
            <GlassCard>
              <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                <Activity className="w-4 h-4 text-indigo-400" />
                Visit Summary
                <span className="text-xs text-white/40 font-normal ml-auto">{medicalRecords.length} total visits</span>
              </h3>
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
                {['Emergency', 'Routine', 'Follow-up', 'Specialist', 'Preventive', 'Surgery'].map(type => {
                  const count = medicalRecords.filter(r => r.visitType === type).length;
                  if (count === 0) return null;
                  return (
                    <div key={type} className="flex items-center justify-between gap-3">
                      <span className="text-sm text-white/60 w-24">{type}</span>
                      <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-indigo-500 to-violet-400 rounded-full" style={{ width: `${(count / medicalRecords.length) * 100}%` }} />
                      </div>
                      <span className="text-sm font-semibold text-white w-4 text-right">{count}</span>
                    </div>
                  );
                })}
              </div>
            </GlassCard>
          )}
        </div>

        {/* Secondary column */}
        <div className="space-y-6">
          {/* Patient Details */}
          <GlassCard>
            <h3 className="font-semibold text-white mb-4">Patient Details</h3>
            <div className="space-y-3">
              <DetailRow icon={<MapPin className="w-4 h-4 text-white/40" />} label="Address" value={patient.address} />
              <DetailRow icon={<Calendar className="w-4 h-4 text-white/40" />} label="Registered" value={patient.registrationDate} />
              <DetailRow icon={<Clock className="w-4 h-4 text-white/40" />} label="Last Visit" value={patient.lastVisit} />
              <DetailRow icon={<Droplet className="w-4 h-4 text-white/40" />} label="Blood Group" value={patient.bloodGroup} />
            </div>
          </GlassCard>

          {/* Conditions */}
          {conditions.length > 0 && (
            <GlassCard>
              <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Conditions
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs ml-auto">{conditions.length}</span>
              </h3>
              <div className="flex flex-wrap gap-2">
                {conditions.slice(0, 8).map((c, i) => (
                  <span key={i} className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-200/90 text-xs">{c}</span>
                ))}
              </div>
            </GlassCard>
          )}

          {/* Medications at last visit */}
          <GlassCard>
            <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
              <Pill className="w-4 h-4 text-emerald-400" />
              <span>Medications at last visit</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 text-xs ml-auto">{uniqueMeds.length}</span>
            </h3>
            <div className="space-y-2">
              {uniqueMeds.length === 0 ? (
                <p className="text-white/40 text-sm">No medications recorded at this visit</p>
              ) : (
                uniqueMeds.map((med, i) => (
                  <div key={i} className="flex items-center gap-2.5 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                    <div className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                    <span className="text-sm text-white/80">{med}</span>
                  </div>
                ))
              )}
            </div>
          </GlassCard>

          {/* Upcoming Appointments */}
          <GlassCard>
            <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-indigo-400" />
              Upcoming Appointments
            </h3>
            {upcoming.length === 0 ? (
              <div className="text-center py-4">
                <p className="text-white/40 text-sm mb-3">No upcoming appointments</p>
                <GlassButton variant="ghost" size="sm" onClick={() => navigate(`/appointments/new?patient=${patient.id}`)}>
                  <Plus className="w-3.5 h-3.5 mr-1" /> Schedule
                </GlassButton>
              </div>
            ) : (
              <div className="space-y-2">
                {upcoming.slice(0, 3).map(apt => (
                  <button
                    key={apt.id}
                    onClick={() => navigate(`/appointments/${apt.id}/edit`)}
                    className="w-full text-left flex items-center gap-3 p-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors group"
                  >
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/20 flex items-center justify-center flex-shrink-0">
                      <Stethoscope className="w-4 h-4 text-indigo-300" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white truncate">{apt.doctorName}</p>
                      <p className="text-xs text-white/40">{apt.date} · {apt.time}</p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-white/30 group-hover:text-white/60 group-hover:translate-x-0.5 transition-all" />
                  </button>
                ))}
              </div>
            )}
          </GlassCard>
        </div>
      </div>
    </div>
  );
};

// ─── Health Trends chart ──────────────────────────────────────────────────────
const HealthTrends: React.FC<{
  data: { date: string; hr: number; o2: number; weight: number }[];
}> = ({ data }) => {
  // Latest values already sit in the header's vitals strip; this card is only the trend.
  return (
    <GlassCard>
      <div className="flex items-center justify-between mb-5">
        <h3 className="font-semibold text-white flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-400" />
          Health Trends
        </h3>
        <span className="text-xs text-white/40">Heart rate across last {data.length} visits</span>
      </div>
      <div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="hrGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" vertical={false} />
              <XAxis dataKey="date" stroke="rgba(148,163,184,0.7)" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="rgba(148,163,184,0.7)" fontSize={11} tickLine={false} axisLine={false} domain={['dataMin - 8', 'dataMax + 8']} />
              <Tooltip
                contentStyle={{ backgroundColor: 'rgba(15,23,42,0.95)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '12px', fontSize: '12px' }}
                labelStyle={{ color: 'rgba(255,255,255,0.6)' }}
              />
              <Area type="monotone" dataKey="hr" name="Heart rate" stroke="#fb7185" strokeWidth={2.5} fill="url(#hrGrad)" dot={{ r: 3, fill: '#fb7185' }} activeDot={{ r: 5 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </GlassCard>
  );
};

const DetailRow: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <div className="flex items-start gap-3">
    <div className="mt-0.5 flex-shrink-0">{icon}</div>
    <div>
      <p className="text-xs text-white/40">{label}</p>
      <p className="text-sm text-white/80">{value}</p>
    </div>
  </div>
);

// ─── Lab Results Tab ───────────────────────────────────────────────────────────
const LabResultsTab: React.FC<{
  allLabResults: Array<{ parameter: string; value: string; unit: string; referenceRange: string; status: 'Normal' | 'Abnormal' | 'Critical'; date: string; diagnosis: string }>;
}> = ({ allLabResults }) => {
  const [filter, setFilter] = useState<'All' | 'Critical' | 'Abnormal' | 'Normal'>('All');

  const filtered = filter === 'All' ? allLabResults : allLabResults.filter(l => l.status === filter);

  const counts = {
    All: allLabResults.length,
    Critical: allLabResults.filter(l => l.status === 'Critical').length,
    Abnormal: allLabResults.filter(l => l.status === 'Abnormal').length,
    Normal: allLabResults.filter(l => l.status === 'Normal').length,
  };

  return (
    <div className="space-y-4">
      <LabTrends results={allLabResults} />
      {/* Filter Buttons */}
      <div className="flex flex-wrap gap-2">
        {(['All', 'Critical', 'Abnormal', 'Normal'] as const).map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`
              px-4 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-2
              ${filter === f
                ? f === 'Critical' ? 'bg-red-600 text-white' :
                  f === 'Abnormal' ? 'bg-amber-500 text-white' :
                  f === 'Normal' ? 'bg-emerald-700 text-white' :
                  'bg-indigo-500 text-white'
                : 'bg-white/5 text-white/60 hover:bg-white/10 hover:text-white border border-white/10'
              }
            `}
          >
            {f}
            <span className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${filter === f ? 'bg-white/20' : 'bg-white/10'}`}>
              {counts[f]}
            </span>
          </button>
        ))}
      </div>

      {/* Lab Results Table */}
      <GlassCard padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-white/5 border-b border-white/10">
              <tr>
                <th className="text-left text-xs font-medium text-white/50 px-5 py-3">Parameter</th>
                <th className="text-left text-xs font-medium text-white/50 px-5 py-3">Value</th>
                <th className="text-left text-xs font-medium text-white/50 px-5 py-3">Reference</th>
                <th className="text-left text-xs font-medium text-white/50 px-5 py-3">Status</th>
                <th className="text-left text-xs font-medium text-white/50 px-5 py-3">Visit</th>
                <th className="text-left text-xs font-medium text-white/50 px-5 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 text-white/30">No lab results found</td>
                </tr>
              ) : (
                filtered.map((lab, i) => (
                  <tr key={i} className={`
                    transition-colors
                    ${lab.status === 'Critical' ? 'bg-red-500/5 hover:bg-red-500/10' :
                      lab.status === 'Abnormal' ? 'bg-amber-500/5 hover:bg-amber-500/10' :
                      'hover:bg-white/5'}
                  `}>
                    <td className="px-5 py-3">
                      <span className="text-sm font-medium text-white">{lab.parameter}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className={`text-sm font-bold ${
                        lab.status === 'Critical' ? 'text-red-400' :
                        lab.status === 'Abnormal' ? 'text-amber-400' : 'text-emerald-400'
                      }`}>
                        {lab.value} <span className="text-xs font-normal text-white/40">{lab.unit}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm text-white/50">{lab.referenceRange}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                        lab.status === 'Critical' ? 'bg-red-500/20 text-red-400' :
                        lab.status === 'Abnormal' ? 'bg-amber-500/20 text-amber-400' :
                        'bg-emerald-500/20 text-emerald-400'
                      }`}>
                        <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        {lab.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-white/50 max-w-[180px] truncate">{lab.diagnosis}</td>
                    <td className="px-5 py-3 text-xs text-white/50">{lab.date}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
};

// ─── Appointments Tab ─────────────────────────────────────────────────────────

const AppointmentsTab: React.FC<{
  patientId: string;
  appointments: Appointment[];
  records: MedicalRecord[];
}> = ({ patientId, appointments, records }) => {
  const navigate = useNavigate();
  const [openId, setOpenId] = useState<string | null>(null);

  if (appointments.length === 0) {
    return (
      <GlassCard className="text-center py-12">
        <Calendar className="w-12 h-12 text-app-subtle opacity-50 mx-auto mb-3" />
        <p className="text-app-muted">No appointments found for this patient</p>
        <GlassButton variant="primary" size="sm" className="mt-4" onClick={() => navigate(`/appointments/new?patient=${patientId}`)}>
          <Plus className="w-4 h-4" /> Schedule appointment
        </GlassButton>
      </GlassCard>
    );
  }

  // Most recent first
  const sorted = [...appointments].sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));

  return (
    <div className="space-y-3">
      {sorted.map((apt, i) => {
        const isOpen = openId === apt.id;
        const linkedRecord = records.find(r => r.date === apt.date);
        const d = new Date(apt.date + 'T00:00:00');
        return (
          <GlassCard
            key={apt.id}
            hover={false}
            padding="none"
            className="reveal overflow-hidden"
            style={{ animationDelay: `${i * 45}ms` }}
          >
            {/* Summary row — click to expand */}
            <button
              onClick={() => setOpenId(isOpen ? null : apt.id)}
              className="w-full text-left flex items-center gap-3 sm:gap-4 p-4 hover:bg-[var(--surface-2)] transition-colors"
            >
              <div className={cn('w-1.5 self-stretch rounded-full flex-shrink-0', APPOINTMENT_STATUS[apt.status].stripe)} />
              <div className="flex flex-col items-center justify-center w-12 flex-shrink-0">
                <span className="text-[10px] font-semibold uppercase text-app-subtle">{d.toLocaleDateString('en-US', { month: 'short' })}</span>
                <span className="text-xl font-bold text-app leading-none">{d.getDate()}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-app">{apt.time}</span>
                  <GlassBadge variant={APPOINTMENT_STATUS[apt.status].badge} size="sm">{apt.status}</GlassBadge>
                  <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs',
                    apt.type === 'Video' ? 'bg-violet-500/15 text-violet-300' : apt.type === 'Phone' ? 'bg-cyan-500/15 text-cyan-300' : 'bg-indigo-500/15 text-indigo-300')}>
                    {apt.type === 'Video' ? <Video className="w-3 h-3" /> : apt.type === 'Phone' ? <Phone className="w-3 h-3" /> : <UserRound className="w-3 h-3" />}
                    {apt.type}
                  </span>
                </div>
                <p className="text-sm text-app-muted mt-0.5 truncate">{apt.doctorName} · {apt.specialty}</p>
              </div>
              <ChevronDown className={cn('w-5 h-5 text-app-subtle flex-shrink-0 transition-transform', isOpen && 'rotate-180')} />
            </button>

            {/* Expanded details */}
            {isOpen && (
              <div className="px-4 pb-4 pt-1 border-t border-[var(--border)] reveal">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">
                  <DetailRow icon={<Stethoscope className="w-4 h-4 text-white/40" />} label="Doctor" value={apt.doctorName} />
                  <DetailRow icon={<Activity className="w-4 h-4 text-white/40" />} label="Specialty" value={apt.specialty} />
                  <DetailRow icon={<Calendar className="w-4 h-4 text-white/40" />} label="Date" value={d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} />
                  <DetailRow icon={<Clock className="w-4 h-4 text-white/40" />} label="Reference" value={apt.id} />
                </div>

                {apt.notes && (
                  <div className="mt-3 p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
                    <p className="text-xs text-app-subtle mb-1 flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Notes</p>
                    <p className="text-sm text-app-muted italic">"{apt.notes}"</p>
                  </div>
                )}

                {/* Linked visit outcome (for completed appointments that produced a record) */}
                {linkedRecord && (
                  <div className="mt-3 p-3 rounded-xl bg-emerald-500/[0.07] border border-emerald-500/20">
                    <p className="text-xs text-emerald-300 mb-2 flex items-center gap-1"><CheckCircle className="w-3.5 h-3.5" /> Visit outcome</p>
                    <p className="text-sm font-medium text-app">{linkedRecord.diagnosis}</p>
                    {linkedRecord.medications.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {linkedRecord.medications.map((m, mi) => (
                          <span key={mi} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-[var(--surface-2)] text-app-muted">
                            <Pill className="w-3 h-3 text-emerald-400" />{m}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 mt-3">
                  <GlassButton variant="primary" size="sm" onClick={() => navigate(`/appointments/${apt.id}/edit`)}>
                    <Pencil className="w-3.5 h-3.5" /> Edit appointment
                  </GlassButton>
                  <GlassButton variant="ghost" size="sm" onClick={() => navigate(`/doctors/${apt.doctorId}`)}>
                    <UserRound className="w-3.5 h-3.5" /> View doctor
                  </GlassButton>
                </div>
              </div>
            )}
          </GlassCard>
        );
      })}
    </div>
  );
};
