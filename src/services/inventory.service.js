import { legacyHttp } from '@/services/http/client';
import { asRows } from '@/utils/format';

export const inventoryService = {
    async greigeStock() {
        const { data } = await legacyHttp.get('/gstock');
        return asRows(data);
    },
    async fabricMappings({signal} = {}) {
        const { data } = await legacyHttp.get('/greigestock', {params:{units:'all'},signal});
        return asRows(data);
    },
    async erpGreigeNames({signal} = {}) {
        const { data } = await legacyHttp.get('/greigeslist', {signal});
        if (Array.isArray(data) && data.every((v) => typeof v === 'string')) return data;
        return asRows(data).map((r) => String(r.ItemName ?? r.ERP_Name ?? r.FABRICNAME ?? '')).filter(Boolean);
    },
    async saveFabricMapping(source, ERP_Name, reason, addAlias=false, aliases=[], erpFabricId) {
        const { FabricName, sourceUnit, reviewToken } = source;
        const { data } = await legacyHttp.post('/greigestock', { FabricId:source.FabricId, erpFabricId, FabricName, ERP_Name, sourceUnit, reviewToken, confirmed:true, reason, addAlias, aliases });
        return data;
    },
};
