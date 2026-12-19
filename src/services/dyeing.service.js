import { http, legacyHttp } from '@/services/http/client';
import { fetchImportPage } from './import-report.service';

export const dyeingService = {
    // Used by the Dyeing Programs page; returns { rows, pagination } like yarnStock().
    dyeingPrograms(params = {}, signal) {
        return fetchImportPage(
            '/dyeing/fetch-dyeingprogram',
            'dyeingPrograms',
            'dyeing',
            params,
            signal
        );
    },

    // Used by Imports > Saved imports; preserves the same raw response shape as yarn.
    async fetchImportedDyeingPrograms(params = {}) {
        const { data } = await http.get('/dyeing/fetch-dyeingprogram', {
            params: { limit: 100, ...params },
        });
        return data?.data ?? {};
    },

    // Existing legacy endpoint retained unchanged; it is not in the supplied router.
    async updateDyeingProgram(payload) {
        const { data } = await legacyHttp.post('/updatedyeingprg', payload);
        return data;
    },
};
