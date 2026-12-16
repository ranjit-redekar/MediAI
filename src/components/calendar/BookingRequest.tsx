import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePatients } from '../../context/PatientsContext';
import { useAIActions } from '../../context/AIActionsContext';
import { supabase } from '../../lib/supabase';
import { GlassButton } from '../ui/GlassButton';
import { GlassInput } from '../ui/GlassInput';
import { GlassSelect } from '../ui/GlassSelect';

export function BookingRequest({ workspaceId, initialPatient = '', compact = false }: {
  workspaceId: string; initialPatient?: string; compact?: boolean;
}) {
  const { reload } = useAIActions();
  const navigate = useNavigate();
  const { patients } = usePatients();
  const [patientId, setPatientId] = useState(initialPatient);
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  return (
    <form className="space-y-3" onSubmit={async event => {
      event.preventDefault();
      if (!supabase || busy || !request.trim() || !patientId) return;
      setBusy(true);
      setError('');
      try {
        const result = await supabase.functions.invoke('draft-actions', {
          body: { workspaceId, bookingRequest: { patientId, request: request.trim() } },
        });
        if (result.error) {
          const response = result.error.context;
          const body = response instanceof Response ? await response.json().catch(() => null) : null;
          setError(body?.error ?? 'Could not create a booking draft.');
          return;
        }
        await reload();
        navigate('/approvals');
      } catch {
        setError('Could not confirm the request. Check Approvals before retrying.');
      } finally { setBusy(false); }
    }}>
      <div className={compact ? 'space-y-3' : 'flex flex-col sm:flex-row gap-3 sm:items-end'}>
        <GlassSelect label="Hospital patient" value={patientId} required disabled={busy}
          onChange={e => setPatientId(e.target.value)}
          options={[{ value: '', label: 'Choose a patient' }, ...patients.map(p => ({
            value: p.id, label: p.name + ' · ' + p.id.slice(0, 8),
          }))]} />
        <GlassInput label="Doctor, specialty or preferred time" placeholder="Cardiology next Tuesday morning"
          maxLength={500} required disabled={busy} value={request} onChange={e => setRequest(e.target.value)} />
        <GlassButton type="submit" variant="primary" disabled={busy || !patientId || !request.trim()}>
          {busy ? 'Finding a slot…' : 'Draft booking'}
        </GlassButton>
      </div>
      <p className="text-xs text-app-muted">AI matches your request to an available slot. Review it in Approvals before booking.</p>
      {!patients.length && <p>Add a patient profile before requesting a booking.</p>}
      {error && <p role="alert" className="text-sm text-app">{error}</p>}
    </form>
  );
}
