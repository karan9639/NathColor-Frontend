// Read-only review helpers. Similar names are suggestions, never stock aliases.
export const reviewKey = value => String(value??'').normalize('NFC').trim().replace(/\s+/g,' ').replace(/(\d)\s*(?:''|[“”])/g, '$1"').toUpperCase();
export function issueMappingRequired(row) {
  return row?.mappingRequired===true && row.mark!=='OK' && row.tick!=='NO';
}
export function requiredFabricRows(issue) {
  if (!issue || issue.issued || !issue.greigeReport?.ok) return [];
  const groups=new Map();
  for (const row of issue.rows||[]) {
    if (!issueMappingRequired(row)) continue;
    const fabric=row.greigeFabric||row.fabric, key=row.fabricId ? JSON.stringify([reviewKey(row.fabricId),reviewKey(fabric)]) : reviewKey(fabric); if(!fabric||!key)continue;
    const group=groups.get(key)||{fabric,...(row.fabricId?{fabricId:row.fabricId}:{}),lots:0,kg:0,refs:[]};
    if (row.mappingConflict) group.mappingConflict=true;
    group.lots++; group.kg+=Number(row.greigeRequiredKg)||0; group.refs.push(row.ref); groups.set(key,group);
  }
  return [...groups.values()].map(r=>({...r,kg:Math.round(r.kg*1000)/1000})).sort((a,b)=>b.kg-a.kg||a.fabric.localeCompare(b.fabric));
}
const words=value=>new Set(String(value??'').toUpperCase().replace(/(\d)\s*(?:GSM|GRM|GM|G)\b/g,'$1').split(/[^A-Z0-9]+/).filter(t=>t&&!['FABRIC','GSM','GREIGE','KG','KGS','G','MESH'].includes(t)));
const idFields=['FabricId','fabricId','FabricID','fabricID','ERP_FabricId','erpFabricId','itemId','ItemId','itemCode','ItemCode'];
const aliasFields=['approvedAliases','erpIds','aliases','fabricAliases','searchAliases'];
export function fabricMappingSearchValues(row) {
  const values=[row?.FabricName,row?.ERP_Name,row?.Unit3_Name,row?.workbookERPName,
    ...idFields.map(field=>row?.[field]),
    ...aliasFields.flatMap(field=>Array.isArray(row?.[field])?row[field]:[]),
    ...(Array.isArray(row?.history)?row.history.flatMap(item=>[item?.before,item?.after]):[])];
  return [...new Set(values.flatMap(value=>Array.isArray(value)?value:[value])
    .filter(value=>(typeof value==='string'||typeof value==='number')&&String(value).trim())
    .map(value=>String(value).trim()))];
}
export function matchesFabricMappingSearch(row,search='') {
  const terms=search.trim().toUpperCase().split(/\s+/).filter(Boolean);
  if(!terms.length)return true;
  const hay=fabricMappingSearchValues(row).join(' ').toUpperCase();
  return terms.every(term=>hay.includes(term) || (/^[A-Z0-9-]+$/.test(term) && term.replace(/-/g,'').length>1 &&
    hay.replace(/[^A-Z0-9]/g,'').includes(term.replace(/-/g,''))));
}
export function matchesFabricMappingStatus(row,status='all') {
  if(status==='unmapped')return !row?.ERP_Name&&!row?.mappingConflict;
  if(status==='mapped')return !!row?.ERP_Name&&!row?.mappingConflict;
  if(status==='review')return !!row?.mappingConflict;
  return true;
}
export function erpFabricRecords(names=[],rows=[]) {
  const records=new Map();
  const add=(name,id='',aliases=[])=>{
    if(typeof name!=='string'||!reviewKey(name))return;
    const key=JSON.stringify([reviewKey(name),reviewKey(id)]),record=records.get(key)||{FabricName:name,ERP_Name:name,FabricId:'',aliases:[]};
    if(!record.FabricId&&(typeof id==='string'||typeof id==='number'))record.FabricId=String(id).trim();
    for(const alias of aliases)if(typeof alias==='string'&&alias.trim()&&reviewKey(alias)!==reviewKey(name)&&!record.aliases.includes(alias.trim()))record.aliases.push(alias.trim());
    records.set(key,record);
  };
  for(const item of names||[]) {
    if(typeof item==='string')add(item);
    else if(item&&typeof item==='object')add(item.ERP_Name||item.FabricName||item.ItemName||item.name,
      idFields.map(field=>item[field]).find(value=>typeof value==='string'||typeof value==='number')||'',
      fabricMappingSearchValues(item));
  }
  for(const row of rows||[]) {
    const id=idFields.map(field=>row?.[field]).find(value=>typeof value==='string'||typeof value==='number')||'';
    const aliases=[row?.FabricName,row?.FabricId,row?.Unit3_Name,row?.workbookERPName,
      ...(Array.isArray(row?.aliases)?row.aliases:[])];
    if(row?.sourceUnit==='U-3')add(row.FabricName,id,[row.ERP_Name,...aliases]);
    else if(row?.ERP_Name&&!row.mappingConflict){
      for(const name of [row.ERP_Name,...(row.approvedAliases||[])])add(name,'',aliases);
    }
  }
  const identified=new Set();
  for(const row of records.values())if(row.FabricId){
    const name=reviewKey(row.FabricName);
    identified.add(name);
    row.aliases.push(...(records.get(JSON.stringify([name,'']))?.aliases||[]));
  }
  return [...records.values()].filter(r=>r.FabricId||!identified.has(reviewKey(r.FabricName))).map(row=>({...row,aliases:[...new Set(row.aliases)]}))
    .sort((a,b)=>a.FabricName.localeCompare(b.FabricName));
}
export function searchErpFabricRecords(records,search='') {
  if(!search.trim())return [];
  return (records||[]).filter(row=>matchesFabricMappingSearch(row,search)).sort((a,b)=>{
    const query=reviewKey(search),aName=reviewKey(a.FabricName),bName=reviewKey(b.FabricName);
    return Number(bName===query)-Number(aName===query)||Number(bName.startsWith(query))-Number(aName.startsWith(query))||aName.localeCompare(bName);
  });
}
function similarity(a,b){
  if(!reviewKey(a)||!reviewKey(b))return 0;
  if(reviewKey(a)===reviewKey(b))return 1;
  const x=words(a),y=words(b),common=[...x].filter(t=>y.has(t));
  if(!common.some(t=>/[A-Z]/.test(t)))return 0;
  const nx=[...x].filter(t=>/^\d+$/.test(t)),ny=[...y].filter(t=>/^\d+$/.test(t));
  if(nx.length&&ny.length&&!nx.some(t=>ny.includes(t)))return 0;
  return 0.95*common.length/(x.size+y.size-common.length);
}
export function mappingCandidates(rows,target,search='',fabricId='') {
  if(!reviewKey(target))return [];
  return (rows||[]).map(row=>{
    const names=[row.FabricName,row.ERP_Name,row.Unit3_Name,...(row.approvedAliases||[])];
    const exactId=fabricId && [row.FabricId,...(row.erpIds||[])].some(id=>reviewKey(id)===reviewKey(fabricId));
    return {...row,score:exactId?2:Math.max(0,...names.map(n=>similarity(target,n)))};
  }).filter(row=>search.trim()?matchesFabricMappingSearch(row,search):row.score>=0.45)
    .sort((a,b)=>b.score-a.score||Number(!!a.retainedStock)-Number(!!b.retainedStock)||Number(b.currentStock||0)-Number(a.currentStock||0)||String(a.FabricName).localeCompare(String(b.FabricName)));
}
