// Every calculator against figures worked out by hand, and every pair of conversions there and back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CALCULATORS, CATEGORIES, calculate, findCalculators, resultText, startValues } from '../src/tools/calculators.js';
import { NE_TEX, UNITS, convert, countsOf, texOf } from '../src/tools/units.js';

const run = (id, values = {}) => {
  const calc = CALCULATORS.find(item => item.id === id), entry = startValues(calc);
  for (const [key, value] of Object.entries(values)) entry[key] = Array.isArray(value) ? { value: String(value[0]), unit: value[1] } : { ...entry[key], value: String(value) };
  return calculate(calc, entry);
};
const near = (actual, wanted, text) => assert.ok(Math.abs(actual - wanted) <= Math.abs(wanted) * 1e-6 + 1e-9, `${text}: ${actual} is not ${wanted}`);
const figures = (id, values, wanted) => { const { results, problem, errors } = run(id, values); assert.ok(results, id + ' ' + (problem || JSON.stringify(errors))); wanted.forEach((value, n) => value !== null && near(results[n].value, value, id + ' #' + n)); };

test('fabric', () => {
  // 180 g/m² × 1.5 m = 270 g for a metre; 100 KG are 370.37 m
  figures('kg-mtr', { width: [150, 'cm'] }, [100000 / 270, 270, 1000 / 270]);
  figures('kg-mtr', { mode: 'm', m: 100, width: [150, 'cm'] }, [27]);
  figures('gsm', { kg: 27, m: 100, width: [150, 'cm'] }, [180]);
  figures('gsm', { mode: 'sample', sample: [1.8, 'g'], area: [100, 'cm2'] }, [180, 180 / 33.905747]);
  figures('gsm', { mode: 'metre', metre: [270, 'g'], width: [1.5, 'm'] }, [180]);
  figures('kg-sqm', { kg: 90 }, [500]); figures('kg-sqm', { mode: 'sqm', sqm: 500 }, [90]);
  figures('mtr-sqm', { m: 100, width: [1.5, 'm'] }, [150]); figures('mtr-sqm', { mode: 'sqm', sqm: 150, width: [1.5, 'm'] }, [100]);
  figures('width', { kg: 27, m: 100 }, [150 / 2.54, 150]);
  figures('roll', { gross: 27.5, core: 0.5, width: [150, 'cm'], total: 1000 }, [27, 100, 150, 10]);
  figures('tubular', { flat: [75, 'cm'], trim: [2, 'cm'] }, [148 / 2.54, 148, 270, 266.4]);
  figures('tubular', { mode: 'open', flat: [148, 'cm'], trim: [2, 'cm'] }, [75 / 2.54, 75, 270, 266.4]);
  figures('consumption', { pieces: 1000, each: 1.2, extra: 5, width: [150, 'cm'] }, [1260, 340.2, 340.2]);
  figures('upper-backer', { m: 1000, extra: 5, uw: [150, 'cm'], bw: [150, 'cm'] }, [283.5, 189, 472.5, 1050]);
  figures('lamination', { width: [150, 'cm'] }, [315, 472.5, 472.5, 22.5]);
});
test('dyeing and production', () => {
  figures('loading', {}, [90, 50]); figures('loading', { lot: 550 }, [110, 50]);
  figures('batches', {}, [5, 450, 400, 80]); figures('batches', { total: 1800 }, [4]);
  figures('liquor', {}, [2700, 2.7]); figures('liquor', { mode: 'ratio' }, [6]);
  figures('dosage', {}, [9, 9000]); figures('dosage', { mode: 'gl', stock: 100 }, [13.5, 13500, 2700, 135]);
  figures('concentration', { ratio: 10 }, [2]); figures('concentration', { mode: 'gl', gl: 2, ratio: 10 }, [2]);
  figures('dilution', {}, [2, 8]);
  figures('water', {}, [13500, 13.5, 30]);
  figures('recovery', {}, [95, 25, 5]); figures('recovery', { output: 510 }, [102, 10, 2]);
  figures('process-loss', {}, [4, 3.125, 7, 35]);
  figures('greige-needed', { finished: 931.2 }, [1000, 960, 68.8]);
  figures('shrinkage', { gsm: 180 }, [4, 6, 9.76, 180 * 2500 / 2256]);
  figures('gsm-variation', {}, [100 / 30, 6]);
  assert.equal(run('gsm-variation').results[2].text, 'Within tolerance'); assert.equal(run('gsm-variation', { got: 189.1 }).results[2].text, 'Outside tolerance'); assert.equal(run('gsm-variation', { got: 189 }).results[2].text, 'Within tolerance');
  figures('efficiency', {}, [80, 87.5, 4800 / 5250 * 100, 4800 / 21]);
});
test('yarn', () => {
  near(NE_TEX, 590.5412, 'one Ne in tex');
  figures('count', {}, [150, 150 / 9, 1500 / 9, NE_TEX * 9 / 150, 60]);
  for (const system of ['denier', 'tex', 'dtex', 'ne', 'nm']) near(countsOf(texOf(system, 37))[system], 37, system);
  figures('yarn-need', { share: 60, loss: 4, cone: [2.5, 'kg'] }, [625, 25, 250]);
  figures('yarn-length', {}, [60000, 60]); figures('yarn-length', { mode: 'weight', m: 60000 }, [1, 1000]);
});
test('general and costing', () => {
  near(convert('length', 'in', 'cm', 1), 2.54, 'inch'); near(convert('length', 'yd', 'm', 1), 0.9144, 'yard'); near(convert('weight', 'lb', 'kg', 1), 0.45359237, 'pound'); near(convert('volume', 'm3', 'l', 1), 1000, 'm³');
  for (const [kind, units] of Object.entries(UNITS)) for (const unit of Object.keys(units)) near(convert(kind, unit, Object.keys(units)[0], convert(kind, Object.keys(units)[0], unit, 7)), 7, kind + unit);
  figures('temperature', {}, [130, 266, 403.15]); figures('temperature', { value: -40, unit: 'f' }, [-40, -40]);
  figures('percentage', {}, [10, 210, 190]); figures('percentage', { mode: 'share' }, [25]); figures('percentage', { mode: 'change', a: 200, b: 150 }, [-25, -50]);
  figures('ratio', { total: 500 }, [300, 200]); figures('ratio', { total: 120, a: 1, b: 2, c: 3 }, [20, 40, 60]);
  figures('costing', { width: [150, 'cm'], qty: 100 }, [400, 108, 72, 10800]); figures('costing', { basis: 'm', price: 108, width: [150, 'cm'] }, [400, 108, 72]); figures('costing', { basis: 'sqm', price: 72, width: [150, 'cm'] }, [400, 108, 72]);
  figures('cost-build', { greige: 260, dyeing: 70, finishing: 25, loss: 5.333333333333333, margin: 20, width: [1, 'm'] }, [375, 450, 81, 81]);
});
test('wrong or missing figures give a message and never a result', () => {
  assert.equal(run('kg-mtr', { gsm: 0 }).errors.gsm, 'Enter more than zero.'); assert.equal(run('kg-mtr', { kg: '' }).missing, true); assert.equal(run('kg-mtr', { kg: 'abc' }).errors.kg, 'Enter a number.');
  assert.equal(run('greige-needed', { dyeing: 100 }).errors.dyeing, 'Enter less than 100%.'); assert.equal(run('yarn-need', { share: 100 }).errors.share, undefined); assert.ok(run('yarn-need', { share: 101 }).errors.share);
  assert.ok(run('roll', { core: 30 }).problem); assert.ok(run('dilution', { wanted: 200 }).problem); assert.ok(run('percentage', { mode: 'share', b: 0 }).problem); assert.ok(run('temperature', { value: -300 }).problem); assert.ok(run('efficiency', { running: 30 }).problem);
  // A field that is not shown is not asked for.
  assert.ok(run('kg-mtr', { mode: 'm', kg: '' }).results);
});
test('every calculator opens with a complete example, and is found', () => {
  assert.equal(new Set(CALCULATORS.map(calc => calc.id)).size, CALCULATORS.length);
  for (const calc of CALCULATORS) { const { results } = calculate(calc, startValues(calc)); assert.ok(results?.length, calc.id); assert.ok(CATEGORIES.includes(calc.category)); for (const item of results) assert.ok(!/NaN|Infinity|undefined/.test(resultText(item)), calc.id); }
  for (const [term, id] of [['liquor', 'liquor'], ['denier', 'count'], ['backer', 'upper-backer'], ['shrink', 'shrinkage'], ['celsius', 'temperature'], ['g/l', 'dosage']]) assert.ok(findCalculators(term).some(calc => calc.id === id), term);
  assert.equal(resultText({ value: 1234567.891, unit: 'KG', digits: 2 }), '12,34,567.89 KG'); assert.equal(resultText({ value: 0.000001, unit: 't', digits: 6 }), '0.000001 t'); assert.equal(resultText({ value: 95, unit: '%', digits: 2 }), '95%');
});

