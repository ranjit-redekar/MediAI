import { useState, useEffect, type ReactNode } from 'react';
import { useSession } from './SessionContext';
import { useToast } from './ToastContext';
import { ClinicalStore } from '../lib/clinicalStore';
import { StoreContext } from './clinical';
import { PatientsProvider } from './PatientsProvider';
import { DoctorsProvider } from './DoctorsProvider';
import { AppointmentsProvider } from './AppointmentsProvider';
import { PharmacyProvider } from './PharmacyProvider';
import { LabProvider } from './LabProvider';
import { BillingProvider } from './BillingProvider';
import { JourneyProvider } from './JourneyProvider';
import { AIActionsProvider } from './AIActionsProvider';

// Both clients mount the same dependencies before the approval queue reads them.
export function ClinicalProviders({ children }: { children: ReactNode }) {
  const { isDemo, workspaceId, session } = useSession();
  return <WorkspaceProviders key={isDemo ? 'demo' : workspaceId + '/' + session?.signedInAt} hospital={workspaceId ?? ''}>
    {children}
  </WorkspaceProviders>;
}

function WorkspaceProviders({ children, hospital }: { children: ReactNode; hospital: string }) {
  const { toast } = useToast();
  const [store] = useState(() => new ClinicalStore(hospital, message =>
    toast('Clinical records', { description: message, variant: 'warning' })));
  useEffect(() => { void store.refresh(); }, [store]);
  return (
    <StoreContext.Provider value={store}>
      <PatientsProvider>
        <DoctorsProvider>
          <AppointmentsProvider>
            <PharmacyProvider>
              <LabProvider>
                <BillingProvider>
                  <JourneyProvider>
                    <AIActionsProvider>
                      {children}
                    </AIActionsProvider>
                  </JourneyProvider>
                </BillingProvider>
              </LabProvider>
            </PharmacyProvider>
          </AppointmentsProvider>
        </DoctorsProvider>
      </PatientsProvider>
    </StoreContext.Provider>
  );
}
