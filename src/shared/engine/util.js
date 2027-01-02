// Small helpers shared by the planning engine - faithful ports of the v8 VBA helpers
// (SV / TrimX / NumOr / DateCell / ParseDMY / NormHead / NormLot / LotBase / SanKey / WRound ...).
// Dates are Excel serial numbers (whole days since 30-Dec-1899), exactly like the workbook.

export const EPOCH_MS = Date.UTC(1899, 11, 30);
const DAY_MS = 86400000;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function serialFromYMD(y, m, d) {
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH_MS) / DAY_MS);
}

export function dateOfSerial(s) {
  return new Date(EPOCH_MS + Math.floor(s) * DAY_MS);
}

export function weekdayOfSerial(s) {
  // 0 = Sunday ... 6 = Saturday
  return dateOfSerial(s).getUTCDay();
}

// tests only: JKI_TODAY=yyyy-mm-dd makes 'today' that day (like HOME Z8 of the Excel planner); not set = the real date
const FAKE_TODAY = (() => {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec((typeof process !== "undefined" && process.env && process.env.JKI_TODAY) || "");
  return m ? serialFromYMD(Number(m[1]), Number(m[2]), Number(m[3])) : 0;
})();

// Planner serials represent the plant wall clock even when the API host runs in UTC.
export const plantTimeZone = "Asia/Kolkata";
let tzFmt = null, lastMinute = null;
function clock(now) {
  // Asked thousands of times while one screen is prepared. Within a minute only the seconds move.
  const ms = Number(now), minute = Math.floor(ms / 60_000);
  if (lastMinute?.minute !== minute) lastMinute = { minute, ...readClock(now) };
  return { ...lastMinute, s: Math.floor((ms - minute * 60_000) / 1000) };
}
function readClock(now) {
  tzFmt ||= new Intl.DateTimeFormat("en-CA", { timeZone: plantTimeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit",
    minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  const p = {};
  for (const x of tzFmt.formatToParts(now)) p[x.type] = Number(x.value);
  return { y: p.year, m: p.month, d: p.day, h: p.hour % 24, mi: p.minute, s: p.second };
}

export function todaySerial(now = new Date()) {
  if (FAKE_TODAY && arguments.length === 0) return FAKE_TODAY;
  const c = clock(now);
  return serialFromYMD(c.y, c.m, c.d);
}

export function nowSerial(now = new Date()) {
  // date + time as an Excel serial (local time)
  const c = clock(now);
  const day = FAKE_TODAY && arguments.length === 0 ? FAKE_TODAY : serialFromYMD(c.y, c.m, c.d);
  return day + (c.h * 3600 + c.mi * 60 + c.s) / 86400;
}

const pad2 = (n) => (n < 10 ? "0" : "") + n;

// Displayed dates use DD/MM/YYYY; ISO and compact formats remain available for data values.
export function fmtDate(s, f = "dd-mmm-yy") {
  if (s === null || s === undefined || s === "" || !(Number(s) > 0)) return "";
  const t = dateOfSerial(Number(s));
  const y = t.getUTCFullYear(), m = t.getUTCMonth(), d = t.getUTCDate(), w = t.getUTCDay();
  const date = pad2(d) + "/" + pad2(m + 1) + "/" + y;
  switch (f) {
    case "ddmm": return pad2(d) + pad2(m + 1);
    case "dd-mmm":
    case "dd-mmm-yy":
    case "dd-mmm-yyyy":
    case "d mmmm yyyy": return date;
    case "ddd dd-mmm":
    case "ddd dd-mmm-yyyy": return DAYS[w] + " " + date;
    case "dddd dd-mmm":
    case "dddd dd-mmm-yyyy": return DAYS_LONG[w] + " " + date;
    case "dddd, dd-mmm-yyyy": return DAYS_LONG[w] + ", " + date;
    case "yyyy-mm-dd": return y + "-" + pad2(m + 1) + "-" + pad2(d);
    default: return date;
  }
}

export function fmtTime(serialWithTime) {
  // DD/MM/YYYY and the time of a date+time serial
  if (!(serialWithTime > 0)) return "";
  const day = Math.floor(serialWithTime);
  let mins = Math.round((serialWithTime - day) * 1440);
  if (mins >= 1440) mins = 1439;
  return fmtDate(day, "dd-mmm") + " " + pad2(Math.floor(mins / 60)) + ":" + pad2(mins % 60);
}

export function weekdayNum(s) {
  // "Sunday" -> 0 ... "Saturday" -> 6, anything else (None) -> -1
  const i = DAYS_LONG.findIndex((x) => x.toUpperCase() === String(s || "").trim().toUpperCase());
  return i;
}

// ---------------------------------------------------------------- text / numbers (VBA SV, TrimX, NumOr)
export function trimX(s) {
  // VBA Trim$ (spaces only) + collapse double spaces
  const t = String(s);
  // nearly every text is clean already
  if (t.charCodeAt(0) !== 32 && t.charCodeAt(t.length - 1) !== 32 && !t.includes("  ")) return t;
  return t.replace(/^ +| +$/g, "").replace(/ {2,}/g, " ");
}

export function sv(v) {
  // cell value -> trimmed text; blank / error -> ""
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") {
    if (!isFinite(v)) return "";
    return Number.isInteger(v) ? String(v) : String(v);
  }
  if (v instanceof Date) return String(serialOfJsDate(v));
  return trimX(String(v));
}

export function serialOfJsDate(d) {
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - EPOCH_MS) / DAY_MS);
}

