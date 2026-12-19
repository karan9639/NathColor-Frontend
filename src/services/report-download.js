import { http } from './http/client';

export async function downloadReport(path,params,fallbackName) {
  const {data,headers}=await http.get(path,{params,responseType:'blob'});
  const url=URL.createObjectURL(data);
  const anchor=document.createElement('a');
  anchor.href=url;
  anchor.download=headers['content-disposition']?.match(/filename="([^"]+)"/)?.[1] || fallbackName;
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
