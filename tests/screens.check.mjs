import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const server = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
});
try {
  const load = (path) => server.ssrLoadModule('/src/' + path);
  const { SessionContext } = await load('context/SessionContext.tsx');
  const { ToastProvider } = await load('context/ToastProvider.tsx');
  const { ClinicalProviders } = await load('context/ClinicalProviders.tsx');
  const { OperationsProvider } = await load('context/OperationsProvider.tsx');
  const { getRole, canAccess } = await load('data/accessRoles.ts');
  const { isDemo } = await load('lib/supabase.ts');
  assert(isDemo, 'Run screen fixtures without a connected backend');
  const { ConnectionsContext } = await load('context/ConnectionsContext.ts');
  const { defaultConnections, ehrLink } = await load('data/connections.ts');
  const { DEMO_WORKSPACE } = await load('data/workspace.ts');
  const { guideFor } = await load('data/onboarding.ts');
  const { ACCESS_ROLES } = await load('data/accessRoles.ts');
  for (const role of ACCESS_ROLES) {
    for (const step of guideFor(role.id))
      assert(canAccess(role, step.path.split('?')[0]), role.id + ' cannot access ' + step.path);
  }
  for (const url of [
    'http://example.org',
    'javascript:alert(1)',
    'https://u:p@example.org',
    'https://example.org/?token=a',
    'https://example.org/#a',
  ])
    assert.equal(ehrLink(url), null);
  async function render(path, module, roleId = 'admin', name = 'default', config = defaultConnections) {
    const role = getRole(roleId);
    const value = {
      role,
      workspace: DEMO_WORKSPACE,
      can: (path) => canAccess(role, path),
      canSeeNav: (id) => role.navIds.includes(id),
      isDemo: true,
      isAuthenticated: true,
      session: { roleId },
    };
    const Screen = (await load(module + '.tsx'))[name];
    const route = h(Route, {
      path: path.startsWith('/patients/')
        ? '/patients/:id/*'
        : path.startsWith('/doctors/')
          ? '/doctors/:id'
          : '*',
      element: h(ConnectionsContext.Provider, { value: { config, ready: true, error: '' } }, h(Screen)),
    });
    return renderToStaticMarkup(
      h(
        SessionContext.Provider,
        { value },
        h(
          ToastProvider,
          null,
          h(
            ClinicalProviders,
            null,
            h(OperationsProvider, null, h(MemoryRouter, { initialEntries: [path] }, h(Routes, null, route))),
          ),
        ),
      ),
    );
  }
  assert.match(
    await render('/', 'components/setup/GettingStarted', 'admin', 'GettingStarted'),
    /Welcome to MediAI/,
  );
  assert.doesNotMatch(
    await render('/settings', 'components/setup/Connections', 'nurse', 'Connections'),
    /role="switch"/,
  );
  for (const internal of [true, false])
    for (const external of [true, false]) {
      const config = { internal, external, url: 'https://ehr.example.org/login', version: 1 };
      const editor = await render(
        '/settings',
        'components/setup/Connections',
        'admin',
        'Connections',
        config,
      );
      assert.equal((editor.match(/role="switch"/g) ?? []).length, 2);
      for (const label of ['CareConnect connectors', 'Epic', 'AdvancedMD (AMD)', 'Pure Psych'])
        assert(editor.includes(label));
      assert.match(editor, /Example provider/);
      const chart = await render(
        '/patients/P001',
        'pages/Patients/PatientDetail',
        'admin',
        'PatientDetail',
        config,
      );
      assert.equal(chart.includes('aria-label="Add Record"'), internal);
      assert.equal(chart.includes('href="https://ehr.example.org/login"'), external);
      if (!internal)
        assert.match(
          await render(
            '/patients/P001/records/new',
            'pages/Patients/MedicalRecordFormPage',
            'admin',
            'MedicalRecordFormPage',
            config,
          ),
          /filing is disabled/,
        );
    }
  const profile = (url) => render(url, 'pages/Doctors/DoctorDetail', 'admin', 'DoctorDetail');
  const overview = await profile('/doctors/D001');
  assert.match(overview, /Dr. James Wilson/);
  assert.match(overview, /Next free/);
  assert.match(overview, /Visit agenda/);
  const booking = await render(
    '/appointments/new?doctor=D001&date=2030-01-07&time=11:30',
    'pages/AppointmentFormPage',
    'admin',
    'AppointmentFormPage',
  );
  assert.match(booking, /value="11:30"/);
  assert.match(booking, /value="2030-01-07"/);
  assert.match(await profile('/doctors/D001?tab=schedule'), /Sunday/);
  assert.match(await profile('/doctors/D001?tab=appointments&status=Scheduled'), /Search appointments/);
  assert.match(await profile('/doctors/D001?tab=patients'), /Patients with bookings/);
  assert.match(await profile('/doctors/missing'), /Doctor not found/);
  assert.match(await render('/analytics', 'pages/Analytics'), /Through date/);
  assert.match(await render('/beds', 'pages/Beds'), /North \/ 101/);
  assert.doesNotMatch(await render('/beds', 'pages/Beds', 'doctor'), /Add bed/);
  assert.match(await render('/queue', 'pages/Queue'), /Check in/);
  assert.doesNotMatch(await render('/queue', 'pages/Queue', 'doctor'), /Check in/);
  assert.match(await render('/command', 'pages/Command'), /Recent audit history/);
  assert.doesNotMatch(
    await render('/command', 'pages/Command', 'pharmacist'),
    /Recent audit history|Overdue invoices|Available beds/,
  );
  assert.match(await render('/portal', 'pages/Portal/PortalHome', 'patient', 'PortalHome'), /Check-in QR/);
  assert.match(
    await render('/patients/P001?tab=timeline', 'pages/Patients/PatientDetail', 'admin', 'PatientDetail'),
    /All events/,
  );
  assert.match(await render('/', 'pages/Dashboard', 'admin', 'Dashboard'), /Customize/);
  assert.match(
    await render('/', 'components/layout/Notifications', 'admin', 'Notifications'),
    /Notifications, /,
  );
  console.log('Screen rendering checks passed');
} finally {
  await server.close();
}
