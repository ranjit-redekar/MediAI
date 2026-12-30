import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, ws: false, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const { choice, searchSlots, demoSchedule, refineSearch, alternativeSearch, needsMeridiem } =
    await server.ssrLoadModule('/src/lib/portalBooking.ts');
  const doctor = {
    id: 'D1',
    name: 'Dr. Smith',
    specialty: 'Cardiology',
    schedule: [{ day: 'Tuesday', startTime: '15:00', endTime: '17:00', isAvailable: true }],
  };
  const visits = [
    { doctorId: 'D1', patientId: 'other', date: '2026-12-22', time: '15:00', status: 'Scheduled' },
    { doctorId: 'D2', patientId: 'P1', date: '2026-12-22', time: '15:30', status: 'Scheduled' },
  ];
  const schedule = demoSchedule([doctor], visits, 'P1', [], new Date(2026, 11, 21, 10));
  const search = (q) => searchSlots(schedule, q).map((s) => s.time);
  assert.deepEqual(search('I want to book an appointment with a cardiologist tomorrow'), ['16:00', '16:30']);
  assert.deepEqual(search('Dr. Smith tomorrow at 4:30 p.m.'), ['16:30']);
  assert.deepEqual(search('Dentist tomorrow'), []);
  assert.deepEqual(search('Smith today'), []);
  assert.deepEqual(search(refineSearch('Cardiology tomorrow', 'four PM')), ['16:00']);
  assert.deepEqual(search(refineSearch('Cardiology tomorrow 4 pm', '4:30 PM')), ['16:30']);
  assert.equal(choice('Option two.'), 1);
  assert.equal(choice('the third one'), 2);
  assert.equal(choice('confirm'), -1);
  schedule.pending = [schedule.options[0]];
  assert.deepEqual(search('tomorrow'), ['16:30']);
  const sample = { ...schedule.options[0], date: '2026-12-25' };
  const windowSchedule = {
    today: '2026-12-24',
    pending: [],
    options: [
      ...['09:30', '12:00', '14:00', '14:30', '15:00'].map((time) => ({ ...sample, time })),
      { ...sample, date: '2026-12-28', time: '10:00' },
      { ...sample, date: '2026-12-28', time: '10:30', doctorName: 'Dr. Green', specialty: 'Pediatrics' },
      { ...sample, date: '2027-01-01', time: '11:00' },
    ],
  };
  const times = (q) => searchSlots(windowSchedule, q).map((s) => s.time);
  const first = 'Dr. Smith Friday after two PM';
  assert.deepEqual(times(first), ['14:30', '15:00']);
  assert.deepEqual(times('Cardiology tomorrow from 2 pm'), ['14:00', '14:30', '15:00']);
  assert.deepEqual(times('Smith Friday before noon'), ['09:30']);
  assert.deepEqual(times('Smith Friday by 2:30 PM'), ['09:30', '12:00', '14:00', '14:30']);
  assert.deepEqual(times('Smith Friday after 14:00'), ['14:30', '15:00']);
  assert.deepEqual(times('Smith 2027-01-01'), ['11:00']);
  assert.deepEqual(times('Smith Friday after 9:66 pm'), []);
  assert.deepEqual(times(refineSearch(first, 'Actually, Monday morning instead')), ['10:00']);
  assert.deepEqual(times(refineSearch(first, 'What about before noon?')), ['09:30']);
  const ambiguous = refineSearch(first, 'after two');
  assert.equal(needsMeridiem(ambiguous), true);
  assert.deepEqual(times(ambiguous), []);
  assert.deepEqual(times(refineSearch(ambiguous, 'P.M.')), ['14:30', '15:00']);
  assert.deepEqual(times(refineSearch(first, 'Monday')), []);
  const other = alternativeSearch(windowSchedule, 'Dr. Smith Monday evening');
  assert.equal(other, 'smith');
  assert.ok(!times(other).includes('10:30'));
  assert.equal(alternativeSearch(windowSchedule, 'unknown Monday evening'), '');
  assert.equal(refineSearch(first, 'start over'), '');
  assert.deepEqual(times('Cardiology Friday at 12 AM'), []);
  assert.deepEqual(times('Cardiology Friday at 12 PM'), ['12:00']);
  console.log('Portal booking checks passed');
} finally {
  await server.close();
}
