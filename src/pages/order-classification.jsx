import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/field';
import { DataTable } from '@/components/ui/data-table';
import { ErrorState, PageHeader, Panel } from '@/components/ui/panel';
import { WorkspaceBack } from '@/components/ui/workspace-navigation';
import { errorMessage, http } from '@/services/http/client';

const initial={scope:'customer',label:'',category:'domestic',evidence:''};
const labels={domestic:'Domestic',brand:'Brand',unclassified:'Unclassified'};
export default function OrderClassification() {
  const cache=useQueryClient();
  const [form,setForm]=useState(initial);
  const [page,setPage]=useState(1);
  const records=useQuery({queryKey:['order-classifications',page],queryFn:async ({signal})=>
    (await http.get('/workspaces/order-classification',{signal,params:{page,limit:30}})).data.data});
  const save=useMutation({mutationFn:()=>http.put('/workspaces/order-classification',form),
    onSuccess:()=>Promise.all(['order-classifications','unified-orders'].map(key=>cache.invalidateQueries({queryKey:[key]})))});
  const set=(key,value)=>setForm(current=>({...current,[key]:value}));
  return <>
    <PageHeader title="Order classification" actions={<WorkspaceBack fallback="/orders/pendency"/>}/>
    <p className="text-sm text-muted-foreground">Use an approved source to assign a customer or Order ID. An exact Order ID assignment takes priority over a customer assignment.</p>
    <Panel className="p-4">
      <form className="grid items-end gap-3 md:grid-cols-2" onSubmit={event=>{event.preventDefault();if(!save.isPending) save.mutate();}}>
        <Field label="Assignment applies to"><Select value={form.scope} onChange={e=>set('scope',e.target.value)}>
          <option value="customer">Customer name</option><option value="order">Order ID</option>
        </Select></Field>
        <Field label={form.scope==='order'?'Exact ERP Order ID':'Exact ERP customer name'} required>
          <Input maxLength={200} value={form.label} onChange={e=>set('label',e.target.value)}/>
        </Field>
        <Field label="Category"><Select value={form.category} onChange={e=>set('category',e.target.value)}>
          {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </Select></Field>
        <Field label="Verified source or approval reference" required><Input maxLength={400} value={form.evidence} onChange={e=>set('evidence',e.target.value)}/></Field>
        <div><Button loading={save.isPending} type="submit">Save assignment</Button></div>
        {save.isSuccess&&<p role="status" className="text-sm text-success">Assignment saved.</p>}
        {save.isError&&<ErrorState message={errorMessage(save.error)}/>}
      </form>
    </Panel>
    <DataTable title="Reviewed assignments" columns={[
      {key:'label',label:'Order or customer'},{key:'scope',label:'Applies to'},
      {key:'category',label:'Category',render:row=>labels[row.category]},
      {key:'evidence',label:'Evidence'},{key:'edit',label:'Edit',sortable:false,render:row=><Button size="sm" variant="outline" onClick={()=>setForm(row)}>Edit</Button>},
    ]} rows={records.data?.rows||[]} searchable={false} isLoading={records.isPending}
      error={records.isError?errorMessage(records.error):null} onRetry={records.refetch} emptyTitle="No classification assignments yet"
      serverPagination={{pagination:records.data?.pagination,onPageChange:setPage,allowAll:false}}/>
  </>;
}
