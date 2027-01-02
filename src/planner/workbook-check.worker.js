import {read,utils} from 'xlsx';
import {orderedParts} from './workbook-parts.js';
self.onmessage=async({data:{files,kind}})=>{
  try{
    const meta=[];
    for(const [index,file] of files.entries()){
      const book=read(await file.arrayBuffer(),{sheets:['About'],sheetRows:1,cellStyles:false,cellText:false});
      const [version,department,batch]=utils.sheet_to_json(book.Sheets.About||{},{header:1})[0]||[];
      if(version!=='NATHCOLOR WORK FILE v1'||!batch)throw Error('Select the extracted workbook parts, or upload a standalone workbook by itself.');
      meta.push({kind:department,batch,index});
    }
    // The closing desk also owns its order-line file. Work to Do forwards
    // department workbooks through the normal server-side permission checks.
    const target=kind==='work'||(kind==='closing'&&meta[0].kind==='orderlines')?meta[0].kind:kind;
    self.postMessage({order:orderedParts(meta,target).map(x=>x.index)});
  }catch(error){self.postMessage({error:error.message});}
};
