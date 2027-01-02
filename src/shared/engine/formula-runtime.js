// Shared by the planner and the Tools bundle. Only numbers, declared inputs,
// parentheses and four arithmetic operators are accepted. No code evaluation.
const dimensions = {
  KG:[1,0,0], MTR:[0,1,0], SQM:[0,2,0], GSM:[1,-2,0], 'KG/MTR':[1,-1,0],
  'KG/SQM':[1,-2,0], L:[0,0,1], 'L/KG':[-1,0,1], '%':[0,0,0], ratio:[0,0,0],
};
// Mass, length, volume, currency and elapsed time are independent dimensions.
for (const powers of Object.values(dimensions)) powers.push(0,0);
Object.assign(dimensions,{'₹/KG':[-1,0,0,1,0], '₹/MTR':[0,-1,0,1,0], '₹/SQM':[0,-2,0,1,0],
  'g/L':[1,0,-1,0,0], h:[0,0,0,0,1], 'KG/h':[1,0,0,0,-1],tex:[1,-1,0,0,0]});
export const units = Object.keys(dimensions);
const definition = (name, category, expression, output, inputs, sample, description, modules=['Tools'], policy='tool') =>
  ({name,category,expression,output,inputs,sample,description,modules,precision:6,rounding:'none',policy});
const production=['Tools','Requirements','Pre-plan','Dyeing Planner','Backer','Jobwork','Machine Plan','Issue Plan'];
const planning=['Dyeing Planner','Requirements','Pre-plan','Machine Plan','Issue Plan','Stock requirements','Reports'];
const extraRate=(name,standard)=>definition(name,'Planning','standard','%',{standard:'%'},{standard},
  'Extra weight for unverified dyeing requirements. Standard comes from planner settings. Keep between 0 and 50%.',
  [...planning,'Backer'],'extra');
const physical=(name,category,expression,output,inputs,sample,description)=>
  definition(name,category,expression,output,inputs,sample,description,['Tools'],'physical');
