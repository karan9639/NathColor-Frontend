const JET_NUMBERS = Array.from({ length: 30 }, (_, i) => i + 1);
const STENTERS = ['ST-1', 'ST-2', 'ST-3', 'ST-4'];
// Stations of the same scan screen whose form is the department's own entry of the whole lot (planner/lot-action.jsx).
const LOT_MAKING = { slug: 'lot-making', act: 'lotmaking', title: 'Lot Making', description: 'Record that the lot is made. The Manual Lot No. may follow later.', fields: [] };
const LAB_DIP = { slug: 'lab-dip', act: 'labdip', title: 'Lab dip', description: 'Record the shade result of a lot.', fields: [] };
const BATCH = { slug: 'batch-times', act: 'batch', title: 'Batch times', description: 'Record when the machine started and ended this lot.', fields: [] };
const CLOSING = { slug: 'dye-closing', act: 'closing', title: 'Dye-house closing', description: 'Record what was dyed, or why the lot was not dyed.', fields: [] };
export const FINISHED = { slug: 'finished', act: 'finishing', title: 'Finished', description: 'Record the finished metres of a lot and close it.', fields: [] };
export const STAGES = [
    {
        slug: 'dyes-issue',
        act: 'dyes',
        title: 'Chemical issue',
        description: 'Record when dyes and chemicals are issued to a lot. Dyeing starts later, in MES.',
        endpoint: '/update_dyes_chem',
        doneKey: 'DYESCHEMISSUEDATE',
        fields: [{ name: 'dyeschemissuedate', label: 'Issue date & time', type: 'datetime', required: true }],
    },
    {
        slug: 'jet-loading',
        act: 'jet',
        title: 'Jet loading',
        description: 'Record the jet a lot is loaded into. MES Start is recorded separately.',
        endpoint: '/jet_loading',
        doneKey: 'JETLOADINGDATE',
        fields: [
            { name: 'jetloadingdate', label: 'Loading date & time', type: 'datetime', required: true },
            { name: 'jetno', label: 'Jet number', type: 'select', options: JET_NUMBERS.map((n) => `J-${n}`), required: true },
        ],
    },
    {
        slug: 'rope-opener',
        act: 'rope',
        title: 'Rope opening',
        description: 'Record rope opening after unloading from jet.',
        endpoint: '/rope_opener',
        doneKey: 'ROPEOPENERDATE',
        fields: [{ name: 'ropeopenerdate', label: 'Rope opening date & time', type: 'datetime', required: true }],
    },
    {
        slug: 'heat-setting',
        act: 'heat',
        title: 'Heat setting',
        description: 'Record heat setting on a stenter.',
        endpoint: '/heatsetting',
        doneKey: 'HEATSETTINGDATE',
        fields: [
            { name: 'heatsettingdate', label: 'Heat setting date & time', type: 'datetime', required: true },
            { name: 'stenter_no', label: 'Stenter', type: 'select', options: STENTERS, required: true },
        ],
    },
    {
        slug: 'stenter-loading',
        act: 'finish',
        title: 'Stenter loading',
        description: 'Record each stenter pass. The lot is finished in the Finishing report.',
        endpoint: '/finishing',
        doneKey: 'FINISHINGDATE',
        fields: [
            { name: 'finishingdate', label: 'Finishing date & time', type: 'datetime', required: true },
            { name: 'stenter_no', label: 'Stenter', type: 'select', options: STENTERS, required: true },
        ],
    },
];
const stage = act => STAGES.find(item => item.act === act);
// Every station of the scan screen, in the order of the process.
export const SCAN_STATIONS = [LOT_MAKING, LAB_DIP, stage('dyes'), stage('jet'), BATCH, CLOSING, stage('rope'), stage('heat'), stage('finish'), FINISHED];
export const stationPath = station => '/production/' + station.slug;
export const stationsOf = user => SCAN_STATIONS.filter(station => user?.stations?.includes(station.act));
const LAST = 'nathcolor:station';
export const lastStation = () => { try { return localStorage.getItem(LAST) || ''; } catch { return ''; } };
export const rememberStation = slug => { try { localStorage.setItem(LAST, slug); } catch { /* private window: the first station opens */ } };
