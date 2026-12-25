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
        const { data } = await legacyHttp.get('/greigeslist', {params:{records:1},signal});
        if (Array.isArray(data)) return data;
        return asRows(data).map((r) => String(r.ItemName ?? r.ERP_Name ?? r.FABRICNAME ?? '')).filter(Boolean);
    },
    // addAlias=true (default) keeps every saved ERP name and adds this one; false replaces the mapping.
    async saveFabricMapping(source, ERP_Name, reason, addAlias=true, aliases=[], erpFabricId, specToken, verifySpecs=false) {
        const { FabricName, sourceUnit, reviewToken } = source;
        const { data } = await legacyHttp.post('/greigestock', { FabricId:source.FabricId, erpFabricId, specToken, FabricName, ERP_Name, sourceUnit, reviewToken, confirmed:true, verifySpecs, reason, addAlias, replace:!addAlias, aliases });
        return data;
    },
};
