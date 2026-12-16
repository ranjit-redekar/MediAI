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
  async function render(path, module, roleId = 'admin', name = 'default') {
    const role = getRole(roleId);
    const value = {
      role,
      can: (path) => canAccess(role, path),
      canSeeNav: (id) => role.navIds.includes(id),
      isDemo: true,
      isAuthenticated: true,
      session: { roleId },
    };
    const Screen = (await load(module + '.tsx'))[name];
    const route = h(Route, {
      path: path.startsWith('/patients/')
        ? '/patients/:id'
        : path.startsWith('/doctors/')
          ? '/doctors/:id'
          : '*',
      element: h(Screen),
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
  const profile = (url) => render(url, 'pages/Doctors/DoctorDetail', 'admin', 'DoctorDetail');
  const overview = await profile('/doctors/D001');
  assert.match(overview, /Dr. James Wilson/);
  assert.match(overview, /Next free/);
  assert.match(overview, /Visit agenda/);
  const booking = await render('/appointments/new?doctor=D001&date=2030-01-07&time=11:30', 'pages/AppointmentFormPage', 'admin', 'AppointmentFormPage');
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
