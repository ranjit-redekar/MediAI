/**
 * Matches a recorded allergy against a medicine name, by the drug itself and by
 * its class. Allergies are typed by people ("Penicillins", "NSAID", "Sulfa
 * drugs"), so each class lists the ways it gets written, not one exact name.
 *
 * Shared by the app and the drafting function, so no imports (Deno and Node both load it).
 *
 * ponytail: a hand-kept table of the classes this formulary stocks. Swap for a
 * drug-allergy database (RxNorm classes) once prescribing leaves the demo.
 */
const CLASSES: { written: RegExp; drugs: RegExp }[] = [
  { written: /penicillin|beta[- ]?lactam|amoxicillin|ampicillin/, drugs: /cillin/ },
  { written: /cephalosporin|cef|ceph/, drugs: /^(cef|ceph)/ },
  // Sulfonamide antibiotics, not sulfates: ferrous sulfate is safe for a "sulfa" allergy.
  { written: /sulfa|sulpha|sulfonamide|sulphonamide|co-?trimoxazole|bactrim/, drugs: /sulfameth|sulphameth|sulfasalaz|sulfadiaz|co-?trimoxazole|bactrim|septra/ },
  { written: /nsaid|non-?steroidal|anti-?inflammator|aspirin|ibuprofen/, drugs: /ibuprofen|naproxen|diclofenac|aspirin|ketorolac|celecoxib|indomethacin|meloxicam/ },
  { written: /codeine|morphine/, drugs: /codeine|morphine/ },
  { written: /opioid|opiate/, drugs: /codeine|morphine|tramadol|oxycodone|hydrocodone|fentanyl/ },
  { written: /macrolide|erythromycin|azithromycin/, drugs: /(eryth|azith|clarith)romycin/ },
  { written: /tetracycline/, drugs: /cycline/ },
  { written: /quinolone/, drugs: /floxacin/ },
  { written: /ace[- ]?inhibitor/, drugs: /pril\b/ },
  // One statin allergy isn't a class allergy; only "statins" written as a class blocks them all.
  { written: /^statin$/, drugs: /statin/ },
];

/** "Penicillins", "Sulfa drugs", "codeine allergy" → the word that names the drug. */
const stem = (allergy: string) =>
  allergy.toLowerCase().trim().replace(/\b(drugs?|allerg(y|ies)|class|antibiotics?)\b/g, '').trim().replace(/s$/, '');

/** The recorded allergy this medicine (or free-text order) would trigger, if any. */
export function allergyConflict(medicine: string, allergies: string[] = []): string | undefined {
  const name = medicine.toLowerCase();
  const words = name.split(/[^a-z-]+/).filter(Boolean);
  return allergies.find(allergy => {
    const a = stem(allergy);
    // The drug itself, as a whole word: "sulfa" must not match "sulfate".
    if (words.some(w => w === a || w.replace(/s$/, '') === a)) return true;
    return CLASSES.some(c => c.written.test(a) && words.some(w => c.drugs.test(w)));
  });
}

/**
 * Drugs to avoid in pregnancy, by name pattern. ACE inhibitors and ARBs harm the
 * fetal kidney; statins, warfarin, tetracyclines, valproate, isotretinoin and
 * methotrexate are the other classic contraindications.
 */
const AVOID_IN_PREGNANCY: { drugs: RegExp; why: string }[] = [
  { drugs: /pril\b/, why: 'ACE inhibitors' },
  { drugs: /sartan\b/, why: 'ARBs' },
  { drugs: /statin\b/, why: 'statins' },
  { drugs: /^warfarin/, why: 'warfarin' },
  { drugs: /cycline\b/, why: 'tetracyclines' },
  { drugs: /^(valpro|isotretinoin|methotrexate)/, why: 'teratogens' },
];

/** The reason this medicine is unsafe in pregnancy, if it is. */
export function pregnancyConflict(medicine: string): string | undefined {
  const words = medicine.toLowerCase().split(/[^a-z-]+/).filter(Boolean);
  return AVOID_IN_PREGNANCY.find(r => words.some(w => r.drugs.test(w)))?.why;
}

/**
 * Whether the record shows a current pregnancy: a pregnancy-related visit in the
 * last 40 weeks. ponytail: inferred from visit notes because there's no
 * pregnancy field yet; add one (with due date) when records move to the database.
 */
export function isPregnant(history: { date: string; diagnosis: string; notes?: string }[] = [], today: string): boolean {
  const cutoff = new Date(new Date(`${today}T00:00:00`).getTime() - 280 * 86_400_000).toISOString().slice(0, 10);
  return history.some(r => r.date >= cutoff && /pregnan|antenatal|prenatal/i.test(`${r.diagnosis} ${r.notes ?? ''}`)
    && !/deliver|postpartum|postnatal/i.test(r.diagnosis));
}
