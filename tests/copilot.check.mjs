import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, ws: false, hmr: false }, appType: 'custom', logLevel: 'error',
});
try {
  const { topics, identifyTopic, answerFor } = await server.ssrLoadModule('/src/lib/copilot.ts');
  const { getRole, canAccess, ACCESS_ROLES } = await server.ssrLoadModule('/src/data/accessRoles.ts');
  const data = {
    role: getRole('admin'), today: '2026-12-16',
    pending: [{ kind: 'appointment', label: 'Book visit', patientName: 'Demo' }, { kind: 'medication', requiresClinician: true }],
    appointments: [
      { date: '2026-12-17', status: 'Scheduled', doctorId: 'D002', time: '09:00' },
      { date: '2026-12-17', status: 'Scheduled', doctorId: 'D003', time: '09:00' },
      { date: '2026-12-17', status: 'Completed', doctorId: 'D002', time: '08:00' },
    ],
    patients: [{ id: 'P001', name: 'Synthetic', medicalHistory: [{ date: '2026-12-10', diagnosis: 'Example' }] }],
    bills: [{ status: 'Overdue', total: 15.25 }, { status: 'Pending', total: 20 }, { status: 'Paid', total: 30 }],
    doctors: [], labs: [], medicines: [], visits: [],
  };
  for (const [topic, { label, path }] of Object.entries(topics)) {
    assert.equal(identifyTopic(label), topic, label);
    for (const role of ACCESS_ROLES) {
      const answer = answerFor(topic, label, { ...data, role });
      if (!canAccess(role, path) || role.shell !== 'admin') {
        assert.equal(answer.title, 'Outside your workspace');
        assert.ok(!answer.link && !answer.rows && !answer.booking);
      }
    }
  }
  assert.equal(answerFor('approvals', '', data).rows.length, 1);
  assert.equal(identifyTopic('What about tomorrow?', 'schedule'), 'schedule');
  assert.equal(answerFor('schedule', 'tomorrow', data).rows.length, 2);
  assert.equal(answerFor('schedule', 'tomorrow', { ...data, role: getRole('doctor') }).rows.length, 1);
  assert.match(answerFor('billing', 'outstanding', data).title, /35\.25/);
  assert.match(answerFor('billing', 'paid', data).title, /30\.00/);
  assert.equal(answerFor('patient', '', data).rows, undefined);
  assert.equal(answerFor('patient', '', { ...data, patientId: 'P001' }).rows.length, 1);
  assert.equal(identifyTopic('approve my invoices'), undefined);
  assert.equal(identifyTopic('draft a booking'), 'booking');
  assert.equal(identifyTopic('prescribe medicine'), undefined);
  const tomorrow = answerFor('schedule', 'tomorrow', data);
  const finished = answerFor('schedule', 'completed', data, tomorrow.schedule);
  assert.equal(finished.rows.length, 1);
  assert.equal(finished.schedule.date, '2026-12-17');
  assert.equal(answerFor('schedule', 'next week', data).rows, undefined);
  assert.equal(answerFor('patient', '', { ...data, patientId: 'P001', role: getRole('receptionist') }).rows, undefined);
  assert.equal(identifyTopic('What needs my signature?'), 'approvals');
  assert.equal(identifyTopic('Who has arrived?'), 'queue');
  assert.equal(identifyTopic('What is running low?'), 'stock');
  assert.equal(identifyTopic('How much is due?'), 'billing');
  assert.equal(identifyTopic('Tell me a joke'), undefined);
  console.log('Copilot checks passed');
} finally {
  await server.close();
}
