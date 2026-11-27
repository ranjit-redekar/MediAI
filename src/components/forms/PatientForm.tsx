import React, { useState, useEffect } from 'react';
import { GlassInput } from '../ui/GlassInput';
import { GlassSelect } from '../ui/GlassSelect';
import { GlassButton } from '../ui/GlassButton';
import type { Patient } from '../../types';
import { GENDER_OPTIONS } from '../../utils/avatar';

interface PatientFormProps {
  patient?: Patient;
  onSubmit: (patient: Partial<Patient>) => void;
  onCancel: () => void;
}

const bloodGroups = [
  { value: 'A+', label: 'A+' },
  { value: 'A-', label: 'A-' },
  { value: 'B+', label: 'B+' },
  { value: 'B-', label: 'B-' },
  { value: 'AB+', label: 'AB+' },
  { value: 'AB-', label: 'AB-' },
  { value: 'O+', label: 'O+' },
  { value: 'O-', label: 'O-' },
];


const statuses = [
  { value: 'Active', label: 'Active' },
  { value: 'Inactive', label: 'Inactive' },
  { value: 'Critical', label: 'Critical' },
];

/** Blank = not recorded; "none known" / "NKDA" = none; otherwise a comma-separated list. */
function parseAllergies(text: string): string[] | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (/^(none( known)?|nkda|no known( drug)? allergies)$/i.test(t)) return [];
  return t.split(',').map(a => a.trim()).filter(Boolean);
}

export const PatientForm: React.FC<PatientFormProps> = ({
  patient,
  onSubmit,
  onCancel
}) => {
  const [formData, setFormData] = useState<Partial<Patient>>({
    name: '',
    age: 0,
    gender: 'Male',
    bloodGroup: 'O+',
    phone: '',
    email: '',
    address: '',
    status: 'Active',
  });
  const [allergyText, setAllergyText] = useState('');

  useEffect(() => {
    if (patient) {
      setFormData(patient);
      setAllergyText(patient.allergies === undefined ? '' : patient.allergies.join(', ') || 'None known');
    }
  }, [patient]);

  // Blank means "not recorded". Once allergies are on file, blanking the box must not
  // quietly erase them; removing them is a deliberate "none known".
  const erasesAllergies = patient?.allergies !== undefined && !allergyText.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (erasesAllergies) return;
    onSubmit({ ...formData, allergies: parseAllergies(allergyText) });
  };

  const handleChange = (field: keyof Patient, value: string | number) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <GlassInput
          label="Full Name"
          value={formData.name}
          onChange={(e) => handleChange('name', e.target.value)}
          required
        />
        <GlassInput
          label="Age"
          type="number"
          value={formData.age}
          onChange={(e) => handleChange('age', parseInt(e.target.value))}
          required
        />
        <GlassSelect
          label="Gender"
          value={formData.gender}
          onChange={(e) => handleChange('gender', e.target.value)}
          options={GENDER_OPTIONS}
        />
        <GlassSelect
          label="Blood Group"
          value={formData.bloodGroup}
          onChange={(e) => handleChange('bloodGroup', e.target.value)}
          options={bloodGroups}
        />
        <GlassInput
          label="Phone"
          type="tel"
          value={formData.phone}
          onChange={(e) => handleChange('phone', e.target.value)}
          required
        />
        <GlassInput
          label="Email"
          type="email"
          value={formData.email}
          onChange={(e) => handleChange('email', e.target.value)}
          required
        />
        <GlassSelect
          label="Status"
          value={formData.status}
          onChange={(e) => handleChange('status', e.target.value)}
          options={statuses}
        />
      </div>
      {/* No AI risk score field: scores come from MediAI's scoring rules, never typed in. */}
      <GlassInput
        label="Drug allergies"
        placeholder="e.g. Penicillin, Sulfa — or “none known”"
        value={allergyText}
        onChange={(e) => setAllergyText(e.target.value)}
        error={erasesAllergies ? 'Allergies are on file. Type “none known” to record that there are none.' : undefined}
      />
      <GlassInput
        label="Address"
        value={formData.address}
        onChange={(e) => handleChange('address', e.target.value)}
      />

      <div className="flex justify-end gap-3 pt-4">
        <GlassButton type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </GlassButton>
        <GlassButton type="submit" variant="primary">
          {patient ? 'Update Patient' : 'Add Patient'}
        </GlassButton>
      </div>
    </form>
  );
};
