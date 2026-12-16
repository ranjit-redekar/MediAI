import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Edit, Archive, Brain, Eye, Users } from 'lucide-react';
import { PatientPreview } from '../../components/patients/PatientPreview';
import { GlassCard } from '../../components/ui/GlassCard';
import { GlassButton } from '../../components/ui/GlassButton';
import { GlassBadge } from '../../components/ui/GlassBadge';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchInput } from '../../components/ui/SearchInput';
import { FilterTabs } from '../../components/ui/FilterTabs';
import { EmptyState } from '../../components/ui/EmptyState';
import { useSort } from '../../hooks/useSort';
import { SortableHeader, TableHeader } from '../../components/ui/DataTable';
import { usePatients } from '../../context/PatientsContext';
import { useToast } from '../../context/ToastContext';
import type { Patient } from '../../types';
import { RISK_BAR, RISK_TEXT, riskLevel } from '../../utils/status';
import { cn } from '../../utils/cn';
import { ageLabel } from '../../utils/date';

const RiskMeter: React.FC<{ score?: number }> = ({ score }) => {
  if (score === undefined) return <span className="text-app-subtle text-sm">—</span>;
  const level = riskLevel(score);
  const bar = RISK_BAR[level];
  const text = RISK_TEXT[level];
  const label = level === 'Moderate' ? 'Med' : level;
  return (
    <div className="flex flex-col gap-1 min-w-[80px]">
      <span className={cn('text-xs font-semibold', text)}>{label} · {score}</span>
      <div
        className="h-1.5 w-full bg-[var(--surface-3)] rounded-full overflow-hidden"
        role="progressbar"
        aria-valuenow={score}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`AI risk score ${score} out of 100`}
      >
        <div className={cn('h-full rounded-full transition-all duration-700', bar)} style={{ width: `${score}%` }} />
      </div>
    </div>
  );
};

