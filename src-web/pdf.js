// Kleiner PDF-Schreiber (Helvetica, JPEG-Bilder) und die drei Berichte. Laeuft komplett auf dem Geraet.
import * as D from './domain.js';
const { T } = D, PW = 595, PH = 842, M = 40, GREEN = '0E5A4B', INK = '17211E', MUTE = '5B6B66';
const WID = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584'.split(' ').map(Number);
const CP = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153 };
const code = (ch) => { const c = ch.charCodeAt(0); return CP[ch] || (c < 256 ? c : 63); };
const cw = (ch) => { const c = ch.charCodeAt(0); if (c >= 32 && c < 127) return WID[c - 32]; const b = ch.normalize('NFD').charCodeAt(0); return ch === 'ß' ? 611 : b >= 32 && b < 127 ? WID[b - 32] : 556; };
export const width = (s, size, bold) => ([...s].reduce((a, c) => a + cw(c), 0) / 1000) * size * (bold ? 1.06 : 1);
export const fit = (s, max, size, bold) => { s = s.replace(/\s+/g, ' '); if (width(s, size, bold) <= max) return s; while (s && width(s + '…', size, bold) > max) s = s.slice(0, -1); return s + '…'; };
export function wrap(s, max, size) { const o = []; for (const p of s.split('\n')) { let c = ''; for (const w of p.split(' ')) { const n = c ? c + ' ' + w : w; if (width(n, size) <= max) c = n; else { if (c) o.push(c); c = fit(w, max, size); } } o.push(c); } return o; }
const rgb = (h) => [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const jpegSize = (b) => { for (let i = 2; i < b.length - 9;) { if (b[i] !== 255) { i++; continue; } const m = b[i + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8], n: b[i + 9] }; if (m === 255 || m === 0xd8 || (m >= 0xd0 && m <= 0xd7)) { i += m === 255 ? 1 : 2; continue; } i += 2 + ((b[i + 2] << 8) | b[i + 3]); } return null; };

export class Pdf {
  constructor() { this.pages = []; this.imgs = []; this.add(); }
  add() { this.p = { ops: [], imgs: new Set() }; this.pages.push(this.p); return this; }
  rect(x, y, w, h, c) { this.p.ops.push(`${rgb(c)} rg ${x.toFixed(1)} ${(PH - y - h).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`); }
  text(s, x, y, { size = 10.5, bold = false, color = INK, right = false, max = 0 } = {}) {
    s = String(s); if (max) s = fit(s, max, size, bold); if (right) x -= width(s, size, bold);
    const hex = [...s].map((c) => code(c).toString(16).padStart(2, '0')).join('');
    this.p.ops.push(`BT /F${bold ? 2 : 1} ${size} Tf ${rgb(color)} rg ${x.toFixed(1)} ${(PH - y).toFixed(1)} Td <${hex}> Tj ET`);
  }
  image(bytes, x, y, w, h) { const s = jpegSize(bytes); if (!s) return false; const k = Math.min(w / s.w, h / s.h), W = s.w * k, H = s.h * k; let i = this.imgs.findIndex((q) => q.bytes === bytes); if (i < 0) i = this.imgs.push({ bytes, ...s }) - 1; this.p.imgs.add(i); this.p.ops.push(`q ${W.toFixed(1)} 0 0 ${H.toFixed(1)} ${(x + (w - W) / 2).toFixed(1)} ${(PH - y - H).toFixed(1)} cm /I${i} Do Q`); return true; }
  bytes() {
    const e = new TextEncoder(), out = [], off = []; let len = 0; const put = (d) => { const b = typeof d === 'string' ? e.encode(d) : d; out.push(b); len += b.length; }, obj = (n, d, s) => { off[n] = len; put(`${n} 0 obj\n${d}\n`); if (s) { put('stream\n'); put(s); put('\nendstream\n'); } put('endobj\n'); };
    const np = this.pages.length, im = 5, pg = im + this.imgs.length;
    put('%PDF-1.4\n%\u00e2\u00e3\n'); obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${np}/Kids[${this.pages.map((_, i) => `${pg + i * 2} 0 R`).join(' ')}]>>`);
    obj(3, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'); obj(4, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>');
    this.imgs.forEach((q, i) => obj(im + i, `<</Type/XObject/Subtype/Image/Width ${q.w}/Height ${q.h}/BitsPerComponent 8/ColorSpace/${q.n === 1 ? 'DeviceGray' : 'DeviceRGB'}/Filter/DCTDecode/Length ${q.bytes.length}>>`, q.bytes));
    this.pages.forEach((p, i) => { const s = e.encode(p.ops.join('\n')), n = pg + i * 2; obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PW} ${PH}]/Contents ${n + 1} 0 R/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<<${[...p.imgs].map((k) => `/I${k} ${im + k} 0 R`).join('')}>>>>>>`); obj(n + 1, `<</Length ${s.length}>>`, s); });
    const x = len, n = off.length; put(`xref\n0 ${n}\n0000000000 65535 f \n${off.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`);
    const r = new Uint8Array(len); let o = 0; for (const b of out) { r.set(b, o); o += b.length; } return r;
  }
}
const head = (d, title, sub) => { d.rect(0, 0, PW, 84, GREEN); d.text(title, M, 40, { size: 19, bold: true, color: 'FFFFFF', max: PW - 2 * M }); d.text(sub, M, 62, { size: 10.5, color: 'CBEAE2', max: PW - 2 * M }); return 112; };
const foot = (d) => d.pages.forEach((p, i) => { d.p = p; d.text(`BonTresor · ${T('Seite', 'Page')} ${i + 1}/${d.pages.length}`, PW - M, PH - 20, { size: 9, color: MUTE, right: true }); });
const made = () => `${T('Erstellt am', 'Created on')} ${D.fmtDate(D.today())}`;

