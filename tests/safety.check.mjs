// Safety rules the UI must never regress on. Run: node tests/safety.check.mjs
// Loads the real TypeScript modules through Vite, so there is nothing to install.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom', logLevel: 'error' });
const load = path => vite.ssrLoadModule(path);

try {
  const { ACCESS_ROLES, ownsAction } = await load('/src/data/accessRoles.ts');
  const { buildAIActions } = await load('/src/data/aiActions.ts');
  const { medicines, stockStatus, daysUntilExpiry } = await load('/src/data/pharmacy.ts');
  const { initialVisits, recommendMedicines } = await load('/src/data/journeyMock.ts');
  const { allergyConflict } = await load('/supabase/functions/_shared/drugSafety.ts');
  const { appointments } = await load('/src/data/appointments.ts');
  const { parseVitals, vitalFlags } = await load('/src/data/vitals.ts');
  const { shiftDemoDates, todayKey, addDays } = await load('/src/utils/date.ts');

  // 1. Clinical drafts are signable only by doctors (medication) and assistant doctors (monitoring).
  const actions = buildAIActions();
  const clinical = actions.filter(a => a.requiresClinician);
  assert.ok(clinical.length > 0, 'fixture should contain clinical drafts');
  for (const role of ACCESS_ROLES) {
    const signs = clinical.filter(a => ownsAction(role, a));
    if (!['doctor', 'assistant-doctor'].includes(role.id)) {
      assert.equal(signs.length, 0, `${role.id} must not be able to sign clinical drafts`);
    }
  }
  const assistant = ACCESS_ROLES.find(r => r.id === 'assistant-doctor');
  assert.ok(clinical.filter(a => a.kind === 'medication').every(a => !ownsAction(assistant, a)), 'assistant doctors never sign medication');
  // Backstop holds even if someone adds a clinical kind to a non-clinical role.
  const admin = { ...ACCESS_ROLES.find(r => r.id === 'admin'), actionKinds: ['medication', 'monitoring'] };
  assert.ok(clinical.every(a => !ownsAction(admin, a)), 'backstop: admin with clinical kinds still cannot sign');

  // 2. Expired stock outranks every other status, and gets a quarantine draft first.
  const expired = medicines.filter(m => stockStatus(m) === 'Expired');
  assert.ok(expired.length > 0 && expired.every(m => daysUntilExpiry(m) <= 0 && m.stock > 0));
  const stock = actions.filter(a => a.kind === 'stock');
  assert.equal(stock[0].label, 'Quarantine expired batch');
  assert.ok(stock.every(a => !a.requiresClinician));

  // 2b. Stock drafts follow live stock, one batch at a time.
  const { buildStockActions, stockDraftId } = await load('/src/data/aiActions.ts');
  const fresh = { ...medicines.find(m => stockStatus(m) === 'In Stock'), id: 'M999', stock: 1 };
  assert.ok(buildStockActions([fresh]).some(a => a.stockItem?.op === 'reorder' && a.stockItem.medicineId === 'M999'), 'an item that runs low gets a reorder draft');
  assert.equal(buildStockActions([{ ...fresh, stock: 10_000 }]).length, 0, 'a full shelf gets none');
  const pulledBatch = { ...expired[0], stock: 0 };
  assert.ok(!buildStockActions([pulledBatch]).some(a => a.stockItem?.op === 'quarantine'), 'a pulled batch needs no quarantine');
  const delivered = { ...expired[0], expiryDate: addDays(todayKey(), 400), stock: 1 };
  assert.notEqual(stockDraftId(delivered, 'reorder'), stockDraftId(expired[0], 'reorder'), 'a new batch is a new draft, so an old decision never hides it');
  // Controlled drugs are never reordered in a batch; ordinary ones are.
  const morphine = { ...fresh, name: 'Morphine Injection 10mg/ml' };
  assert.ok(buildStockActions([morphine]).every(a => a.stockItem.op !== 'reorder' || a.oneAtATime), 'a controlled-drug reorder is approved on its own');
  assert.ok(buildStockActions([fresh]).every(a => !a.oneAtATime), 'an ordinary reorder stays batch-approvable');

  // 3. Journey is today's in-person appointments — same patients, same times.
  const today = todayKey();
  const booked = appointments.filter(a => a.date === today && a.type === 'In-Person' && ['Scheduled', 'Completed'].includes(a.status));
  assert.equal(initialVisits.length, booked.length);
  assert.ok(initialVisits.every(v => booked.some(a => a.patientId === v.patientId)), 'no journey visit without an appointment');
  assert.ok(initialVisits.every(v => v.stage !== 'Pharmacy' || v.prescription.length > 0), 'nobody waits at the store for nothing');

  // 4. Allergies block drugs by name and by class; AI suggestions never include them.
  assert.equal(allergyConflict('Amoxicillin 500mg', ['Penicillin']), 'Penicillin');
  assert.equal(allergyConflict('Metformin 1000mg', ['Penicillin']), undefined);
  // …however the allergy is written, and in free text.
  const blocks = (drug, allergy) => allergyConflict(drug, [allergy]) === allergy;
  assert.ok(blocks('Amoxicillin 500mg', 'Penicillins'));
  assert.ok(blocks('Ibuprofen 400mg', 'NSAID') && blocks('Diclofenac 50mg', 'NSAIDs') && blocks('Ibuprofen 400mg', 'Aspirin'));
  assert.ok(blocks('Sulfamethoxazole-Trimethoprim', 'Sulfa drugs') && blocks('Co-trimoxazole 960mg', 'Sulfonamides'));
  assert.ok(blocks('Ceftriaxone Injection', 'Cephalosporins') && blocks('Enalapril 5mg', 'ACE inhibitors'));
  assert.ok(blocks('Morphine Injection', 'Codeine') && blocks('Tramadol 50mg', 'Opioids'));
  assert.ok(blocks('Start amoxicillin 500 mg three times daily', 'Penicillin'), 'free-text orders are checked');
  // …without false alarms that teach people to ignore it.
  assert.ok(!blocks('Ferrous Sulfate 200mg', 'Sulfa') && !blocks('Ferrous Sulfate 200mg', 'Sulfonamides'), 'a sulfate is not a sulfonamide');
  assert.ok(!blocks('Rosuvastatin 10mg', 'Atorvastatin') && blocks('Rosuvastatin 10mg', 'Statins'), 'one statin is not the class');
  assert.ok(!blocks('Tramadol 50mg', 'Codeine') && !blocks('Paracetamol 500mg', 'Aspirin') && !blocks('Lidocaine Injection', 'Latex'));
  // …and the drafting function drops an AI medication draft the patient is allergic to (only medication drafts).
  const { validDrafts } = await load('/supabase/functions/_shared/drafts.ts');
  const d = (kind, label, detail) => ({ kind, label, detail, rationale: 'r', source: 's', confidence: 80, minutes_saved: 5 });
  const kept = validDrafts({ drafts: [d('medication', 'Start antibiotic', 'Amoxicillin 500mg TDS for 7 days'), d('medication', 'Start statin', 'Atorvastatin 20mg nightly'), d('education', 'Allergy card', 'Explain the penicillin allergy card')] }, ['Penicillins']);
  assert.deepEqual(kept.map(k => k.label), ['Start statin', 'Allergy card']);
  const infection = recommendMedicines('bacterial infection', ['fever'], ['Penicillin']);
  assert.ok(infection.every(s => !allergyConflict(s.name, ['Penicillin'])), 'no penicillin-class suggestion for an allergic patient');

  // 4a. Pregnancy: the pregnant demo patient (P003) is never offered an ACE inhibitor or ARB for hypertension.
  const { isPregnant, pregnancyConflict } = await load('/supabase/functions/_shared/drugSafety.ts');
  const { patients: pts } = await load('/src/data/patients.ts');
  const p003 = pts.find(p => p.id === 'P003');
  assert.ok(isPregnant(p003.medicalHistory, todayKey()), 'P003 is pregnant');
  assert.ok(!isPregnant(pts.find(p => p.id === 'P002').medicalHistory, todayKey()));
  assert.equal(pregnancyConflict('Lisinopril 10mg'), 'ACE inhibitors');
  assert.equal(pregnancyConflict('Amlodipine 5mg'), undefined);
  const htn = recommendMedicines('hypertension', [], [], true);
  assert.ok(htn.length === 1 && !pregnancyConflict(htn[0].name), `pregnancy-safe antihypertensive, got ${htn[0]?.name}`);
  assert.equal(pregnancyConflict(recommendMedicines('hypertension', [])[0].name), 'ACE inhibitors', 'not pregnant: first-line ACE inhibitor still offered');

  // 4b. Suggestions come from diagnoses, never from symptoms or screenings (they draft automatically).
  assert.deepEqual(recommendMedicines('New referral — fatigue workup', []), [], 'a symptom workup gets no drug');
  assert.deepEqual(recommendMedicines('Gestational glucose screening', []), [], 'a screening gets no drug');
  assert.deepEqual(recommendMedicines('Chest pain walk-in', ['fever', 'cough']), [], 'symptoms alone get no drug');
  assert.equal(recommendMedicines('Hypertension review', [])[0]?.category, 'Antihypertensive');
  assert.deepEqual(recommendMedicines('CBP count', []), [], 'no substring matches ("bp" in "CBP")');

  // 5. Demo dates move with the calendar, including ISO datetimes.
  const shifted = shiftDemoDates({ a: [{ when: addDays(today, -400) }], at: '2024-03-06T10:30:00Z' }, addDays(today, -400), ['when', 'at']);
  assert.equal(shifted.a[0].when, today);
  assert.match(shifted.at, /T10:30:00Z$/);

  // 6. Booking: next free slot skips taken slots and past times; booking drafts carry a slot.
  const { nextFreeSlot } = await load('/src/data/slots.ts');
  const { doctors } = await load('/src/data/doctors.ts');
  const doc = doctors[0];
  const monday = new Date(2030, 0, 7, 8, 0); // a Monday, before hours
  const first = nextFreeSlot(doc, [], monday);
  assert.equal(first.date, '2030-01-07');
  const taken = [{ doctorId: doc.id, date: first.date, time: first.time, status: 'Scheduled' }];
  const second = nextFreeSlot(doc, taken, monday);
  assert.notDeepEqual(second, first, 'a booked slot is never offered again');
  const late = nextFreeSlot(doc, [], new Date(2030, 0, 7, 23, 0));
  assert.notEqual(late.date, '2030-01-07', 'no slots in the past');
  assert.ok(actions.filter(a => a.kind === 'referral').every(a => a.booking?.date && a.booking?.time), 'referrals carry a bookable slot');

  // 6b. Editing a booking draft edits its slot: the text names the exact slot it books, and bad slots are refused.
  const { slotLabel, dateLabel } = await load('/src/data/aiActions.ts');
  const { slotProblem } = await load('/src/data/slots.ts');
  assert.ok(actions.filter(a => a.booking).every(a => a.detail.includes(slotLabel(a.booking.date, a.booking.time))), 'booking text matches its slot');
  assert.ok(actions.filter(a => a.labOrder).every(a => a.detail.includes(dateLabel(a.labOrder.collectOn))), 'lab text matches its collection date');
  assert.equal(slotProblem(doc, [], first.date, first.time), null);
  assert.match(slotProblem(doc, taken, first.date, first.time), /already booked/);
  assert.match(slotProblem(doc, [], first.date, '09:15'), /half hour/);
  assert.match(slotProblem(doc, [], first.date, '23:30'), /works/);
  assert.match(slotProblem(doc, [], '2030-01-06', first.time), /doesn't work/, 'a Sunday is refused');

  // 7. Today board follows the book: new bookings join, undone ones leave, started ones stay.
  const { mergeWithBook } = await load('/src/data/journeyMock.ts');
  const extra = { id: 'A999', patientId: 'P001', patientName: 'Sarah Johnson', doctorId: 'D001', doctorName: 'Dr. James Wilson', specialty: 'Internal Medicine', date: today, time: '17:30', status: 'Scheduled', type: 'In-Person', notes: 'Booked from draft' };
  const withExtra = mergeWithBook(initialVisits, [...appointments, extra]);
  assert.equal(withExtra.find(v => v.id === 'V-A999')?.stage, 'Scheduled', 'a booking for today joins the board');
  assert.equal(mergeWithBook(withExtra, appointments).some(v => v.id === 'V-A999'), false, 'undoing it takes it off');
  const started = withExtra.map(v => v.id === 'V-A999' ? { ...v, stage: 'Consultation' } : v);
  assert.ok(mergeWithBook(started, appointments).some(v => v.id === 'V-A999'), 'a visit under way is never dropped');
  assert.equal(mergeWithBook(initialVisits, appointments).length, initialVisits.length, 'seed is stable');

  // 8. A no-show booking leaves the board; the visit carries its booked doctor for reception.
  const scheduled = initialVisits.find(v => v.stage === 'Scheduled' && v.id.startsWith('V-A'));
  assert.ok(scheduled.bookedDoctor?.name, 'visits know their booked doctor');
  const noShowBook = appointments.map(a => (`V-${a.id}` === scheduled.id ? { ...a, status: 'No-Show' } : a));
  assert.equal(mergeWithBook(initialVisits, noShowBook).some(v => v.id === scheduled.id), false, 'no-show leaves the board');

  // 8b. A patient not yet here mirrors the book: an edited time shows, a booking closed elsewhere is done.
  const moved = appointments.map(a => (`V-${a.id}` === scheduled.id ? { ...a, time: '16:45' } : a));
  const movedVisit = mergeWithBook(initialVisits, moved).find(v => v.id === scheduled.id);
  assert.notEqual(movedVisit.scheduledTime, scheduled.scheduledTime, 'a rebooked time reaches the board');
  assert.equal(new Date(movedVisit.scheduledAt).getHours(), 16, 'and so does the slot it is late against');
  const closed = appointments.map(a => (`V-${a.id}` === scheduled.id ? { ...a, status: 'Completed' } : a));
  assert.equal(mergeWithBook(initialVisits, closed).find(v => v.id === scheduled.id)?.stage, 'Completed', 'a booking completed elsewhere shows as done');
  const { patients: seedPatients } = await load('/src/data/patients.ts');
  const newcomer = { ...seedPatients[0], id: 'P900', name: 'New Walk-in' };
  const theirBooking = { ...extra, id: 'A900', patientId: 'P900', patientName: 'New Walk-in' };
  assert.ok(mergeWithBook(initialVisits, [...appointments, theirBooking], [...seedPatients, newcomer]).some(v => v.id === 'V-A900'), 'a patient registered today and booked in makes the board');

  // 9. Lab flags come from the catalogue: boundaries, critical beats abnormal, wording maps to tests.
  const { LAB_CATALOG, flagValue, matchTest, rangeLabel } = await load('/src/data/labCatalog.ts');
  const { labTests } = await load('/src/data/laboratory.ts');
  const k = LAB_CATALOG.find(t => t.name === 'Basic Metabolic Panel').params.find(p => p.name === 'Potassium');
  assert.equal(flagValue(k, 4.2), 'Normal');
  assert.equal(flagValue(k, 3.5), 'Normal', 'range is inclusive');
  assert.equal(flagValue(k, 5.5), 'Abnormal');
  assert.equal(flagValue(k, 6.5), 'Critical', 'critical beats abnormal');
  assert.equal(flagValue(k, 2.5), 'Critical');
  assert.equal(rangeLabel(LAB_CATALOG.find(t => t.name === 'Lipid Panel').params.find(p => p.name === 'HDL')), '> 40');
  assert.equal(matchTest('6-week follow-up for lipid recheck')?.name, 'Lipid Panel');
  assert.equal(matchTest('Schedule glucose screening at 24 weeks')?.name, 'Glucose Challenge Test');
  assert.equal(matchTest('Spinal MRI'), undefined, 'no guessing a test that is not in the catalogue');
  const critical = labTests.filter(t => t.results?.some(r => r.status === 'Critical'));
  assert.deepEqual(critical.map(t => `${t.patientName} ${t.testName}`), ['Robert Williams INR'], 'the demo day has exactly one planned critical');
  assert.ok(actions.filter(a => a.kind === 'lab').every(a => a.labOrder?.testName && a.labOrder?.collectOn), 'lab drafts carry an order');

  // 10. Work the hospital already knows about is drafted, and drafted once.
  {
    const W = await load('/src/data/workflowDrafts.ts');
    const { patients: P } = await load('/src/data/patients.ts');
    const { doctors: D } = await load('/src/data/doctors.ts');
    const { appointments: A } = await load('/src/data/appointments.ts');
    const { labTests: L } = await load('/src/data/laboratory.ts');
    const { slotProblem: sp } = await load('/src/data/slots.ts');
    const { ACCESS_ROLES: R, ownsAction: owns } = await load('/src/data/accessRoles.ts');
    const today = todayKey();
    const role = id => R.find(r => r.id === id);

    // Follow-ups: due within 60 days, nothing booked within a week of the date → a free slot with the same doctor.
    const fu = W.buildFollowUpDrafts(P, A, D, today);
    assert.deepEqual(fu.map(a => a.patientId).sort(), ['P002', 'P003', 'P006']);
    for (const a of fu) assert.equal(sp(D.find(d => d.id === a.booking.doctorId), A, a.booking.date, a.booking.time), null, `${a.id} slot is free`);
    const booked = [...A, { ...fu[0].booking, id: 'X1', patientId: fu[0].patientId, patientName: '', status: 'Scheduled', type: 'In-Person' }];
    assert.ok(!W.buildFollowUpDrafts(P, booked, D, today).some(a => a.patientId === fu[0].patientId), 'booking it ends the draft');

    // No-shows from the last 14 days with nothing rebooked with that doctor.
    assert.deepEqual(W.buildNoShowDrafts(A, D, today), [], 'the seeded no-shows already have a later visit with that doctor');
    const notRebooked = A.filter(a => !(a.patientId === 'P004' && a.doctorId === 'D002' && a.status === 'Scheduled'));
    const ns = W.buildNoShowDrafts(notRebooked, D, today);
    assert.deepEqual(ns.map(a => a.id), ['NOSHOW-A103']);
    assert.ok(ns.every(a => /call script/.test(a.detail) && owns(role('receptionist'), a)), 'reception owns rebooking');

    // Results: seeded history needs nothing; a new abnormal result drafts its release and a follow-up.
    assert.deepEqual(W.buildLabDrafts(L, A, D), [], 'historical results are already reviewed');
    const fresh = { ...L.find(t => t.results?.some(r => r.status === 'Abnormal') && t.patientId === 'P001'), awaitingReview: true };
    const labDrafts = W.buildLabDrafts([fresh], A.filter(a => a.patientId !== 'P001'), D);
    assert.deepEqual(labDrafts.map(a => a.kind), ['record', 'appointment']);
    assert.match(labDrafts[0].labReview.note, /outside the usual range/);
    assert.ok(owns(role('doctor'), labDrafts[0]) && !owns(role('lab-technician'), labDrafts[0]) && !owns(role('admin'), labDrafts[0]), 'a clinician signs results off');
    const normal = { ...fresh, results: fresh.results.map(r => ({ ...r, status: 'Normal' })) };
    assert.deepEqual(W.buildLabDrafts([normal], A, D).map(a => a.kind), ['record'], 'a normal result books nothing');

    // Visit records: a finished consult with a diagnosis, filed once.
    const visit = { id: 'V-T1', patientId: 'P002', patientName: 'Michael Chen', stage: 'Completed', reason: 'BP review', symptoms: ['headache'],
      consultations: [{ id: 'C1', doctorId: 'D002', doctorName: 'Dr. Maria Garcia', specialty: 'Endocrinology', diagnosis: 'Hypertension', notes: 'Start amlodipine', completed: true }],
      prescription: [{ id: 'R1', medicineId: 'M1', name: 'Amlodipine 5mg', category: 'Antihypertensive', dosage: '1 tablet daily', prescribedBy: 'Dr. Maria Garcia', aiSuggested: true, dispensed: true }] };
    const [rec] = W.buildRecordDrafts([visit], P, today);
    assert.equal(rec.record.diagnosis, 'Hypertension');
    assert.deepEqual(rec.record.medications, ['Amlodipine 5mg — 1 tablet daily']);
    assert.ok(owns(role('assistant-doctor'), rec) && !owns(role('nurse'), rec) && !owns(role('admin'), rec));
    const filedP = P.map(p => (p.id === 'P002' ? { ...p, medicalHistory: [rec.record, ...p.medicalHistory] } : p));
    assert.deepEqual(W.buildRecordDrafts([visit], filedP, today), [], 'filed once');
    const noDx = { ...visit, consultations: [{ ...visit.consultations[0], diagnosis: ' ' }] };
    assert.deepEqual(W.buildRecordDrafts([noDx], P, today), [], 'no diagnosis, no record');

    // Removing a doctor: their future bookings go to a same-specialty colleague, each in a free slot, none sharing one.
    // Every seeded specialty has one doctor, so hire a colleague for the busiest one first.
    const busiest = [...D].sort((x, y) => A.filter(a => a.doctorId === y.id && a.status === 'Scheduled' && a.date >= today).length
      - A.filter(a => a.doctorId === x.id && a.status === 'Scheduled' && a.date >= today).length)[0];
    const hire = { ...busiest, id: 'D900', name: 'Dr. New Hire' };
    const left = [...D.filter(d => d.id !== busiest.id), hire];
    const future = A.filter(a => a.doctorId === busiest.id && a.status === 'Scheduled' && a.date >= today);
    const ra = W.buildReassignDrafts(A, left, [busiest], today);
    assert.ok(future.length >= 2 && ra.length === future.length, 'every orphaned booking gets a draft');
    assert.ok(ra.every(a => a.booking.doctorId === 'D900'), 'same specialty only');
    assert.ok(ra.some(a => a.booking.date === a.reassign.from.date && a.booking.time === a.reassign.from.time), 'a free colleague keeps the patient\'s slot');
    for (const a of ra) assert.equal(sp(hire, A, a.booking.date, a.booking.time), null, `${a.id} slot is free`);
    assert.deepEqual(W.orphanedBy(busiest, A, [...D, hire], today), { count: future.length, covered: true });
    assert.deepEqual(W.orphanedBy(busiest, A, D, today), { count: future.length, covered: false });
    assert.equal(W.buildReassignDrafts(A, D.filter(d => d.id !== busiest.id), [busiest], today).length, 0, 'no colleague, no draft');

    // Billing: a finished visit is invoiced once, at prices on file, 8% tax; overdue invoices get one reminder a week.
    const { bills: B } = await load('/src/data/billing.ts');
    const { medicines: M } = await load('/src/data/pharmacy.ts');
    const med = M.find(m => m.unitPrice > 0);
    const done = { ...visit, prescription: [{ ...visit.prescription[0], medicineId: med.id, name: med.name, dispensed: true }, { ...visit.prescription[0], id: 'R2', medicineId: med.id, dispensed: false }] };
    const [inv] = W.buildInvoiceDrafts([done], B, D, M, today);
    const fee = D.find(d => d.id === 'D002').consultationFee;
    assert.deepEqual(inv.invoice.items.map(i => i.total), [fee, med.unitPrice], 'consultation fee + dispensed medicine only');
    assert.equal(inv.invoice.total, Math.round((fee + med.unitPrice) * 1.08 * 100) / 100);
    assert.ok(owns(role('receptionist'), inv) && owns(role('admin'), inv) && !owns(role('doctor'), inv), 'the desk owns billing');
    assert.deepEqual(W.buildInvoiceDrafts([done], [...B, { ...inv.invoice, id: 'B999' }], D, M, today), [], 'invoiced once');
    assert.deepEqual(W.buildInvoiceDrafts([{ ...done, stage: 'Pharmacy' }], B, D, M, today), [], 'only finished visits');
    const overdue = B.filter(b => b.status === 'Overdue');
    const rem = W.buildReminderDrafts(B, P, today);
    assert.ok(overdue.length > 0 && rem.length === overdue.filter(b => P.find(p => p.id === b.patientId)?.email).length);
    assert.ok(rem.every(a => a.oneAtATime && a.reminder.body.includes(a.reminder.billId)), 'one at a time, with the invoice named');
    const reminded = B.map(b => (b.id === rem[0].reminder.billId ? { ...b, remindedAt: today } : b));
    assert.ok(!W.buildReminderDrafts(reminded, P, today).some(a => a.reminder.billId === rem[0].reminder.billId), 'not again within a week');
    assert.ok(W.buildReminderDrafts(reminded, P, addDays(today, 8)).some(a => a.reminder.billId === rem[0].reminder.billId), 'but again after a week');

    // One planner across builders: no two booking drafts offer the same doctor the same slot.
    const plan = W.slotPlanner(A);
    const all = [...W.buildReassignDrafts(A, left, [busiest], today, plan), ...W.buildFollowUpDrafts(P, A, left, today, plan), ...W.buildNoShowDrafts(notRebooked, left, today, plan)];
    const keys = all.map(a => `${a.booking.doctorId} ${a.booking.date} ${a.booking.time}`);
    assert.equal(new Set(keys).size, keys.length, 'no double-booked drafts');
  }

  // Vitals: a typo is refused, not filed; dangerous readings are always flagged.
  const blank = { bloodPressure: '', heartRate: '', temperature: '', oxygenSaturation: '', weight: '' };
  assert.ok('error' in parseVitals({ ...blank, temperature: '984' }), 'a temperature typo is refused');
  assert.ok('error' in parseVitals({ ...blank, bloodPressure: '80/120' }), 'diastolic above systolic is refused');
  assert.ok('error' in parseVitals(blank), 'an empty set is refused');
  assert.deepEqual(parseVitals({ ...blank, bloodPressure: '120 / 80', heartRate: '72' }), { vitals: { bloodPressure: '120/80', heartRate: 72 } });
  assert.equal(vitalFlags({ bloodPressure: '120/80', heartRate: 72, temperature: 98.6, oxygenSaturation: 98 }).length, 0, 'normal vitals raise nothing');
  for (const v of [{ bloodPressure: '185/100' }, { oxygenSaturation: 90 }, { heartRate: 130 }, { temperature: 101.2 }, { bloodPressure: '85/50' }]) {
    assert.equal(vitalFlags(v).length, 1, `flagged: ${JSON.stringify(v)}`);
  }
  // Children are read against their own ranges, not an adult's.
  assert.equal(vitalFlags({ heartRate: 130, bloodPressure: '90/55' }, 4).length, 0, 'a 4-year-old at 130 bpm is normal');
  assert.equal(vitalFlags({ heartRate: 160 }, 0).length, 0, 'an infant at 160 bpm is normal');
  assert.match(vitalFlags({ heartRate: 150 }, 6)[0], /fast for age 6/, 'a 6-year-old at 150 bpm is fast');
  assert.match(vitalFlags({ bloodPressure: '75/45' }, 5)[0], /low for age 5/, 'PALS: under 80 systolic is low at 5');
  assert.equal(vitalFlags({ bloodPressure: '82/50' }, 5).length, 0, 'but 82 is not');
  assert.match(vitalFlags({ temperature: 100.6 }, 0)[0], /infant, urgent/, 'fever in a baby is urgent');
  assert.equal(vitalFlags({ bloodPressure: '85/50' }, 40)[0], 'BP 85/50 — low', 'adults keep the plain wording');

  console.log('safety checks passed');
} finally {
  await vite.close();
}
