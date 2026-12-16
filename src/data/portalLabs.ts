import type { LabTest } from '../types';

// Only order metadata is visible until a completed result has explicit sign-off.
export function portalLab(test: LabTest) {
  const { id, testName, doctorName, orderedDate, status } = test;
  const released = status === 'Completed' && test.awaitingReview === false
    && !!test.reviewedBy?.trim() && !!test.results?.length;
  const results = released ? test.results : undefined;
  const critical = results?.some(r => r.status === 'Critical');
  return {
    id, testName, doctorName, orderedDate, released, results,
    status: status === 'Completed' && !released ? 'Awaiting review' : status,
    patientNote: released ? test.patientNote : undefined,
    criticalMessage: critical
      ? (test.criticalCalledAt ? 'The lab notified your clinician about a critical result.' : 'A result is flagged as critical.')
      : undefined,
  };
}