export function numOr(v, dflt = 0) {
  // number in a cell (or numeric text) -> number, else dflt
  if (v === null || v === undefined || v === "") return dflt;
  if (typeof v === "number") return isFinite(v) ? v : dflt;
  if (typeof v === "boolean") return dflt;
  if (v instanceof Date) return serialOfJsDate(v);
  const t = String(v).replace(/,/g, "").trim();
  if (t === "" || !/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)) return dflt;
  const n = Number(t);
  return isFinite(n) ? n : dflt;
}

export function isYes(v) {
  const t = sv(v).toUpperCase();
  return t === "YES" || t === "Y";
}

// Excel ROUND: value taken to 15 significant digits, then rounded half away from zero (exact decimal arithmetic)
export function xround(x, n = 1) {
  if (typeof x !== "number" || !isFinite(x)) return x;
  if (x === 0) return 0;
  const neg = x < 0;
  // The same result without decimal text, unless the value lies so near a half that its 15 digits decide.
  if (n >= 0 && n <= 6) {
    const scale = 10 ** n, scaled = Math.abs(x) * scale, whole = Math.floor(scaled);
    if (scaled < 1e8 && Math.abs(scaled - whole - 0.5) > 1e-5) {
      const v = (scaled - whole > 0.5 ? whole + 1 : whole) / scale;
      return v === 0 ? 0 : neg ? -v : v;
    }
  }
  const s = Math.abs(x).toPrecision(15);
  let [mant, ex] = s.split("e");
  const exp = ex ? parseInt(ex, 10) : 0;
  const [ip, fp = ""] = mant.split(".");
  const digits = ip + fp;
  const pointPos = ip.length + exp; // decimal point position inside digits
  const keep = pointPos + n; // digits kept
  if (keep < 0) return 0;
  if (keep >= digits.length) {
    const v = Number(s);
    return neg ? -v : v;
  }
  const head = digits.slice(0, keep);
  const next = digits.charCodeAt(keep) - 48;
  let num = head.length ? BigInt(head) : 0n;
  if (next >= 5) num += 1n;
  let v;
  if (n >= 0) v = Number(num) / Math.pow(10, n);
  else v = Number(num) * Math.pow(10, -n);
  if (v === 0) return 0;
  return neg ? -v : v;
}

// VBA Trim(Str(x)) of a rounded kg: "0.7", "15", "120.5"
export function kgTxt(x) {
  const v = xround(x, 1);
  let s = String(v);
  return s;
}

// ---------------------------------------------------------------- dates in cells
export function dateCell(v) {
  // date / serial in a cell -> whole-day serial (20000 < serial < 80000), anything else -> 0
  if (v === null || v === undefined || v === "") return 0;
  if (v instanceof Date) return serialOfJsDate(v);
  if (typeof v === "number") return v > 20000 && v < 80000 ? Math.floor(v) : 0;
  if (typeof v === "string") {
    const t = v.trim();
    if (/^\d+(\.\d+)?$/.test(t)) {
      const n = Number(t);
      return n > 20000 && n < 80000 ? Math.floor(n) : 0;
    }
  }
  return 0;
}

export function monthNum(s) {
  const t = String(s).trim().toUpperCase();
  if (t.length < 3) return 0;
  const k = "JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC".indexOf(t.slice(0, 3));
  return k >= 0 && k % 3 === 0 ? k / 3 + 1 : 0;
}

