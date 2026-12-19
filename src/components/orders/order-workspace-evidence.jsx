import { DataTable } from '@/components/ui/data-table';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { formatDate, formatNumber } from '@/utils/format';
import { plannerHref } from '@/planner/navigation';
import { sourceHref } from '@/constants/navigation';
import { WorkspaceLink } from '@/pages/workspaces';

const componentColumns = [
  {key:'fabric',label:'Fabric'},{key:'colour',label:'Colour'},{key:'backer',label:'Backer'},
  {key:'fresh',label:'Reported requirement',render:row => row.present ? formatNumber(row.fresh) : '—'},
  {key:'balance',label:'Reported balance',render:row => row.present ? formatNumber(row.balance) : '—'},
  {key:'unit',label:'Unit'},{key:'reportAsOf',label:'Report date',render:row=>formatDate(row.reportAsOf)},
  {key:'review',label:'Evidence',render:row => row.review || (row.present ? 'Current report' : 'Retained from an earlier report')},
];
const plannerDate = value => value ? formatDate(new Date(Date.UTC(1899,11,30)+value*86_400_000).toISOString().slice(0,10)) : '—';

export function OrderWorkspaceEvidence({orderId,data}) {
  const query = '?orderId='+encodeURIComponent(orderId);
  const plannerQuery = '?q='+encodeURIComponent(orderId);
  const {rows=[],execution,latestReport} = data;
  const closure = execution?.closure;
  return <>
    <nav aria-label="Source reports for this order" className="flex flex-wrap gap-4 text-sm">
      <WorkspaceLink to={sourceHref('orders-book')+query}>Order Book</WorkspaceLink>
      <WorkspaceLink to={sourceHref('pendency')+query}>Pendency</WorkspaceLink>
      <WorkspaceLink to={sourceHref('dyeing-programs')+query}>Dyeing schedules</WorkspaceLink>
      <WorkspaceLink to={sourceHref('job-cards-opening')+query}>Open Job Card report</WorkspaceLink>
      <WorkspaceLink to={sourceHref('job-cards-closing')+query}>Closed Job Card report</WorkspaceLink>
      <WorkspaceLink to={'/dispatch'+query}>Dispatch</WorkspaceLink>
    </nav>
    <DataTable title="Outstanding requirements" description={latestReport ? 'Latest ERP report '+formatDate(latestReport) : undefined}
      columns={componentColumns} rows={rows} searchable={false}
      emptyTitle="No matching Pendency records" emptyDescription="Check the latest ERP report and its scope."/>
    {execution && <Panel id="final-closure">
      <PanelHeader title="Planning and MES" actions={<div className="flex gap-3 text-sm">
        <WorkspaceLink to={plannerHref('lots')+plannerQuery}>Planned lots</WorkspaceLink>
        <WorkspaceLink to={plannerHref('tracker')+plannerQuery}>Production allocations</WorkspaceLink>
      </div>}/>
      <div className="space-y-3 p-4 text-sm">
        {execution.stale && <p className="text-amber-800">Saved plan needs a refresh.</p>}
        {closure?.allocations > 0 && <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Fabric closure',closure.state],['Actual dyed KG',formatNumber(closure.dyedKg)],['Finished metres',formatNumber(closure.finishedMtr)],
            ['Final closure date',plannerDate(closure.finalFabricClosureOn)]].map(([label,value]) =>
            <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
        </dl>}
        {closure?.open?.length > 0 && <details><summary className="cursor-pointer font-medium">Outstanding production checks</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{closure.open.map((item,index) => <li key={index}>{item}</li>)}</ul></details>}
        {!!closure?.measuredComponents?.length && <DataTable title="Measured finishing" searchable={false} rows={closure.measuredComponents}
          columns={[{key:'component'},{key:'fabric'},{key:'colour'},{key:'measuredQty',label:'Finished quantity'},{key:'uom',label:'Unit'}]}/>}
        {!!closure?.acceptedComponents?.length && <DataTable title="Quality acceptance" searchable={false} rows={closure.acceptedComponents}
          columns={[{key:'component'},{key:'fabric'},{key:'acceptedQty',label:'Accepted quantity'},
            {key:'remainingQty',label:'Still to accept'},{key:'uom',label:'Unit'}]}/>}
        {execution.lots.length > 0 && <DataTable title={execution.draftOnly?"Draft Machine Plan":"Saved Machine Plan"} searchable={false} rows={execution.lots}
          columns={[{key:'ref',label:'Lot reference',render:row=><WorkspaceLink to={plannerHref('lots')+'?q='+encodeURIComponent(row.ref)}>{row.ref}</WorkspaceLink>},
            {key:'mc',label:'Machine'},{key:'date',label:'Planned date',render:row=>plannerDate(row.date)},{key:'kg',label:'Batch KG'},
            ...(execution.draftOnly ? [] : [{key:'stock',label:'U-2 stock'},{key:'availableKg',label:'Available KG'},{key:'reservedKg',label:'Allocated KG'},{key:'shortageKg',label:'Shortage KG'}])]}/>}
        {execution.commitments.length > 0 && <DataTable title="Issued allocations" searchable={false} rows={execution.commitments}
          columns={[{key:'refs',label:'Lot references'},{key:'manual_lots',label:'Manual lots'},{key:'plan_date',label:'Issued date',render:row=>plannerDate(row.plan_date)},{key:'plan_kg',label:'Planned KG'},{key:'status',label:'Dye-house status'}]}/>}
      </div>
    </Panel>}
  </>;
}
