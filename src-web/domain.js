// Fachlogik von BonTresor: Fristen, Betraege, Texterkennung, Auswertung, Exporte.
// Reine Funktionen ohne Oberflaeche. Datumswerte sind ISO-Texte (JJJJ-MM-TT), Betraege ganze Cent.
let L = 'de';
export const setLang = (l) => { L = l; };
export const getLang = () => L;
export const T = (de, en) => (Array.isArray(de) ? de[L === 'de' ? 0 : 1] : L === 'de' ? de : en);

export const CATEGORIES = { ELEKTRONIK: ['Elektronik', 'Electronics'], HAUSHALT: ['Haushalt', 'Household'], LEBENSMITTEL: ['Lebensmittel', 'Groceries'], BAUMARKT: ['Baumarkt & Garten', 'DIY & Garden'], KLEIDUNG: ['Kleidung', 'Clothing'], FREIZEIT: ['Freizeit & Sport', 'Leisure & Sports'], MOBILITAET: ['Auto & Mobilität', 'Car & Mobility'], SONSTIGES: ['Sonstiges', 'Other'] };
export const WARRANTY_TYPES = { GEWAEHRLEISTUNG: ['Gesetzliche Gewährleistung', 'Statutory warranty'], HERSTELLERGARANTIE: ['Herstellergarantie', 'Manufacturer warranty'], GARANTIEVERLAENGERUNG: ['Garantieverlängerung', 'Extended warranty'] };
export const CLAIMS = { NONE: ['Kein Fall', 'No claim'], OPEN: ['Offen', 'Open'], SUBMITTED: ['Eingereicht', 'Submitted'], RESOLVED: ['Erledigt', 'Resolved'] };
export const CONDITIONS = { NEUWERTIG: ['Neuwertig', 'Like new', 1.12], SEHR_GUT: ['Sehr gut', 'Very good', 1], GUT: ['Gut', 'Good', 0.85], GEBRAUCHT: ['Gebraucht', 'Used', 0.65] };
export const PAYMENTS = [['Bar', 'Cash'], ['EC/Girocard', 'Debit card'], ['Kreditkarte', 'Credit card'], ['PayPal', 'PayPal'], ['Überweisung', 'Bank transfer'], ['Gutschein', 'Voucher']];
export const ROOMS = [['Wohnzimmer', 'Living room'], ['Büro', 'Office'], ['Küche', 'Kitchen'], ['Schlafzimmer', 'Bedroom'], ['Keller/Garage', 'Basement/garage']];
export const CURRENCIES = { EUR: '€', CHF: 'CHF', USD: '$', GBP: '£' };
const pick = (map, k, d) => (Object.hasOwn(map, String(k ?? '').toUpperCase()) ? String(k).toUpperCase() : d);
export const label = (map, k) => T(map[k]);

