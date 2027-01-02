// Sequential requests bound the server's Excel worker queue to one job per export.
export async function downloadParts(href,kind,progress,request=fetch){
  const url=new URL(href);
  url.searchParams.set('parts','1');
  async function read(){
    const response=await request(url.href,{credentials:'same-origin'});
    if(response.ok&&response.headers.get('content-type')?.includes('sheet'))return response;
    const data=await response.json().catch(()=>null);
    if(response.ok&&data?.manifest&&!url.searchParams.has('part'))return data;
    throw Error(data?.error||'Download failed. Try again.');
  }
  const first=await read();
  if(!first.manifest)return {blob:await first.blob(),name:first.headers.get('content-disposition')?.match(/filename="?([^";]+)/i)?.[1]||kind+'.xlsx'};
  const {parts,snapshot}=first;
  if(!Number.isInteger(parts)||parts<2||parts>20)throw Error('Unexpected part count. Narrow the date range.');
  url.searchParams.set('snapshot',snapshot);
  const {Zip,ZipPassThrough}=await import('fflate');
  const blocks=[],zip=new Zip((error,bytes)=>{if(error)throw error;blocks.push(bytes);});
  let size=0;
  for(let i=1;i<=parts;i++){
    progress('Preparing workbook '+i+' of '+parts+'…');
    url.searchParams.set('part',i);
    const bytes=new Uint8Array(await (await read()).arrayBuffer());
    size+=bytes.length;
    if(bytes.length>20e6||size>80e6)throw Error('Export too large. Select a smaller range.');
    const file=new ZipPassThrough(kind+'-'+String(i).padStart(2,'0')+'-of-'+parts+'.xlsx');
    zip.add(file);file.push(bytes,true);
  }
  zip.end();
  return {blob:new Blob(blocks,{type:'application/zip'}),name:kind+'-'+snapshot.slice(0,10)+'.zip',parts};
}

export function orderedParts(meta,kind){
  const ids=new Set(),[snapshot,,count]=meta[0].batch.split('.');
  if(!/^[a-f0-9]{64}$/.test(snapshot)||meta.length>20||meta.length!==Number(count))throw Error('Select every workbook part from the same download.');
  for(const item of meta){
    const [id,part,total]=item.batch.split('.');
    if(item.batch!==[id,part,total].join('.')||item.kind!==kind||id!==snapshot||total!==count||!Number.isInteger(+part)||+part<1||+part>meta.length||ids.has(+part))
      throw Error('Mixed or duplicate parts. Select one complete set for this department.');
    ids.add(+part);
  }
  return meta.slice().sort((a,b)=>+a.batch.split('.')[1]-b.batch.split('.')[1]);
}

export async function uploadParts(files,upload,progress){
  const result={ok:true,updated:0,unchanged:0,skipped:0,invalid:0,details:[],errors:[],notes:[]};
  for(const [i,file] of files.entries()){
    progress('Saving workbook '+(i+1)+' of '+files.length+'…');
    let part;
    try{part=await upload(file);}catch(error){part={error:error.message};}
    if(!Number.isInteger(part?.updated)){
      result.ok=false;
      result.error=file.name+' stopped. '+(part?.error||'No acknowledgement.')+' Check the saved rows before retrying. Later parts were not sent.';
      break;
    }
    result.ok&&=part.ok;
    for(const name of ['updated','unchanged','skipped','invalid'])result[name]+=part[name]||0;
    for(const name of ['details','errors'])for(const row of part[name]||[])result[name].push({...row,lot:file.name+' · '+row.lot});
    for(const note of part.notes||[])result.notes.push(file.name+' · '+note);
    if(part.kept?.length)result.notes.push(file.name+' · Review conflicts by filing this part separately.');
  }
  return result;
}