const TIME_TAIL = String.raw`(?:[ T]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s*(?:AM|PM|Z|[+-]\d{2}:?\d{2}))?)?$`;
const ISO_DATE = new RegExp(String.raw`^(\d{4})-(\d{1,2})-(\d{1,2})`+TIME_TAIL,'i');
const DMY_DATE = new RegExp(String.raw`^(\d{1,2})[-/. ](\d{1,2}|[A-Za-z]{3,9})[-/. ](\d{4}|\d{2})`+TIME_TAIL,'i');
export function parseDMY(s) {
  // Reject impossible dates rather than rolling 31-Nov into 1-Dec.
  const t = String(s || "").trim();
  const iso = ISO_DATE.exec(t);
  const dmy = !iso && DMY_DATE.exec(t);
  if (!iso && !dmy) return 0;
  let y=Number(iso?iso[1]:dmy[3]);
  const m=iso?Number(iso[2]):(/^\d+$/.test(dmy[2])?Number(dmy[2]):monthNum(dmy[2]));
  const d=Number(iso?iso[3]:dmy[1]);
  if(!iso && dmy[3].length===2)y+=2000;
  if(y<1990||y>2100||m<1||m>12||d<1||d>31)return 0;
  const serial=serialFromYMD(y,m,d), date=dateOfSerial(serial);
  return date.getUTCFullYear()===y && date.getUTCMonth()+1===m && date.getUTCDate()===d?serial:0;
}

export function dateValue(v) {
  // a date field of the ERP: number / date -> serial (with fraction), text date -> serial, else 0
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return isFinite(v) ? v : 0;
  if (v instanceof Date) return serialOfJsDate(v);
  if (typeof v === "string") {
    const n = numOr(v, NaN);
    if (!isNaN(n)) return n;
    return parseDMY(v);
  }
  return 0;
}

export function maxDateOf(v) {
  // a date cell, or text with one or more dates "26-09-2026, 07-10-2026" -> latest date serial
  const d0 = dateCell(v);
  if (d0 > 0) return d0;
  if (v === null || v === undefined || typeof v !== "string") return 0;
  let best = 0;
  for (const part of v.split(",")) {
    const d = parseDMY(part);
    if (d > best) best = d;
  }
  return best;
}

// ---------------------------------------------------------------- keys
export function normHead(s) {
  // heading compare ignores case, spaces, dots, dashes, underscores and line breaks
  return String(s || "").toUpperCase().replace(/[ .\-_\n\r]/g, "");
}

export function sanKey(s) {
  return String(s).replace(/~/g, "-").replace(/\*/g, "x").replace(/\?/g, "_");
}

export function normLot(s) {
  // manual lot no. for matching: upper case, no spaces, canonical slash
  return String(s || "").replace(/\\/g, "/").replace(/[  \t\n]/g, "").toUpperCase();
}

export function lotBase(s) {
  // lot no. without the roll count in brackets: "5055/2 (10)" -> "5055/2"
  const t = normLot(s);
  let p = t.indexOf("(");
  const q = t.indexOf("[");
  if (q >= 0 && (p < 0 || q < p)) p = q;
  return p > 0 ? t.slice(0, p) : t;
}

export function unionLots(t, s) {
  // add the lots of s (", " list) to t, each lot once
  for (const x of String(s || "").split(", ")) {
    if (x && !(", " + t.toUpperCase() + ",").includes(", " + x.toUpperCase() + ",") && t.length < 1000) {
      t = t ? t + ", " + x : x;
    }
  }
  return t;
}

export function numIfNum(s) {
  // order numbers made only of digits go back as numbers (as in the ERP report)
  if (typeof s !== "string") return s;
  if (s.length === 0 || s.length > 15) return s;
  if (!/^[0-9]+$/.test(s)) return s;
  if (s.length > 1 && s[0] === "0") return s;
  return Number(s);
}

export function lineKey(oid, ono, col) {
  // order line key between TRACKER and the order lines: Order ID, else Order No. + colour
  return oid ? "I" + String(oid).toUpperCase() : "N" + (String(ono) + "|" + String(col)).toUpperCase();
}

// VBA Like-style wildcard -> RegExp ("?" one char, "*" any)
export function wild(pattern, flags = "is") {
  let out = "";
  for (const ch of pattern) {
    if (ch === "?") out += ".";
    else if (ch === "*") out += ".*";
    else out += ch.replace(/[.*+?^${}()|[\]\\\-]/g, "\\$&");
  }
  return new RegExp(out, flags);
}

export function shortCust(s) {
  // customer name without PVT / LTD words (machine blocks)
  let t = " " + s + " ";
  for (const w of ["PRIVATE LIMITED", "PVT. LTD.", "PVT.LTD.", "PVT LTD.", "PVT. LTD", "PVT LTD", "PRIVATE LTD",
    " LIMITED", " LTD.", " LTD", " PVT.", " PVT", " PRIVATE"]) {
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    t = t.replace(re, " ");
  }
  t = trimX(t);
  return t === "" ? s : t;
}

export function qtyTxt(q, uom) {
  if (uom === "PRS") return String(xround(q, 0));
  let s = xround(q, 1).toFixed(1);
  if (s.endsWith(".0")) s = s.slice(0, -2);
  return s;
}