/** Vollstaendiger, geprüfter Beleg aus beliebigen Eingaben. */
export function receipt(o = {}) {
  const s = (v) => String(v ?? '').trim(), now = Date.now();
  return {
    id: o.id || '', productName: s(o.productName), merchant: s(o.merchant), category: pick(CATEGORIES, o.category, 'SONSTIGES'), amountCents: Math.max(0, Math.round(Number(o.amountCents) || 0)),
    purchaseDate: isDate(o.purchaseDate) ? o.purchaseDate : today(), warrantyMonths: Math.min(600, Math.max(0, Math.round(Number(o.warrantyMonths) || 0))), notes: s(o.notes),
    images: [...new Set((o.images || []).filter(Boolean))], tags: normTags(o.tags || []), serialNumber: s(o.serialNumber), orderNumber: s(o.orderNumber), returnDeadlineDays: Math.max(0, Math.round(Number(o.returnDeadlineDays) || 0)),
    isPinned: !!o.isPinned, warrantyType: pick(WARRANTY_TYPES, o.warrantyType, 'GEWAEHRLEISTUNG'), merchantContact: s(o.merchantContact), claimStatus: pick(CLAIMS, o.claimStatus, 'NONE'), currency: pick(CURRENCIES, o.currency, 'EUR'),
    locationRoom: s(o.locationRoom), deletedAt: o.deletedAt || null, paymentMethod: s(o.paymentMethod), isTaxDeductible: !!o.isTaxDeductible, ocrRawText: String(o.ocrRawText ?? ''), barcodeValue: s(o.barcodeValue),
    resaleCondition: pick(CONDITIONS, o.resaleCondition, 'GUT'), warrantyExtensionNote: s(o.warrantyExtensionNote), snoozedUntil: isDate(o.snoozedUntil) ? o.snoozedUntil : null, createdAt: o.createdAt || now, updatedAt: o.updatedAt || now,
  };
}
export const isTax = (r) => r.isTaxDeductible || r.tags.some((t) => /^#(steuer|tax)$/i.test(t));
export const isClaim = (r) => r.claimStatus === 'OPEN' || r.claimStatus === 'SUBMITTED';

// ---------- Datum ----------
const p2 = (n) => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const parts = (iso) => iso.split('-').map(Number);
export const epoch = (iso) => { const [y, m, d] = parts(iso); return Date.UTC(y, m - 1, d) / 864e5; };
export const fromEpoch = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
export const addDays = (iso, n) => fromEpoch(epoch(iso) + n);
const dim = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Monate addieren; der 31. rutscht auf den letzten Tag des Zielmonats. */
export function addMonths(iso, n) { const [y, m, d] = parts(iso), t = y * 12 + m - 1 + n, Y = Math.floor(t / 12), M = (t % 12 + 12) % 12 + 1; return `${Y}-${p2(M)}-${p2(Math.min(d, dim(Y, M)))}`; }
export function isDate(v) { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const [y, m, d] = parts(v); return m >= 1 && m <= 12 && d >= 1 && d <= dim(y, m); }
export function fmtDate(iso) { const [y, m, d] = parts(iso); return L === 'de' ? `${p2(d)}.${p2(m)}.${y}` : new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
export function monthName(ym, short = false) { const [y, m] = parts(ym + '-01'); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(L === 'de' ? 'de-DE' : 'en-US', short ? { month: 'short', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' }).replace('.', ''); }

// ---------- Fristen ----------
export function warranty(r, t = today(), soon = 30) {
  if (r.warrantyMonths <= 0) return { status: 'NONE', end: null, days: 0, total: 0, fraction: 0 };
  const end = addMonths(r.purchaseDate, r.warrantyMonths), total = Math.max(1, epoch(end) - epoch(r.purchaseDate)), days = epoch(end) - epoch(t);
  return { status: days < 0 ? 'EXPIRED' : days <= soon ? 'SOON' : 'ACTIVE', end, days, total, fraction: days <= 0 ? 0 : Math.min(1, days / total) };
}
export function returnInfo(r, t = today(), soon = 3) {
  if (r.returnDeadlineDays <= 0) return { status: 'NONE', end: null, days: 0 };
  const end = addDays(r.purchaseDate, r.returnDeadlineDays), days = epoch(end) - epoch(t);
  return { status: days < 0 ? 'EXPIRED' : days <= soon ? 'SOON' : 'ACTIVE', end, days };
}
export const isOpen = (i) => i.status === 'ACTIVE' || i.status === 'SOON';
export function returnLabel(i) {
  if (i.status === 'NONE') return T('Keine Rückgabefrist', 'No return period');
  if (i.status === 'EXPIRED') return T('Rückgabefrist abgelaufen', 'Return period over');
  if (i.days === 0) return T('Rückgabe: heute letzter Tag!', 'Return: last day today!');
  return i.days === 1 ? T('Rückgabe: noch 1 Tag', 'Return: 1 day left') : T(`Rückgabe: noch ${i.days} Tage`, `Return: ${i.days} days left`);
}
export function warrantyLabel(i) {
  const d = i.days;
  if (i.status === 'NONE') return T('Keine Garantie', 'No warranty');
  if (i.status === 'EXPIRED') { const a = -d; return a === 1 ? T('Seit 1 Tag abgelaufen', 'Expired 1 day ago') : a < 60 ? T(`Seit ${a} Tagen abgelaufen`, `Expired ${a} days ago`) : a < 365 ? T(`Seit ${Math.floor(a / 30)} Mon. abgelaufen`, `Expired ${Math.floor(a / 30)} months ago`) : T(`Abgelaufen (${fmtDate(i.end)})`, `Expired (${fmtDate(i.end)})`); }
  if (d === 0) return T('Läuft heute ab!', 'Expires today!');
  if (d === 1) return T('Noch 1 Tag', '1 day left');
  if (d < 60) return T(`Noch ${d} Tage`, `${d} days left`);
  if (d < 365) return T(`Noch ${Math.floor(d / 30)} Monate`, `${Math.floor(d / 30)} months left`);
  const y = Math.floor(d / 365), m = Math.min(11, Math.floor((d % 365) / 30));
  return m ? T(`Noch ${y} J. ${m} M.`, `${y} y ${m} m left`) : T(`Noch ${y} Jahr${y > 1 ? 'e' : ''}`, `${y} year${y > 1 ? 's' : ''} left`);
}

// ---------- Geld ----------
const dec = (c) => (Math.abs(c) / 100).toFixed(2);
export function money(c, cur = 'EUR') { const [a, b] = dec(c).split('.'), sep = L === 'de' ? '.' : ',', n = (c < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+$)/g, sep) + (L === 'de' ? ',' : '.') + b, s = CURRENCIES[cur] || '€'; return L === 'de' || cur === 'CHF' ? `${n} ${s}` : `${c < 0 ? '-' : ''}${s}${n.replace('-', '')}`; }
export function totals(rs) { const m = new Map(); for (const r of rs) m.set(r.currency, (m.get(r.currency) || 0) + r.amountCents); const o = Object.keys(CURRENCIES); return [...m].sort((a, b) => o.indexOf(a[0]) - o.indexOf(b[0])); }
export const totalsText = (rs) => (rs.length ? totals(rs).map(([k, v]) => money(v, k)).join(' · ') : money(0));
/** Haeufigste Waehrung; Diagramme und Vergleiche rechnen nur in ihr, damit nie Waehrungen addiert werden. */
export function mainCurrency(rs) { const m = {}; for (const r of rs) m[r.currency] = (m[r.currency] || 0) + 1; return Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || 'EUR'; }
export function parseMoney(raw) {
  let s = String(raw).replace(/€|\$|£|EUR|CHF|USD|GBP|['’\s]/gi, ''); if (!s) return 0;
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = s.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^\d*\.?\d*$/.test(s) && /\d/.test(s) ? Math.round(Number(s) * 100) : null;
}

// ---------- Schlagwoerter ----------
export function normTag(raw) { const c = String(raw).trim().replace(/^#+/, '').replace(/,/g, '').replace(/\s+/g, ''); return c ? '#' + c[0].toLocaleUpperCase('de') + c.slice(1) : ''; }
export function normTags(l) { const seen = new Set(), o = []; for (const t of l.map(normTag)) if (t.length > 1 && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); o.push(t); } return o; }
const W = (s) => s.split('|');
const KW = {
  tech: W('laptop|notebook|macbook|iphone|ipad|samsung|galaxy|ssd|nvme|monitor|drucker|kamera|kopfhörer|headphone|airpods|mediamarkt|media markt|saturn|notebooksbilliger|cyberport|alternate|apple store|sony|lenovo|dell|asus|router|fritzbox|usb|smartphone|tablet|fernseher|television|oled|playstation|nintendo|rtx|conrad'),
  tax: W('ust-id|arbeitsmittel|fachbuch|software|lizenz|gewerbe|büromaterial|homeoffice|schreibtisch|bürostuhl|monitor|laptop|drucker|toner'),
  house: W('waschmaschine|spülmaschine|geschirrspüler|kühlschrank|staubsauger|kaffeemaschine|kaffeevollautomat|espresso|mikrowelle|dyson|miele|siemens|ikea|küche|haushalt|mixer|toaster|trockner|saugroboter|washing machine|fridge|vacuum'),
  office: W('schreibtisch|bürostuhl|druckerpapier|toner|patrone|ordner|tastatur|webcam|headset|büro|staples|drucker|docking|aktenvernichter|keyboard'),
  plus: W('garantieverlängerung|plusgarantie|applecare|geräteschutz|5 jahre garantie|3 jahre garantie|herstellergarantie|erweiterte garantie'),
  diy: W('bauhaus|hornbach|toom|hagebau|kärcher|makita|bohrhammer|akkuschrauber|bohrschrauber|rasenmäher|garten|werkzeug|obi|säge'),
  mob: W('reifen|atu|werkstatt|fahrrad|e-bike|ebike|helm|kfz|dashcam|kindersitz|fahrradträger|tankstelle|aral|shell|diesel|super e10'),
  food: W('rewe|edeka|aldi|lidl|kaufland|penny|netto marken|dm-drogerie|dm drogerie|rossmann|supermarkt|bäckerei|tesco|sainsbury|walmart|migros|coop|billa|spar|hofer'),
  cloth: W('h&m|zara|c&a|zalando|peek|jacke|hose|schuhe|deichmann|hemd|kleid|primark|adidas|nike'),
  free: W('decathlon|intersport|thalia|hugendubel|spielzeug|lego|kino|fitness|camping|ravensburger|smyths'),
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Kurze Woerter (obi, atu, dell …) nur als ganzes Wort, sonst trifft „obi“ auch „mobil“. */
const KRE = Object.fromEntries(Object.entries(KW).map(([k, l]) => [k, new RegExp(l.map((w) => (w.length <= 5 ? `(?<![\\p{L}\\d])${esc(w)}(?![\\p{L}\\d])` : esc(w))).join('|'), 'u')]));
export function suggestTags({ text = '', productName = '', merchant = '', category = null, amountCents = 0, warrantyMonths = 0 }) {
  const c = `${text} ${productName} ${merchant}`.toLowerCase(), t = [], de = L === 'de', add = (a, b) => t.push(de ? a : b), has = (k) => KRE[k].test(c);
  const tech = category === 'ELEKTRONIK' || has('tech'), office = has('office');
  if (tech) add('#Technik', '#Tech'); if (category === 'HAUSHALT' || has('house')) add('#Haushalt', '#Household'); if (office) add('#Büro', '#Office');
  if (has('tax') || (amountCents >= 25000 && (tech || office))) add('#Steuer', '#Tax'); if (warrantyMonths >= 36 || has('plus')) add('#GarantiePlus', '#WarrantyPlus');
  if (category === 'BAUMARKT' || has('diy')) add('#Baumarkt', '#DIY'); if (category === 'MOBILITAET' || has('mob')) add('#Mobilität', '#Mobility'); if (amountCents >= 50000) add('#Hochwertig', '#HighValue');
  return t;
}
export function guessCategory(text) { const head = text.split('\n').slice(0, 4).join(' ').toLowerCase(), all = text.toLowerCase(), order = [['food', 'LEBENSMITTEL'], ['diy', 'BAUMARKT'], ['cloth', 'KLEIDUNG'], ['free', 'FREIZEIT'], ['house', 'HAUSHALT'], ['tech', 'ELEKTRONIK'], ['mob', 'MOBILITAET']]; for (const src of [head, all]) for (const [k, c] of order) if (KRE[k].test(src)) return c; return 'SONSTIGES'; }

// ---------- Texterkennung ----------
/**
 * Fasst Fundstellen {text,x,y,w,h} (Ursprung oben links, 0..1) zu Zeilen zusammen.
 * Bons setzen den Preis weit rechts vom Artikel; die Texterkennung liefert beides getrennt.
 */
export function rowsFromBoxes(boxes) {
  const b = boxes.map((q) => ({ ...q, cy: q.y + q.h / 2 })).sort((p, q) => p.cy - q.cy), rows = [];
  for (const q of b) { const r = rows.find((x) => Math.abs(x.cy - q.cy) < Math.min(x.h, q.h) * 0.55 && !x.items.some((i) => q.x < i.x + i.w * 0.9 && i.x < q.x + q.w * 0.9)); if (r) { r.items.push(q); r.cy = (r.cy * (r.items.length - 1) + q.cy) / r.items.length; r.h = Math.max(r.h, q.h); } else rows.push({ cy: q.cy, h: q.h, items: [q] }); }
  return rows.sort((p, q) => p.cy - q.cy).map((r) => r.items.sort((p, q) => p.x - q.x).map((i) => i.text).join('  ')).join('\n');
}
export function detectCurrency(text) {
  const m = (s) => (/(?<![\p{L}])(CHF|SFr\.?|Fr\.(?=\s*\d))/iu.test(s) ? 'CHF' : /£|\bGBP\b/i.test(s) ? 'GBP' : /\bUSD\b|US\$|\$(?=\s*\d)|\d\s*\$/i.test(s) ? 'USD' : /€|\bEUR\b/i.test(s) ? 'EUR' : null);
  for (const l of text.split('\n')) if (/gesamt|summe|total|zu zahlen|endbetrag|brutto|amount/i.test(l)) { const c = m(l); if (c) return c; }
  return m(text) || 'EUR';
}
const TOTAL = ['zu zahlen', 'gesamtbetrag', 'endbetrag', 'summe eur', 'gesamt eur', 'grand total', 'amount due', 'summe', 'gesamt', 'total', 'rechnungsbetrag', 'kartenzahlung', 'ec-karte', 'barzahlung', 'zahlung'];
const NOT_TOTAL = /mwst|\bust\b|netto|steuer|rückgeld|rueckgeld|gegeben|wechselgeld|rabatt|ersparnis|pfand|zwischensumme|subtotal|\bvat\b|\btax\b|change|discount|anzahl/i;
export function amounts(line) {
  const o = [], re = /(?<![\p{L}\d]|\d[.,'’])(\d{1,3}(?:[.,'’]\d{3})+|\d+)[,.](\d{2})(?!\d|[.,]\d)/gu; let m;
  while ((m = re.exec(line))) { const v = Number(m[1].replace(/\D/g, '')) * 100 + Number(m[2]); if (v >= 1 && v <= 5e7) o.push(v); }
  return o;
}
function findTotal(lines) {
  const c = [];
  lines.forEach((l, i) => {
    const s = l.toLowerCase(), no = NOT_TOTAL.test(s), k = TOTAL.findIndex((w) => s.includes(w)), a = amounts(l);
    if (a.length && !no) c.push([(k >= 0 ? 100 - k * 3 : 0) + (/€|eur/.test(s) ? 15 : 0) + (i >= lines.length / 2 ? 5 : 0), Math.max(...a)]);
    else if (k >= 0 && !no && !a.length && i + 1 < lines.length) { const n = amounts(lines[i + 1]); if (n.length) c.push([85 - k * 3, Math.max(...n)]); }
  });
  if (!c.length) return null; const hi = c.filter((x) => x[0] >= 50);
  return hi.length ? hi.sort((a, b) => b[0] - a[0] || b[1] - a[1])[0][1] : Math.max(...c.map((x) => x[1]));
}
const MON = { jan: 1, feb: 2, mär: 3, mae: 3, mar: 3, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dez: 12, dec: 12 };
function findDate(lines, ref) {
  const c = [], max = addDays(ref, 7);
  const put = (s, d, m, y) => { d = +d; m = +m; y = +y; if (y < 100) y += 2000; const iso = `${y}-${p2(m)}-${p2(d)}`; if (y >= 2000 && y <= 2100 && isDate(iso) && iso <= max) c.push([s, iso]); };
  for (const l of lines) {
    const b = /datum|kauf|beleg|uhr|date/i.test(l) ? 10 : 0;
    for (const m of l.matchAll(/(?<!\d)(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4}|\d{2})(?!\d)/g)) put(b + 5, m[1], m[2], m[3]);
    for (const m of l.matchAll(/(?<!\d)(20\d{2})-(\d{1,2})-(\d{1,2})(?!\d)/g)) put(b + 4, m[3], m[2], m[1]);
    for (const m of l.matchAll(/(?<!\d)(\d{1,2})\.?\s+(jan|feb|mär|mae|mar|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|dez|dec)\p{L}*\.?,?\s+(20\d{2})(?!\d)/giu)) put(b + 6, m[1], MON[m[2].toLowerCase()], m[3]);
    for (const m of l.matchAll(/(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/g)) { if (+m[2] > 12) put(b + 2, m[2], m[1], m[3]); else put(b + 2, m[1], m[2], m[3]); }
  }
  return c.length ? c.reduce((a, x) => (x[0] > a[0] ? x : a))[1] : null;
}
const NOISE = /^(kassenbon|beleg|quittung|rechnung|kundenbeleg|receipt|invoice|tel\.?|telefon|ust-?id|steuernummer|filiale|datum|uhrzeit|\d+[\d\s\-/.]*)$/i;
function findMerchant(lines) { for (const l of lines.slice(0, 8)) { const c = l.replace(/[*=_#-]{2,}/g, '').replace(/\s{2,}/g, ' ').trim(); if (c.length < 3 || c.length > 48 || NOISE.test(c) || (c.match(/\p{L}/gu) || []).length < 3 || /@|^https?:|^www\./i.test(c) || /\b\d{5}\s+\p{L}/u.test(c)) continue; return c; } return null; }
function findPayment(text) {
  const s = text.toLowerCase(), h = (r) => new RegExp(`(?<!\\p{L})(${r})(?!\\p{L})`, 'u').test(s);
  const i = h('paypal') ? 3 : h('visa|mastercard|master\\s*card|amex|american\\s+express|kreditkarte|credit\\s*card|apple\\s*pay|google\\s*pay') ? 2 : h('ec[\\s-]*karte|girocard|kartenzahlung|ec[\\s-]*cash|v[\\s-]*pay|maestro|debit|kontaktlos|contactless|lastschrift') ? 1 : h('gutschein|geschenkkarte|voucher|gift\\s*card') ? 5 : h('überweisung|ueberweisung|vorkasse|rechnungskauf|klarna|bank\\s*transfer') ? 4 : h('barzahlung|bargeld|rückgeld|rueckgeld|wechselgeld|gegeben|cash') || /(?<!\p{L})bar\s+\d/u.test(s) ? 0 : -1;
  return i < 0 ? null : T(PAYMENTS[i]);
}
const okId = (v) => v.length >= 4 && v.length <= 32 && !/^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(v) && /\d/.test(v);
export function identifiers(text) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean), f = (ps) => { for (const p of ps) for (const l of lines) { const v = p.exec(l)?.[1]?.replace(/[.,;:]+$/, ''); if (v && okId(v)) return v; } return null; };
  return { order: f([/(?<!\p{L})(?:bestell-?\s*nr\.?|bestellnummer|rechnungs-?\s*nr\.?|rechnungsnummer|auftrags-?\s*nr\.?|auftragsnummer|rg-?\s*nr\.?|beleg-?\s*nr\.?|order\s*(?:no\.?|number|id)|invoice\s*(?:no\.?|number))\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-/_]{3,28})/iu, /(?<!\d)(\d{3}-\d{7}-\d{7})(?!\d)/]), serial: f([/(?<!\p{L})(?:s\/n|sn|serien-?\s*nr\.?|seriennummer|serial\s*(?:no\.?|number)?|imei|ean(?:-?13)?|gtin)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{4,28})/iu]) };
}
/** Teuerste Artikelzeile vor der Summe: meist das, was man ablegen will. */
function findProduct(lines, merchant) {
  let b = null; for (const l of lines) { if (TOTAL.some((w) => l.toLowerCase().includes(w))) { if (b) break; continue; } const a = amounts(l); if (!a.length || NOT_TOTAL.test(l)) continue; const n = l.replace(/(?<![\p{L}\d])\d[\d.,'’]*[,.]\d{2}(?!\d).*$/u, '').replace(/^\s*\d+\s*(x|stk\.?|st\.?)\s+/i, '').replace(/\s*(€|eur|chf|£|\$)\s*$/i, '').replace(/\s{2,}/g, ' ').trim(); if (n.length < 3 || n === merchant || (n.match(/\p{L}/gu) || []).length < 3) continue; const v = Math.max(...a); if (!b || v > b[0]) b = [v, n]; } return b ? b[1].slice(0, 60) : null;
}
export function parseReceipt(text, ref = today()) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean), id = identifiers(text), merchant = findMerchant(lines);
  return { purchaseDate: findDate(lines, ref), amountCents: findTotal(lines), merchant, productName: findProduct(lines, merchant), orderNumber: id.order, serialNumber: id.serial, currency: detectCurrency(text), paymentMethod: findPayment(text), category: guessCategory(text), ocrRawText: text };
}
export function parseBarcode(raw, format) {
  const v = String(raw).trim(), f = String(format).trim().toUpperCase(); if (!v) return null;
  if (['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E'].includes(f)) return { value: v, kind: 'product' };
  if (['CODE_128', 'CODE_39', 'CODE_93', 'ITF'].includes(f)) return { value: v, kind: 'serial', serial: /^[A-Za-z0-9._/-]{5,40}$/.test(v) ? v : null };
  if (['QR_CODE', 'DATA_MATRIX', 'AZTEC', 'PDF_417'].includes(f)) { const url = /^https?:\/\//i.test(v) ? v : null; return { value: v, kind: 'qr', url, serial: /(?:S\/N|SN|SERIAL|IMEI)\s*[:=#-]?\s*([A-Z0-9-]{6,32})/i.exec(v)?.[1] || null, note: url ? `QR-Link: ${url}` : `QR-Code: ${v.slice(0, 160)}` }; }
  return { value: v, kind: 'other' };
}

// ---------- Suchen und Auswerten ----------
export function findDuplicate(c, list) {
  const tok = (s) => s.replace(/\s/g, '').toUpperCase(), mer = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase(), o = tok(c.orderNumber), m = mer(c.merchant);
  for (const e of list) {
    if (e.deletedAt || (c.id && e.id === c.id)) continue;
    if (o.length >= 3 && o === tok(e.orderNumber)) return { existing: e, reason: T(`Identische Bestellnummer (${e.orderNumber})`, `Same order number (${e.orderNumber})`) };
    const d = Math.abs(epoch(e.purchaseDate) - epoch(c.purchaseDate));
    if (m && m === mer(e.merchant) && c.amountCents > 0 && c.amountCents === e.amountCents && c.currency === e.currency && d <= 3) return { existing: e, reason: T('Gleicher Händler, gleicher Betrag, fast gleiches Datum', 'Same merchant, same amount, nearly the same date') };
  }
  return null;
}
export function matches(r, q) {
  q = q.trim().toLowerCase(); if (!q) return true;
  const hay = [r.productName, r.merchant, r.merchantContact, r.notes, r.orderNumber, r.serialNumber, r.locationRoom, r.paymentMethod, label(CATEGORIES, r.category), label(CLAIMS, r.claimStatus), r.barcodeValue, r.ocrRawText, fmtDate(r.purchaseDate), money(r.amountCents, r.currency), ...r.tags].join('\n').toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}
export function applyFilter(list, f = {}, t = today()) {
  return list.filter((r) => !r.deletedAt && matches(r, f.query || '') && (!f.category || r.category === f.category) && (!f.from || r.purchaseDate >= f.from) && (!f.to || r.purchaseDate <= f.to) && (f.min == null || r.amountCents >= f.min) && (f.max == null || r.amountCents <= f.max) && (!f.merchant || r.merchant.toLowerCase() === f.merchant.toLowerCase()) && (!f.room || r.locationRoom.toLowerCase() === f.room.toLowerCase())
    && (!f.quick || f.quick === 'all' || (f.quick === 'soon' && warranty(r, t, 60).status === 'SOON') || (f.quick === 'active' && isOpen(warranty(r, t))) || (f.quick === 'return' && isOpen(returnInfo(r, t))) || (f.quick === 'tax' && isTax(r)) || (f.quick === 'claim' && isClaim(r)) || (f.quick === 'serial' && !!r.serialNumber)));
}
export function sortReceipts(list, by = 'date') {
  const end = (r) => (r.warrantyMonths > 0 ? warranty(r).end : '9999'), t = today();
  const c = { date: (a, b) => b.purchaseDate.localeCompare(a.purchaseDate) || b.createdAt - a.createdAt, amount: (a, b) => b.amountCents - a.amountCents, name: (a, b) => a.productName.localeCompare(b.productName), expiry: (a, b) => (end(a) < t) - (end(b) < t) || end(a).localeCompare(end(b)) }[by];
  return [...list].sort((a, b) => b.isPinned - a.isPinned || c(a, b));
}
export function stats(all, t = today()) {
  const list = all.filter((r) => !r.deletedAt), cur = mainCurrency(list), rs = list.filter((r) => r.currency === cur), sum = (l) => l.reduce((a, r) => a + r.amountCents, 0), ym = t.slice(0, 7), y = +t.slice(0, 4);
  const months = Array.from({ length: 6 }, (_, i) => { const k = addMonths(ym + '-01', i - 5).slice(0, 7), l = rs.filter((r) => r.purchaseDate.startsWith(k)); return { key: k, label: monthName(k, true), cents: sum(l), count: l.length }; });
  const total = sum(rs), cats = Object.keys(CATEGORIES).map((k) => { const l = rs.filter((r) => r.category === k), c = sum(l); return { key: k, cents: c, count: l.length, pct: total ? (c / total) * 100 : 0 }; }).filter((c) => c.count).sort((a, b) => b.cents - a.cents);
  const mer = new Map(); for (const r of rs) { const k = r.merchant.toLowerCase(), e = mer.get(k) || { name: r.merchant || T('Unbekannter Händler', 'Unknown merchant'), cents: 0, count: 0, claims: 0 }; e.cents += r.amountCents; e.count++; e.claims += isClaim(r); mer.set(k, e); }
  const w = list.map((r) => [r, warranty(r, t)]), yr = (n) => rs.filter((r) => r.purchaseDate.startsWith(String(n))), a = sum(yr(y)), b = sum(yr(y - 1)), prot = w.filter(([, i]) => isOpen(i)).map(([r]) => r);
  return { currency: cur, count: list.length, total, others: totals(list.filter((r) => r.currency !== cur)), months, monthCents: months[5].cents, monthCount: months[5].count, prevMonthCents: months[4].cents, cats, merchants: [...mer.values()].sort((p, q) => q.cents - p.cents || q.count - p.count).slice(0, 8), active: prot.length, soon: w.filter(([, i]) => i.status === 'SOON').length, expired: w.filter(([, i]) => i.status === 'EXPIRED').length, protectedText: totalsText(prot), year: y, yearCents: a, prevYearCents: b, yearDelta: b ? ((a - b) / b) * 100 : null, tax: list.filter((r) => isTax(r) && r.purchaseDate.startsWith(String(y))) };
}
export function budget(spent, cents) { if (cents <= 0) return { level: 'UNSET', pct: 0, left: 0 }; const p = (spent / cents) * 100; return { level: p >= 100 ? 'EXCEEDED' : p >= 75 ? 'WARNING' : 'HEALTHY', pct: p, left: cents - spent }; }
export function timeline(all, t = today()) {
  const m = new Map(), max = addMonths(t, 12);
  for (const r of all) { if (r.deletedAt || r.warrantyMonths <= 0) continue; const w = warranty(r, t); if (w.end < t || w.end > max) continue; const k = w.end.slice(0, 7); (m.get(k) || m.set(k, []).get(k)).push({ r, end: w.end, days: w.days }); }
  return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([k, items]) => ({ key: k, label: monthName(k), items: items.sort((a, b) => a.end.localeCompare(b.end) || b.r.amountCents - a.r.amountCents), total: totalsText(items.map((i) => i.r)) }));
}
const CURVE = { ELEKTRONIK: [0.28, 0.12], HAUSHALT: [0.16, 0.18], LEBENSMITTEL: [1, 0], BAUMARKT: [0.12, 0.25], KLEIDUNG: [0.32, 0.1], FREIZEIT: [0.18, 0.2], MOBILITAET: [0.15, 0.2], SONSTIGES: [0.2, 0.15] };
const friendly = (c, cap) => { const b = Math.min(c, cap); return Math.min(cap, b >= 10000 ? Math.floor((b + 250) / 500) * 500 : b >= 2000 ? Math.floor((b + 50) / 100) * 100 : Math.max(0, b)); };
export function resale(r, t = today()) {
  if (r.amountCents <= 0 || r.category === 'LEBENSMITTEL') return { cents: 0, min: 0, max: 0, pct: 0, warrantyBonus: false, receiptBonus: false };
  const yrs = Math.max(0, epoch(t) - epoch(r.purchaseDate)) / 365.25, [rate, floor] = CURVE[r.category], w = warranty(r, t), wb = w.days > 180 ? 0.1 : w.days > 0 ? 0.05 : 0, rb = r.images.length ? 0.05 : 0;
  const f = Math.min(0.98, Math.max(0.05, Math.max(floor, (1 - rate) ** yrs) * CONDITIONS[r.resaleCondition][2] * (1 + wb + rb))), cents = friendly(Math.round(r.amountCents * f), r.amountCents);
  return { cents, min: friendly(Math.round(cents * 0.9), cents), max: Math.max(cents, friendly(Math.round(cents * 1.1), r.amountCents)), pct: Math.min(100, Math.round((cents / r.amountCents) * 100)), warrantyBonus: wb > 0, receiptBonus: rb > 0 };
}
export const DAY = 864e5, KEEP = 30;
export const trashDays = (at, now = Date.now()) => Math.min(KEEP, Math.max(0, Math.ceil((at + KEEP * DAY - now) / DAY)));
export const trashExpired = (at, now = Date.now()) => now - at >= KEEP * DAY;
export const trashLabel = (at, now) => { const d = trashDays(at, now); return d === 0 ? T('Wird heute endgültig gelöscht', 'Will be deleted today') : d === 1 ? T('Noch 1 Tag im Papierkorb', '1 day left in the trash') : T(`Noch ${d} Tage im Papierkorb`, `${d} days left in the trash`); };

// ---------- Exporte ----------
export function csv(list, { year = null, tax = false } = {}, t = today()) {
  const de = L === 'de', D = de ? ';' : ',', q = (s) => { let v = String(s).replace(/\r\n|\n|\r/g, ' '); if (/^[=+\-@\t]/.test(v) && !/^-?\d+([.,]\d+)?$/.test(v)) v = "'" + v; return v.includes(D) || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v; }, n = (c) => (de ? dec(c).replace('.', ',') : dec(c));
  const rs = list.filter((r) => !r.deletedAt && (!year || r.purchaseDate.startsWith(String(year))) && (!tax || isTax(r))).sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate)), tot = totals(rs), one = tot.length <= 1 ? tot[0]?.[0] || 'EUR' : null;
  const head = de ? ['Produkt', 'Händler', 'Kategorie', 'Kaufdatum', one ? `Betrag (${one})` : 'Betrag', 'Garantieende', 'Status', 'Rückgabefrist', 'Bestellnr.', 'Seriennr.', 'Tags', 'Währung', 'Raum', 'Zahlungsart', 'Steuerrelevant'] : ['Product', 'Merchant', 'Category', 'Purchase date', one ? `Amount (${one})` : 'Amount', 'Warranty until', 'Status', 'Return period', 'Order no.', 'Serial no.', 'Tags', 'Currency', 'Room', 'Payment', 'Tax relevant'];
  const rows = rs.map((r) => { const w = warranty(r, t), i = returnInfo(r, t); return [r.productName, r.merchant, label(CATEGORIES, r.category), fmtDate(r.purchaseDate), n(r.amountCents), w.end ? fmtDate(w.end) : '', warrantyLabel(w), i.status === 'NONE' ? '' : i.status === 'EXPIRED' ? T(`Abgelaufen (${fmtDate(i.end)})`, `Expired (${fmtDate(i.end)})`) : T(`Bis ${fmtDate(i.end)}`, `Until ${fmtDate(i.end)}`), r.orderNumber, r.serialNumber, r.tags.join(' '), r.currency, r.locationRoom, r.paymentMethod, isTax(r) ? T('Ja', 'Yes') : T('Nein', 'No')]; });
  const sums = (tot.length ? tot : [['EUR', 0]]).map(([c, v]) => [T('SUMME', 'TOTAL'), T(`${rs.filter((r) => r.currency === c).length} Belege`, `${rs.filter((r) => r.currency === c).length} receipts`), '', '', n(v), '', '', '', '', '', '', one ? '' : c, '', '', '']);
  return '\uFEFF' + [head, ...rows, ...sums].map((r) => r.map(q).join(D) + '\r\n').join('');
}
const icsEsc = (s) => s.replace(/\\/g, '\\\\').replace(/\r\n|\n|\r/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
/** RFC 5545: Zeilen hoechstens 75 Byte, Fortsetzung mit Leerzeichen. */
const fold = (l) => { const e = new TextEncoder(); let o = '', n = 0; for (const ch of l) { const b = e.encode(ch).length; if (n + b > 74) { o += '\r\n '; n = 1; } o += ch; n += b; } return o + '\r\n'; };
export function ics(list, { days = [30, 7], expired = false, t = today(), stamp = new Date() } = {}) {
  const ds = stamp.toISOString().replace(/[-:]|\.\d+/g, ''), al = [...new Set(days.filter((d) => d >= 0 && d <= 365))].sort((a, b) => b - a), ev = [], bd = (i) => i.replace(/-/g, '');
  const event = (kind, r, end, title, headline, alarms) => { const desc = [headline, `${T('Produkt', 'Product')}: ${r.productName}`, r.merchant && `${T('Händler', 'Merchant')}: ${r.merchant}`, `${T('Kaufdatum', 'Purchased')}: ${fmtDate(r.purchaseDate)}`, `${T('Betrag', 'Amount')}: ${money(r.amountCents, r.currency)}`, r.orderNumber && `${T('Bestellnr.', 'Order no.')}: ${r.orderNumber}`, r.serialNumber && `${T('Seriennr.', 'Serial no.')}: ${r.serialNumber}`, r.merchantContact && `${T('Kontakt', 'Contact')}: ${r.merchantContact}`, r.notes && `${T('Notizen', 'Notes')}: ${r.notes}`].filter(Boolean).join('\n'); ev.push(['BEGIN:VEVENT', `UID:bontresor-${kind}-${r.id || bd(r.purchaseDate)}-${bd(end)}@bontresor.app`, `DTSTAMP:${ds}`, `DTSTART;VALUE=DATE:${bd(end)}`, `DTEND;VALUE=DATE:${bd(addDays(end, 1))}`, `SUMMARY:${icsEsc(title)}`, `DESCRIPTION:${icsEsc(desc)}`, ...(r.merchant ? [`LOCATION:${icsEsc(r.merchant)}`] : []), 'STATUS:CONFIRMED', ...alarms.flatMap((d) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `TRIGGER:${d ? `-P${d}D` : 'PT0M'}`, `DESCRIPTION:${icsEsc(title)}`, 'END:VALARM']), 'END:VEVENT']); };
  for (const r of list) { if (r.deletedAt) continue; const w = warranty(r, t), i = returnInfo(r, t); if (w.end && (expired || isOpen(w))) event('warranty', r, w.end, `${T('Garantieende', 'Warranty ends')}: ${r.productName}`, label(WARRANTY_TYPES, r.warrantyType), al.length ? al : [30, 7]); if (i.end && (expired || isOpen(i))) event('return', r, i.end, `${T('Rückgabefrist', 'Return period ends')}: ${r.productName}`, T(`Rückgabefrist (${r.returnDeadlineDays} Tage)`, `Return period (${r.returnDeadlineDays} days)`), [3, 1].filter((d) => d < r.returnDeadlineDays)); }
  return { count: ev.length, text: ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BonTresor//iOS 1.0//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:BonTresor', ...ev.flat(), 'END:VCALENDAR'].map(fold).join('') };
}
export function claimText(r, t = today()) {
  const w = warranty(r, t), de = L === 'de', S = { GEWAEHRLEISTUNG: ['Reklamation / Gewährleistungsanspruch (§ 437 BGB)', 'Complaint under statutory warranty rights'], HERSTELLERGARANTIE: ['Garantieantrag (Herstellergarantie)', 'Manufacturer warranty claim'], GARANTIEVERLAENGERUNG: ['Schadensmeldung (Garantieverlängerung)', 'Extended warranty claim'] }[r.warrantyType];
  const B = { GEWAEHRLEISTUNG: ['hiermit mache ich meinen gesetzlichen Gewährleistungsanspruch gemäß §§ 437, 439 BGB für das unten genannte Produkt geltend. Das Produkt weist einen Sachmangel auf. Ich bitte um kostenfreie Nacherfüllung (Reparatur oder Ersatzlieferung) innerhalb von 14 Tagen.', 'I am making a claim under my statutory warranty rights for the product below. The product is defective. Please repair or replace it free of charge within 14 days.'], HERSTELLERGARANTIE: ['hiermit melde ich einen Garantiefall im Rahmen der Herstellergarantie für das unten genannte Produkt an. Ich bitte um zeitnahe Prüfung sowie Reparatur oder Austausch.', 'I am reporting a defect covered by the manufacturer warranty for the product below. Please review the case and repair or replace the product.'], GARANTIEVERLAENGERUNG: ['hiermit melde ich einen Garantiefall im Rahmen der abgeschlossenen Garantieverlängerung für das unten genannte Produkt an. Ich bitte um Information zum weiteren Ablauf.', 'I am reporting a defect covered by my extended warranty for the product below. Please let me know the next steps.'] }[r.warrantyType];
  return [`${de ? 'Betreff' : 'Subject'}: ${T(S)} – ${r.productName}`, '', de ? 'Sehr geehrte Damen und Herren,' : 'Dear Sir or Madam,', '', T(B), '', de ? 'Kauf- und Produktdaten:' : 'Purchase details:', `• ${T('Produkt', 'Product')}: ${r.productName}`, r.merchant && `• ${T('Händler', 'Merchant')}: ${r.merchant}`, `• ${T('Kaufdatum', 'Purchase date')}: ${fmtDate(r.purchaseDate)}`, `• ${T('Kaufbetrag', 'Price')}: ${money(r.amountCents, r.currency)}`, w.end && `• ${T('Absicherung', 'Cover')}: ${label(WARRANTY_TYPES, r.warrantyType)} ${T('bis', 'until')} ${fmtDate(w.end)}`, r.orderNumber && `• ${T('Bestell-/Rechnungsnummer', 'Order/invoice number')}: ${r.orderNumber}`, r.serialNumber && `• ${T('Seriennummer / IMEI', 'Serial number / IMEI')}: ${r.serialNumber}`, '', de ? 'Fehlerbeschreibung:' : 'Description of the defect:', de ? '[Bitte kurz beschreiben, welcher Defekt vorliegt und seit wann]' : '[Please describe the defect and when it started]', '', ...(r.images.length ? [de ? 'Der Kaufbeleg liegt als Nachweis bei.' : 'The receipt is attached as proof of purchase.', ''] : []), de ? 'Mit freundlichen Grüßen' : 'Kind regards', de ? '[Ihr Name]' : '[Your name]'].filter((x) => x === '' || x).join('\n');
}
/** Verkaufstext, bewusst ohne Serien-, Bestellnummern, Barcodes und Kontaktdaten. */
export function listingText(r, t = today()) {
  const e = resale(r, t), w = warranty(r, t);
  return [`${r.productName} – ${T(CONDITIONS[r.resaleCondition])}`, '', `${T('Preisvorstellung', 'Asking price')}: ${e.cents ? money(e.cents, r.currency) + T(' VB', ' o.n.o.') : T('auf Anfrage', 'on request')}`, `${T('Zustand', 'Condition')}: ${T(CONDITIONS[r.resaleCondition])}`, `${T('Gekauft am', 'Bought on')} ${fmtDate(r.purchaseDate)}${r.merchant ? ` ${T('bei', 'at')} ${r.merchant}` : ''}`, r.amountCents > 0 && `${T('Neupreis', 'Original price')}: ${money(r.amountCents, r.currency)}`, w.end && w.days > 0 && `${T('Restgarantie bis', 'Warranty until')} ${fmtDate(w.end)}`, r.warrantyExtensionNote && `${T('Zusatzschutz', 'Extra cover')}: ${r.warrantyExtensionNote}`, r.images.length && T('Original-Kaufbeleg vorhanden.', 'Original receipt available.'), '', T('Privatverkauf, keine Rücknahme. Abholung oder Versand möglich.', 'Private sale, no returns. Pickup or shipping possible.')].filter((x) => x === '' || x).join('\n');
}
export const safeName = (s) => s.replace(/[^A-Za-z0-9ÄÖÜäöüß_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 36) || 'Beleg';

// ---------- Sicherung (gleiches Format wie die Android-Version, Schema 9) ----------
export function toBackup(list, budgetCents = 0) {
  return { schemaVersion: 9, appName: 'BonTresor', exportedAtMillis: Date.now(), monthlyBudgetCents: budgetCents, receipts: list.filter((r) => !r.deletedAt).map((r) => ({ productName: r.productName, merchant: r.merchant, category: r.category, amountCents: r.amountCents, purchaseDateIso: r.purchaseDate, warrantyMonths: r.warrantyMonths, notes: r.notes, imageFileName: r.images[0] || null, extraImageFileNames: r.images.slice(1), tags: r.tags, serialNumber: r.serialNumber, orderNumber: r.orderNumber, returnDeadlineDays: r.returnDeadlineDays, isPinned: r.isPinned, warrantyType: r.warrantyType, merchantContact: r.merchantContact, claimStatus: r.claimStatus, currency: r.currency, locationRoom: r.locationRoom, paymentMethod: r.paymentMethod, isTaxDeductible: r.isTaxDeductible, ocrRawText: r.ocrRawText, barcodeValue: r.barcodeValue, resaleCondition: r.resaleCondition, warrantyExtensionNote: r.warrantyExtensionNote, snoozedUntilEpochDay: r.snoozedUntil ? epoch(r.snoozedUntil) : null, createdAtMillis: r.createdAt, updatedAtMillis: r.updatedAt })) };
}
export function fromBackup(o) {
  if (!o || !Array.isArray(o.receipts)) throw new Error('format');
  return { budgetCents: Math.max(0, Number(o.monthlyBudgetCents) || 0), receipts: o.receipts.map((d) => receipt({ ...d, purchaseDate: d.purchaseDateIso, images: [d.imageFileName, ...(d.extraImageFileNames || [])], snoozedUntil: d.snoozedUntilEpochDay ? fromEpoch(d.snoozedUntilEpochDay) : null, createdAt: d.createdAtMillis, updatedAt: d.updatedAtMillis, id: '' })) };
}
/** Alle kuenftigen Erinnerungen eines Bestands, zeitlich sortiert (iOS erlaubt hoechstens 64). */
export function reminders(list, days = [30, 7], t = today()) {
  const o = []; for (const r of list) { if (r.deletedAt) continue; const w = warranty(r, t), i = returnInfo(r, t), add = (end, d, title, body) => { const at = addDays(end, -d); if (at > t && !(r.snoozedUntil && at <= r.snoozedUntil)) o.push({ at, id: r.id, title, body }); };
    if (w.end) for (const d of new Set([...days, 0])) add(w.end, d, T('Garantie endet', 'Warranty ends'), d === 0 ? T(`Heute ist der letzte Garantietag: ${r.productName}`, `Last day of warranty today: ${r.productName}`) : T(`Noch ${d} Tage Garantie: ${r.productName}`, `${d} days of warranty left: ${r.productName}`));
    if (i.end) for (const d of [3, 1, 0]) if (d < r.returnDeadlineDays) add(i.end, d, T('Rückgabefrist endet', 'Return period ends'), d === 0 ? T(`Heute letzter Rückgabetag: ${r.productName}`, `Last day to return today: ${r.productName}`) : d === 1 ? T(`Rückgabe nur noch bis morgen: ${r.productName}`, `Return by tomorrow: ${r.productName}`) : T(`Noch ${d} Tage Rückgabe: ${r.productName}`, `${d} days left to return: ${r.productName}`)); }
  return o.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 60);
}
