import { useSearchParams } from 'react-router';
import { EmptyState, ErrorState, LoadingState, Panel } from '@/components/ui/panel';
import { LotRecord, useLot } from '@/planner/lot-detail';

// The address of one lot, for links, search results and QR codes.
export default function LotPage() {
  const [params] = useSearchParams(), day = params.get('day') || '', ref = params.get('ref') || '', data = useLot(day, ref);
  if (!ref) return <EmptyState title="Choose a lot" description="Open a lot from Production, Machine Plan or the search."/>;
  return <><h1 className="text-lg font-semibold">Lot {ref}</h1>{!data ? <LoadingState label="Loading the lot…"/> : !data.ok ? <ErrorState message={data.error}/> : <Panel className="p-4"><LotRecord lot={data.lot} onSaved={data.reload}/></Panel>}</>;
}