export const defaults = {
  backerExtra:{...extraRate('Backer extra weight',16),description:'Backer only. Standard inherits the applicable fabric, laminated or SQM allowance. Verified weights remain unchanged.'},
  lengthDifference:definition('Length balance','Production','planned - received','MTR',{planned:'MTR',received:'MTR'},{planned:100,received:95},
    'Signed shortage before acceptance or re-dye review.',['Finishing','Quality & Re-dye','Excel'],'protected'),
  toleranceMetres:definition('Allowed shortage','Production','planned * tolerance','MTR',{planned:'MTR',tolerance:'ratio'},{planned:100,tolerance:0.02},
    'Tolerance as a fraction from the plant settings. Review and disposition remain separate.',['Finishing','Quality & Re-dye'],'protected'),
  cost:definition('Finished cost','Costing','(greige + dyeing + finishing) / (1 - loss / 100)','₹/KG',{greige:'₹/KG',dyeing:'₹/KG',finishing:'₹/KG',loss:'%'},{greige:260,dyeing:70,finishing:25,loss:6},'Finished cost including process loss.'),
  price:definition('Selling price','Costing','cost * (1 + margin / 100)','₹/KG',{cost:'₹/KG',margin:'%'},{cost:375,margin:20},'Markup on the finished cost.'),
  efficiency:definition('Running efficiency','Production','made / (capacity * running / available) * 100','%',{made:'KG',capacity:'KG',running:'h',available:'h'},{made:4800,capacity:6000,running:21,available:24},'Output compared with capacity during running hours.'),
  productionRate:physical('Hourly production','Production','made / running','KG/h',{made:'KG',running:'h'},{made:4800,running:21},'Production per running hour.'),
  strength:physical('Bath concentration','Dyeing','owf * 10 / ratio','g/L',{owf:'%',ratio:'L/KG'},{owf:2,ratio:6},'Convert percent on fabric to grams per litre.'),
  fabricPercent:physical('Percent on fabric','Dyeing','gl * ratio / 10','%',{gl:'g/L',ratio:'L/KG'},{gl:5,ratio:6},'Convert concentration to percent on fabric.'),
  solution:physical('Stock solution','Dyeing','kg * 1000 / stock','L',{kg:'KG',stock:'g/L'},{kg:9,stock:100},'Volume of measured stock solution.'),
  bathDose:physical('Bath dosage','Dyeing','volume * gl / 1000','KG',{volume:'L',gl:'g/L'},{volume:2700,gl:5},'Weight from bath concentration.'),
  yarnLength:physical('Length of yarn','Yarn','kg * 1000000 / tex','MTR',{kg:'KG',tex:'tex'},{kg:10,tex:20},'Yarn length at a given linear density.'),
  yarnWeight:physical('Weight of yarn','Yarn','length * tex / 1000000','KG',{length:'MTR',tex:'tex'},{length:500000,tex:20},'Yarn weight at a given linear density.'),
  washedGsm:physical('Washed GSM','Fabric','gsm * before / after','GSM',{gsm:'GSM',before:'SQM',after:'SQM'},{gsm:180,before:1,after:0.94},'GSM after dimensional change with constant mass.'),
  areaShrinkage:definition('Area shrinkage','Fabric','(before - after) / before * 100','%',{before:'SQM',after:'SQM'},{before:1,after:0.94},'Area change after washing.'),
  gsmVariation:definition('GSM variation','Fabric','(got - want) / want * 100','%',{got:'GSM',want:'GSM'},{got:186,want:180},'Deviation from required GSM in the tolerance calculator.'),

  kgDifference:definition('Weight balance','Production','required - covered','KG',{required:'KG',covered:'KG'},{required:500,covered:425},
    'Signed difference before each workflow applies its status, tolerance and rounding rules.',['Dye-house Closing','Lot Making','Stock requirements','Inventory','Excel'],'protected'),
  balanceLength:definition('Length from remaining weight','Production','length * balance / planned','MTR',{length:'MTR',balance:'KG',planned:'KG'},{length:100,balance:25,planned:50},
    'Proportional metres remaining on a partially completed lot.',['Dye-house Closing','Excel'],'protected'),
  shortWeight:definition('Finishing shortage weight','Production','shortage * kg / length','KG',{shortage:'MTR',kg:'KG',length:'MTR'},{shortage:5,kg:50,length:100},
    'Applies after tolerance and order allocation review.',['Finishing','Quality & Re-dye'],'protected'),
  fabricExtra:extraRate('Fabric extra weight',16),
  laminateExtra:extraRate('Laminated extra weight',16),
  sqmExtra:extraRate('Square metre extra weight',18),
  dilution:definition('Dilution','Production','volume * wanted / strong','L',{volume:'L',wanted:'g/L',strong:'g/L'},{volume:100,wanted:5,strong:20},'Stock solution for the requested concentration.'),
  dosage:definition('Dye on weight of fabric','Production','kg * owf / 100','KG',{kg:'KG',owf:'%'},{kg:500,owf:2},'Dye or chemical weight from fabric KG.'),
  wasteLength:definition('Upper and backer length','Fabric','length * (1 + waste / 100)','MTR',{length:'MTR',waste:'%'},{length:100,waste:5},'Length for each layer with cutting waste.'),

  metreWeight:definition('Weight per metre','Fabric','width * gsm / 1000','KG/MTR',{width:'MTR',gsm:'GSM'},{width:1.5,gsm:180},'Use physical width in metres. Recorded ERP weights take precedence.',production,'physical'),
  areaWeight:definition('Weight per square metre','Fabric','gsm / 1000','KG/SQM',{gsm:'GSM'},{gsm:180},'Convert grams to kilograms per square metre.',production,'physical'),
  gsm:definition('GSM from a sample','Fabric','kg * 1000 / area','GSM',{kg:'KG',area:'SQM'},{kg:0.0018,area:0.01},'Use measured weight and area.',['Tools'],'physical'),
  width:definition('Fabric width','Fabric','kg * 1000 / (gsm * length)','MTR',{kg:'KG',gsm:'GSM',length:'MTR'},{kg:27,gsm:180,length:100},'Open fabric width in metres.',['Tools'],'physical'),
  area:definition('Area from length','Fabric','length * width','SQM',{length:'MTR',width:'MTR'},{length:100,width:1.5},'Area of open fabric.',['Tools'],'physical'),
  loading:definition('Machine loading','Production','load / capacity * 100','%',{load:'KG',capacity:'KG'},{load:450,capacity:500},'Normal capacity usage. Machine limits and approvals still apply.',['Tools','Dashboard','Machine Plan','Issue Plan','Dyeing Planner'],'physical'),
  allowance:definition('Fresh planning allowance','Planning','standard','KG',{base:'KG',standard:'KG'},{base:500,standard:15},'Extra KG on fresh ERP demand. Standard follows the saved margin curve. Must stay within 1–5% of base KG.',planning,'margin'),
  consumption:definition('Fabric consumption','Fabric','pieces * each * (1 + waste / 100)','MTR',{pieces:'ratio',each:'MTR',waste:'%'},{pieces:1000,each:1.2,waste:3},'Length including cutting waste.'),
  beforeLoss:definition('Required weight before loss','Production','finished / (1 - loss / 100)','KG',{finished:'KG',loss:'%'},{finished:480,loss:4},'Applied once per finishing and dyeing step in the greige calculator.'),
  loss:definition('Process loss','Production','(before - after) / before * 100','%',{before:'KG',after:'KG'},{before:500,after:480},'Weight lost as a percentage of the input.'),
  shrinkage:definition('Dimensional shrinkage','Fabric','(before - after) / before * 100','%',{before:'MTR',after:'MTR'},{before:1,after:0.96},'Length and width change after washing.'),
  batch:definition('Target batch size','Production','capacity * target / 100','KG',{capacity:'KG',target:'%'},{capacity:500,target:90},'Target for the batch estimator.'),
  bath:definition('Water per bath','Production','kg * ratio','L',{kg:'KG',ratio:'L/KG'},{kg:450,ratio:6},'Water for one bath at the selected liquor ratio.'),
  recovery:definition('Yield and recovery','Production','output / input * 100','%',{input:'KG',output:'KG'},{input:500,output:475},'Weight recovered from issued material.'),
  yarn:definition('Yarn requirement','Yarn','fabric * share / 100 / (1 - loss / 100)','KG',{fabric:'KG',share:'%',loss:'%'},{fabric:500,share:60,loss:4},'Yarn by blend share including production loss.'),
  laminate:definition('Laminated GSM','Fabric','upper + backer + film + glue','GSM',{upper:'GSM',backer:'GSM',film:'GSM',glue:'GSM'},{upper:180,backer:100,film:20,glue:5},'Total fabric and bonding layer mass per square metre.'),
};
const equal = (a,b) => a.every((v,i)=>v===b[i]);
const fail = message => { throw Error(message); };
const cache=new WeakMap();
export function compile(spec) {
  const {expression,inputs,output,precision,rounding}=spec;
  if (typeof expression!=='string'||expression.length>300||!expression.trim()) fail('Enter an expression of up to 300 characters.');
  if (!Number.isInteger(precision)||precision<0||precision>10||!['none','nearest','up','down'].includes(rounding)) fail('Check precision and rounding.');
  if (!units.includes(output)||!inputs||Array.isArray(inputs)||!Object.keys(inputs).length||Object.keys(inputs).length>12) fail('Choose units and 1 to 12 inputs.');
  for (const [key,unit] of Object.entries(inputs)) if (!/^[a-zA-Z][a-zA-Z0-9_]{0,30}$/.test(key)||key in Object.prototype||!units.includes(unit)) fail('Invalid input name or unit.');
  const tokens=expression.match(/\d+(?:\.\d+)?|[A-Za-z_]\w*|[^\s]/g) || [];
  if (tokens.length>100) fail('Simplify the expression.');
  let at=0;
  const code=[];
  function term(){
    const token=tokens[at++];
    if(token==='('){ const d=parse(0); if(tokens[at++]!==')') fail('Missing closing parenthesis.'); return d; }
    if(token==='-'){ const d=term(); code.push('negate'); return d; }
    if(/^\d/.test(token)){ code.push(Number(token)); return dimensions.ratio; }
    if(!token || !Object.hasOwn(inputs,token)) fail('Use only declared input names and arithmetic. Formula references are not allowed.');
    code.push({input:token}); return dimensions[inputs[token]];
  }
  function parse(min){
    let left=term();
    while(at<tokens.length){
      const op=tokens[at], level=['+','-'].includes(op)?1:['*','/'].includes(op)?2:0;
      if(level<=min) break;
      at++;
      const right=parse(level);
      if(level===1 && !equal(left,right)) fail('Add or subtract only matching units.');
      if(level===2) left=left.map((v,i)=>v+(op==='*'?1:-1)*right[i]);
      code.push(op);
    }
    return left;
  }
  const result=parse(0);
  if(at!==tokens.length) fail('Unexpected token. Use explicit multiplication.');
  if(!equal(result,dimensions[output])) fail('The expression does not produce the chosen output unit.');
  return code;
}

