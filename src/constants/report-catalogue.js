import { dyeingRequirementHref, plannerHref } from '../planner/navigation.js';
import { sourceHref } from './navigation.js';

// Each entry points to an existing view with its own query and export rules.
export const reportCatalogue=[
  ['Orders and customers',[
    ['Order Book','/orders/all','Original quantities, customers, purchase orders and delivery dates'],
    ['Customer Wise Order Pendency','/orders/pendency','Outstanding ERP demand and planning status'],
    ['Order lifecycle','/orders','Order details, allocations, actuals, quality and dispatch'],
    ['Domestic pending orders','/orders/pendency?classification=domestic','Outstanding requirements for reviewed Domestic assignments'],
    ['Brand pending orders','/orders/pendency?classification=brand','Outstanding requirements for reviewed Brand assignments'],
    ['Unclassified pending orders','/orders/pendency?classification=unclassified','Pending orders without a confirmed category'],
  ]],
  ['Planning',[
    ['Machine Plan',plannerHref('machine'),'Daily machine slots, batch weights and printable plan'],
    ['Dyeing requirement',dyeingRequirementHref,'Calculated dyeing demand, dye deadlines and saved allocations'],
    ['Planned lots',plannerHref('lots'),'Batch contents, weights and planned machine'],
    ['Pre-plan',plannerHref('preplan'),'FIRST, fixed dates and merchandiser requests'],
    ['Planning calendar',plannerHref('calendar'),'Future schedule and working days'],
    ['Issue Plan',plannerHref('issue'),'Issue-ready lots, stock shortages and review filters'],
    ['Holds and exceptions',plannerHref('holds'),'Held orders and applicable reasons'],
    ['Planning and production dashboard',plannerHref('dashboard'),'Machine utilization, workload, customers and progress'],
    ['Compare with Excel',plannerHref('compare'),'Compare the app plan with a supplied workbook'],
    ['Planning downloads',plannerHref('downloads'),'Excel plan, warehouse and department day packs'],
  ]],
  ['Production',[
    ['Live board',plannerHref('live'),'Current issued activity and next issued schedule'],
    ['Dyeing schedules','/dyeing-programs','Original ERP schedules'],
    ['Dyeing schedule summary','/reports/greige-requisition','Scheduled greige requirements'],
    ['Dyeing in progress','/production/in-progress','ERP stage activity by Job Card'],
    ['Job Cards issued','/reports/greige-issued','Issued counts and quantities by day'],
    ['Daily production records','/production/records','Recorded ERP stage and production data by date'],
    ['ERP activity','/production/tracker','ERP Job Card events and verified closure evidence'],
    ['MES production tracker',plannerHref('tracker'),'Issued allocations, dyeing actuals and closing'],
    ['MES work in progress',plannerHref('mes'),'Issued-day lots, batch times, greige trace, and machine events'],
    ['Job Card register','/job-cards','Open, partial, closed and review statuses with verified allocations'],
    ['Dye-house closing',plannerHref('closings'),'Done, Part Done, Not Done and unsent closing records'],
    ['Re-dye and metres short',plannerHref('redye'),'Rejection, reprocess and confirmed shortage requirements'],
    ['Machines and downtime',plannerHref('machines'),'Machine configuration and recorded downtime'],
  ]],
  ['Inventory and procurement',[
    ['Greige Stock U-2',sourceHref('greige-stock-u2'),'Current and historical U-2 balances'],
    ['Greige Stock U-3',sourceHref('greige-stock-u3'),'U-3 balances and ledger history'],
    ['Greige Stock comparison','/stock/greige','U-2 and U-3 inventory screens with unit-specific exports'],
    ['Yarn stock','/stock/yarn','Yarn balances by item and period'],
    ['Knitting PO planner','/unit3/po-planner','PO lines and completion status'],
    ['Reservations and shortages','/stock/greige?panel=commitments','Current greige availability and reserved material'],
    ['Unmatched fabrics','/tools/fabric-mapping?scope=issue','Fabrics requiring mapping for the issue day'],
  ]],
  ['Finishing and quality',[
    ['Finishing',plannerHref('finishing'),'Ready work, finishing actuals and work already finished'],
    ['Quality acceptance',plannerHref('quality'),'Measured acceptance, rejection and disposition'],
    ['Final fabric closure','/orders','Order-level final closure and outstanding checks'],
  ]],
  ['Dispatch',[
    ['Dispatch Register','/dispatch','Invoices, dates, customer, challan and quantities by unit'],
  ]],
  ['Sources and reconciliation',[
    ['Last Updated Dates','/reports/lud','Last successful ERP imports'],
    ['Import history and validation','/imports','Report receipts, saved row counts and upload results'],
    ['Planning data and reconciliation',plannerHref()+'#data-readiness','Pending data checks, draft review and verified clubs'],
    ['Pendency source and snapshots',sourceHref('pendency'),'Saved ERP source rows and upload history'],
    ['Open Job Cards source',sourceHref('job-cards-opening'),'Original open allocation lines and snapshots'],
    ['Closed Job Cards source',sourceHref('job-cards-closing'),'Original ERP closure evidence'],
    ['Jobwork source',sourceHref('jobwork'),'Imported customer material and work history'],
    ['Recipes',sourceHref('recipes'),'Imported dye recipe evidence'],
    ['Colour Master',sourceHref('colours'),'Imported shades and colour groupings'],
  ]],
];
