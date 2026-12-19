// Order Book report columns → API fields (no app imports: also used by QA tools in Node).
/** Map Order Book report columns to API fields; numeric cells must be valid numbers. */
export function normalizeOrderBookRows(orders) {
  if (!Array.isArray(orders) || orders.length === 0) {
    throw new Error(
      'Choose an Order Book file containing at least one valid data row.'
    );
  }

  const numericFields = [
  'rate',
  'quantity',
  'upperGsm',
  'foamThickness',
  'evaThickness',
  'backerGsm',
  'shortClosedQty',
  'width',
  'amount',
];

const normalizedOrders = orders.map((row) => {
  const normalizedRow = {};

  const fieldMap = {
    'ORDER ID': 'orderId',
    LOCATION: 'location',
    'CUSTOMER GROUP CODE': 'customerGroupCode',
    'CUSTOMER NAME': 'customerName',
    'REF PO': 'refPO',
    'ORDER NUMBER': 'orderNumber',
    'ITEM ID': 'itemId',
    'ITEM NAME': 'itemName',
    'CUST. ITEM CODE': 'customerItemCode',
    PRODUCT: 'product',
    'RECEIVED DATE': 'receivedDate',
    'DELIVERY DATE': 'deliveryDate',
    RATE: 'rate',
    'QTY.': 'quantity',
    'UPPER GSM': 'upperGsm',
    'FOAM THICKNESS': 'foamThickness',
    'EVA THICKNESS': 'evaThickness',
    'BACKER GSM': 'backerGsm',
    'SHORT CLOSED QTY.': 'shortClosedQty',
    WIDTH: 'width',
    AMOUNT: 'amount',
    REMARK: 'remark',
    'STORE TYPE': 'storeType',
    'UPPER FABRIC NAME': 'upperFabricName',
    'LAMINATION UPPER': 'laminationUpper',
    'UPPER COLOR': 'upperColor',
    'FOAM DENSITY': 'foamDensity',
    'FOAM COLOR': 'foamColor',
    'EVA TYPE': 'evaType',
    'EVA COLOR': 'evaColor',
    'BACKER NAME': 'backerName',
    'LAMINATION BACKER': 'laminationBacker',
    'BACKER COLOR': 'backerColor',
    UOM: 'uom',
    'BRAND NAME': 'brandName',
    'LAMINATION DETAIL': 'laminationDetail',
    'PRODUCTION MONTH': 'productionMonth',
  };

  for (const [key, value] of Object.entries(row)) {
    const normalizedKey = key
      .trim()
      .replace(/\s+/g, ' ')
      .toUpperCase();

    const field = fieldMap[normalizedKey] || key;

    normalizedRow[field] =
      typeof value === 'string' ? value.trim() : value;
  }

  for (const field of numericFields) {
    const value = normalizedRow[field];

    // Preserve missing optional values.
    if (value === undefined || value === null || value === '') {
      continue;
    }

    const numericValue = Number(value);

    if (!Number.isFinite(numericValue)) {
      throw new Error(
        `Invalid numeric value "${value}" for ${field} in Order ID ${normalizedRow.orderId ?? 'unknown'}.`
      );
    }

    normalizedRow[field] = numericValue;
  }

  return normalizedRow;
});

  return normalizedOrders;
}