test('active formulas apply to every linked calculator while inactive versions fall back', async()=>{
  const {defaults}=await import('../../nath-backend/src/jki-dyeing/app/src/engine/formula-runtime.js');
  const calc=CALCULATORS.find(c=>c.id==='greige-needed'),entry=startValues(calc);
  const active={beforeLoss:{...defaults.beforeLoss,version:2,expression:'finished * 1.1'}};
  const changed=calculate(calc,entry,active);
  assert.deepEqual(changed.applied,['beforeLoss']);
  assert.equal(changed.results[0].value,Number(entry.finished.value)*1.1*1.1);
  assert.notEqual(calculate(calc,entry).results[0].value,changed.results[0].value);
});

test('only active custom formulas become calculators with named inputs and output units',async()=>{
  const {customCalculators}=await import('../src/tools/calculators.js');
  const {defaults}=await import('../../nath-backend/src/jki-dyeing/app/src/engine/formula-runtime.js');
  const active={...defaults,cutting:{...defaults.consumption,custom:true,version:3}};
  const tools=customCalculators(active);
  assert.equal(tools.length,1);
  const result=calculate(tools[0],startValues(tools[0]),active);
  assert.equal(result.results[0].value,1236);
  assert.equal(result.results[0].unit,'MTR');
});

test('the dependency register matches the Tools calculators and cost changes propagate to all output units',async()=>{
  const {dependencies}=await import('../../nath-backend/src/jki-dyeing/app/src/server/formula-dependencies.js');
  const {defaults}=await import('../../nath-backend/src/jki-dyeing/app/src/engine/formula-runtime.js');
  const active=Object.fromEntries(Object.entries(defaults).map(([key,spec])=>[key,{...spec,version:2}]));
  for(const [key,spec] of Object.entries(active))for(const id of dependencies(key,spec).calculators){
    const calc=CALCULATORS.find(c=>c.id===id);
    assert.ok(calc,id);
    const choices=calc.fields.find(field=>field.key==='mode')?.options||[[null]];
    assert.ok(choices.some(([mode])=>{
      const values=startValues(calc);
      if(mode) values.mode.value=mode;
      if(id==="dosage") values.stock.value="100";
      if(id==="shrinkage") values.gsm.value="180";
      return calculate(calc,values,active).applied?.includes(key);
    }),key+' / '+id);
  }
  const calc=CALCULATORS.find(c=>c.id==='cost-build'),values=startValues(calc);
  const current=calculate(calc,values).results;
  const updated=calculate(calc,values,{...active,cost:{...active.cost,expression:'greige + dyeing + finishing'}}).results;
  assert.equal(updated[0].value,355);
  assert.ok(updated.every((r,i)=>r.value<current[i].value));
});
