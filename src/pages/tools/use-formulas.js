import {useQuery} from '@tanstack/react-query';
import {plannerRequest} from '@/services/http/http-errors';

export async function formulas(body) {
  const data=await plannerRequest('/api/system/formulas',body ? {
    method:'POST', headers:{'x-jki':'1','content-type':'application/json'},body:JSON.stringify(body)
  } : {});
  if(!data.ok) throw Error(data.error||'Unable to load formulas.');
  return data;
}
export function useFormulas(){
  return useQuery({queryKey:['admin-formulas'],queryFn:()=>formulas(),retry:false,gcTime:0,refetchInterval:30000});
}
