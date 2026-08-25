// Berraklık derecelendirmesi. Mücevher notasyonu kasıtlı:
// "SCAM" damgası basmıyoruz, kusur derecesi veriyoruz. Hem hukuken
// savunulabilir hem de kültürel olarak zaten okunabilir bir dil (VVS).

const STRUCTURAL = new Set(['verified', 'authority', 'supply']);

const PENALTY = { clean: 0, note: 4, unknown: 7, flaw: 12, severe: 32 };

export const GRADES = {
  FL: { label: 'FL', name: 'Flawless', blurb: 'No structural flaws found under the loupe.' },
  VVS: { label: 'VVS', name: 'Very Very Slightly Included', blurb: 'Minor inclusions, nothing structural.' },
  VS: { label: 'VS', name: 'Very Slightly Included', blurb: 'Visible flaws worth understanding before you buy.' },
  SI: { label: 'SI', name: 'Slightly Included', blurb: 'Obvious flaws. Size your position like you might be wrong.' },
  I: { label: 'I', name: 'Included', blurb: 'Structural damage. Assume you can lose all of it.' },
};

const ORDER = ['FL', 'VVS', 'VS', 'SI', 'I'];
const worseOf = (a, b) => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b);

function band(score) {
  if (score >= 93) return 'FL';
  if (score >= 82) return 'VVS';
  if (score >= 68) return 'VS';
  if (score >= 48) return 'SI';
  return 'I';
}

export function grade(checks) {
  let deduction = 0;
  for (const c of checks) {
    // Bytecode taramasından gelen not, explorer'ın anlık arızasını yansıtır —
    // gerçek bir yapısal şüphe değil. Yapısal çarpan uygulanmaz ki geçici
    // API hatası dereceyi bir kademe düşürmesin (canlıda ölçüldü: SI→I).
    const softNote = c.status === 'note' && c.evidence?.source === 'bytecode';
    const weight = STRUCTURAL.has(c.id) && !softNote ? 1.6 : 1;
    deduction += (PENALTY[c.status] ?? 0) * weight;
  }
  const score = Math.max(0, Math.round(100 - deduction));

  let g = band(score);

  // Tavanlar: puan ne olursa olsun yapısal hasar dereceyi kilitler.
  const severe = checks.filter((c) => c.status === 'severe');
  if (severe.some((c) => STRUCTURAL.has(c.id))) g = 'I';
  else if (severe.length) g = worseOf(g, 'SI');

  // FL sadece tek bir kusur bile yokken verilir.
  if (g === 'FL' && checks.some((c) => c.status !== 'clean')) g = 'VVS';

  const flaws = checks.filter((c) => c.status === 'flaw' || c.status === 'severe');
  const unknowns = checks.filter((c) => c.status === 'unknown');

  return {
    grade: g,
    score,
    ...GRADES[g],
    headline: headline(g, flaws, unknowns),
    flaws: flaws.map((c) => c.title),
    unknowns: unknowns.map((c) => c.title),
  };
}

function headline(g, flaws, unknowns) {
  if (g === 'I') return `Included — ${flaws[0]?.detail ?? 'structural damage'}`;
  if (flaws.length) return `${GRADES[g].name} — biggest flaw: ${flaws[0].title.toLowerCase()}.`;
  if (unknowns.length) return `${GRADES[g].name} — ${unknowns.length} check${unknowns.length > 1 ? 's' : ''} could not be completed.`;
  return GRADES[g].blurb;
}
