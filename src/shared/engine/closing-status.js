// The dye-house closing statuses: the one list behind every form, filter, report, workbook and API.
// A user sees one word. What is stored stays the pair the planner acts on (status + reason), because each word has its own
// consequence and closings of earlier versions must keep theirs:
//   DONE               dyed completely                       -> finishing
//   PART DONE          dyed in part                          -> finishing, the balance is planned again
//   HOLD               stopped                               -> waits until it is released
//   GREIGE NOT READY   no material                           -> its orders wait for greige
//   LAB DIP NOT OK     no approved shade                     -> the lot waits for the Lab Dip approval
//   SHADE NOT OK       dyed and rejected                     -> the same fabric again, first in the next plan
//   OTHER REASON       anything else, written in the remarks -> planned again
//   CLOSED             one order is not required any more    -> not planned again (order lines only)
// The screens use the same list: nath-frontend/src/constants/closing-status.js (a test compares both).
import { sv, trimX } from "./util.js";

export const CLOSING = [
  { key: "done", word: "DONE", status: "Done", line: "Done", reason: "" },
  { key: "part", word: "PART DONE", status: "Part done", line: "Part done", reason: "" },
  { key: "hold", word: "HOLD", status: "Not done", line: "Hold", reason: "Hold" },
  { key: "greige", word: "GREIGE NOT READY", status: "Not done", line: "Not done", reason: "Greige not ready" },
  { key: "labdip", word: "LAB DIP NOT OK", status: "Not done", line: "Not done", reason: "Lab dip not OK" },
  { key: "shade", word: "SHADE NOT OK – RE DYE", status: "Not done", line: "Not done", reason: "Shade not OK - re-dye" },
  { key: "other", word: "OTHER REASON", status: "Not done", line: "Not done", reason: "Other" },
  { key: "closed", word: "CLOSED", status: "", line: "Closed", reason: "" },
];
export const LOT_CLOSING = CLOSING.filter((c) => c.status), LOT_WORDS = LOT_CLOSING.map((c) => c.word), LINE_WORDS = CLOSING.map((c) => c.word);
const BY_KEY = new Map(CLOSING.map((c) => [c.key, c]));
export const closingOf = (key) => BY_KEY.get(key) || null;

const text = (v) => trimX(sv(v)), plain = (v) => text(v).toUpperCase().replace(/[^A-Z0-9]/g, "");
const SAME = new Map([...CLOSING.map((c) => [plain(c.word), c.key]), ...Object.entries({
  COMPLETE: "done", COMPLETED: "done", PART: "part", PARTIAL: "part", PARTLYDONE: "part", ONHOLD: "hold", HELD: "hold", OTHER: "other",
  CLOSE: "closed", NOTREQUIRED: "closed", CANCEL: "closed", CANCELLED: "closed" })]);
// Reasons of earlier versions that were a selection of their own. They are kept as the detail of OTHER REASON.
const OLD_REASONS = new Map(["Machine breakdown", "Dyes / chemicals not available", "Power / steam / water", "Time over"].map((r) => [plain(r), r]));
const SYSTEM = { HOLDDYEHOUSE: "hold", CLOSEDDYEHOUSE: "closed" }; // the lot reasons made from the order lines
const STARTS = [["HOLD", "hold"], ["GREIGENOTREADY", "greige"], ["LABDIP", "labdip"], ["SHADENOTOK", "shade"]];

