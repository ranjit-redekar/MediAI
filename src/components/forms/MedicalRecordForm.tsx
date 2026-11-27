import React, { useState } from 'react';
import { GlassButton } from '../ui/GlassButton';
import type { MedicalRecord } from '../../types';
import { useDoctors } from '../../context/DoctorsContext';
import { allergyConflict } from '../../../supabase/functions/_shared/drugSafety.ts';

interface MedicalRecordFormProps {
  onSubmit: (record: Partial<MedicalRecord>) => void;
  onCancel: () => void;
  /** The patient's recorded allergies, checked against every medication typed in. */
  allergies?: string[];
}

export const MedicalRecordForm: React.FC<MedicalRecordFormProps> = ({ onSubmit, onCancel, allergies }) => {
  const { doctors } = useDoctors();
  const [formData, setFormData] = useState<Partial<MedicalRecord>>({
    diagnosis: '', symptoms: [], medications: [], doctorId: '', notes: '', visitType: 'Routine',
  });
  const [symptomInput, setSymptomInput] = useState('');
  const [medicationInput, setMedicationInput] = useState('');
  // A record may document the drug that caused a reaction, so a clash warns and needs a second Add.
  const [clash, setClash] = useState<{ text: string; allergy: string } | null>(null);

  const handleSubmit = (e: React.FormEvent) => { e.preventDefault(); onSubmit(formData); };

  const addSymptom = () => {
    if (symptomInput.trim()) {
      setFormData(prev => ({ ...prev, symptoms: [...(prev.symptoms || []), symptomInput.trim()] }));
      setSymptomInput('');
    }
  };
  const addMedication = () => {
    const text = medicationInput.trim();
    if (!text) return;
    const allergy = allergyConflict(text, allergies);
    if (allergy && clash?.text !== text) { setClash({ text, allergy }); return; }
    setClash(null);
    setFormData(prev => ({ ...prev, medications: [...(prev.medications || []), text] }));
    setMedicationInput('');
  };

  const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 outline-none focus:bg-white/10 focus:border-white/30 text-white placeholder:text-white/40 transition-all";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="block text-xs font-medium text-white/60 mb-1.5">Diagnosis *</label>
          <input value={formData.diagnosis} onChange={e => setFormData(p => ({ ...p, diagnosis: e.target.value }))} className={inputCls} placeholder="Enter diagnosis" required />
        </div>
        <div>
          <label className="block text-xs font-medium text-white/60 mb-1.5">Visit Type</label>
          <select value={formData.visitType} onChange={e => setFormData(p => ({ ...p, visitType: e.target.value as MedicalRecord['visitType'] }))}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:bg-white/10 focus:border-white/30">
            {['Emergency', 'Routine', 'Follow-up', 'Specialist', 'Surgery', 'Preventive'].map(v => (
              <option key={v} value={v} className="bg-slate-900">{v}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="record-doctor" className="block text-xs font-medium text-white/60 mb-1.5">Doctor *</label>
          <select id="record-doctor" value={formData.doctorId} onChange={e => setFormData(p => ({ ...p, doctorId: e.target.value }))} className={inputCls} required>
            <option value="">Choose the doctor…</option>
            {doctors.map(d => <option key={d.id} value={d.id}>{d.name} · {d.specialty}</option>)}
          </select>
        </div>
      </div>

      {/* Symptoms */}
      <div>
        <label className="block text-xs font-medium text-white/60 mb-1.5">Symptoms</label>
        <div className="flex gap-2 mb-2">
          <input value={symptomInput} onChange={e => setSymptomInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addSymptom())}
            className={`flex-1 ${inputCls}`} placeholder="Type and press Enter" />
          <button type="button" onClick={addSymptom} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm transition-colors">Add</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {formData.symptoms?.map((s, i) => (
            <span key={i} className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs bg-white/10 text-white">
              {s} <button type="button" onClick={() => setFormData(p => ({ ...p, symptoms: p.symptoms?.filter((_, j) => j !== i) }))} className="text-white/40 hover:text-white ml-1">×</button>
            </span>
          ))}
        </div>
      </div>

      {/* Medications */}
      <div>
        <label className="block text-xs font-medium text-white/60 mb-1.5">Medications</label>
        <div className="flex gap-2 mb-2">
          <input value={medicationInput} onChange={e => { setMedicationInput(e.target.value); setClash(null); }} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addMedication())}
            className={`flex-1 ${inputCls}`} placeholder="Type and press Enter" />
          <button type="button" onClick={addMedication} className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm transition-colors">Add</button>
        </div>
        {clash && (
          <p role="alert" className="mb-2 px-3 py-2 rounded-lg border border-red-500/30 bg-red-500/10 text-xs font-semibold text-app">
            The patient has a recorded {clash.allergy} allergy. Press Add again only to record it anyway (for example, to document a reaction).
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {formData.medications?.map((m, i) => (
            <span key={i} className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs bg-emerald-500/20 text-emerald-300">
              {m} <button type="button" onClick={() => setFormData(p => ({ ...p, medications: p.medications?.filter((_, j) => j !== i) }))} className="text-emerald-400/50 hover:text-emerald-300 ml-1">×</button>
            </span>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-white/60 mb-1.5">Follow-up Date</label>
        <input type="date" value={formData.followUpDate || ''} onChange={e => setFormData(p => ({ ...p, followUpDate: e.target.value }))}
          className={inputCls} />
      </div>

      <div>
        <label className="block text-xs font-medium text-white/60 mb-1.5">Clinical Notes</label>
        <textarea value={formData.notes} onChange={e => setFormData(p => ({ ...p, notes: e.target.value }))}
          className={`${inputCls} resize-none`} rows={3} placeholder="Additional clinical notes..." />
      </div>

      <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
        <GlassButton type="button" variant="ghost" onClick={onCancel}>Cancel</GlassButton>
        <GlassButton type="submit" variant="primary">Add Record</GlassButton>
      </div>
    </form>
  );
};
