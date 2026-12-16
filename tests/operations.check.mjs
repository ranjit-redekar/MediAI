import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const { series, queueRows, tokenFor, excerpts } = await server.ssrLoadModule('/src/lib/operations.ts');
  const { ACCESS_ROLES, canAccess } = await server.ssrLoadModule('/src/data/accessRoles.ts');
  const { NAV_BY_ID } = await server.ssrLoadModule('/src/data/navigation.ts');
  for (const r of ACCESS_ROLES)
    for (const id of ['analytics', 'command', 'queue', 'beds']) {
      assert.equal(canAccess(r, NAV_BY_ID[id].path), r.navIds.includes(id));
      if (r.id === 'patient') assert(!canAccess(r, '/' + id));
    }
  assert.deepEqual(
    series([{ date: '2024-02-29' }, { date: '2024-02-27' }, { date: '2024-02-27' }], '2024-03-01', 2),
    [
      { date: '2024-02-29', previous: 2, current: 1 },
      { date: '2024-03-01', previous: 0, current: 0 },
    ],
  );
  const visits = [
    { id: 'A', arrivedAt: 0 },
    { id: 'B', priority: 'Urgent', arrivedAt: 60000 },
    { id: 'C', stage: 'Completed' },
  ].map((v) => ({ stage: 'Reception', ...v }));
  const q = queueRows(visits, 120000, 15);
  assert.deepEqual(
    q.map((r) => [r.visit.id, r.waited, r.estimate]),
    [
      ['B', 1, 0],
      ['A', 2, 15],
    ],
  );
  assert.notEqual(tokenFor('V-A11'), tokenFor('V-A12'));
  const text = 'One. Two. Three. Four. Five. Six.';
  assert.equal(excerpts(text).length, 4);
  assert(excerpts(text).every((s) => text.includes(s.text)));
  console.log('Operations checks passed');
} finally {
  await server.close();
}