function reasonKey(reason) {
  const r = plain(reason);
  if (!r || r === "HOLD") return "hold"; // a "Not done" that was saved without a reason
  return SYSTEM[r] || STARTS.find(([start]) => r.startsWith(start))?.[1] || "other";
}
// what is stored -> the key of its status; "" = nothing recorded
export function closingKey(status, reason = "") {
  const s = plain(status);
  return !s ? "" : s === "NOTDONE" ? reasonKey(reason) : SAME.get(s) || "";
}
// what was written behind the status itself: "Machine breakdown" of an earlier version, or the remark of one order
function detailOf(key, reason) {
  const own = BY_KEY.get(key)?.reason, r = text(reason);
  if (!r || !own || SYSTEM[plain(r)] || plain(r) === plain(own)) return "";
  const rest = r.toUpperCase().startsWith(own.toUpperCase()) ? r.slice(own.length) : "";
  return rest && (key !== "other" || /^\s*[-–:]/.test(rest)) ? rest.replace(/^[\s:–-]+/, "") : r;
}
export const closingDetail = (status, reason) => detailOf(closingKey(status, reason), reason);
// the stored reason of a status with its remark, so that the remark can never be read as another status
export const reasonWith = (key, detail) => BY_KEY.get(key).reason + (text(detail) ? ` - ${text(detail)}` : "");
export const closingWordOf = (status, reason = "") => BY_KEY.get(closingKey(status, reason))?.word || "";
// the word for lists, reports and messages, with the detail an earlier version recorded
export function closingText(status, reason = "") {
  const key = closingKey(status, reason), detail = detailOf(key, reason);
  return key ? BY_KEY.get(key).word + (detail ? ` – ${detail}` : "") : "";
}
// any spelling of a reason -> the reason the planner acts on; other reasons stay as written
export function closingReason(reason) {
  const key = SAME.get(plain(reason)), own = BY_KEY.get(key)?.reason;
  return own || OLD_REASONS.get(plain(reason)) || text(reason);
}

// A typed or selected status -> {key, status, line, reason}. "" = blank; null = not one of the statuses.
// `reason` belongs to files and requests of earlier versions, which sent "Not done" with its reason.
// `prior` = the pair recorded before: saving the same status again keeps the reason as it was recorded.
export function readClosing(value, { reason = "", prior = null } = {}) {
  const typed = text(value), p = plain(typed);
  if (!p) return { key: "", status: "", line: "", reason: "" };
  let key = SAME.get(p), why = "", exact = false;
  if (p === "NOTDONE") { why = closingReason(reason); key = reasonKey(why); exact = !!why; }
  else if (OLD_REASONS.has(p)) { key = "other"; why = OLD_REASONS.get(p); exact = true; }
  else if (!key) {
    // the word with its detail, as the reports write it: "OTHER REASON – Machine breakdown"
    const c = CLOSING.find((x) => x.reason && typed.toUpperCase().startsWith(x.word) && /^\s*[–:-]/.test(typed.slice(x.word.length)));
    if (!c) return null;
    const detail = typed.slice(c.word.length).replace(/^[\s:–-]+/, "");
    key = c.key; exact = true;
    // An earlier reason keeps its own words; any other text stays behind "Other", whatever it says.
    why = key === "other" && OLD_REASONS.has(plain(detail)) ? OLD_REASONS.get(plain(detail)) : reasonWith(key, detail);
    if (key === "other" && prior && detailOf(closingKey(prior.status, prior.reason), prior.reason) === detail) why = text(prior.reason);
  }
  const c = BY_KEY.get(key);
  if (!c) return null;
  if (!exact && c.reason && text(prior?.reason) && closingKey(prior.status, prior.reason) === key) why = text(prior.reason);
  return { key, status: c.status, line: c.line, reason: c.reason ? why || c.reason : "" };
}
// OTHER REASON says nothing by itself: the reason is written in the remarks
export const needsRemark = (c, remarks) => c?.key === "other" && !text(remarks) && !detailOf("other", c.reason);
export const REMARK_NEEDED = "OTHER REASON needs the reason in Remarks.";
// The hold-list reasons that end an order: closed by the dye house, or by the customer. A date, a stock report or a click on
// Release never plans such an order again; only correcting the closing (or the customer closure) does.
export const DYE_CLOSED = "Closed - dye house", CUSTOMER_CLOSED = "Customer short closed / cancelled";
export const isDyeClosed = (why) => sv(why).startsWith(DYE_CLOSED);
export const isClosure = (why) => isDyeClosed(why) || why === CUSTOMER_CLOSED;
export const releasable = (key) => ["hold", "greige", "labdip"].includes(key); // these wait, so they may have a release date
export const emptyCounts = () => Object.fromEntries([...CLOSING.map((c) => [c.key, 0]), ["blank", 0]]);
