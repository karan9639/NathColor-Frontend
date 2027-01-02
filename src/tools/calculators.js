import { formula } from '../../../nath-backend/src/jki-dyeing/app/src/engine/formula-runtime.js';
// The calculators of the Tools page. Each one is data: its fields and one pure function from the entered values to results.
// Values arrive in base units (m, KG, L, g/m², hours). They inform only; nothing here writes to production or planning.
import { COUNTS, TEMPERATURES, UNITS, countsOf, fromBase, temperature, texOf } from './units.js';

const num = (key, label, start, more = {}) => ({ key, label, start, ...more });
const GSM = (key = 'gsm', label = 'Fabric GSM', start = '180') => num(key, label, start, { kind: 'gsm', unit: 'gsm' });
const WIDTH = (key = 'width', label = 'Fabric width', start = '60') => num(key, label, start, { kind: 'width', unit: 'in' });
const KG = (key, label, start, more) => num(key, label, start, { kind: 'weight', unit: 'kg', ...more });
const MTR = (key, label, start, more) => num(key, label, start, { kind: 'length', unit: 'm', ...more });
const PERCENT = (key, label, start, more) => num(key, label, start, { suffix: '%', zero: true, ...more });
const CHOICE = (key, label, options) => ({ key, label, options, start: options[0][0] });
const out = (label, value, unit = '', digits = 2) => ({ label, value, unit, digits });
const pct = (part, whole) => part / whole * 100;
const LOSS = { max: 100, maxText: 'Enter less than 100%.' };

const converter = (id, title, kind, start, unit, keywords) => ({ id, title, category: 'General', keywords, fields: [num('value', 'Value', start, { kind, unit, zero: true })],
  run: ({ value }) => Object.entries(UNITS[kind]).map(([key, [label]]) => out(label, fromBase(kind, key, value), label, 6)) });

