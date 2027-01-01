import { useSearchParams } from 'react-router';
import { ArrowUpRight, Search } from 'lucide-react';
import { ContextLink } from '@/components/ui/workspace-navigation';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, PageHeader, Panel } from '@/components/ui/panel';
import { searchableReports, searchDestinations } from '@/constants/search-registry';
import { mayOpen } from '@/constants/access';
import { useAuth } from '@/hooks/useAuth';

export default function ReportCatalogue() {
  const [params,setParams]=useSearchParams();
  const {can,user}=useAuth();
  const query=params.get('q') || '';
  const group=params.get('group') || '';
  const available=searchableReports.filter(report=>mayOpen(report.path,user)&&(!report.access||can(report.access)));
  const categories=[...new Set(available.map(report=>report.workspace))];
  const matching=query.trim()?searchDestinations(query,user,available):available;
  const sections=categories.filter(name=>!group||group===name).map(name=>[name,matching.filter(report=>report.workspace===name)]).filter(([,reports])=>reports.length);
  const setFilter=(key,value)=>setParams(previous=>{
    const next=new URLSearchParams(previous);
    if (value) next.set(key,value);
    else next.delete(key);
    return next;
  },{replace:true,preventScrollReset:true});
  return <>
    <PageHeader title="Reports"/>
    <div className="flex flex-wrap gap-2">
      <div className="relative w-full sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true"/>
        <Input type="search" aria-label="Search reports" placeholder="Search reports" className="pl-9"
          value={query} onChange={event=>setFilter('q',event.target.value)}/>
      </div>
      <Select aria-label="Report category" className="w-full sm:w-auto" value={group} onChange={event=>setFilter('group',event.target.value)}>
        <option value="">All categories</option>
        {categories.map(name=><option key={name}>{name}</option>)}
      </Select>
    </div>
    {!sections.length && <EmptyState title="No matching reports" description="Try a different search or category."/>}
    {sections.map(([name,reports])=><section key={name} className="min-w-0">
      <h2 className="mb-2 text-base font-semibold">{name}</h2>
      <Panel className="grid divide-y divide-border md:grid-cols-2 md:divide-y-0">
        {reports.map(({title,path,description})=><ContextLink key={title} to={path} className="flex min-w-0 items-start gap-3 border-border p-3 hover:bg-muted/55 focus-visible:outline-offset-[-2px] md:border-b">
          <span className="min-w-0 grow"><span className="block text-sm font-medium">{title}</span>
            <span className="mt-1 block break-words text-xs text-muted-foreground">{description}</span></span>
          <ArrowUpRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true"/>
        </ContextLink>)}
      </Panel>
    </section>)}
  </>;
}
