import { isAllPageSize } from '@/utils/all-page-size';
import { http, legacyHttp } from '@/services/http/client';
import { asRows } from '@/utils/format';

export function normalizeSearch(query) {
    return String(query ?? '').trim().replace(/\s+/g, ' ');
}

function extractOrderRows(response) {
    const payload = response?.data ?? response;
    const nested = payload?.data ?? payload;

    const rows = Array.isArray(nested)
        ? nested
        : nested?.orderBooks
            ?? nested?.orders
            ?? nested?.orderBook
            ?? nested?.records
            ?? nested?.rows
            ?? nested?.results
            ?? nested?.items;

    return Array.isArray(rows)
        ? rows.filter((row) => row && typeof row === 'object')
        : asRows(nested);
}

import { normalizeOrderBookRows } from '@/utils/order-book-rows';
export { normalizeOrderBookRows };

export const ordersService = {
    /** Fetch the order book saved by POST /order/create-order. */
    async fetchOrderBook(page = 1, search = '', limit = 50, sorting = null, signal,owners) {
    const params = {
        owners,page,
        limit,
    };
    if (sorting?.key) {
        params.sortBy = sorting.key;
        params.sortDir = sorting.dir;
    }

    if (search.trim()) {
        params.search = normalizeSearch(search);
    }

    const { data: response } = await http.get(
        '/orderbook/fetch-order',
        { params, signal }
    );

    const payload = response?.data ?? response;

    const rows = extractOrderRows(response);

    const pagination =
        payload?.pagination ??
        response?.pagination ??
        {};

    return {
        rows,
        summary: payload?.summary ?? null,

        // Never derive "global pending" from only the visible 25/50/100 rows.
        totalPending: payload?.totalPending == null ? null : Number(payload.totalPending),
        totalMtr: payload?.totalMtr == null ? null : Number(payload.totalMtr),

        pagination: {
            totalEntries: Number(pagination.totalEntries ?? rows.length),
            totalPages: Number(pagination.totalPages ?? 1),
            currentPage: Number(pagination.currentPage ?? page),
            limit: isAllPageSize(pagination.limit ?? limit) ? 'all' : Number(pagination.limit ?? limit),

            hasNextPage: Boolean(
                pagination.hasNextPage ??
                (page < Number(pagination.totalPages ?? 1))
            ),

            hasPrevPage: Boolean(
                pagination.hasPrevPage ??
                (page > 1)
            ),
        },

        hasMore: Boolean(
            pagination.hasNextPage ??
            (page < Number(pagination.totalPages ?? 1))
        ),
    };
},

    /** Preserve legacy search endpoints for Domestic and Brand pending pages. */
    async searchOrders(menuKey, page, search) {
        if (menuKey === 'SearchOrdersPageKey') {
            return this.fetchOrderBook(page, search);
        }

        const params = { page, menuKey };
        if (search.trim()) params.search = normalizeSearch(search);
        const { data } = await legacyHttp.get('/searchorders', { params });
        const rows = asRows(data);
        return { rows, totalPending: data?.totalPending == null ? null : Number(data.totalPending), totalMtr: data?.totalMtr == null ? null : Number(data.totalMtr), hasMore: rows.length > 0 };
    },

    async fetchOrderSummary(orderId) {
      const {data} = await http.get(`/orderbook/${encodeURIComponent(orderId)}/summary`);
      return data?.data ?? data;
    },
};