export const CATEGORIES = ['Fabric', 'Dyeing and production', 'Yarn', 'General', 'Costing'];
export const CALCULATORS = [
  // ---- Fabric
  { id: 'kg-mtr', title: 'KG ↔ MTR', category: 'Fabric', keywords: 'kilogram metre meter weight length convert yield',
    fields: [CHOICE('mode', 'Convert', [['kg', 'KG to MTR'], ['m', 'MTR to KG']]), GSM(), WIDTH(), KG('kg', 'Fabric weight', '100', { when: v => v.mode === 'kg' }), MTR('m', 'Fabric length', '100', { when: v => v.mode === 'm' })],
    formula: 'MTR = KG × 1000 ÷ (GSM × width in m)',
    run: (v,f) => [v.mode === 'kg' ? out('Length', v.kg / f('metreWeight',{width:v.width,gsm:v.gsm}), 'MTR') : out('Weight', v.m * f('metreWeight',{width:v.width,gsm:v.gsm}), 'KG', 3), out('Weight of one metre', v.gsm * v.width, 'g'), out('Yield', 1000 / (v.gsm * v.width), 'MTR per KG', 3)] },
  { id: 'gsm', title: 'GSM', category: 'Fabric', keywords: 'grams per square metre weight sample cutter swatch',
    fields: [CHOICE('mode', 'From', [['roll', 'Weight, length and width'], ['sample', 'A cut sample'], ['metre', 'Weight of one running metre']]),
      KG('kg', 'Fabric weight', '100', { when: v => v.mode === 'roll' }), MTR('m', 'Fabric length', '365', { when: v => v.mode === 'roll' }),
      num('sample', 'Sample weight', '1.8', { kind: 'weight', unit: 'g', when: v => v.mode === 'sample' }), num('area', 'Sample area', '100', { kind: 'area', unit: 'cm2', when: v => v.mode === 'sample', hint: 'A round GSM cutter cuts 100 cm².' }),
      num('metre', 'Weight of one metre', '274', { kind: 'weight', unit: 'g', when: v => v.mode === 'metre' }), { ...WIDTH(), when: v => v.mode !== 'sample' }],
    formula: 'GSM = weight in g ÷ area in m²',
    run: (v,f) => { const gsm = v.mode === 'roll' ? f('gsm',{kg:v.kg,area:v.m*v.width}) : v.mode === 'sample' ? f('gsm',{kg:v.sample,area:v.area}) : f('gsm',{kg:v.metre,area:v.width}); return [out('GSM', gsm, 'g/m²'), out('Ounces per square yard', fromBase('gsm', 'osy', gsm), 'oz/yard²')]; } },
  { id: 'kg-sqm', title: 'KG ↔ SQM', category: 'Fabric', keywords: 'kilogram square metre area',
    fields: [CHOICE('mode', 'Convert', [['kg', 'KG to SQM'], ['sqm', 'SQM to KG']]), GSM(), KG('kg', 'Fabric weight', '100', { when: v => v.mode === 'kg' }), num('sqm', 'Fabric area', '500', { kind: 'area', unit: 'm2', when: v => v.mode === 'sqm' })],
    formula: 'SQM = KG × 1000 ÷ GSM', run: (v,f) => [v.mode === 'kg' ? out('Area', v.kg / f('areaWeight',v), 'SQM') : out('Weight', v.sqm * f('areaWeight',v), 'KG', 3)] },
  { id: 'mtr-sqm', title: 'MTR ↔ SQM', category: 'Fabric', keywords: 'metre square area',
    fields: [CHOICE('mode', 'Convert', [['m', 'MTR to SQM'], ['sqm', 'SQM to MTR']]), WIDTH(), MTR('m', 'Fabric length', '100', { when: v => v.mode === 'm' }), num('sqm', 'Fabric area', '150', { kind: 'area', unit: 'm2', when: v => v.mode === 'sqm' })],
    formula: 'SQM = MTR × width in m', run: (v,f) => [v.mode === 'm' ? out('Area', f('area',{length:v.m,width:v.width}), 'SQM') : out('Length', v.sqm / v.width, 'MTR')] },
  { id: 'width', title: 'Fabric width', category: 'Fabric', keywords: 'dia open width from weight length',
    fields: [KG('kg', 'Fabric weight', '100'), MTR('m', 'Fabric length', '365'), GSM()], formula: 'Width = KG × 1000 ÷ (GSM × MTR)',
    run: (v,f) => { const w = f('width',{...v,length:v.m}); return [out('Width', w / 0.0254, 'inch'), out('Width', w * 100, 'cm')]; } },
  { id: 'roll', title: 'Roll weight and length', category: 'Fabric', keywords: 'rolls core tube gross net than thaan',
    fields: [KG('gross', 'Gross roll weight', '25'), KG('core', 'Core and packing', '0.5', { zero: true }), GSM(), WIDTH(), num('total', 'Metres to pack', '', { kind: 'length', unit: 'm', optional: true })],
    formula: 'Roll length = net KG × 1000 ÷ (GSM × width in m)', check: v => v.core >= v.gross && 'The core must weigh less than the roll.',
    run: (v,f) => { const net = v.gross - v.core, m = net / f('metreWeight',{width:v.width,gsm:v.gsm}); return [out('Net weight', net, 'KG', 3), out('Length on the roll', m, 'MTR'), out('Area', m * v.width, 'SQM'), v.total > 0 && out('Rolls needed', Math.ceil(v.total / m - 1e-9), 'rolls', 0)]; } },
  { id: 'tubular', title: 'Open width and tubular', category: 'Fabric', keywords: 'tube circular knit dia slit open',
    fields: [CHOICE('mode', 'From', [['tube', 'Tubular (flat) width'], ['open', 'Open width']]), WIDTH('flat', 'Width as measured', '30'), num('trim', 'Edge trim in total', '0', { kind: 'width', unit: 'cm', zero: true, hint: 'Cut away when the tube is opened.' }), GSM()],
    formula: 'Open width = 2 × tubular width − edge trim', check: v => v.mode === 'tube' && v.trim >= 2 * v.flat && 'The trim must be smaller than the open width.',
    run: (v,f) => { const open = v.mode === 'tube' ? 2 * v.flat - v.trim : v.flat, tube = v.mode === 'tube' ? v.flat : (v.flat + v.trim) / 2; return [v.mode === 'tube' ? out('Open width', open / 0.0254, 'inch') : out('Tubular width', tube / 0.0254, 'inch'), v.mode === 'tube' ? out('Open width', open * 100, 'cm') : out('Tubular width', tube * 100, 'cm'), out('Weight of one metre, tubular', f('metreWeight',{width:2*tube,gsm:v.gsm}) * 1000, 'g'), out('Weight of one metre, open', f('metreWeight',{width:open,gsm:v.gsm}) * 1000, 'g')]; } },
  { id: 'consumption', title: 'Fabric consumption', category: 'Fabric', keywords: 'garment pieces marker cutting wastage',
    fields: [num('pieces', 'Pieces', '1000'), MTR('each', 'Fabric for one piece', '1.2'), PERCENT('extra', 'Extra for wastage', '3'), GSM(), WIDTH()], formula: 'MTR = pieces × metres per piece × (1 + wastage)',
    run: (v,f) => { const m = f('consumption',{...v,waste:v.extra}); return [out('Fabric needed', m, 'MTR'), out('Fabric needed', m * f('metreWeight',{width:v.width,gsm:v.gsm}), 'KG'), out('For one piece', m * f('metreWeight',{width:v.width,gsm:v.gsm}) * 1000 / v.pieces, 'g')]; } },
  { id: 'upper-backer', title: 'Upper and Backer requirement', category: 'Fabric', keywords: 'lamination bonding greige upper backer',
    fields: [MTR('m', 'Laminated metres to make', '1000'), PERCENT('extra', 'Extra for process loss', '5'), GSM('ugsm', 'Upper GSM', '180'), WIDTH('uw', 'Upper width', '60'), GSM('bgsm', 'Backer GSM', '120'), WIDTH('bw', 'Backer width', '60')],
    formula: 'KG = MTR × width in m × GSM ÷ 1000 × (1 + extra)', note: 'A guide only. The planner calculates the Backer of an order from its own records.',
    run: (v,f) => { const m = f('wasteLength',{length:v.m,waste:v.extra}), u = m * f('metreWeight',{width:v.uw,gsm:v.ugsm}), b = m * f('metreWeight',{width:v.bw,gsm:v.bgsm}); return [out('Upper', u, 'KG'), out('Backer', b, 'KG'), out('Together', u + b, 'KG'), out('Metres of each', m, 'MTR')]; } },
  { id: 'lamination', title: 'Lamination weight', category: 'Fabric', keywords: 'bonding foam film glue adhesive composite',
    fields: [GSM('ugsm', 'Upper GSM', '180'), GSM('bgsm', 'Backer GSM', '120'), num('film', 'Foam or film GSM', '0', { kind: 'gsm', unit: 'gsm', zero: true }), num('glue', 'Adhesive GSM', '15', { kind: 'gsm', unit: 'gsm', zero: true }), WIDTH(), MTR('m', 'Laminated length', '1000')],
    formula: 'Laminated GSM = upper + backer + foam or film + adhesive',
    run: (v,f) => { const gsm = f('laminate',{...v,upper:v.ugsm,backer:v.bgsm}); return [out('Laminated GSM', gsm, 'g/m²'), out('Laminated fabric', v.m * f('metreWeight',{width:v.width,gsm:gsm}), 'KG'), out('Weight of one metre', gsm * v.width, 'g'), v.glue > 0 && out('Adhesive', v.m * f('metreWeight',{width:v.width,gsm:v.glue}), 'KG')]; } },
  // ---- Dyeing and production
  { id: 'loading', title: 'Machine loading', category: 'Dyeing and production', keywords: 'jet load percentage capacity utilisation',
    fields: [KG('lot', 'Lot weight', '450'), KG('capacity', 'Machine capacity', '500')], formula: 'Loading = lot KG ÷ capacity KG × 100',
    run: (v,f) => [out('Loading', f('loading',{...v,load:v.lot}), '%'), v.lot <= v.capacity ? out('Room left', v.capacity - v.lot, 'KG') : out('Over capacity', v.lot - v.capacity, 'KG')] },
  { id: 'batches', title: 'Batch capacity', category: 'Dyeing and production', keywords: 'number of batches lots split jet',
    fields: [KG('total', 'Quantity to dye', '2000'), KG('capacity', 'Machine capacity', '500'), PERCENT('load', 'Target loading', '90', { zero: false })], formula: 'KG per batch = capacity × target loading',
    run: (v,f) => { const each = f('batch',{...v,target:v.load}), n = Math.ceil(v.total / each - 1e-9); return [out('Batches', n, 'batches', 0), out('Up to', each, 'KG per batch'), out('Equal batches of', v.total / n, 'KG'), out('Loading of equal batches', f('loading',{...v,load:v.total/n}), '%')]; } },
  { id: 'liquor', title: 'Liquor ratio', category: 'Dyeing and production', keywords: 'mlr bath water litres',
    fields: [CHOICE('mode', 'Find', [['water', 'Water for a ratio'], ['ratio', 'Ratio of a bath']]), KG('kg', 'Fabric weight', '450'), num('ratio', 'Liquor ratio 1 :', '6', { when: v => v.mode === 'water' }), num('litres', 'Water in the bath', '2700', { kind: 'volume', unit: 'l', when: v => v.mode === 'ratio' })],
    formula: 'Water in L = fabric KG × ratio', run: (v,f) => v.mode === 'water' ? [out('Water', f('bath',v), 'L'), out('Water', f('bath',v) / 1000, 'm³', 3)] : [{ ...out('Liquor ratio', v.litres / v.kg, ''), prefix: '1 : ' }] },
  { id: 'dosage', title: 'Dye and chemical dosage', category: 'Dyeing and production', keywords: 'recipe owf percent g/l grams auxiliaries stock solution',
    fields: [CHOICE('mode', 'Recipe in', [['owf', '% on fabric weight'], ['gl', 'g/L of the bath']]), KG('kg', 'Fabric weight', '450'), num('owf', 'Dye or chemical', '2', { suffix: '%', when: v => v.mode === 'owf' }), num('gl', 'Dye or chemical', '5', { suffix: 'g/L', when: v => v.mode === 'gl' }), num('ratio', 'Liquor ratio 1 :', '6', { when: v => v.mode === 'gl' }), num('stock', 'Stock solution', '', { suffix: 'g/L', optional: true, hint: 'Only when a dissolved stock is measured.' })],
    formula: '% recipe: KG × % ÷ 100. g/L recipe: litres × g/L ÷ 1000',
    run: (v,f) => { const kg = v.mode === 'owf' ? f('dosage',v) : f('bathDose',{volume:f('bath',v),gl:v.gl}); return [out('Dye or chemical', kg, 'KG', 4), out('Dye or chemical', kg * 1000, 'g'), v.mode === 'gl' && out('Bath', f('bath',v), 'L'), v.stock > 0 && out('Stock solution to add', f('solution',{kg,stock:v.stock}), 'L', 3)]; } },
  { id: 'concentration', title: '% ↔ g/L', category: 'Dyeing and production', keywords: 'concentration owf gpl convert ppm',
    fields: [CHOICE('mode', 'Convert', [['owf', '% on fabric to g/L'], ['gl', 'g/L to % on fabric']]), num('ratio', 'Liquor ratio 1 :', '6'), num('owf', 'On fabric weight', '2', { suffix: '%', when: v => v.mode === 'owf' }), num('gl', 'In the bath', '5', { suffix: 'g/L', when: v => v.mode === 'gl' })],
    formula: 'g/L = % × 10 ÷ liquor ratio', run: (v,f) => { const gl = v.mode === 'owf' ? f('strength',v) : v.gl; return [v.mode === 'owf' ? out('In the bath', gl, 'g/L', 3) : out('On fabric weight', f('fabricPercent',v), '%', 3), out('Same strength', gl * 1000, 'mg/L', 1)]; } },
  { id: 'dilution', title: 'Dilution', category: 'Dyeing and production', keywords: 'stock solution strength mix c1v1',
    fields: [num('strong', 'Strength of the stock', '100', { suffix: 'g/L' }), num('wanted', 'Strength wanted', '20', { suffix: 'g/L' }), num('volume', 'Volume wanted', '10', { kind: 'volume', unit: 'l' })],
    formula: 'Stock × its strength = volume wanted × strength wanted', check: v => v.wanted > v.strong && 'A dilution cannot be stronger than its stock.',
    run: (v,f) => { const stock = f('dilution',v); return [out('Stock solution', stock, 'L', 3), out('Water to add', v.volume - stock, 'L', 3)]; } },
  { id: 'water', title: 'Water requirement', category: 'Dyeing and production', keywords: 'baths fills rinse consumption litres per kg',
    fields: [KG('kg', 'Fabric weight', '450'), num('ratio', 'Liquor ratio 1 :', '6'), num('baths', 'Baths, with rinses', '5')], formula: 'Water = KG × ratio × number of baths',
    run: (v,f) => { const l = f('bath',v) * v.baths; return [out('Water', l, 'L', 0), out('Water', l / 1000, 'm³'), out('For one KG', v.ratio * v.baths, 'L')]; } },
  { id: 'recovery', title: 'Yield and recovery', category: 'Dyeing and production', keywords: 'output input fresh quality loss',
    fields: [KG('input', 'Issued', '500'), KG('output', 'Received back', '475', { zero: true })], formula: 'Recovery = received ÷ issued × 100',
    run: (v,f) => [out('Recovery', f('recovery',v), '%'), v.output <= v.input ? out('Loss', v.input - v.output, 'KG') : out('Gain', v.output - v.input, 'KG'), out(v.output <= v.input ? 'Loss' : 'Gain', Math.abs(pct(v.input - v.output, v.input)), '%')] },
  { id: 'process-loss', title: 'Process loss', category: 'Dyeing and production', keywords: 'dyeing finishing loss greige percentage',
    fields: [KG('greige', 'Greige', '500'), KG('dyed', 'After dyeing', '480'), KG('finished', 'After finishing', '465')], formula: 'Loss of a step = (before − after) ÷ before × 100',
    run: (v,f) => [out('Dyeing loss', f('loss',{before:v.greige,after:v.dyed}), '%'), out('Finishing loss', f('loss',{before:v.dyed,after:v.finished}), '%'), out('Total loss on greige', f('loss',{before:v.greige,after:v.finished}), '%'), out('Total loss', v.greige - v.finished, 'KG')] },
  { id: 'greige-needed', title: 'Greige needed for an order', category: 'Dyeing and production', keywords: 'requirement loss finished kg gross up',
    fields: [KG('finished', 'Finished fabric wanted', '1000'), PERCENT('dyeing', 'Dyeing loss', '4', LOSS), PERCENT('finishing', 'Finishing loss', '3', LOSS)], formula: 'Greige = finished ÷ (1 − dyeing loss) ÷ (1 − finishing loss)',
    run: (v,f) => { const dyed = f('beforeLoss',{...v,loss:v.finishing}), greige = f('beforeLoss',{finished:dyed,loss:v.dyeing}); return [out('Greige', greige, 'KG'), out('Dyed, before finishing', dyed, 'KG'), out('Total loss', greige - v.finished, 'KG')]; } },
  { id: 'shrinkage', title: 'Length and width shrinkage', category: 'Dyeing and production', keywords: 'shrink wash test spirality gsm change',
    fields: [num('l1', 'Length before', '50', { suffix: 'cm' }), num('l2', 'Length after', '48', { suffix: 'cm' }), num('w1', 'Width before', '50', { suffix: 'cm' }), num('w2', 'Width after', '47', { suffix: 'cm' }), num('gsm', 'GSM before', '', { kind: 'gsm', unit: 'gsm', optional: true })],
    formula: 'Shrinkage = (before − after) ÷ before × 100', note: 'A negative figure is growth.',
    run: (v,f) => [out('Length', f('shrinkage',{before:v.l1/100,after:v.l2/100}), '%'), out('Width', f('shrinkage',{before:v.w1/100,after:v.w2/100}), '%'), out('Area', f('areaShrinkage',{before:v.l1*v.w1/1e4,after:v.l2*v.w2/1e4}), '%'), v.gsm > 0 && out('GSM after', f('washedGsm',{gsm:v.gsm,before:v.l1*v.w1/1e4,after:v.l2*v.w2/1e4}), 'g/m²')] },
  { id: 'gsm-variation', title: 'GSM variation', category: 'Dyeing and production', keywords: 'tolerance deviation standard actual',
    fields: [num('want', 'Required GSM', '180'), num('got', 'Measured GSM', '186'), PERCENT('tolerance', 'Tolerance ±', '5')], formula: 'Variation = (measured − required) ÷ required × 100',
    run: (v,f) => { const d = f('gsmVariation',v), ok = Math.abs(d) <= v.tolerance + 1e-9; return [out('Variation', d, '%'), out('Difference', v.got - v.want, 'g/m²'), { label: 'Result', text: ok ? 'Within tolerance' : 'Outside tolerance', tone: ok ? 'good' : 'bad' }, { label: 'Allowed', text: `${+(v.want * (1 - v.tolerance / 100)).toFixed(1)} to ${+(v.want * (1 + v.tolerance / 100)).toFixed(1)} g/m²` }]; } },
  { id: 'efficiency', title: 'Efficiency and capacity use', category: 'Dyeing and production', keywords: 'production utilisation utilization hours running stoppage',
    fields: [KG('capacity', 'Capacity in this period', '6000'), KG('made', 'Actual production', '4800', { zero: true }), num('available', 'Hours available', '24', { kind: 'hours', unit: 'h' }), num('running', 'Hours running', '21', { kind: 'hours', unit: 'h' })],
    formula: 'Capacity use = production ÷ capacity. Efficiency compares with the hours the machine ran.', check: v => v.running > v.available && 'The running hours cannot exceed the available hours.',
    run: (v,f) => [out('Capacity use', f('loading',{load:v.made,capacity:v.capacity}), '%'), out('Running time', pct(v.running, v.available), '%'), out('Efficiency while running', f('efficiency',v), '%'), out('Production per hour', f('productionRate',v), 'KG/h')] },
  // ---- Yarn
  { id: 'count', title: 'Yarn count', category: 'Yarn', keywords: 'denier tex dtex decitex ne nm english metric cotton convert',
    fields: [CHOICE('system', 'Count system', Object.entries(COUNTS)), num('value', 'Count', '150')], formula: 'Denier = 9 × tex · Dtex = 10 × tex · Nm = 1000 ÷ tex · Ne = 590.54 ÷ tex',
    run: v => Object.entries(countsOf(texOf(v.system, v.value))).map(([key, value]) => out(COUNTS[key], value, '', 3)) },
  { id: 'yarn-need', title: 'Yarn consumption', category: 'Yarn', keywords: 'requirement knitting blend cones loss',
    fields: [KG('fabric', 'Greige fabric to knit', '1000'), PERCENT('share', 'Share of this yarn', '100', { zero: false, max: 100, inclusive: true, maxText: 'Enter 100% or less.' }), PERCENT('loss', 'Knitting loss', '2', LOSS), num('cone', 'Weight of one cone', '', { kind: 'weight', unit: 'kg', optional: true })],
    formula: 'Yarn = fabric × share ÷ (1 − loss)', run: (v,f) => { const kg = f('yarn',v); return [out('Yarn', kg, 'KG'), out('Loss', kg - v.fabric * v.share / 100, 'KG'), v.cone > 0 && out('Cones', Math.ceil(kg / v.cone - 1e-9), 'cones', 0)]; } },
  { id: 'yarn-length', title: 'Yarn length and weight', category: 'Yarn', keywords: 'cone metres count kg',
    fields: [CHOICE('mode', 'Find', [['length', 'Length of a weight'], ['weight', 'Weight of a length']]), CHOICE('system', 'Count system', Object.entries(COUNTS)), num('count', 'Count', '150'), KG('kg', 'Yarn weight', '1', { when: v => v.mode === 'length' }), MTR('m', 'Yarn length', '10000', { when: v => v.mode === 'weight' })],
    formula: 'Metres = grams × 1000 ÷ tex', run: (v,f) => { const tex = texOf(v.system, v.count); return v.mode === 'length' ? [out('Length', f('yarnLength',{kg:v.kg,tex}), 'MTR', 0), out('Length', f('yarnLength',{kg:v.kg,tex})/1000, 'km')] : [out('Weight', f('yarnWeight',{length:v.m,tex}), 'KG', 4), out('Weight', f('yarnWeight',{length:v.m,tex})*1000, 'g')]; } },
  // ---- General
  converter('length', 'Length', 'length', '1', 'm', 'inch cm mm metre yard feet convert'),
  converter('weight', 'Weight', 'weight', '1', 'kg', 'kilogram gram pound ounce tonne convert'),
  converter('volume', 'Volume', 'volume', '1', 'l', 'litre ml cubic metre gallon convert'),
  converter('area', 'Area', 'area', '1', 'm2', 'square metre yard feet sqm convert'),
  { id: 'temperature', title: 'Temperature', category: 'General', keywords: 'celsius fahrenheit kelvin convert', fields: [num('value', 'Temperature', '130', { any: true }), CHOICE('unit', 'Unit', Object.entries(TEMPERATURES))], formula: '°F = °C × 9 ÷ 5 + 32',
    check: v => temperature(v.unit, v.value).k < 0 && 'This is below absolute zero.', run: v => Object.entries(temperature(v.unit, v.value)).map(([key, value]) => out(TEMPERATURES[key], value, TEMPERATURES[key])) },
  { id: 'percentage', title: 'Percentage', category: 'General', keywords: 'percent change increase decrease share',
    fields: [CHOICE('mode', 'Find', [['of', 'X% of a number'], ['share', 'A as % of B'], ['change', 'Change from A to B']]), num('x', 'X', '5', { suffix: '%', any: true, when: v => v.mode === 'of' }), num('n', 'Number', '200', { any: true, when: v => v.mode === 'of' }), num('a', 'A', '50', { any: true, when: v => v.mode !== 'of' }), num('b', 'B', '200', { any: true, when: v => v.mode !== 'of' })],
    check: v => (v.mode === 'share' && v.b === 0 || v.mode === 'change' && v.a === 0) && 'The number to compare with cannot be zero.',
    run: v => v.mode === 'of' ? [out('Result', v.n * v.x / 100, '', 4), out('Number plus X%', v.n * (1 + v.x / 100), '', 4), out('Number minus X%', v.n * (1 - v.x / 100), '', 4)] : v.mode === 'share' ? [out('A is', pct(v.a, v.b), '% of B', 4)] : [out('Change', (v.b - v.a) / Math.abs(v.a) * 100, '%', 4), out('Difference', v.b - v.a, '', 4)] },
  { id: 'ratio', title: 'Ratio', category: 'General', keywords: 'blend split parts proportion mix', fields: [num('total', 'Total to divide', '100'), num('a', 'Part A', '60', { zero: true }), num('b', 'Part B', '40', { zero: true }), num('c', 'Part C', '', { optional: true })],
    formula: 'Each part = total × part ÷ sum of the parts', check: v => !(v.a + v.b + (v.c || 0) > 0) && 'Enter at least one part.',
    run: v => { const sum = v.a + v.b + (v.c || 0); return [['A', v.a], ['B', v.b], ['C', v.c]].filter(([, part]) => part > 0).map(([name, part]) => ({ ...out('Part ' + name, v.total * part / sum, '', 3), after: ` (${+pct(part, sum).toFixed(2)}%)` })); } },
  // ---- Costing
  { id: 'costing', title: 'Fabric price per KG, MTR and SQM', category: 'Costing', keywords: 'cost costing rate rupees price convert',
    fields: [CHOICE('basis', 'Price known per', [['kg', 'KG'], ['m', 'MTR'], ['sqm', 'SQM']]), num('price', 'Price', '400', { suffix: '₹' }), GSM(), WIDTH(), num('qty', 'Metres to price', '', { kind: 'length', unit: 'm', optional: true })],
    formula: 'Per MTR = per KG × GSM × width in m ÷ 1000', run: (v,f) => { const sqm = v.basis === 'kg' ? v.price * f('areaWeight',v) : v.basis === 'm' ? v.price / v.width : v.price; const m = sqm * v.width; return [out('Per KG', sqm / f('areaWeight',v), '₹'), out('Per MTR', m, '₹'), out('Per SQM', sqm, '₹'), v.qty > 0 && out('Total', m * v.qty, '₹')]; } },
  { id: 'cost-build', title: 'Fabric cost', category: 'Costing', keywords: 'costing yarn knitting dyeing finishing loss margin per kg',
    fields: [num('greige', 'Greige cost per KG', '260', { suffix: '₹', zero: true }), num('dyeing', 'Dyeing per KG', '70', { suffix: '₹', zero: true }), num('finishing', 'Finishing per KG', '25', { suffix: '₹', zero: true }), PERCENT('loss', 'Process loss', '6', LOSS), PERCENT('margin', 'Margin on cost', '10'), GSM(), WIDTH()],
    formula: 'Cost = (greige + dyeing + finishing) ÷ (1 − loss)', note: 'All charges are per KG of greige put in.',
    run: (v,f) => { const cost = f('cost',v), price = f('price',{cost,margin:v.margin}); return [out('Cost per finished KG', cost, '₹'), out('Price per KG', price, '₹'), out('Price per MTR', price * f('metreWeight',v), '₹'), out('Price per SQM', price * f('areaWeight',v), '₹')]; } },
];