export function evaluate(spec,values){
  let code=cache.get(spec);
  if(!code){ code=compile(spec); cache.set(spec,code); }
  const stack=[];
  for(const token of code){
    if(typeof token==='number') stack.push(token);
    else if(typeof token==='object'){
      const value=values[token.input];
      if(!Number.isFinite(value)) fail('Enter a finite number for '+token.input+'.');
      stack.push(value);
    } else if(token==='negate') stack.push(-stack.pop());
    else {
      const b=stack.pop(), a=stack.pop();
      if(token==='/' && !b) fail('Division by zero.');
      const n=token==='+'?a+b:token==='-'?a-b:token==='*'?a*b:a/b;
      if(!Number.isFinite(n)) fail('Result outside numeric range.');
      stack.push(n);
    }
  }
  const n=stack[0], scale=10**spec.precision;
  const result=spec.rounding==='none'?n:Math[({nearest:'round',up:'ceil',down:'floor'})[spec.rounding]](n*scale)/scale;
  if(!Number.isFinite(result)) fail('Result outside numeric range.');
  return result;
}

export function formula(key,values,active={}){
  const base=defaults[key], spec=base?.policy==='protected'?base:active?.[key] || base;
  const n=evaluate(spec,values);
  if(base?.policy==='physical' && spec!==base){
    const standard=evaluate(base,values);
    if(Math.abs(standard-n)>1e-10*Math.max(1,Math.abs(standard))) fail('Physical conversion must preserve the standard result and scale.');
  }
  if(base?.policy==='extra' && (n<0 || n>50)) fail('Extra weight must be between 0 and 50%.');
  if(['price','cost','efficiency','dosage'].includes(key)&&n<0) fail('This calculation cannot be negative.');
  if(key==='dilution' && (n<0 || n>values.volume)) fail('Stock volume cannot exceed the requested volume.');
  if(base?.policy==='margin' && (n<values.base*0.01-1e-9 || n>values.base*0.05+1e-9)) fail('Planning allowance must be between 1% and 5%.');
  if(['beforeLoss','batch','bath','yarn','consumption','laminate','wasteLength'].includes(key) && n<=0) fail('This result must be positive.');
  return n;
}
export const widthMetres = (value,mm=false) => mm || value>300 ? value/1000 : value>20 ? value*0.0254 : Number(value);
export function fabricFactor(unit,gsm,width,active,mm=false) {
  if(!(gsm>0)) return 0;
  if(unit==='SQM') return formula('areaWeight',{gsm:Number(gsm)},active);
  if(unit!=='MTR'||!(width>0)) return 0;
  return formula('metreWeight',{gsm:Number(gsm),width:widthMetres(width,mm)},active);
}

// Utilization is a fraction in production and a percentage in the UI.
// Preserve exact boundary comparisons for approved loading limits.
export function loadRatio(load,capacity,active){
  const standard=load/capacity;
  if(!active?.loading || !(capacity>0)) return standard;
  const percent=formula('loading',{load,capacity},active);
  return percent===standard*100?standard:percent/100;
}
export function lengthDifference(planned,received){
  return formula('lengthDifference',{planned,received});
}
// Whole-lot decisions retain the original multiplication order at the
// boundary. Order-line evidence separately allows its existing 1e-9 epsilon.
export function belowFinishTolerance(planned,received,tolerance){
  return received < planned*(1-tolerance);
}
export function toleranceMetres(planned,tolerance){
  return formula('toleranceMetres',{planned,tolerance});
}
