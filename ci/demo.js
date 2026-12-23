window.DEMO.query = { demo: '1', theme: 'light' };
// Nur fuer den Simulator (ci/sim.sh): Selbsttest und automatischer Rundgang fuer das Vorschauvideo. Nie im Store-Build.
(function () {
  const D = window.DEMO, q = new URLSearchParams({ noonb: '1', lang: D.lang, ...(D.query || {}) }); window.__demo = true;
  history.replaceState(null, '', '?' + q);
  const errs = (D.errs = []); addEventListener('error', (e) => errs.push(String(e.message))); addEventListener('unhandledrejection', (e) => errs.push(String(e.reason?.message || e.reason)));
  const wait = (D.wait = (ms) => new Promise((r) => setTimeout(r, ms)));
  D.until = async (f, ms = 20000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('Zeit abgelaufen: ' + f); await wait(100); } };
  D.report = async (r) => { r.errors = errs; r.ok = r.ok && !errs.length; if (window.Capacitor?.isNativePlatform?.()) await Capacitor.nativePromise('Filesystem', 'writeFile', { path: 'selftest.json', data: JSON.stringify(r), directory: 'DOCUMENTS', encoding: 'utf8' }); window.__report = r; };
  // Farbtafeln markieren Anfang und Ende der Aufnahme, danach wird exakt darauf zugeschnitten
  D.mark = async (on, col) => { let m = document.getElementById('mark'); if (on) { m = document.createElement('div'); m.id = 'mark'; m.style.cssText = `position:fixed;inset:0;z-index:2147483647;background:${col}`; document.body.append(m); } else m?.remove(); };
  const fg = document.createElement('div'); fg.style.cssText = 'position:fixed;left:50%;top:115%;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(140,140,150,.42);border:2px solid rgba(255,255,255,.85);box-shadow:0 2px 10px rgba(0,0,0,.35);z-index:2147483000;pointer-events:none;transition:left .42s ease,top .42s ease,transform .12s';
  D.tap = async (sel, after = 700) => {
    fg.isConnected || document.body.append(fg); const el = typeof sel === 'string' ? document.querySelector(sel) : sel(); if (!el) { errs.push('nicht gefunden: ' + sel); return; }
    const r = el.getBoundingClientRect(); fg.style.left = r.left + r.width / 2 + 'px'; fg.style.top = r.top + r.height / 2 + 'px'; await wait(460); fg.style.transform = 'scale(.78)'; await wait(110); fg.style.transform = ''; el.click(); await wait(after);
  };
  D.park = () => { fg.style.top = '115%'; };
  D.text = (t, root = document) => [...root.querySelectorAll('button,a,label')].filter((b) => b.getClientRects().length && b.innerText.trim().toLowerCase().includes(t.toLowerCase())).sort((a, b) => a.innerText.length - b.innerText.length)[0];
  D.scroll = async (dy, ms = 900) => { const s = document.querySelector('.scroll'), y0 = s.scrollTop, t0 = performance.now(); await new Promise((res) => { const f = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; s.scrollTop = y0 + dy * e; k < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); }); await wait(250); };
  D.go = (self, video, prep) => addEventListener('load', async () => {
    try {
      await D.until(D.ready); await prep?.();
      if (D.mode === 'selftest') { await D.report(await self()); return; }
      if (D.mode === 'video') { await D.mark(true, '#ff00ff'); await wait(2500); D.mark(false); await video(); D.park(); await D.mark(true, '#00ff00'); D.done = true; }
    } catch (e) { errs.push(String(e?.stack || e)); await D.report({ ok: false }); }
  });
})();
// BonTresor: Selbsttest der nativen Teile (Texterkennung, Codes, Verschluesselung, Dateien) und Rundgang.
(function () {
  const D = window.DEMO, wait = D.wait; D.ready = () => window.BT?.ready;
  const LINES = ['TECHNIK NORD GMBH', 'Hafenstrasse 12, 20457 Hamburg', '', 'Funkkopfhoerer Pro        249,00', 'USB-C Kabel                12,99', '', 'SUMME EUR                 261,99', 'EC-Karte                  261,99', '', 'Datum 14.11.2026   16:42', 'Bon-Nr. 88421', 'Vielen Dank fuer Ihren Einkauf'];
  D.receipt = LINES.join('\n').replace('hoerer', 'hörer').replace('TECHNIK NORD GMBH', 'Technik Nord GmbH');
  const draw = () => { const c = document.createElement('canvas'); c.width = 900; c.height = 1100; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 900, 1100); x.fillStyle = '#111'; x.font = '34px Menlo, monospace'; LINES.forEach((l, i) => x.fillText(l, 60, 110 + i * 62)); return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); };
  D.go(async () => {
    const { S, D: L } = BT, r = {}, B = S.Bon; r.features = await B.features();
    const jpg = new Uint8Array(await (await draw()).arrayBuffer()), t0 = performance.now(), o = await S.recognize(jpg); r.ocrMs = Math.round(performance.now() - t0); r.text = o.text;
    r.ocr = /technik nord/i.test(o.text) && /261[.,]99/.test(o.text) && /14\.11\.2026/.test(o.text);
    const msg = S.b64(new TextEncoder().encode('Grüße aus dem Tresor')), sealed = await B.seal({ password: 'geheim-1', data: msg });
    r.crypto = atob(sealed.data).startsWith('BNTR1') && (await B.open({ password: 'geheim-1', data: sealed.data })).data === msg; r.wrong = await B.open({ password: 'falsch', data: sealed.data }).then(() => false, () => true);
    const h = await S.hashPin('2580'); r.pin = (await S.hashPin('2580', h.salt)).hash === h.hash && (await S.hashPin('2581', h.salt)).hash !== h.hash;
    const n = await S.saveImage(jpg), back = await S.readImage(n), url = await S.imageUrl(n); r.image = back.length === jpg.length && (await new Promise((res) => { const i = new Image(); i.onload = () => res(i.width === 900); i.onerror = () => res(false); i.src = url; }));
    r.demo = BT.db.receipts.length; await S.save(); BT.scanned(o.text); await wait(900); const v = [...document.querySelectorAll('.form input')].map((i) => i.value); r.form = v; r.amount = v.some((x) => /^261[.,]99$/.test(x));
    r.ok = r.ocr && r.crypto && r.wrong && r.pin && r.image && r.demo > 5 && r.amount; return r;
  }, async () => {
    const de = D.lang === 'de', tab = (i) => () => document.querySelectorAll('nav button')[i];
    await wait(1700); await D.scroll(560, 1200); await wait(700); await D.scroll(-560, 600);
    await D.tap(tab(2), 1100); document.querySelectorAll('.modal,.ov').forEach((m) => m.remove()); D.park();
    BT.scanned(D.receipt); await wait(3000); await D.tap(() => D.text(de ? 'Sichern' : 'Save') || D.text(de ? 'Speichern' : 'Save'), 1200);
    BT.go('home'); await D.tap(tab(1), 1300); await D.scroll(360, 900);
    BT.open(BT.db.receipts.find((r) => r.pinned)?.id || BT.db.receipts[0].id); await wait(1700); await D.scroll(320, 800); await wait(500);
    await D.tap(tab(3), 1900); await D.tap(tab(0), 1300);
  }, async () => { if (D.mode === 'video') BT.db.settings.onboarded = true; });
})();
