// Generatore minimale di file Excel (.xlsx, Office Open XML) senza dipendenze.
// Supporta: più fogli, stili predefiniti, larghezze colonne, riquadri bloccati,
// filtro automatico, formule con valore memorizzato, formattazione condizionale a scala di colori.

const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// Indici degli stili (cellXfs) definiti in stylesXml()
export const S = {
  normal: 0,
  header: 1,
  date: 2,
  int: 3,
  dec1: 4,
  dec2: 5,
  pct: 6,
  title: 7,
  note: 8,
  wrap: 9,
  bold: 10,
  yes: 11,
  no: 12,
  p3: 13,
  section: 14,
  pct0: 15,
  strong: 16,
  warn: 17,
};

function esc(s) {
  return String(s)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function colName(i) {
  // 0 -> A
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function ref(col, row) {
  return `${colName(col)}${row + 1}`;
}

/** Numero seriale Excel di una data 'YYYY-MM-DD'. */
export function dateSerial(str) {
  const [y, m, d] = str.split('-').map(Number);
  return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
}

export class Workbook {
  constructor() {
    this.sheets = [];
    this.strings = [];
    this.stringIndex = new Map();
  }

  addSheet(name, opts = {}) {
    const clean = name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
    const sheet = new Sheet(this, clean, opts);
    this.sheets.push(sheet);
    return sheet;
  }

  si(str) {
    let i = this.stringIndex.get(str);
    if (i === undefined) {
      i = this.strings.length;
      this.strings.push(str);
      this.stringIndex.set(str, i);
    }
    return i;
  }

  files() {
    const sheetXml = this.sheets.map((s) => s.toXml());
    const files = [];
    files.push(['[Content_Types].xml', contentTypes(this.sheets.length)]);
    files.push(['_rels/.rels', rootRels()]);
    files.push(['docProps/app.xml', appXml(this.sheets)]);
    files.push(['docProps/core.xml', coreXml()]);
    files.push(['xl/workbook.xml', this.workbookXml()]);
    files.push(['xl/_rels/workbook.xml.rels', workbookRels(this.sheets.length)]);
    files.push(['xl/styles.xml', stylesXml()]);
    files.push(['xl/sharedStrings.xml', this.sharedStringsXml()]);
    sheetXml.forEach((x, i) => files.push([`xl/worksheets/sheet${i + 1}.xml`, x]));
    return files;
  }

  workbookXml() {
    const sheets = this.sheets
      .map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
      .join('');
    const names = this.sheets
      .map((s, i) => (s.autoFilter
        ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(quoteSheet(s.name))}!${absRange(s.autoFilter)}</definedName>`
        : ''))
      .join('');
    return `${XML_HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      '<bookViews><workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="16000" activeTab="0"/></bookViews>' +
      `<sheets>${sheets}</sheets>` +
      (names ? `<definedNames>${names}</definedNames>` : '') +
      '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>';
  }

  sharedStringsXml() {
    const items = this.strings
      .map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`)
      .join('');
    return `${XML_HEAD}<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.strings.length}" uniqueCount="${this.strings.length}">${items}</sst>`;
  }

  async toUint8Array() {
    const enc = new TextEncoder();
    const entries = this.files().map(([name, xml]) => ({ name, data: enc.encode(xml) }));
    return zip(entries);
  }
}

export function quoteSheet(name) {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

function absRange(r) {
  return r.split(':').map((c) => c.replace(/^([A-Z]+)(\d+)$/, '$$$1$$$2')).join(':');
}

class Sheet {
  constructor(wb, name, opts) {
    this.wb = wb;
    this.name = name;
    this.rows = [];
    this.rowOpts = [];
    this.colWidths = opts.colWidths || [];
    this.freeze = opts.freeze || null; // { row: n, col: n } celle bloccate sopra/a sinistra
    this.autoFilter = null;
    this.merges = [];
    this.colorScales = [];
    this.tabColor = opts.tabColor || null;
  }

  /** Aggiunge una riga e ne restituisce l'indice (0-based). */
  addRow(cells, opts = {}) {
    this.rows.push(cells);
    this.rowOpts.push(opts);
    return this.rows.length - 1;
  }

  setAutoFilter(range) {
    this.autoFilter = range;
  }

  merge(range) {
    this.merges.push(range);
  }

  addColorScale(range, minVal, maxVal, minColor, maxColor) {
    this.colorScales.push({ range, minVal, maxVal, minColor, maxColor });
  }

  cellXml(cell, r, c) {
    if (cell === null || cell === undefined || cell === '') return '';
    const at = ref(c, r);
    let spec = cell;
    if (typeof cell !== 'object') spec = { v: cell };
    const s = spec.s ? ` s="${spec.s}"` : '';
    if (spec.f) {
      const v = spec.v;
      let tv = '';
      if (typeof v === 'number' && Number.isFinite(v)) tv = `<v>${v}</v>`;
      else if (typeof v === 'string') return `<c r="${at}"${s} t="str"><f>${esc(spec.f)}</f><v>${esc(v)}</v></c>`;
      else if (typeof v === 'boolean') return `<c r="${at}"${s} t="b"><f>${esc(spec.f)}</f><v>${v ? 1 : 0}</v></c>`;
      return `<c r="${at}"${s}><f>${esc(spec.f)}</f>${tv}</c>`;
    }
    const v = spec.v;
    if (v === null || v === undefined || v === '') return s ? `<c r="${at}"${s}/>` : '';
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) return '';
      return `<c r="${at}"${s}><v>${v}</v></c>`;
    }
    if (typeof v === 'boolean') return `<c r="${at}"${s} t="b"><v>${v ? 1 : 0}</v></c>`;
    return `<c r="${at}"${s} t="s"><v>${this.wb.si(String(v))}</v></c>`;
  }

  toXml() {
    const maxCols = this.rows.reduce((m, r) => Math.max(m, r.length), 1);
    const dim = `A1:${ref(Math.max(0, maxCols - 1), Math.max(0, this.rows.length - 1))}`;

    let views = '<sheetViews><sheetView workbookViewId="0"';
    if (this.freeze && (this.freeze.row || this.freeze.col)) {
      const { row = 0, col = 0 } = this.freeze;
      const pane = row && col ? 'bottomRight' : row ? 'bottomLeft' : 'topRight';
      const tl = ref(col, row);
      views += `><pane${col ? ` xSplit="${col}"` : ''}${row ? ` ySplit="${row}"` : ''} topLeftCell="${tl}" activePane="${pane}" state="frozen"/>` +
        `<selection pane="${pane}" activeCell="${tl}" sqref="${tl}"/></sheetView></sheetViews>`;
    } else {
      views += '/></sheetViews>';
    }

    const cols = this.colWidths.length
      ? `<cols>${this.colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';

    const rowsXml = this.rows.map((cells, r) => {
      const o = this.rowOpts[r] || {};
      const cellsXml = cells.map((cell, c) => this.cellXml(cell, r, c)).join('');
      const ht = o.height ? ` ht="${o.height}" customHeight="1"` : '';
      return `<row r="${r + 1}"${ht}>${cellsXml}</row>`;
    }).join('');

    const af = this.autoFilter ? `<autoFilter ref="${this.autoFilter}"/>` : '';
    const merges = this.merges.length
      ? `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';
    const cf = this.colorScales.map((c, i) => `<conditionalFormatting sqref="${c.range}"><cfRule type="colorScale" priority="${i + 1}"><colorScale>` +
      `<cfvo type="num" val="${c.minVal}"/><cfvo type="num" val="${c.maxVal}"/>` +
      `<color rgb="FF${c.minColor}"/><color rgb="FF${c.maxColor}"/></colorScale></cfRule></conditionalFormatting>`).join('');
    const sheetPr = this.tabColor ? `<sheetPr><tabColor rgb="FF${this.tabColor}"/></sheetPr>` : '';

    return `${XML_HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `${sheetPr}<dimension ref="${dim}"/>${views}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${rowsXml}</sheetData>${af}${merges}${cf}` +
      '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>';
  }
}

function contentTypes(n) {
  let sheets = '';
  for (let i = 1; i <= n; i++) {
    sheets += `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`;
  }
  return `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
    `${sheets}</Types>`;
}

function rootRels() {
  return `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
    '</Relationships>';
}

function workbookRels(n) {
  let rels = '';
  for (let i = 1; i <= n; i++) {
    rels += `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`;
  }
  rels += `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`;
  rels += `<Relationship Id="rId${n + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>`;
  return `${XML_HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`;
}

function appXml(sheets) {
  return `${XML_HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">` +
    '<Application>Diario emicrania</Application>' +
    `<HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Fogli di lavoro</vt:lpstr></vt:variant><vt:variant><vt:i4>${sheets.length}</vt:i4></vt:variant></vt:vector></HeadingPairs>` +
    `<TitlesOfParts><vt:vector size="${sheets.length}" baseType="lpstr">${sheets.map((s) => `<vt:lpstr>${esc(s.name)}</vt:lpstr>`).join('')}</vt:vector></TitlesOfParts>` +
    '</Properties>';
}

function coreXml() {
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  return `${XML_HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    '<dc:title>Diario emicrania</dc:title><dc:creator>Diario emicrania</dc:creator>' +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>` +
    '</cp:coreProperties>';
}

function stylesXml() {
  // Font: 0 normale, 1 grassetto, 2 titolo, 3 nota corsivo grigio, 4 grassetto viola
  const fonts = [
    '<font><sz val="10"/><color rgb="FF222222"/><name val="Arial"/><family val="2"/></font>',
    '<font><b/><sz val="10"/><color rgb="FF222222"/><name val="Arial"/><family val="2"/></font>',
    '<font><b/><sz val="14"/><color rgb="FF3E2870"/><name val="Arial"/><family val="2"/></font>',
    '<font><i/><sz val="9"/><color rgb="FF666666"/><name val="Arial"/><family val="2"/></font>',
    '<font><b/><sz val="11"/><color rgb="FF3E2870"/><name val="Arial"/><family val="2"/></font>',
  ];
  // Riempimenti: 0 nessuno, 1 gray125 (obbligatorio), 2 intestazione, 3 attacco, 4 nessun sintomo, 5 evidenza, 6 avviso
  const fill = (rgb) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  const fills = [
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    fill('E9E3F2'),
    fill('FBE1D3'),
    fill('E2F0E6'),
    fill('F6D5C6'),
    fill('FFF0C7'),
  ];
  const borders = [
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border><left/><right/><top/><bottom style="thin"><color rgb="FFB8AFC6"/></bottom><diagonal/></border>',
  ];
  const numFmts = [
    '<numFmt numFmtId="164" formatCode="dd/mm/yyyy"/>',
    '<numFmt numFmtId="165" formatCode="0.0"/>',
    '<numFmt numFmtId="166" formatCode="0.0%"/>',
    '<numFmt numFmtId="167" formatCode="0.000"/>',
  ];
  const xf = (o) => {
    const attrs = [`numFmtId="${o.num || 0}"`, `fontId="${o.font || 0}"`, `fillId="${o.fill || 0}"`, `borderId="${o.border || 0}"`, 'xfId="0"'];
    if (o.num) attrs.push('applyNumberFormat="1"');
    if (o.font) attrs.push('applyFont="1"');
    if (o.fill) attrs.push('applyFill="1"');
    if (o.border) attrs.push('applyBorder="1"');
    const align = o.align ? `<alignment ${o.align}/>` : '';
    if (align) attrs.push('applyAlignment="1"');
    return `<xf ${attrs.join(' ')}>${align}</xf>`;
  };
  const xfs = [
    xf({}), // 0 normal
    xf({ font: 1, fill: 2, border: 1, align: 'vertical="center" wrapText="1"' }), // 1 header
    xf({ num: 164, align: 'horizontal="left"' }), // 2 date
    xf({ num: 1 }), // 3 int
    xf({ num: 165 }), // 4 dec1
    xf({ num: 2 }), // 5 dec2
    xf({ num: 166 }), // 6 pct
    xf({ font: 2 }), // 7 title
    xf({ font: 3, align: 'vertical="top" wrapText="1"' }), // 8 note
    xf({ align: 'vertical="top" wrapText="1"' }), // 9 wrap
    xf({ font: 1 }), // 10 bold
    xf({ fill: 3 }), // 11 yes (attacco)
    xf({ fill: 4 }), // 12 no (nessun sintomo)
    xf({ num: 167 }), // 13 p-value
    xf({ font: 4, border: 1 }), // 14 section
    xf({ num: 9 }), // 15 pct0
    xf({ fill: 5, font: 1 }), // 16 strong
    xf({ fill: 6 }), // 17 warn
  ];
  return `${XML_HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<numFmts count="${numFmts.length}">${numFmts.join('')}</numFmts>` +
    `<fonts count="${fonts.length}">${fonts.join('')}</fonts>` +
    `<fills count="${fills.length}">${fills.join('')}</fills>` +
    `<borders count="${borders.length}">${borders.join('')}</borders>` +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>` +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';
}

// ---------------------------------------------------------------------------
// ZIP (deflate se disponibile, altrimenti senza compressione)
// ---------------------------------------------------------------------------

let crcTable = null;
function crc32(bytes) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

async function deflateRaw(data) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate-raw');
    const stream = new Blob([data]).stream().pipeThrough(cs);
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  } catch (e) {
    return null;
  }
}

async function zip(entries) {
  const enc = new TextEncoder();
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (Math.floor(now.getSeconds() / 2));
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = enc.encode(e.name);
    const crc = crc32(e.data);
    const compressed = await deflateRaw(e.data);
    const method = compressed ? 8 : 0;
    const body = compressed || e.data;
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, method, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, e.data.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);
    parts.push(local, body);

    const cen = new Uint8Array(46 + name.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, body.length, true);
    cv.setUint32(24, e.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cen.set(name, 46);
    central.push(cen);
    offset += local.length + body.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  const total = offset + cdSize + end.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const part of [...parts, ...central, end]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}
