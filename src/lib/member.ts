import { supabase } from './supabase';
import type { Workspace } from '../data/workspace';
import type { RoleId } from '../types/access';

/** A signed-in production user and the hospital they belong to. */
export interface Member {
  userId: string;
  email: string;
  roleId: RoleId;
  fullName: string;
  workspaceId: string;
  patient: { id: string; full_name: string } | null;
  workspace: Workspace;
  signedInAt: string;
}

interface WorkspaceRow {
  id: string; name: string; slug: string; facility_type: string;
  plan_id: string; trial_ends_at: string | null;
}

export async function loadMember(userId: string, email: string, claimInvites = true): Promise<Member | null> {
  const client = supabase!;
  // ponytail: first membership only — add a workspace switcher when one person works for two hospitals.
  const { data, error } = await client
    .from('workspace_members')
    .select('role, full_name, workspace:workspaces(id, name, slug, facility_type, plan_id, trial_ends_at)')
    .eq('user_id', userId)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const ws = data?.workspace as unknown as WorkspaceRow | null;
  if (!data || !ws) {
    // No hospital yet: an invited person joins by claiming their invite (the
    // database checks the email is confirmed). Once, so a stranger can't loop.
    if (!claimInvites) return null;
    const { data: joined, error: claimError } = await client.rpc('accept_invites');
    if (claimError) throw claimError;
    return joined ? loadMember(userId, email, false) : null;
  }

  const roleId = data.role as RoleId;
  let patient: Member['patient'] = null;
  if (roleId === 'patient') {
    const link = await client.from('patient_accounts')
      .select('patient:patients!inner(id, full_name)')
      .eq('workspace_id', ws.id)
      .eq('user_id', userId)
      .maybeSingle<{ patient: NonNullable<Member['patient']> }>();
    if (link.error) throw link.error;
    patient = link.data?.patient ?? null;
  }
  // Row-level security returns no invites to non-admins, which is the right answer.
  const invites = await client.from('invites').select('email, role').eq('workspace_id', ws.id);
  if (invites.error) throw invites.error;

  const fullName = (data.full_name as string) || email;
  return {
    userId,
    email,
    roleId,
    fullName,
    workspaceId: ws.id,
    patient,
    signedInAt: new Date().toISOString(),
    workspace: {
      name: ws.name,
      slug: ws.slug,
      facilityType: ws.facility_type,
      planId: ws.plan_id,
      trialEndsAt: ws.trial_ends_at,
      adminName: roleId === 'admin' ? fullName : '',
      adminEmail: roleId === 'admin' ? email : '',
      invites: (invites.data ?? []).map(i => ({ email: i.email as string, roleId: i.role as RoleId })),
    },
  };
}
