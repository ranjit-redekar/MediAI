import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Plus, Edit, Trash2, Eye, TrendingUp, Globe, UserRound } from 'lucide-react';
import { GlassCard } from '../../components/ui/GlassCard';
import { GlassButton } from '../../components/ui/GlassButton';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchInput } from '../../components/ui/SearchInput';
import { DeleteConfirmModal } from '../../components/ui/DeleteConfirmModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { useDoctors } from '../../context/DoctorsContext';
import type { Doctor } from '../../types';
import { FilterTabs } from '../../components/ui/FilterTabs';
import { useAppointments } from '../../context/AppointmentsContext';
import { orphanedBy } from '../../data/workflowDrafts';
import { todayKey } from '../../utils/date';

const STATUS_CONFIG = {
  Available: { dot: 'bg-emerald-500', text: 'text-emerald-400', bg: 'bg-emerald-500/20', border: 'border-emerald-500/30' },
  Busy:      { dot: 'bg-amber-500 animate-pulse', text: 'text-amber-400', bg: 'bg-amber-500/20', border: 'border-amber-500/30' },
  Offline:   { dot: 'bg-gray-500', text: 'text-gray-400', bg: 'bg-gray-500/20', border: 'border-gray-500/30' },
};

export const DoctorList: React.FC = () => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const { doctors, removeDoctor } = useDoctors();
  const { appointments } = useAppointments();

  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const doctorStatusTabs = useMemo(() => {
    const available = doctors.filter(d => d.status === 'Available').length;
    const busy = doctors.filter(d => d.status === 'Busy').length;
    const offline = doctors.filter(d => d.status === 'Offline').length;
    return [
      { label: 'All Doctors', value: 'All', count: doctors.length },
      { label: 'Available', value: 'Available', count: available },
      { label: 'Busy', value: 'Busy', count: busy },
      { label: 'Offline', value: 'Offline', count: offline }
    ];
  }, [doctors]);

  const filteredDoctors = doctors.filter(d => {
    const matchesSearch = d.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.specialty.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.department.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'All' || d.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const resetFilters = () => { setSearchTerm(''); setStatusFilter('All'); };

  // What removal does to their bookings, said before it happens.
  const orphans = selectedDoctor ? orphanedBy(selectedDoctor, appointments, doctors, todayKey()) : null;
  const removalNote = !orphans || orphans.count === 0
    ? 'They have no upcoming bookings.'
    : orphans.covered
      ? `Their ${orphans.count} upcoming booking${orphans.count === 1 ? '' : 's'} will be drafted in Approvals for reassignment to another ${selectedDoctor!.specialty} doctor.`
      : `Their ${orphans.count} upcoming booking${orphans.count === 1 ? '' : 's'} can't be reassigned: nobody else practises ${selectedDoctor!.specialty}. Rebook those patients yourself first.`;

  const handleDelete = () => {
    if (selectedDoctor) {
      removeDoctor(selectedDoctor.id);
      setIsDeleteModalOpen(false);
      setSelectedDoctor(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        department="doctors"
        title="Doctors"
        subtitle={`${doctors.length} physicians on staff`}
        actions={
          <GlassButton variant="primary" onClick={() => navigate('/doctors/new')}>
            <Plus className="w-4 h-4" />
            Add Doctor
          </GlassButton>
        }
      />

      {/* Filter bar */}
      <GlassCard padding="sm">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <SearchInput
            width="md"
            aria-label="Search doctors"
            placeholder="Name, specialty or department"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
          <FilterTabs tabs={doctorStatusTabs} value={statusFilter} onChange={setStatusFilter} label="Filter doctors by availability" />
        </div>
      </GlassCard>

      {/* Doctor Cards */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,290px),1fr))] gap-4">
        {filteredDoctors.map((doctor, i) => {
          const sc = STATUS_CONFIG[doctor.status];
          const doctorApts = appointments.filter(a => a.doctorId === doctor.id);
          const completedCount = doctorApts.filter(a => a.status === 'Completed').length;
          const availableDays = doctor.schedule.filter(s => s.isAvailable).length;

          return (
            <GlassCard
              key={doctor.id}
              hover={false}
              padding="none" style={{ animationDelay: `${Math.min(i, 5) * 30}ms` }}
              className="reveal group flex flex-col overflow-hidden cursor-pointer transition-colors hover:border-primary/50"
              onClick={() => navigate(`/doctors/${doctor.id}`)}
            >
              {/* Avatar + Rating */}
              <div className="flex items-start gap-3 p-5 bg-gradient-to-br from-teal-500/10 to-transparent">
                <div className="relative flex-shrink-0">
                  <img
                    src={doctor.avatar}
                    alt={doctor.name}
                    className="w-16 h-16 rounded-2xl ring-2 ring-[var(--surface-solid)] shadow-sm object-cover"
                  />
                </div>
                {/* Status sits in the text flow, not over the corner, so the name never truncates. */}
                <div className="min-w-0 break-words">
                  <h3 className="font-semibold text-app text-base leading-tight">{doctor.name}</h3>
                  <p className="text-app-muted text-sm mt-1">{doctor.specialty}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full ${sc.bg} border ${sc.border}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
                      <span className={`text-xs font-medium ${sc.text}`}>{doctor.status}</span>
                    </span>
                    <span className="text-white/40 text-xs">{doctor.qualification}</span>
                  </div>
                </div>
              </div>

              {/* Stats row */}
              <div className="grid grid-cols-3 gap-2 py-3 mx-5 mt-auto rounded-xl bg-[var(--surface-2)] mb-4">
                <div className="text-center">
                  <div className="text-base font-bold text-white">{doctor.patientsCount.toLocaleString()}</div>
                  <div className="text-xs text-white/40">Patients</div>
                </div>
                <div className="text-center border-x border-white/10">
                  <div className="text-base font-bold text-white">{doctor.experience}y</div>
                  <div className="text-xs text-white/40">Experience</div>
                </div>
                <div className="text-center">
                  <div className="text-base font-bold text-indigo-400">{doctorApts.length}</div>
                  <div className="text-xs text-white/40">Visits</div>
                </div>
              </div>

              {/* Schedule + completion */}
              <div className="flex flex-wrap gap-2 items-center justify-between text-xs text-app-muted mx-5 mb-3">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {availableDays} days/week
                </div>
                {completedCount > 0 && (
                  <div className="flex items-center gap-1.5 text-emerald-400">
                    <TrendingUp className="w-3.5 h-3.5" />
                    {completedCount} completed
                  </div>
                )}
              </div>

              {/* Languages */}
              {doctor.languages && (
                <div className="flex items-center gap-1.5 flex-wrap mx-5 mb-4">
                  <Globe className="w-3 h-3 text-white/30" />
                  {doctor.languages.slice(0, 2).map(l => (
                    <span key={l} className="px-2 py-0.5 rounded-full bg-white/5 text-white/50 text-xs">{l}</span>
                  ))}
                  {doctor.languages.length > 2 && (
                    <span className="text-xs text-white/30">+{doctor.languages.length - 2}</span>
                  )}
                </div>
              )}


              <div className="flex items-center gap-1 border-t border-line px-4 py-2" onClick={e => e.stopPropagation()}>
                <GlassButton variant="ghost" size="sm" className="mr-auto px-2 text-primary-light" onClick={() => navigate(`/doctors/${doctor.id}`)} aria-label={`View ${doctor.name}`}>
                  <Eye className="w-4 h-4" /> View profile
                </GlassButton>
                <button className="p-2.5 rounded-lg text-app-muted hover:bg-[var(--surface-2)] focus-ring"
                  onClick={() => navigate(`/doctors/${doctor.id}/edit`)} aria-label={`Edit ${doctor.name}`} title="Edit">
                  <Edit className="w-4 h-4" />
                </button>
                <button className="p-2.5 rounded-lg text-app-subtle hover:bg-red-500/10 hover:text-red-500 focus-ring"
                  onClick={() => { setSelectedDoctor(doctor); setIsDeleteModalOpen(true); }} aria-label={`Delete ${doctor.name}`} title="Delete">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </GlassCard>
          );
        })}
      </div>

      {filteredDoctors.length === 0 && (
        <GlassCard hover={false} padding="none">
          <EmptyState
            icon={UserRound}
            title="No doctors match your search"
            description="Try another name or specialty, or clear the filters to browse the full directory."
            action={{ label: "Clear filters", onClick: resetFilters }}
          />
        </GlassCard>
      )}

      {/* Delete Confirmation */}
      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => { setIsDeleteModalOpen(false); setSelectedDoctor(null); }}
        onConfirm={handleDelete}
        title="Delete Doctor"
        message={`Are you sure you want to delete this doctor? This action cannot be undone. ${removalNote}`}
        itemName={selectedDoctor?.name}
      />
    </div>
  );
};
