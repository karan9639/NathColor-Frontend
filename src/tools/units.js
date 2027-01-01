// Units of the calculators. Every calculation runs in the first unit of its kind; factors are exact definitions.
const INCH = 0.0254, YARD = 0.9144, POUND = 0.45359237;
export const UNITS = {
  length: { m: ['m', 1], cm: ['cm', 0.01], mm: ['mm', 0.001], in: ['inch', INCH], ft: ['ft', 0.3048], yd: ['yard', YARD], km: ['km', 1000] },
  width: { in: ['inch', INCH], cm: ['cm', 0.01], mm: ['mm', 0.001], m: ['m', 1] },
  weight: { kg: ['KG', 1], g: ['g', 0.001], mg: ['mg', 1e-6], lb: ['lb', POUND], oz: ['oz', POUND / 16], t: ['tonne', 1000] },
  volume: { l: ['L', 1], ml: ['ml', 0.001], m3: ['m³', 1000], gal: ['US gallon', 3.785411784], igal: ['UK gallon', 4.54609] },
  area: { m2: ['m²', 1], cm2: ['cm²', 1e-4], in2: ['inch²', INCH * INCH], ft2: ['ft²', 0.3048 ** 2], yd2: ['yard²', YARD * YARD] },
  gsm: { gsm: ['g/m²', 1], osy: ['oz/yard²', POUND / 16 * 1000 / (YARD * YARD)] },
  hours: { h: ['hours', 1], min: ['minutes', 1 / 60] },
};
export const toBase = (kind, unit, value) => value * UNITS[kind][unit][1];
export const fromBase = (kind, unit, value) => value / UNITS[kind][unit][1];
export const convert = (kind, from, to, value) => fromBase(kind, to, toBase(kind, from, value));

export const TEMPERATURES = { c: '°C', f: '°F', k: 'K' };
export function temperature(from, value) {
  const c = from === 'f' ? (value - 32) * 5 / 9 : from === 'k' ? value - 273.15 : value;
  return { c, f: c * 9 / 5 + 32, k: c + 273.15 };
}
// Direct systems (weight per length) and indirect ones (length per weight), all through tex = grams per 1000 m.
// Ne counts hanks of 840 yards in one pound, Nm kilometres in one kilogram.
export const NE_TEX = POUND * 1e6 / (840 * YARD);
export const COUNTS = { denier: 'Denier', tex: 'Tex', dtex: 'Dtex', ne: 'Ne (English cotton)', nm: 'Nm (metric)' };
export const texOf = (system, value) => ({ denier: value / 9, tex: value, dtex: value / 10, ne: NE_TEX / value, nm: 1000 / value })[system];
export const countsOf = tex => ({ denier: tex * 9, tex, dtex: tex * 10, ne: NE_TEX / tex, nm: 1000 / tex });