export function customCalculators(active={}) {
  return Object.entries(active).filter(([,spec])=>spec.custom).map(([key,spec])=>({
    id:'custom-'+key+'-v'+spec.version,title:spec.name,category:'Custom',formula:spec.expression,note:spec.description,
    fields:Object.entries(spec.inputs).map(([name,unit])=>num(name,name,spec.sample[name],{any:true,suffix:unit})),
    run:(values,run)=>[out(spec.name,run(key,values),spec.output,spec.precision)],
  }));
}
export const startValues = calc => Object.fromEntries(calc.fields.map(field => [field.key, { value: String(field.start ?? ''), unit: field.unit }]));
export const shownFields = (calc, entry) => { const plain = Object.fromEntries(Object.entries(entry).map(([key, item]) => [key, item.value])); return calc.fields.filter(field => !field.when || field.when(plain)); };

/** The results for what is typed: {results} when complete, {errors} per field, {missing} while something is still empty. */
export function calculate(calc, entry, active={}) {
  const values = {}, errors = {}, fields = shownFields(calc, entry);
  let missing = false;
  for (const field of fields) {
    const text = String(entry[field.key]?.value ?? '').trim();
    if (field.options) { values[field.key] = text; continue; }
    if (!text) { if (!field.optional) missing = true; continue; }
    const number = Number(text);
    if (!Number.isFinite(number)) errors[field.key] = 'Enter a number.';
    else if (!field.any && (field.zero ? number < 0 : number <= 0)) errors[field.key] = field.zero ? 'Enter zero or more.' : 'Enter more than zero.';
    else if (field.max !== undefined && (field.inclusive ? number > field.max : number >= field.max)) errors[field.key] = field.maxText;
    else values[field.key] = field.kind ? number * UNITS[field.kind][entry[field.key].unit || field.unit][1] : number;
  }
  if (missing || Object.keys(errors).length) return { errors, missing };
  const problem = calc.check?.(values);
  if (problem) return { errors, problem };
  const applied=new Set();
  function run(key,inputs){
    if(active[key]?.version>1) applied.add(key);
    return formula(key,inputs,active);
  }
  let results;
  try { results=calc.run(values,run).filter(Boolean); }
  catch(error){return {errors,problem:error.message};}
  return results.some(item => !item.text && !Number.isFinite(item.value)) ? { errors, problem: 'These figures give no result.' } : { errors, results, applied:[...applied] };
}
const FEW = 1e-4;
/** A result as text: grouped digits, and small figures keep their first four digits. */
export function resultText({ value, unit, digits, text, prefix = '', after = '' }) {
  if (text) return text;
  const plain = value !== 0 && Math.abs(value) < FEW ? String(Number(value.toPrecision(4))) : Math.abs(value) < 1 && digits > 0 ? value.toLocaleString('en-IN', { maximumSignificantDigits: 4 }) : value.toLocaleString('en-IN', { maximumFractionDigits: digits });
  return unit === '₹' ? '₹ ' + value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : prefix + (plain === '-0' ? '0' : plain) + after + (unit ? (unit.startsWith('%') ? '' : ' ') + unit : '');
}
export function findCalculators(term) {
  const words = term.toLowerCase().split(/\s+/).filter(Boolean);
  return CALCULATORS.filter(calc => { const text = [calc.title, calc.category, calc.keywords, ...calc.fields.map(field => field.label)].join(' ').toLowerCase(); return words.every(word => text.includes(word)); });
}
