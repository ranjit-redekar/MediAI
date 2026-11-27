import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../context/SessionContext';
import { STAFF_ROLES, getRole } from '../data/accessRoles';
import { supabase } from '../lib/supabase';
import { avatarFor } from '../utils/avatar';
import type { RoleId } from '../types/access';

export interface TeamMember {
  id: string;
  name: string;
  roleId: RoleId;
  avatar: string;
}

/** The demo hospital's accounts are the sign-ins on the login page, one per role. */
const DEMO_MEMBERS: TeamMember[] = STAFF_ROLES.map(r => ({
  id: r.id, name: r.demoUser.name, roleId: r.id, avatar: r.demoUser.avatar,
}));

/** Everyone who can sign in to this hospital (null while loading), and removing someone's access. */
export function useTeamMembers(): { members: TeamMember[] | null; remove: (id: string) => Promise<string | null> } {
  const { workspaceId } = useSession();
  const [members, setMembers] = useState<TeamMember[] | null>(() => (supabase ? null : DEMO_MEMBERS));

  useEffect(() => {
    if (!supabase || !workspaceId) return;
    let cancelled = false;
    supabase.from('workspace_members').select('user_id, role, full_name')
      .eq('workspace_id', workspaceId).order('created_at')
      .then(({ data }) => {
        if (cancelled) return;
        setMembers((data ?? []).map(r => {
          const name = r.full_name || getRole(r.role).name;
          return { id: r.user_id, name, roleId: r.role, avatar: avatarFor(name) };
        }));
      });
    return () => { cancelled = true; };
  }, [workspaceId]);

  /** Production only: the database checks the caller is an admin and not removing themselves. */
  const remove = useCallback(async (id: string) => {
    if (!supabase || !workspaceId) return 'Removing access needs the live service.';
    const { error } = await supabase.rpc('remove_member', { ws: workspaceId, member_id: id });
    if (error) return error.message;
    setMembers(prev => prev?.filter(m => m.id !== id) ?? prev);
    return null;
  }, [workspaceId]);

  return { members, remove };
}
