import { publicAppUrl } from '../lib/publicApp';
import React, { useState } from 'react';
import { Mail, Send, X, Users, UserMinus } from 'lucide-react';
import { GlassCard } from '../components/ui/GlassCard';
import { GlassInput } from '../components/ui/GlassInput';
import { GlassSelect } from '../components/ui/GlassSelect';
import { GlassButton } from '../components/ui/GlassButton';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState } from '../components/ui/EmptyState';
import { useSession } from '../context/SessionContext';
import { useToast } from '../context/ToastContext';
import { useTeamMembers } from '../hooks/useTeamMembers';
import { supabase } from '../lib/supabase';
import { getRole } from '../data/accessRoles';
import { INVITABLE_ROLES, getPlan } from '../data/workspace';
import type { Invite } from '../data/workspace';

const JOIN_URL = `${publicAppUrl()}join`;

/**
 * Who can sign in to this hospital, and who has been invited. Inviting is how
 * someone joins: they create an account at /join with the invited email, and
 * the invite sets their role.
 */
export const Team: React.FC = () => {
  const { workspace, addInvite, revokeInvite } = useSession();
  const { members, remove } = useTeamMembers();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [roleId, setRoleId] = useState<Invite['roleId']>('doctor');

  const plan = getPlan(workspace.planId);
  const seatsUsed = (members?.length ?? 0) + workspace.invites.length;

  const invite = async (e: React.FormEvent) => {
    e.preventDefault();
    const address = email.trim().toLowerCase();
    const error = await addInvite({ email: address, roleId });
    if (error) { toast('Invite not saved', { description: error, variant: 'warning' }); return; }
    setEmail('');
    // ponytail: no invite email is sent yet; the admin passes the link on. Send it from the server when mail is set up.
    toast('Invite saved', {
      description: `No email is sent. Ask ${address} to create an account at ${JOIN_URL} using this address.`,
      variant: 'success',
      action: { label: 'Copy link', onClick: () => { navigator.clipboard?.writeText(JOIN_URL).catch(() => undefined); } },
    });
  };

  const removeAccess = async (id: string, name: string) => {
    if (!window.confirm(`Remove ${name}'s access to ${workspace.name}? They are signed out of its data at once.`)) return;
    const error = await remove(id);
    toast(error ? 'Access not removed' : 'Access removed', { description: error ?? `${name} can no longer open ${workspace.name}.`, variant: error ? 'error' : 'success' });
  };

  const revoke = async (address: string) => {
    const error = await revokeInvite(address);
    if (error) toast('Couldn’t revoke invite', { description: error, variant: 'error' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        department="team"
        title="Team"
        subtitle={`Everyone who can sign in to ${workspace.name} · ${seatsUsed}${plan.seats ? ` of ${plan.seats}` : ''} seats used`}
      />

      <GlassCard>
        <h2 className="text-lg font-semibold text-app mb-1">Invite someone</h2>
        <p className="text-sm text-app-subtle mb-5">They create an account at the join page with this email; the invite sets their role.</p>
        <form onSubmit={invite} className="flex flex-col sm:flex-row sm:items-end gap-3">
          <GlassInput
            label="Email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder={`colleague@${workspace.slug}.com`}
            icon={<Mail className="w-4 h-4" />}
            required
          />
          <div className="sm:w-48 flex-shrink-0">
            <GlassSelect label="Role" options={INVITABLE_ROLES} value={roleId} onChange={e => setRoleId(e.target.value as Invite['roleId'])} />
          </div>
          <GlassButton type="submit" variant="primary" className="h-11 flex-shrink-0">
            <Send className="w-4 h-4" /> Invite
          </GlassButton>
        </form>

        {workspace.invites.length > 0 && (
          <ul className="mt-5 divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {workspace.invites.map(inv => (
              <li key={inv.email} className="flex items-center gap-3 py-3">
                <Mail className="w-4 h-4 text-app-subtle flex-shrink-0" />
                <span className="text-sm text-app truncate flex-1">{inv.email}</span>
                <span className="text-xs text-app-muted">{getRole(inv.roleId).name}</span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400">Not joined yet</span>
                <button
                  type="button"
                  onClick={() => revoke(inv.email)}
                  aria-label={`Revoke invite for ${inv.email}`}
                  className="p-1 rounded-md text-app-subtle hover:text-app focus-ring"
                >
                  <X className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>

      <GlassCard padding="none" hover={false}>
        <h2 className="text-lg font-semibold text-app px-6 pt-5">Members</h2>
        {members === null ? (
          <p className="px-6 py-5 text-sm text-app-subtle">Loading…</p>
        ) : members.length === 0 ? (
          <EmptyState compact icon={Users} title="No members yet" description="Invite someone above." />
        ) : (
          <ul className="divide-y divide-[var(--border)] mt-3">
            {members.map(m => (
              <li key={m.id} className="flex items-center gap-3 px-6 py-3">
                <img src={m.avatar} alt="" className="w-9 h-9 rounded-full border border-[var(--border)]" />
                <span className="text-sm font-medium text-app flex-1 truncate">{m.name}</span>
                <span className="text-xs text-app-muted">{getRole(m.roleId).name}</span>
                {/* Live service only: the demo's accounts are the fixed sign-ins on the login page. */}
                {supabase && m.roleId !== 'admin' && (
                  <GlassButton size="sm" variant="ghost" onClick={() => removeAccess(m.id, m.name)} aria-label={`Remove ${m.name}'s access`}>
                    <UserMinus className="w-4 h-4" /> Remove
                  </GlassButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
    </div>
  );
};
