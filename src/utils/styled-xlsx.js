import { strToU8, zipSync } from 'fflate';
import { isCalendarDate, nowLocalDateTime } from './plant-date.js';

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
// Control characters are not allowed in XML. Excel limits one cell to 32,767 characters.
const esc = value => String(value).slice(0, 32767).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f￾￿]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function columnLetters(index) {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name;
  return name;
}
const serial = (y, m, d, seconds = 0) => Date.UTC(y, m - 1, d) / 86400000 + 25569 + seconds / 86400;

/** Value and style for one cell: 1 text, 2 whole number, 3 decimal, 4 date, 5 date and time. */
export function excelCell(value, numeric = false, identifier = false) {
  if (value === null || value === undefined || value === '') return null;
  if (identifier) return { text: String(value) };
  if (typeof value === 'boolean') return { text: value ? 'Yes' : 'No' };
  if (typeof value === 'object') return { text: JSON.stringify(value) };
  if (typeof value === 'number') return Number.isFinite(value) ? { number: value, style: Number.isInteger(value) ? 2 : 3 } : { text: String(value) };
  const text = String(value).trim();
  // Only quantity columns turn text into numbers. Order IDs and lot numbers keep their exact text.
  if (numeric && /^-?(?:\d+|\d{1,3}(?:,\d{2,3})+)(?:\.\d+)?$/.test(text)) {
    const number = Number(text.replace(/,/g, ''));
    return { number, style: Number.isInteger(number) ? 2 : 3 };
  }
  const date = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z)?)?$/.exec(text);
  if (date && isCalendarDate(text.slice(0,10))) {
    let [, y, m, d, hh, mm, ss, utc] = date;
    if (hh === undefined || (utc && /T00:00(?::00(?:\.0+)?)?Z$/.test(text))) return { number: serial(+y, +m, +d), style: 4 };
    if (utc) { // A saved moment: show the factory's local time.
      const [day, time] = nowLocalDateTime(new Date(text)).split('T');
      [y, m, d] = day.split('-');
      [hh, mm] = time.split(':');
    }
    return { number: serial(+y, +m, +d, +hh * 3600 + +mm * 60 + +(ss || 0)), style: 5 };
  }
  return { text: String(value) };
}

/** One worksheet with a title, a fixed heading row, filters, real numbers and real dates. */
export function buildWorkbook({ title, subtitle = '', sheetName = 'Data', columns, rows }) {
  const last = columnLetters(Math.max(0, columns.length - 1)), head = 3, end = head + rows.length;
  const identifiers = columns.map(c => c.text || /^(?:id|oid|jobcard|(?:.*?)(?:id|number|no|code)|manualLot|refPo)$/i.test(
    String(c.key).replace(/[ _.-]/g,'')) && !c.numeric);
  const widths = columns.map(c => String(c.label).length + 4);
  const cell = (ref, value, style) => value.number !== undefined
    ? `<c r="${ref}" s="${value.style}"><v>${value.number}</v></c>`
    : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(value.text)}</t></is></c>`;
  const body = rows.map((row, r) => `<row r="${head + 1 + r}">` + columns.map((c, i) => {
    const value = excelCell(row[c.key], c.numeric, identifiers[i]);
    if (!value) return `<c r="${columnLetters(i)}${head + 1 + r}" s="1"/>`;
    widths[i] = Math.max(widths[i], value.style === 5 ? 18 : value.style === 4 ? 13 : value.style ? String(Math.round(value.number * 100) / 100).length + 4 : Math.ceil(value.text.length * 1.15) + 2);
    return cell(columnLetters(i) + (head + 1 + r), value, 1);
  }).join('') + '</row>');
  const sheet = `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`
    + `<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="${head}" topLeftCell="A${head + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(48, Math.max(10, w))}" customWidth="1"/>`).join('')}</cols><sheetData>`
    + `<row r="1" ht="22" customHeight="1">${cell('A1', { text: title }, 6)}</row><row r="2">${cell('A2', { text: subtitle }, 7)}</row>`
    + `<row r="${head}" ht="20" customHeight="1">${columns.map((c, i) => cell(columnLetters(i) + head, { text: c.label }, 8)).join('')}</row>${body.join('')}</sheetData>`
    + `<autoFilter ref="A${head}:${last}${Math.max(head, end)}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
  const name = String(sheetName).replace(/[\\/?*[\]:]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Data';
  const border = '<border><left/><right/><top/><bottom style="thin"><color rgb="FFDFE4EC"/></bottom><diagonal/></border>';
  const xf = (num, font, fill, b, align = '') => `<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${align ? ` applyAlignment="1">${align}</xf>` : '/>'}`;
  const top = '<alignment vertical="center"/>';
  const styles = `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="4"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="#,##0.00#"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy"/><numFmt numFmtId="167" formatCode="dd/mm/yyyy hh:mm"/></numFmts>`;
    + '<fonts count="4"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="14"/><color rgb="FFB5293B"/><name val="Calibri"/></font><font><sz val="9"/><color rgb="FF536070"/><name val="Calibri"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFB5293B"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${border}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
    + `<cellXfs count="9">${xf(0, 0, 0, 0)}${xf(49, 0, 0, 1, top)}${xf(164, 0, 0, 1, top)}${xf(165, 0, 0, 1, top)}${xf(166, 0, 0, 1, top)}${xf(167, 0, 0, 1, top)}${xf(0, 1, 0, 0, top)}${xf(0, 2, 0, 0)}${xf(0, 3, 2, 0, top)}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006';
  return zipSync(Object.fromEntries(Object.entries({
    '[Content_Types].xml': `${XML}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets><sheet name="${esc(name)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${esc(name.replace(/'/g, "''"))}'!$A$${head}:$${last}$${Math.max(head, end)}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${esc(name.replace(/'/g, "''"))}'!$${head}:$${head}</definedName></definedNames></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': sheet,
  }).map(([path, text]) => [path, strToU8(text)])), { level: 6 });
}