const numberFormats = new Map();
export function fmtNum(x, dec = 0) {
  // "#,##0" style (Indian users read 1,234,567 fine in Excel default)
  const v = Number(x) || 0;
  let format = numberFormats.get(dec);
  if (!format) {
    format = new Intl.NumberFormat("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (Number.isInteger(dec)) numberFormats.set(dec, format);
  }
  return format.format(v);
}

export function cmpText(a, b) {
  // VBA vbTextCompare-like ordering (case-insensitive)
  const x = String(a).toUpperCase(), y = String(b).toUpperCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

// ---------------------------------------------------------------- v9: word rules on fabric names
// text with only A-Z and 0-9 kept ("BACKER TRICOT -25 GSM" -> "BACKERTRICOT25GSM")
export function alnum(s) {
  return String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

// rule "TRICOT + 25 GSM" -> ["TRICOT", "25GSM"]; "DOPE DYED" -> ["DOPEDYED"]
export function ruleParts(rule) {
  return String(rule ?? "").toUpperCase().split("+").map((p) => alnum(p)).filter(Boolean);
}

// every part is in the text; a part starting / ending with a digit must not touch another digit
// ("25GSM" matches "...TRICOT25GSM" but not "...125GSM")
export function ruleHit(textAlnum, parts) {
  if (!parts || parts.length === 0) return false;
  const isD = (ch) => ch >= "0" && ch <= "9";
  for (const p of parts) {
    let from = 0, ok = false;
    for (;;) {
      const i = textAlnum.indexOf(p, from);
      if (i < 0) break;
      const before = i > 0 ? textAlnum[i - 1] : "";
      const after = i + p.length < textAlnum.length ? textAlnum[i + p.length] : "";
      if (!(isD(p[0]) && before && isD(before)) && !(isD(p[p.length - 1]) && after && isD(after))) {
        ok = true;
        break;
      }
      from = i + 1;
    }
    if (!ok) return false;
  }
  return true;
}

// never-dyed rules on a fabric name. A fabric made of parts joined by "+" ("TETRON 2X2 170 GSM + TRICOT 25 GSM") is skipped
// only when a rule hits EVERY part - the tetron of that fabric still needs dyeing.
// v9.4: the colour a line is dyed in (lot colour, machines, lot key): a 'dyed as' rule (PRINT -> WHITE), else its own colour
// A Manual Lot No. nobody recorded is shown as N/A. N/A typed back (Excel, a form) means the same: no number, never an identity.
// A number that no report proves is shown with this mark; typed back it is the plain number again.
const UNVERIFIED = / \(unverified\)$/i;
export const typedLot = (v) => { const text = trimX(sv(v)).replace(UNVERIFIED, ""); return /^N\s*\/?\s*A$/i.test(text) ? "" : text; };
export const unverifiedLot = (lot) => lot?.checkedLot || (lot?.unverifiedLot ? lot.unverifiedLot + " (unverified)" : "");
export const shownLot = (v) => typedLot(v) || "N/A";
export function dyeCol(d) {
  return d && d.dye ? d.dye : d ? d.colour : "";
}
// RFD (ready for dyeing): prepared in the jet on the white machines without a dye colour, e.g. fabric printed later
export const isRFD = (colour) => /^(R\.?\s?F\.?\s?D\.?|READY (FOR|TO) DYE(ING)?)$/.test(String(colour ?? "").trim().toUpperCase());
export function notDyedHit(text, rules) {
  if (!rules || !rules.length) return false;
  const comps = String(text ?? "").toUpperCase().split("+").map((c) => alnum(c)).filter(Boolean);
  if (!comps.length) return false;
  return comps.every((c) => rules.some((parts) => ruleHit(c, parts)));
}

// working days back from a day (holidays / weekly off skipped): workBack(d, 2, isOff)
export function workBack(d, n, isOff) {
  let x = Math.floor(d);
  for (let k = 0; k < n; k++) {
    x--;
    while (isOff(x)) x--;
  }
  return x;
}

// Material identity: normalize only harmless case and whitespace differences.
// Do not remove punctuation, GSM, shade codes or infer fabric aliases.
// The same few thousand texts are compared again and again in one plan, so their results are kept (bounded).
const materialKeys = new Map();
export const batchMaterialKey = value => {
  const text = String(value ?? '');
  let key = materialKeys.get(text);
  if (key === undefined) {
    key = text.normalize('NFC').replace(/(?:&nbsp;|\s)+/gi, ' ').trim().toUpperCase();
    if (materialKeys.size >= 50000) materialKeys.clear();
    if (text.length <= 200) materialKeys.set(text, key);
  }
  return key;
};
