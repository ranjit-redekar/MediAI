import { createContext, useContext } from 'react';
import type { Invite, Workspace } from '../data/workspace';
import type { Member } from '../lib/member';
import type { AccessRole, RoleId } from '../types/access';

/** What gets persisted so a reload doesn't ask you to sign in again. */
export interface StoredSession {
  roleId: RoleId;
  /** The username actually submitted — the picker is only a shortcut. */
  username: string;
  /** ISO timestamp, so the account menu can show when this session started. */
  signedInAt: string;
}

export interface SignUpInput {
  workspaceName: string;
  slug: string;
  facilityType: string;
  fullName: string;
  email: string;
  password: string;
}

export type WorkspaceFields = Partial<Pick<Workspace, 'name' | 'facilityType' | 'planId'>>;

export interface SessionContextValue {
  /** True when no backend is configured — mock data and the role picker. */
  isDemo: boolean;
  /** True while a production session is being restored; guards wait on it. */
  isLoading: boolean;
  role: AccessRole;
  roles: AccessRole[];
  /** The stored sign-in, or null when nobody is signed in on this browser. */
  session: StoredSession | null;
  /** False until someone signs in — a first visit lands on the login screen. */
  isAuthenticated: boolean;
  /** Signs in and persists the session. Username defaults to the role's own. */
  signInAs: (id: RoleId, username?: string) => void;
  signOut: () => void;
  /** The hospital this browser is signed in to — the demo one until someone registers. */
  workspace: Workspace;
  /** Database id of the workspace in production; null in the demo. */
  workspaceId: string | null;
  accountId?: string;
  patient: Member['patient'];
  /** Production sign-in. Demo sign-in stays on `signInAs`. */
  signIn: (email: string, password: string) => Promise<{ error: string } | { role: AccessRole }>;
  /**
   * An invited person creates their account and joins the hospital that
   * invited them. Resolves to an error, a note to confirm their email, or {}.
   */
  joinHospital: (fullName: string, email: string, password: string) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  /** Creates the hospital, its admin and the first invites. */
  signUp: (input: SignUpInput) => Promise<{ error?: string; needsConfirmation?: boolean }>;
  /** Each resolves to an error message, or null on success. */
  updateWorkspace: (fields: WorkspaceFields) => Promise<string | null>;
  addInvite: (invite: Invite) => Promise<string | null>;
  revokeInvite: (email: string) => Promise<string | null>;
  /** True when the signed-in role may open this path. */
  can: (pathname: string) => boolean;
  /** True when this role may see a given sidebar entry. */
  canSeeNav: (navId: string) => boolean;
}

export const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export const useSession = () => {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within a SessionProvider');
  return ctx;
};
