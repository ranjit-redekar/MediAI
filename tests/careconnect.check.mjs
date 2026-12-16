import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server = await createServer({
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const { bindingFor, catalog, isCommand, requestProfiles } = await server.ssrLoadModule(
    '/supabase/functions/_shared/careconnect.ts',
  );
  const binding = {
    workspaceId: 'west',
    userId: 'admin',
    clinicId: '20000000-0000-4000-8000-000000000001',
    tokenEnv: 'CARECONNECT_TOKEN_WEST',
  };
  const raw = JSON.stringify([binding]);
  assert.deepEqual(bindingFor(raw, 'west', 'admin'), binding);
  assert.equal(bindingFor(raw, 'east', 'admin'), null);
  assert.equal(bindingFor(raw, 'west', 'other'), null);
  assert.equal(bindingFor(JSON.stringify([binding, binding]), 'west', 'admin'), null);
  const profile = {
    profileId: 'test-clinic',
    provider: 'fhir-r4',
    providerName: 'FHIR R4',
    label: 'Test hospital',
    environment: 'sandbox',
    revision: 'a'.repeat(64),
    state: 'available',
  };
  assert.deepEqual(catalog([{ ...profile, token: 'private' }]), [profile]);
  assert.throws(() => catalog([profile, profile]));
  assert.throws(() => catalog([{ ...profile, state: 'other' }]));
  const select = { action: 'select', profileId: profile.profileId, revision: profile.revision };
  assert(isCommand(select));
  assert(!isCommand({ ...select, profileId: 'other/clinic' }));
  const origin = 'https://careconnect.example.org';
  const base = origin + '/v1/clinics/' + binding.clinicId + '/ehr-connections';
  let writes = 0,
    checks = 0;
  const rows = [profile];
  async function mock(url, options) {
    assert.equal(options.headers.Authorization, 'Bearer example');
    assert.equal(options.redirect, 'error');
    if (options.method === 'GET') {
      assert.equal(url, base);
      return Response.json(rows);
    }
    if (options.method === 'PUT') {
      assert.equal(url, base + '/test-clinic');
      const body = JSON.parse(options.body);
      assert.equal(body.revision, profile.revision);
      profile.state = body.selected ? 'configured' : 'disabled';
      writes++;
      return Response.json({ selected: body.selected });
    }
    assert.equal(url, base + '/test-clinic/check');
    checks++;
    return Response.json({ compatible: true });
  }
  const run = (cmd) => requestProfiles(origin, binding, 'example', cmd, mock);
  assert.equal((await run({ action: 'list' })).profiles.length, 1);
  rows.push({ ...profile, profileId: 'new-provider', provider: 'new', providerName: 'Future EHR' });
  assert.equal((await run({ action: 'list' })).profiles[1].providerName, 'Future EHR');
  assert((await run({ ...select, action: 'check' })).stale);
  assert((await run({ ...select, revision: 'b'.repeat(64) })).stale);
  assert.equal(writes, 0);
  assert.equal(checks, 0);
  assert.equal((await run(select)).profiles[0].state, 'configured');
  assert.equal((await run({ ...select, action: 'check' })).compatible, true);
  assert.equal((await run({ ...select, action: 'disable' })).profiles[0].state, 'disabled');
  assert.equal(writes, 2);
  assert.equal(checks, 1);
  console.log('CareConnect catalog checks passed');
} finally {
  await server.close();
}