/** Reklamationsunterlagen: Daten auf Seite 1, jedes Belegbild gross auf eigener Seite. */
export function claimPdf(r, images) {
  const d = new Pdf(); let y = head(d, T('Kauf- und Garantienachweis', 'Proof of purchase and warranty'), made()); const w = D.warranty(r), i = D.returnInfo(r);
  d.text(r.productName, M, y + 6, { size: 17, bold: true, max: PW - 2 * M }); y += 28;
  const rows = [[T('Händler', 'Merchant'), r.merchant || '–'], [T('Kategorie', 'Category'), D.label(D.CATEGORIES, r.category)], [T('Kaufdatum', 'Purchase date'), D.fmtDate(r.purchaseDate)], [T('Kaufpreis', 'Price'), D.money(r.amountCents, r.currency)], w.end && [D.label(D.WARRANTY_TYPES, r.warrantyType), `${T('bis', 'until')} ${D.fmtDate(w.end)} (${D.warrantyLabel(w)})`], i.end && [T('Rückgabe bis', 'Return by'), D.fmtDate(i.end)], r.orderNumber && [T('Bestell-/Rechnungsnr.', 'Order/invoice no.'), r.orderNumber], r.serialNumber && [T('Seriennr. / IMEI', 'Serial no. / IMEI'), r.serialNumber], r.paymentMethod && [T('Zahlungsart', 'Payment'), r.paymentMethod], r.warrantyExtensionNote && [T('Zusatzschutz', 'Extra cover'), r.warrantyExtensionNote]].filter(Boolean);
  d.rect(M, y, PW - 2 * M, rows.length * 22 + 12, 'EAF4F1'); rows.forEach(([a, b], k) => { d.text(a, M + 12, y + 21 + k * 22, { color: MUTE }); d.text(b, M + 190, y + 21 + k * 22, { bold: true, max: PW - 2 * M - 200 }); }); y += rows.length * 22 + 36;
  if (r.notes) { d.text(T('Notizen', 'Notes'), M, y, { bold: true, size: 13, color: GREEN }); y += 18; for (const l of wrap(r.notes, PW - 2 * M, 10.5).slice(0, 8)) { d.text(l, M, y); y += 14; } y += 14; }
  if (images.length === 1 && y < 480) d.image(images[0], M, y, PW - 2 * M, PH - y - 44); else for (const b of images) { d.add(); d.image(b, M, M, PW - 2 * M, PH - 2 * M - 20); }
  foot(d); return d.bytes();
}
/** Tabelle mit Zwischensummen je Gruppe (Ausgabenbericht nach Kategorie, Inventar nach Raum). */
function table(title, sub, list, group) {
  const d = new Pdf(); let y = head(d, title, sub); d.text(T('Belege', 'Receipts'), M, y, { color: MUTE }); d.text(String(list.length), M, y + 20, { size: 17, bold: true }); d.text(T('Gesamt', 'Total'), M + 120, y, { color: MUTE }); d.text(D.totalsText(list), M + 120, y + 20, { size: 17, bold: true, max: PW - 2 * M - 120 }); y += 50;
  const g = new Map(); for (const r of list) { const k = group(r); (g.get(k) || g.set(k, []).get(k)).push(r); }
  const need = (h) => { if (y + h > PH - 44) { d.add(); y = 52; } };
  for (const [k, l] of [...g].sort((a, b) => b[1].reduce((s, r) => s + r.amountCents, 0) - a[1].reduce((s, r) => s + r.amountCents, 0))) {
    need(70); d.rect(M, y, PW - 2 * M, 24, 'EAF4F1'); d.text(`${k} (${l.length})`, M + 10, y + 16, { bold: true, color: GREEN, max: 280 }); d.text(D.totalsText(l), PW - M - 10, y + 16, { bold: true, color: GREEN, right: true, max: 220 }); y += 24;
    for (const r of l.sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate))) { need(34); const w = D.warranty(r); d.text(r.productName || r.merchant, M + 10, y + 15, { bold: true, max: 360 }); d.text(D.money(r.amountCents, r.currency), PW - M - 10, y + 15, { right: true }); d.text([D.fmtDate(r.purchaseDate), r.merchant, r.serialNumber && `S/N ${r.serialNumber}`, w.end && `${T('Garantie bis', 'Warranty until')} ${D.fmtDate(w.end)}`].filter(Boolean).join(' · '), M + 10, y + 28, { size: 9, color: MUTE, max: PW - 2 * M - 20 }); y += 34; d.rect(M + 10, y, PW - 2 * M - 20, 0.5, 'DCE5E2'); }
    y += 14;
  }
  foot(d); return d.bytes();
}
export const expensePdf = (list, range) => table(T('Ausgabenbericht', 'Expense report'), `${range} · ${made()}`, list, (r) => D.label(D.CATEGORIES, r.category));
export const inventoryPdf = (list) => table(T('Hausrat- und Garantie-Inventar', 'Home and warranty inventory'), made(), list, (r) => r.locationRoom || T('Ohne Raum', 'No room'));
