import { legacyHttp } from '@/services/http/client';

export const toolsService = {
    /** The QR codes of a sheet of labels, as SVG text in the order of the values. */
    async qrCodes(items) {
        const { data } = await legacyHttp.post('/generate_qr', { items });
        return data.data;
    },
};
