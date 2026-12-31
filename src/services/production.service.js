import { legacyHttp } from '@/services/http/client';
import { asRows } from '@/utils/format';

export const productionService = {
    // Job Card number, Manual Lot No. or lot ref -> the ERP card lines and the issued lots they are dyed in
    async findLots(query,page) {
        const {data}=await legacyHttp.get('/searchjobcard',{params:{jobcard_number:query,paged:1,page}});
        return data.data;
    },
    async searchJobCard(value) {
        const { data } = await legacyHttp.get('/searchjobcard', { params: { jobcard_number: value, lots: 1 } });
        const found = data?.data ?? data;
        return { cards: asRows(found?.cards ?? found), lots: found?.lots ?? [] };
    },
    /** A scanned code can hold more than one identity: the first one that is known answers. */
    async searchScanned(values) {
        let found = { cards: [], lots: [], value: values[0] };
        for (const value of values) {
            const next = await this.searchJobCard(value);
            if (next.lots.length) return { ...next, value };
            if (next.cards.length && !found.cards.length) found = { ...next, value };
        }
        return found;
    },
    async submitStage({ endpoint, payload }) {
        const { data } = await legacyHttp.post(endpoint, payload);
        return data;
    },
    async productionStages({owners,page=1,limit=50,status='ALL',signal}={}) {
        const {data}=await legacyHttp.get('/production_stages',{params:{owners,paged:1,page,limit,status},signal});
        return data?.data??{rows:[],summary:{},pagination:{currentPage:page,limit,totalEntries:0,totalPages:1}};
    },
    async tracker({ owners,page = 1, limit = 50, status = 'All', search = '', signal } = {}) {
        const { data } = await legacyHttp.get('/vtracker', {
            params: { owners,paged: 1, page, limit, status, search }, signal,
        });
        return data?.data ?? { rows: [], summary: {}, pagination: { totalEntries: 0, totalPages: 1, currentPage: page, limit } };
    },
    async knittingPOLines({page=1,limit=50,filters={},signal}={}) {
        const {data}=await legacyHttp.get('/knitting/po-lines',{
            params:{paged:1,page,limit,basis:filters.basis||'PO_DATE',from:filters.from||'',to:filters.to||'',search:filters.search||'',status:filters.status||'ALL'},signal,
        });
        const payload = data?.data;
        if (!Array.isArray(payload?.rows) || !payload?.pagination || typeof payload?.summary !== 'object') {
            throw new Error('Incompatible Unit-3 PO Planner API response. Confirm the Railway backend supports GET /api/v1/knitting/po-lines?paged=1.');
        }
        return payload;
    },
    async records({ signal } = {}) {
        const { data } = await legacyHttp.get('/vrecords', { signal });
        return asRows(data);
    },
};
