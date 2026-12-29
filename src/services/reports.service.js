import { http, legacyHttp } from '@/services/http/client';

// Extract rows from API responses
function asRows(response) {
    const payload = response?.data ?? response;

    if (Array.isArray(payload)) {
        return payload;
    }

    if (Array.isArray(payload?.data)) {
        return payload.data;
    }

    if (Array.isArray(payload?.results)) {
        return payload.results;
    }

    if (Array.isArray(payload?.rows)) {
        return payload.rows;
    }

    return [];
}

export function mapLastUpdatedRows(apiRows) {
    return asRows(apiRows).map((row) => {
        const source = String(row.title ?? row.source ?? row.Source ?? '').trim();
        return {
          Report: source,
          kind: row.kind,
          reportDate: row.reportAsOf,
          status: row.status,
          importedOn: row.importedOn,
          LUD: row.lastUpdatedAt ?? row.LUD ?? null,
          USERNAME: row.importedBy ?? "—",
          REMARKS: row.count + " updated items",
        };
    });
}

export const reportsService = {
    async greigeRequisitionSummary({signal,owners}={}) {
        const { data } = await legacyHttp.get('/griegereqsummary',{params:{owners},signal});
        return asRows(data);
    },

    async greigeIssuedSummary({signal,owners}={}) {
        const { data } = await legacyHttp.get('/griegeissuedsummary',{params:{owners},signal});
        return asRows(data);
    },

    // LUD data comes dynamically from the backend
    async lud({ signal } = {}) {
        const { data } = await http.get('/user/fetch-last-updated', { signal });

        return mapLastUpdatedRows(data);
    },
};