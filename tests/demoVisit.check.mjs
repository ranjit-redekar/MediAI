import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({
  server: { middlewareMode: true, ws: false, hmr: false },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const { visitIntent, visitRequest, upcomingVisits, availableSchedule, demoChange } =
    await server.ssrLoadModule('/src/lib/demoVisit.ts');
  const { doctors } = await server.ssrLoadModule('/src/data/doctors.ts');
  const now = new Date(2026, 11, 21, 10, 0);
  const visit = {
    id: 'A1',
    patientId: 'P001',
    doctorId: 'D001',
    date: '2026-12-23',
    time: '11:30',
    status: 'Scheduled',
    type: 'In-Person',
  };
  const book = [
    visit,
    { ...visit, id: 'A2', patientId: 'P002' },
    { ...visit, id: 'A3', status: 'Cancelled' },
    { ...visit, id: 'A4', date: '2026-12-21', time: '10:00' },
  ];
  assert.equal(visitIntent('Can you move my appointment?'), 'reschedule');
  assert.equal(visitIntent('Change to tomorrow'), undefined);
  assert.equal(visitIntent('Cancel my appointment'), 'cancel');
  assert.equal(visitIntent('Can I talk to a human?'), 'receptionist');
  assert.deepEqual(upcomingVisits(book, [], [], now), [visit]);
  const cancel = visitRequest(visit);
  const apply = (row, rows = book, requests = [], journey = []) =>
    demoChange(row, doctors, rows, requests, journey, now);
  assert.deepEqual(apply(cancel), { status: 'Cancelled' });
  assert.equal(apply(cancel, book, [cancel]), undefined);
  assert.equal(apply(cancel, book, [], [{ id: 'V-A1', stage: 'Reception' }]), undefined);
  assert.equal(apply(cancel, [{ ...visit, time: '12:30' }]), undefined);
  assert.equal(apply(visitRequest(book[1])), undefined);
  const options = availableSchedule(doctors, book, [], [], now).options;
  const slot = options.find((s) => s.doctorId === visit.doctorId);
  const request = visitRequest(visit, slot);
  assert.equal(apply(request).time, slot.time);
  assert.equal(apply(request).date, slot.date);
  assert.equal(
    apply(
      visitRequest(
        visit,
        options.find((s) => s.doctorId !== visit.doctorId),
      ),
    ),
    undefined,
  );
  assert.equal(
    apply(request, [...book, { ...visit, id: 'A5', patientId: 'P002', date: slot.date, time: slot.time }]),
    undefined,
  );
  assert.equal(
    apply(request, [...book, { ...visit, id: 'A6', doctorId: 'D002', date: slot.date, time: slot.time }]),
    undefined,
  );
  assert(
    !availableSchedule(doctors, book, [request], [], now).options.some(
      (s) => s.date === slot.date && s.time === slot.time,
    ),
  );
  console.log('Demo visit selection, change validation and conflicts passed.');
} finally {
  await server.close();
}
