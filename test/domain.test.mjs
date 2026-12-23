// Testfaelle der Android-Version (JUnit) plus Faelle fuer die hier behobenen Schwaechen.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../src-web/domain.js';
const { receipt: R, parseReceipt: P } = D, eq = assert.equal, ok = assert.ok, NOW = '2026-12-22';

test('OCR: MediaMarkt, Monatsname, Folgezeile', () => {
  const a = P('KASSENBON\nMediaMarkt Saturn GmbH\n46286 Dorsten\nDatum: 14.11.2026  15:42\nSONY WH-1000XM5        299,00 A\nUSB-C Kabel             14,99 A\nMwSt 19%                50,13\nSUMME EUR              313,99\nEC-Karte               313,99', NOW);
  eq(a.purchaseDate, '2026-11-14'); eq(a.amountCents, 31399); eq(a.merchant, 'MediaMarkt Saturn GmbH'); eq(a.productName, 'SONY WH-1000XM5'); eq(a.category, 'ELEKTRONIK'); eq(a.paymentMethod, 'EC/Girocard');
  const b = P('Bauhaus Fachcentrum\nRechnungsdatum: 5. Oktober 2026\nBosch Akku-Bohrschrauber 1.249,50 EUR\nNetto 1.050,00 EUR\nZu zahlen: 1.249,50 €', NOW);
  eq(b.purchaseDate, '2026-10-05'); eq(b.amountCents, 124950); eq(b.category, 'BAUMARKT');
  const c = P('IKEA Deutschland\nBeleg 03.08.25\nKALLAX Regal 79,99\nGESAMTBETRAG\n79,99 EUR', NOW); eq(c.purchaseDate, '2025-08-03'); eq(c.amountCents, 7999); eq(c.merchant, 'IKEA Deutschland');
});
test('OCR: behobene Schwaechen', () => {
  assert.deepEqual(D.amounts('Total $1,199.00'), [119900]); assert.deepEqual(D.amounts("Total CHF 1'299.50"), [129950]); assert.deepEqual(D.amounts('WH-1000XM5 299,00 A'), [29900]); assert.deepEqual(D.amounts('Datum 14.11.2026'), []); assert.deepEqual(D.amounts('14.11.26 15:42'), []);
  eq(P('Shop\nZwischensumme 120,00\nRabatt 20,00\nSumme 100,00', NOW).amountCents, 10000);
  eq(P('Store\nDate 12/25/2025\nTotal $5.00', NOW).purchaseDate, '2025-12-25'); eq(P('REWE Markt\nMilch 1,19 B\nSUMME EUR 1,19', NOW).category, 'LEBENSMITTEL');
  ok(!D.suggestTags({ text: 'Mobilfunk Vertrag' }).includes('#Baumarkt'), '„obi“ in Mobil');
});
test('OCR: getrennte Fundstellen werden zu Zeilen', () => {
  const b = (text, x, y, w = 0.3) => ({ text, x, y, w, h: 0.02 });
  eq(D.rowsFromBoxes([b('313,99', 0.7, 0.502, 0.2), b('Saturn', 0.3, 0.1), b('SUMME EUR', 0.1, 0.5), b('299,00', 0.7, 0.3, 0.2), b('Kopfhörer', 0.1, 0.298)]), 'Saturn\nKopfhörer  299,00\nSUMME EUR  313,99');
});
test('Kennungen', () => {
  let i = D.identifiers('MediaMarkt Saturn GmbH\nRechnungsnr.: RG-2026-88421\nKaufdatum: 15.11.2026\nSony WH-1000XM5\nS/N: SN984512300A\nSumme EUR 299,00'); eq(i.order, 'RG-2026-88421'); eq(i.serial, 'SN984512300A');
  i = D.identifiers('Amazon EU S.a.r.l.\nBestellung 304-9876543-1234567\nIMEI: 356938035643809'); eq(i.order, '304-9876543-1234567'); eq(i.serial, '356938035643809');
  i = D.identifiers('OBI Baumarkt\nAuftrags-Nr. AUF-2026-771\nEAN-13: 4006381333931'); eq(i.order, 'AUF-2026-771'); eq(i.serial, '4006381333931');
  i = D.identifiers('Rechnung\nDatum: 12.10.2026\nVielen Dank für Ihren Einkauf'); eq(i.order, null); eq(i.serial, null);
});
test('Waehrung und Zahlungsart', () => {
  for (const [s, c] of [['DIGITEC\nGesamtbetrag CHF 349.00', 'CHF'], ['Total Fr. 89.50', 'CHF'], ['Apple Store NYC\nTotal $1,199.00', 'USD'], ['Argos UK\nTotal £249.99', 'GBP'], ['MediaMarkt\nSumme 599,00 €', 'EUR'], ['Ohne Währungsangabe 49,99', 'EUR']]) eq(D.detectCurrency(s), c, s);
  eq(D.money(129900), '1.299,00 €'); eq(D.money(34950, 'CHF'), '349,50 CHF'); eq(D.money(9999, 'USD'), '99,99 $'); eq(D.money(123456789), '1.234.567,89 €');
  eq(D.totalsText([R({ amountCents: 10000 }), R({ amountCents: 25000, currency: 'CHF' }), R({ amountCents: 5000 })]), '150,00 € · 250,00 CHF');
  for (const [s, p] of [['Summe 149,00 EUR\nEC-KARTE Kontaktlos', 'EC/Girocard'], ['REWE\nGIROCARD Zahlung', 'EC/Girocard'], ['VISA **** 1234', 'Kreditkarte'], ['MASTERCARD', 'Kreditkarte'], ['Zahlungsart: PayPal', 'PayPal'], ['Barzahlung\nGegeben 50,00\nRückgeld 12,50', 'Bar'], ['Zahlung per Überweisung / Vorkasse', 'Überweisung'], ['Einlösung Geschenkkarte / Gutschein', 'Gutschein'], ['Artikel 19,99 EUR', null]]) eq(P(s, NOW).paymentMethod, p, s);
  for (const [s, v] of [['1.234,56 €', 123456], ['49,99', 4999], ['19.95', 1995], ['1,299.00', 129900], ['1.299', 129900], ['', 0], ['abc', null], ['-5', null]]) eq(D.parseMoney(s), v, s);
});
test('Schlagwoerter', () => {
  const t = D.suggestTags({ text: 'Rechnung inkl. 19% MwSt. Lenovo ThinkPad + 3 Jahre Garantieverlängerung', category: 'ELEKTRONIK', amountCents: 119900, warrantyMonths: 36 }); for (const x of ['#Technik', '#Steuer', '#GarantiePlus', '#Hochwertig']) ok(t.includes(x), x);
  ok(D.suggestTags({ text: 'Miele Waschmaschine W1' }).includes('#Haushalt')); const o = D.suggestTags({ text: 'Ergonomischer Bürostuhl & Schreibtisch', merchant: 'IKEA' }); ok(o.includes('#Büro') && o.includes('#Steuer'));
  eq(D.normTag('  steuer  '), '#Steuer'); eq(D.normTag('##Arbeits zimmer,'), '#Arbeitszimmer'); eq(D.normTag('   #  '), ''); assert.deepEqual(D.normTags(['Steuer', '#steuer', 'Technik', '']), ['#Steuer', '#Technik']);
});
test('Garantie und Rueckgabe', () => {
  let w = D.warranty(R({ purchaseDate: '2026-01-01', warrantyMonths: 24 }), NOW); eq(w.status, 'ACTIVE'); eq(w.end, '2028-01-01'); eq(w.days, 375); ok(w.fraction > 0.45 && w.fraction < 0.55);
  w = D.warranty(R({ purchaseDate: '2025-01-10', warrantyMonths: 24 }), NOW); eq(w.status, 'SOON'); eq(w.days, 19); eq(D.warranty(R({ purchaseDate: '2024-01-01', warrantyMonths: 24 }), NOW).status, 'EXPIRED');
  eq(D.addMonths('2024-02-29', 12), '2025-02-28'); eq(D.addMonths('2026-01-31', 1), '2026-02-28'); eq(D.addMonths('2026-12-15', 1), '2027-01-15'); eq(D.addMonths('2026-01-15', -1), '2025-12-15'); eq(D.addDays('2026-12-31', 1), '2027-01-01');
  const r = (d, t) => D.returnInfo(R({ purchaseDate: '2026-12-01', returnDeadlineDays: d }), t); eq(r(0, '2026-12-05').status, 'NONE'); eq(D.returnLabel(r(30, '2026-12-10')), 'Rückgabe: noch 21 Tage'); eq(D.returnLabel(r(14, '2026-12-13')), 'Rückgabe: noch 2 Tage'); eq(D.returnLabel(r(14, '2026-12-15')), 'Rückgabe: heute letzter Tag!'); eq(D.returnLabel(r(14, '2026-12-16')), 'Rückgabefrist abgelaufen');
});
test('Doppelte Belege', () => {
  const e = [R({ id: 'a', merchant: 'MediaMarkt', amountCents: 32900, purchaseDate: '2026-06-15', orderNumber: 'MM-2026-88412' })], c = (o) => D.findDuplicate(R({ merchant: '  mediamarkt ', amountCents: 32900, purchaseDate: '2026-06-18', ...o }), e);
  eq(c({ merchant: 'Saturn', orderNumber: 'mm-2026-88412', purchaseDate: '2026-07-01' }).existing.id, 'a'); ok(c({})); eq(c({ purchaseDate: '2026-06-20' }), null); eq(c({ amountCents: 34900 }), null); eq(c({ id: 'a' }), null);
});
test('Zeitwert', () => {
  const b = { category: 'ELEKTRONIK', amountCents: 120000, purchaseDate: '2025-12-22', warrantyMonths: 24, images: ['a.jpg'], resaleCondition: 'NEUWERTIG' }, m = D.resale(R(b), NOW), u = D.resale(R({ ...b, resaleCondition: 'GEBRAUCHT', warrantyMonths: 0, images: [] }), NOW);
  ok(m.cents > u.cents && m.cents <= 120000 && m.warrantyBonus && m.receiptBonus && !u.warrantyBonus && !u.receiptBonus && m.min <= m.cents && m.max >= m.cents);
  const old = { amountCents: 100000, purchaseDate: '2024-12-22', resaleCondition: 'SEHR_GUT' }; ok(D.resale(R({ ...old, category: 'BAUMARKT' }), NOW).cents > D.resale(R({ ...old, category: 'ELEKTRONIK' }), NOW).cents); eq(D.resale(R({}), NOW).cents, 0);
  const t = D.listingText(R({ productName: 'Sony WH-1000XM5', merchant: 'Saturn', category: 'ELEKTRONIK', amountCents: 34900, purchaseDate: '2026-06-15', warrantyMonths: 24, images: ['b.jpg'], serialNumber: 'SN-SECRET', orderNumber: 'ORD-PRIVATE', barcodeValue: '4548736132610', merchantContact: 'support@saturn.de', resaleCondition: 'SEHR_GUT', warrantyExtensionNote: 'Komplettschutz bis 2029' }), NOW);
  for (const x of ['Sony WH-1000XM5', 'Sehr gut', '15.06.2026', 'VB', 'Restgarantie', 'Komplettschutz bis 2029', 'Original-Kaufbeleg']) ok(t.includes(x), x); for (const x of ['SECRET', 'PRIVATE', '4548736132610', 'support@']) ok(!t.includes(x), x);
});
test('CSV', () => {
  const l = [R({ productName: 'ThinkPad T14; Gen 5', merchant: 'Cyberport', category: 'ELEKTRONIK', amountCents: 129999, purchaseDate: '2026-03-10', warrantyMonths: 24, orderNumber: 'CP-2026-991', serialNumber: 'PF4ABCD1', returnDeadlineDays: 30, tags: ['#Steuer'], paymentMethod: 'PayPal' }), R({ productName: 'Kaffeemaschine', merchant: 'Saturn', amountCents: 19950, purchaseDate: '2025-11-05', warrantyMonths: 24 })];
  const c = D.csv(l, {}, '2026-03-20'), z = c.slice(1).trimEnd().split('\r\n'); ok(c.startsWith('\uFEFF')); eq(z.length, 4); ok(z[0].startsWith('Produkt;Händler;Kategorie;Kaufdatum;Betrag (EUR);Garantieende;Status;Rückgabefrist;Bestellnr.;Seriennr.;Tags')); ok(z[1].startsWith('"ThinkPad T14; Gen 5";Cyberport;')); ok(z[1].includes('1299,99') && z[1].endsWith('PayPal;Ja')); ok(z[3].startsWith('SUMME;2 Belege;;;1499,49;'));
  const x = D.csv(l, { year: 2026, tax: true }, '2026-03-20'); ok(!x.includes('Kaffeemaschine') && x.includes('SUMME;1 Belege;;;1299,99;'));
  const mix = D.csv([...l, R({ productName: '=1+1', amountCents: 5000, currency: 'CHF' })]); ok(mix.includes('SUMME;1 Belege;;;50,00;;;;;;;CHF') && mix.includes('SUMME;2 Belege;;;1499,49;;;;;;;EUR'), 'Waehrungen getrennt'); ok(mix.includes("'=1+1"), 'keine Formel-Einschleusung');
});
test('Kalender', () => {
  const s = D.ics([R({ id: '42', productName: 'Sony Kopfhörer, Pro; Edition', merchant: 'MediaMarkt, Berlin', amountCents: 29900, purchaseDate: '2026-12-10', warrantyMonths: 24, returnDeadlineDays: 30, notes: 'Zeile 1\nZeile 2' })], { expired: true, t: NOW, stamp: new Date('2026-12-22T09:00:00Z') }), u = s.text.replace(/\r\n /g, '');
  eq(s.count, 2); ok(s.text.startsWith('BEGIN:VCALENDAR\r\n') && s.text.endsWith('END:VCALENDAR\r\n')); for (const x of ['DTSTAMP:20261222T090000Z', 'DTSTART;VALUE=DATE:20281210\r\n', 'DTEND;VALUE=DATE:20281211', 'DTSTART;VALUE=DATE:20270109', 'TRIGGER:-P30D', 'TRIGGER:-P7D', 'SUMMARY:Garantieende: Sony Kopfhörer\\, Pro\\; Edition', 'LOCATION:MediaMarkt\\, Berlin', 'Zeile 1\\nZeile 2']) ok(u.includes(x), x);
  for (const l of s.text.split('\r\n')) ok(new TextEncoder().encode(l).length <= 75, l);
  eq(D.ics([R({ purchaseDate: '2026-01-15', warrantyMonths: 24, returnDeadlineDays: 14 }), R({ purchaseDate: '2022-01-01', warrantyMonths: 24, returnDeadlineDays: 14 }), R({ purchaseDate: '2026-12-20', returnDeadlineDays: 30 })], { t: NOW }).count, 2);
});
test('Auswertung, Budget, Zeitleiste', () => {
  const r = (amountCents, purchaseDate, o) => R({ amountCents, purchaseDate, warrantyMonths: 24, category: 'ELEKTRONIK', ...o }), l = [r(20000, '2026-12-05'), r(10000, '2026-12-15'), r(50000, '2026-11-20'), r(99000, '2026-12-18', { deletedAt: 1 }), r(100000, '2025-06-14'), r(7700, '2026-12-01', { currency: 'CHF' })], s = D.stats(l, NOW);
  eq(s.monthCents, 30000); eq(s.monthCount, 2); eq(s.prevMonthCents, 50000); eq(s.yearCents, 80000); eq(s.prevYearCents, 100000); eq(s.yearDelta, -20); assert.deepEqual(s.others, [['CHF', 7700]]); eq(s.months.length, 6); eq(s.months[0].key, '2026-07');
  for (const [b, v] of [[0, 'UNSET'], [50000, 'HEALTHY'], [35000, 'WARNING'], [30000, 'EXCEEDED']]) eq(D.budget(30000, b).level, v); eq(D.budget(30000, 20000).left, -10000);
  const t = D.timeline([R({ productName: 'Laptop', amountCents: 120000, purchaseDate: '2025-01-10', warrantyMonths: 24 }), R({ productName: 'Monitor', amountCents: 35000, purchaseDate: '2025-01-25', warrantyMonths: 24 }), R({ amountCents: 25000, purchaseDate: '2025-06-15', warrantyMonths: 24 }), R({ purchaseDate: '2023-01-01', warrantyMonths: 24 }), R({ purchaseDate: '2026-06-22', warrantyMonths: 24 }), R({ purchaseDate: '2025-01-15', warrantyMonths: 24, deletedAt: 1 })], NOW);
  eq(t.length, 2); eq(t[0].label, 'Januar 2027'); eq(t[0].total, '1.550,00 €'); eq(t[0].items[0].r.productName, 'Laptop'); eq(t[0].items[0].days, 19); eq(t[1].label, 'Juni 2027');
});
test('Filter und Suche', () => {
  const l = [R({ productName: 'Bohrer', merchant: 'OBI', amountCents: 8000, purchaseDate: '2026-05-01', ocrRawText: 'Sonderaktion', tags: ['Steuer'] }), R({ productName: 'Lampe', merchant: 'IKEA', amountCents: 2500, purchaseDate: '2025-02-01', locationRoom: 'Büro' })], n = (f) => D.applyFilter(l, f, NOW).map((r) => r.productName).join();
  eq(n({}), 'Bohrer,Lampe'); eq(n({ query: 'sonder obi' }), 'Bohrer'); eq(n({ from: '2026-01-01' }), 'Bohrer'); eq(n({ to: '2025-12-31' }), 'Lampe'); eq(n({ max: 5000 }), 'Lampe'); eq(n({ min: 5000 }), 'Bohrer'); eq(n({ merchant: 'ikea' }), 'Lampe'); eq(n({ quick: 'tax' }), 'Bohrer'); eq(n({ room: 'büro' }), 'Lampe');
});
test('Reklamation, Barcode, Papierkorb', () => {
  const r = { productName: 'Bosch GSR 18V', merchant: 'OBI Baumarkt', amountCents: 18999, purchaseDate: '2025-11-10', warrantyMonths: 24, orderNumber: 'OBI-99102', serialNumber: 'SN-BOSCH-7712' }, t = D.claimText(R(r), NOW); for (const x of ['§ 437 BGB', 'Bosch GSR 18V', 'OBI Baumarkt', '10.11.2025', 'OBI-99102', 'SN-BOSCH-7712']) ok(t.includes(x), x); ok(!t.includes('liegt als Nachweis bei'), 'ohne Bild kein Hinweis auf Anlage'); ok(D.claimText(R({ ...r, warrantyType: 'HERSTELLERGARANTIE' })).includes('Herstellergarantie'));
  eq(D.parseBarcode(' 4006381333931 ', 'EAN_13').kind, 'product'); eq(D.parseBarcode('C02X9988ABCD', 'CODE_128').serial, 'C02X9988ABCD'); const q = D.parseBarcode('https://garantie.example.de/reg?sn=AB123456', 'QR_CODE'); eq(q.url, 'https://garantie.example.de/reg?sn=AB123456'); eq(q.serial, 'AB123456'); eq(D.parseBarcode('Model: X1; IMEI: 356938035643809', 'QR_CODE').serial, '356938035643809'); eq(D.parseBarcode('  ', 'EAN_13'), null);
  const b = 17e11; eq(D.trashDays(b, b), 30); eq(D.trashDays(b, b + 15 * D.DAY), 15); ok(!D.trashExpired(b, b + 30 * D.DAY - 1)); ok(D.trashExpired(b, b + 30 * D.DAY)); eq(D.trashLabel(b, b + 29 * D.DAY), 'Noch 1 Tag im Papierkorb'); eq(D.trashLabel(b, b + 30 * D.DAY), 'Wird heute endgültig gelöscht');
});
test('Sicherung: Hin- und Rueckweg, alte Android-Staende', () => {
  const r = R({ productName: 'A', category: 'BAUMARKT', amountCents: 5, purchaseDate: '2026-02-03', images: ['x.jpg', 'y.jpg'], tags: ['Eins'], snoozedUntil: '2026-12-30', isPinned: true }), b = D.fromBackup(JSON.parse(JSON.stringify(D.toBackup([r, R({ deletedAt: 1 })], 40000)))); eq(b.budgetCents, 40000); eq(b.receipts.length, 1); assert.deepEqual({ ...b.receipts[0], id: r.id }, r);
  const v1 = D.fromBackup({ schemaVersion: 1, receipts: [{ productName: 'Alt', merchant: 'X', category: 'ELEKTRONIK', amountCents: 100, purchaseDateIso: '2024-01-02', warrantyMonths: 24 }] }).receipts[0]; eq(v1.warrantyType, 'GEWAEHRLEISTUNG'); eq(v1.currency, 'EUR'); assert.throws(() => D.fromBackup({}));
});
test('Erinnerungen', () => {
  const l = [R({ id: 'a', productName: 'X', purchaseDate: '2025-01-25', warrantyMonths: 24 }), R({ id: 'b', productName: 'Y', purchaseDate: '2026-12-20', returnDeadlineDays: 14 })], e = D.reminders(l, [30, 7], NOW); assert.deepEqual(e.map((x) => x.id + x.at), ['a2026-12-26', 'b2026-12-31', 'b2027-01-02', 'b2027-01-03', 'a2027-01-18', 'a2027-01-25']);
  eq(D.reminders([{ ...l[0], snoozedUntil: '2027-01-20' }], [30, 7], NOW).length, 1); ok(D.reminders(Array.from({ length: 100 }, () => l[0]), [30, 7], NOW).length <= 60);
});
test('Englisch', () => { D.setLang('en'); eq(D.money(129900, 'USD'), '$1,299.00'); eq(D.money(129900, 'CHF'), '1,299.00 CHF'); eq(D.warrantyLabel(D.warranty(R({ purchaseDate: '2025-01-10', warrantyMonths: 24 }), NOW)), '19 days left'); ok(D.csv([R({ productName: 'A, B', amountCents: 123456 })]).includes('"A, B"')); ok(D.claimText(R({ productName: 'Z' })).startsWith('Subject:')); D.setLang('de'); });
