import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { toolsService } from '@/services/tools.service';
import { errorMessage } from '@/services/http/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { PageHeader, Panel } from '@/components/ui/panel';

export default function RefreshCachePage() {
    const client = useQueryClient();
    const {isAdmin} = useAuth();
    const saving = useRef(false);
    const [busy,setBusy] = useState(false);
    const [result,setResult] = useState(null);

    async function refresh() {
        if (saving.current) return;
        saving.current=true;
        setBusy(true);
        setResult(null);
        try {
            if (isAdmin) await toolsService.flushCache();
            await client.invalidateQueries({}, {throwOnError:true});
            setResult({message:'Reports refreshed.'});
        } catch (error) {
            setResult({error:true,message:errorMessage(error)});
        } finally {
            saving.current=false;
            setBusy(false);
        }
    }

    return <>
        <PageHeader title="Refresh Data" description="Reload reports after an ERP import."/>
        <Panel className="max-w-xl">
            <div className="flex flex-col items-start gap-4 p-5">
                <Button size="lg" loading={busy} onClick={refresh}>
                    <RefreshCw aria-hidden="true"/>
                    {busy?'Refreshing…':'Refresh now'}
                </Button>
                {result && <p role={result.error?'alert':'status'} className={'text-sm '+(result.error?'text-danger':'text-success')}>{result.message}</p>}
            </div>
        </Panel>
    </>;
}
