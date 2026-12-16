import { createContext, useContext } from 'react';
import type { AIAction, AIActionStatus } from '../types/aiActions';
import type { Patient } from '../types';

export interface AIActionsContextValue {
  /** Every drafted action in the hospital, regardless of role. */
  allActions: AIAction[];
  reload: () => Promise<void>;
  statusOf: (id: string) => AIActionStatus;
  /** Pending actions this role is responsible for. */
  pending: AIAction[];
  approved: AIAction[];
  /** Pending actions safe to approve in bulk (no clinician sign-off needed). */
  batchApprovable: AIAction[];
  /** Manual minutes avoided by everything this role has approved. */
  minutesSaved: number;
  /** False when the signed-in role may not action this kind of work. */
  canAction: (action: AIAction) => boolean;
  approve: (id: string) => Promise<boolean>;
  approveMany: (ids: string[]) => Promise<string[]>;
  /** Approves every pending draft that needs no clinician, with one toast to undo them all. */
  approveAllSafe: () => void;
  dismiss: (id: string) => Promise<boolean>;
  reset: (id: string) => void;
  resetMany: (ids: string[]) => void;
  /** Demo only; does nothing against a real backend. */
  resetAll: () => void;
  /** Replaces what the draft will do — its text, and the slot or order it carries. */
  amend: (id: string, changes: Partial<Pick<AIAction, 'detail' | 'booking' | 'labOrder'>>) => void;
  /**
   * Production only: asks the drafting function for this patient's follow-up
   * work and reloads the queue. Resolves to an error message, or null.
   */
  draftFor: (patient: Patient, signal?: string) => Promise<string | null>;
}

export const AIActionsContext = createContext<AIActionsContextValue | undefined>(undefined);

export const useAIActions = () => {
  const ctx = useContext(AIActionsContext);
  if (!ctx) throw new Error('useAIActions must be used within an AIActionsProvider');
  return ctx;
};
