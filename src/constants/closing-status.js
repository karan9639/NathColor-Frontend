// The dye-house closing statuses of every form, filter and list. The server decides what each one does
// (nath-backend/src/jki-dyeing/app/src/engine/closing-status.js); a test there compares both lists.
export const CLOSING = [
  { key: 'done', word: 'DONE', tone: 'good', effect: 'Goes to Finishing.' },
  { key: 'part', word: 'PART DONE', tone: 'warn', effect: 'The dyed KG goes to Finishing. The balance is planned again.' },
  { key: 'hold', word: 'HOLD', tone: 'info', effect: 'Waits until it is released, then it is planned again.' },
  { key: 'greige', word: 'GREIGE NOT READY', tone: 'crit', effect: 'Waits for the greige, then it is planned again.' },
  { key: 'labdip', word: 'LAB DIP NOT OK', tone: 'crit', effect: 'Waits for the Lab Dip approval, then it is planned again.' },
  { key: 'shade', word: 'SHADE NOT OK – RE DYE', tone: 'crit', effect: 'The same fabric is dyed again, first in the next plan.' },
  { key: 'other', word: 'OTHER REASON', tone: 'warn', effect: 'Planned again.' },
  { key: 'closed', word: 'CLOSED', tone: '', effect: 'Closed for good. What is not dyed is never planned again.' },
];
const BY_KEY = Object.fromEntries(CLOSING.map(status => [status.key, status]));
// CLOSED ends one order, so it is offered in Order Lines only.
export const LOT_CLOSING = CLOSING.filter(status => status.key !== 'closed');
export const closingWord = key => BY_KEY[key]?.word || '';
export const closingTone = key => BY_KEY[key]?.tone || '';
export const closingEffect = key => BY_KEY[key]?.effect || '';
export const isDyed = key => key === 'done' || key === 'part';
export const canWait = key => ['hold', 'greige', 'labdip'].includes(key); // may have a release date
export const needsRemark = key => key === 'other';
export const BLANK = 'Blank / Not Recorded';
export const CLOSING_FILTERS = [['', 'All'], ...LOT_CLOSING.map(status => [status.key, status.word]), ['blank', BLANK]];
// "Not Done" of an earlier link is no status any more; such a link shows all lots.
export const closingFilter = value => [...new Set(String(value || '').split(',').filter(k=>k && CLOSING_FILTERS.some(([key])=>key === k)))].join(',');
// The status of an issued lot as the server read it. Blank means that nobody recorded one,
// also when a planning hold keeps the lot waiting: that is shown beside the status.
export const closingState = lot => lot.closingKey || 'blank';
