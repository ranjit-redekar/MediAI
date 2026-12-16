import type { RoleId } from '../types/access';

const tasks = {
  workspace: [
    'Hospital profile',
    'Check the hospital name and facility type. Save any changes before continuing.',
    '/settings?tab=workspace',
  ],
  connections: [
    'EHR connections',
    'Choose built-in or external EHR, both or neither. Save changes before selecting CareConnect profiles.',
    '/settings?tab=connections',
  ],
  doctors: [
    'Doctors & schedules',
    'Add a doctor, select their department and specialty, then set their weekly hours.',
    '/doctors',
  ],
  team: [
    'Invite your team',
    'Assign a role to each staff member and share the join link with them.',
    '/staff',
  ],
  register: [
    'Register a patient',
    'Open the patient directory and add your first patient. Use synthetic information in this preview.',
    '/patients',
  ],
  pharmacy: [
    'Pharmacy inventory',
    'Review expiry dates and set a reorder threshold when adding stock.',
    '/pharmacy',
  ],
  laboratory: ['Laboratory', 'Check the lab worklist, collection dates and open orders.', '/laboratory'],
  billing: ['Billing', 'Review pending invoices and payment history.', '/billing'],
  ai: [
    'AI preferences',
    'Review the instructions used to prepare drafts. Staff still review every action.',
    '/settings?tab=ai',
  ],
  dashboard: [
    'Dashboard & alerts',
    'Customize your dashboard. Use the bell to review notifications and configure available alert rules.',
    '/',
  ],
  visits: [
    'Appointments',
    'Open your calendar to review upcoming visits and available times.',
    '/appointments',
  ],
  queue: [
    'Reception queue',
    'Find a booking by name or QR code and verify identity before check-in.',
    '/queue',
  ],
  consult: [
    'Consultations',
    'Open a visit on the Today board to see clinical tasks assigned to your role.',
    '/journey',
  ],
  approvals: [
    'Review drafts',
    'Open a draft to review its source and details before taking action.',
    '/approvals',
  ],
  vitals: ['Patient vitals', 'Find a visit on the Today board to review and record vitals.', '/journey'],
  beds: ['Bed assignments', 'Check occupancy and review which beds need cleaning.', '/beds'],
  dispense: ['Dispensing', 'Find prescriptions waiting at the pharmacy on the Today board.', '/journey'],
  portal: [
    'Visits & check-in',
    'Review upcoming visits and show your check-in QR at reception.',
    '/portal?tab=visits',
  ],
  results: ['Results', 'View released reports and notes from your clinician.', '/portal?tab=results'],
  invoices: ['Your bills', 'Find your invoices and payment status.', '/portal?tab=bills'],
} as const;
const guides: Record<RoleId, (keyof typeof tasks)[]> = {
  admin: [
    'workspace',
    'connections',
    'doctors',
    'team',
    'register',
    'pharmacy',
    'laboratory',
    'billing',
    'ai',
    'dashboard',
  ],
  doctor: ['visits', 'consult', 'laboratory', 'approvals', 'dashboard'],
  'assistant-doctor': ['visits', 'consult', 'laboratory', 'approvals', 'dashboard'],
  nurse: ['queue', 'vitals', 'beds', 'dashboard'],
  receptionist: ['register', 'visits', 'queue', 'billing', 'dashboard'],
  pharmacist: ['pharmacy', 'dispense', 'approvals', 'dashboard'],
  'lab-technician': ['laboratory', 'approvals', 'dashboard'],
  patient: ['portal', 'results', 'invoices'],
};
export function guideFor(role: RoleId) {
  return guides[role].map((id) => {
    const [title, description, path] = tasks[id];
    return { id, title, description, path };
  });
}