export const PatientList: React.FC = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const { patients, updatePatient } = usePatients();
  const [previewId, setPreviewId] = useState<string>();
  const preview = patients.find(patient => patient.id === previewId);
  const { toast } = useToast();
  // Riskiest first: the patient who needs attention should never be seventh of eight.
  const { sortKey, direction, onSort, sortRows } = useSort<Patient>('aiRiskScore', 'desc');


  const statusTabs = useMemo(() => [
    { label: 'All Patients', value: 'all', count: patients.length },
    { label: 'Active', value: 'Active', count: patients.filter(p => p.status === 'Active').length },
    { label: 'Critical', value: 'Critical', count: patients.filter(p => p.status === 'Critical').length },
    { label: 'Inactive', value: 'Inactive', count: patients.filter(p => p.status === 'Inactive').length },
  ], [patients]);

  const criticalCount = statusTabs.find(tab => tab.value === 'Critical')?.count ?? 0;
  const query = searchTerm.trim().toLowerCase();
  const filteredPatients = useMemo(() => {
    const rows = patients.filter(patient => {
      const matchesSearch =
        !query ||
        patient.name.toLowerCase().includes(query) ||
        patient.id.toLowerCase().includes(query);
      const matchesStatus = statusFilter === 'all' || patient.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
    return sortRows(rows, {
      name: p => p.name,
      id: p => p.id,
      status: p => p.status,
      aiRiskScore: p => p.aiRiskScore ?? -1,
      lastVisit: p => p.lastVisit,
    });
  }, [patients, query, statusFilter, sortRows]);

  const isFiltered = query !== '' || statusFilter !== 'all';
  const resetFilters = () => { setSearchTerm(''); setStatusFilter('all'); };

  // Hospitals keep records; "delete" becomes archive (status Inactive), undoable.
  const archive = (patient: Patient, e: React.MouseEvent) => {
    e.stopPropagation();
    updatePatient(patient.id, { status: 'Inactive' });
    toast('Patient archived', {
      description: `${patient.name} moved to Inactive. Their records are kept.`,
      action: { label: 'Undo', onClick: () => updatePatient(patient.id, { status: patient.status }) },
    });
  };

  const openEdit = (patient: Patient, e: React.MouseEvent) => {
    e.stopPropagation();
    navigate(`/patients/${patient.id}/edit`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        department="patients"
        title="Patients"
        subtitle={`${patients.length} records · ${criticalCount} critical · Select a name for a quick preview`}
        actions={
          <>
            <GlassButton variant="ghost" onClick={() => navigate('/approvals')}>
              <Brain className="w-4 h-4" /> AI triage
            </GlassButton>
            <GlassButton variant="primary" onClick={() => navigate('/patients/new')}>
              <Plus className="w-4 h-4" /> Add Patient
            </GlassButton>
          </>
        }
      />

      <GlassCard padding="none" hover={false} className="overflow-hidden">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-line">
          <SearchInput
            width="md"
            placeholder="Search patients by name or ID…"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            aria-label="Search patients"
          />
          <FilterTabs
            tabs={statusTabs}
            value={statusFilter}
            onChange={setStatusFilter}
            label="Filter patients by status"
          />
        </div>

        {filteredPatients.length === 0 ? (
          <EmptyState
            icon={Users}
            title={isFiltered ? 'No patients match your filters' : 'No patients yet'}
            description={
              isFiltered
                ? 'Try a different name or ID, or clear the status filter to see the full roster.'
                : 'Add your first patient to start tracking visits, vitals, and AI risk scores.'
            }
            action={
              isFiltered
                ? { label: 'Clear filters', onClick: resetFilters }
                : { label: 'Add Patient', onClick: () => navigate('/patients/new'), icon: Plus }
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <caption className="sr-only">Patient roster, sortable by name, ID, status, AI risk, and last visit</caption>
                <thead className="bg-[var(--surface-2)] border-b border-[var(--border)]">
                  <tr>
                    <SortableHeader label="Patient" columnKey="name" activeKey={sortKey} direction={direction} onSort={onSort} />
                    <SortableHeader label="ID" columnKey="id" activeKey={sortKey} direction={direction} onSort={onSort} className="hidden md:table-cell" />
                    <TableHeader className="hidden md:table-cell">Contact</TableHeader>
                    <SortableHeader label="Status" columnKey="status" activeKey={sortKey} direction={direction} onSort={onSort} className="hidden md:table-cell" />
                    <SortableHeader label="AI Risk" columnKey="aiRiskScore" activeKey={sortKey} direction={direction} onSort={onSort} />
                    <SortableHeader label="Last Visit" columnKey="lastVisit" activeKey={sortKey} direction={direction} onSort={onSort} className="hidden md:table-cell" />
                    <TableHeader align="right" className="hidden md:table-cell">Actions</TableHeader>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredPatients.map(patient => (
                    <tr
                      key={patient.id}
                      onClick={() => setPreviewId(patient.id)}
                      className="hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
                    >
                      <td className="px-4 md:px-6 py-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={patient.avatar}
                            alt=""
                            className="w-10 h-10 rounded-full border-2 border-[var(--border)] flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <button type="button" className="font-semibold text-sm text-app hover:text-primary-light text-left focus-ring rounded" aria-label={`Preview ${patient.name}`} aria-haspopup="dialog"
                              onClick={e => { e.stopPropagation(); setPreviewId(patient.id); }}>
                              {patient.name}
                            </button>
                            <p className="text-xs text-app-muted mt-0.5">{ageLabel(patient.age)} · {patient.gender}</p>
                            <p className="md:hidden text-xs text-app-muted">{patient.id} · {patient.status}</p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden md:table-cell px-6 py-4 text-app-muted font-mono text-sm">{patient.id}</td>
                      <td className="hidden md:table-cell px-6 py-4">
                        <div className="text-sm text-app-muted">{patient.phone}</div>
                        <div className="text-sm text-app-subtle truncate max-w-[180px]">{patient.email}</div>
                      </td>
                      <td className="hidden md:table-cell px-6 py-4">
                        <GlassBadge
                          size="sm"
                          variant={
                            patient.status === 'Active' ? 'success'
                            : patient.status === 'Critical' ? 'danger'
                            : 'default'
                          }
                        >
                          {patient.status}
                        </GlassBadge>
                      </td>
                      <td className="px-4 md:px-6 py-4"><RiskMeter score={patient.aiRiskScore} /></td>
                      <td className="hidden md:table-cell px-6 py-4 text-app-muted text-sm">{patient.lastVisit}</td>
                      {/* On phones the row itself opens the patient; action icons would crowd out risk. */}
                      <td className="hidden md:table-cell px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            className="p-2 rounded-lg text-app-subtle hover:text-app hover:bg-[var(--surface-3)] transition-colors focus-ring"
                            onClick={e => { e.stopPropagation(); navigate(`/patients/${patient.id}`); }}
                            title="Open full profile" aria-label={`View ${patient.name}`}
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            className="p-2 rounded-lg text-app-subtle hover:text-app hover:bg-[var(--surface-3)] transition-colors focus-ring"
                            onClick={e => openEdit(patient, e)}
                            aria-label={`Edit ${patient.name}`}
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          {patient.status !== 'Inactive' && (
                            <button
                              className="p-2 rounded-lg text-app-subtle hover:text-app hover:bg-[var(--surface-3)] transition-colors focus-ring"
                              onClick={e => archive(patient, e)}
                              aria-label={`Archive ${patient.name}`}
                              title="Archive"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-6 py-3 border-t border-[var(--border)] text-xs text-app-subtle">
              Showing {filteredPatients.length} of {patients.length} patients
            </div>
          </>
        )}
      </GlassCard>
      {preview && <PatientPreview patient={preview} close={() => setPreviewId(undefined)} />}
    </div>
  );
};
