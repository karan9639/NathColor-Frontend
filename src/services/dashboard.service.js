import { http } from '@/services/http/client';

export const dashboardService = {
    async overview({signal} = {}) {
        const {data} = await http.get('/dashboard/overview',{params:{view:'operations'},signal});
        return data.data;
    },
    async throughput({signal,from,to} = {}) {
        const {data} = await http.get('/dashboard/throughput',{params:{from,to},signal});
        return data.data;
    },
    async issuedProgress({signal,from,to} = {}) {
        const {data} = await http.get('/dashboard/issued-progress',{params:{from,to},signal});
        return data.data;
    },
    async jobCardCounts({signal} = {}) {
        const {data} = await http.get('/dashboard/job-card-counts',{signal});
        return data.data;
    },
};
