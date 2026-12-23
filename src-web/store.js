// Speicher und Geraetefunktionen. Auf iOS Dateien im App-Ordner, im Browser (Tests) localStorage.
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { zipSync, unzipSync, strToU8, strFromU8 } from 'fflate';
import * as D from './domain.js';

export const native = Capacitor.isNativePlatform();
export const Bon = registerPlugin('BonNative');
const DIR = Directory.Library, BASE = 'bontresor/';
export const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const DEFAULTS = { lang: '', theme: 'system', reminders: false, days: [30, 7], warrantyMonths: 24, currency: 'EUR', budgetCents: 0, pinHash: '', pinSalt: '', bio: false, privacy: false, onboarded: false, lastBackup: 0, pinFails: 0, pinUntil: 0 };
export const db = { receipts: [], settings: { ...DEFAULTS } };

async function readText(name) { try { return native ? (await Filesystem.readFile({ path: BASE + name, directory: DIR, encoding: 'utf8' })).data : localStorage.getItem(name); } catch { return null; } }
const writeText = async (name, data) => { if (native) await Filesystem.writeFile({ path: BASE + name, directory: DIR, data, encoding: 'utf8', recursive: true }); else localStorage.setItem(name, data); };
export async function load() {
  for (const f of ['data.json', 'data.bak.json']) { const t = await readText(f); if (!t) continue; try { const o = JSON.parse(t); db.receipts = o.receipts.map((r) => D.receipt(r)); db.settings = { ...DEFAULTS, ...o.settings }; break; } catch { /* beschaedigt: Sicherungskopie */ } }
  const gone = db.receipts.filter((r) => r.deletedAt && D.trashExpired(r.deletedAt)); if (gone.length) await purge(gone);
}
let chain = Promise.resolve(), last = null;
/** Speichert nacheinander; der vorige gute Stand bleibt als Kopie liegen. */
export function save() { const t = JSON.stringify(db); chain = chain.catch(() => {}).then(async () => { if (last) await writeText('data.bak.json', last); await writeText('data.json', t); last = t; }); return chain; }

// ---------- Bilder ----------
const mem = new Map();
export async function saveImage(bytes) { const n = uid() + '.jpg'; if (native) await Filesystem.writeFile({ path: BASE + 'img/' + n, directory: DIR, data: b64(bytes), recursive: true }); else mem.set(n, bytes); return n; }
export async function readImage(n) { try { return native ? unb64((await Filesystem.readFile({ path: BASE + 'img/' + n, directory: DIR })).data) : mem.get(n) || null; } catch { return null; } }
const urls = new Map();
export async function imageUrl(n) { if (urls.has(n)) return urls.get(n); let u = ''; try { u = native ? Capacitor.convertFileSrc((await Filesystem.getUri({ path: BASE + 'img/' + n, directory: DIR })).uri) : mem.has(n) ? URL.createObjectURL(new Blob([mem.get(n)], { type: 'image/jpeg' })) : ''; } catch { /* fehlt */ } urls.set(n, u); return u; }
export async function dropImages(ns) { for (const n of ns) { if (db.receipts.some((r) => r.images.includes(n))) continue; urls.delete(n); if (native) { try { await Filesystem.deleteFile({ path: BASE + 'img/' + n, directory: DIR }); } catch { /* schon weg */ } } else mem.delete(n); } }
export async function purge(rs) { const ids = new Set(rs.map((r) => r.id)), im = rs.flatMap((r) => r.images); db.receipts = db.receipts.filter((r) => !ids.has(r.id)); await save(); await dropImages(im); }
const bitmap = (blob) => new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error('image')); }; i.src = u; });
/** Verkleinert auf 2200 px, dreht oder verstaerkt auf Wunsch und liefert JPEG-Bytes. */
export async function toJpeg(blob, { rotate = false, mode = '' } = {}) {
  const im = await bitmap(blob), k = Math.min(1, 2200 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k)), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: !!mode });
  c.width = rotate ? h : w; c.height = rotate ? w : h; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); if (rotate) { g.translate(h, 0); g.rotate(Math.PI / 2); } g.drawImage(im, 0, 0, w, h);
  if (mode) { const d = g.getImageData(0, 0, c.width, c.height), p = d.data, H = new Uint32Array(256); for (let i = 0; i < p.length; i += 4) H[(p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8]++; const n = p.length / 4; let lo = 0, hi = 255, a = 0; while (lo < 254 && (a += H[lo]) < n * 0.02) lo++; a = 0; while (hi > lo + 1 && (a += H[hi]) < n * 0.35) hi--; for (let i = 0; i < p.length; i += 4) { const v = Math.min(255, Math.max(0, ((((p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8) - lo) / (hi - lo)) * 255)); p[i] = p[i + 1] = p[i + 2] = 255 * (v / 255) ** 1.5; } g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(d, 0, 0); }
  return new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85))).arrayBuffer());
}
export async function recognize(bytes) { if (window.__ocr) return window.__ocr; if (!native) return { text: '', codes: [] }; try { const r = await Bon.recognize({ data: b64(bytes), lang: D.getLang() }); return { text: D.rowsFromBoxes(r.boxes), codes: r.codes }; } catch { return { text: '', codes: [] }; } }

// ---------- Teilen, Sicherung ----------
export async function shareFile(name, data, title = name) {
  const u = typeof data === 'string' ? strToU8(data) : data; window.__shared = { name, size: u.length, bytes: u };
  if (!native) return true; const { uri } = await Filesystem.writeFile({ path: 'export/' + name, directory: Directory.Cache, data: b64(u), recursive: true });
  try { await Share.share({ title, files: [uri] }); return true; } catch { return false; }
}
export async function shareText(title, text) { window.__shared = { name: title, text }; if (!native) return; try { await Share.share({ title, text }); } catch { /* abgebrochen */ } }
export function zip(files) { return zipSync(files, { level: 6 }); }
export async function backup(password) {
  const f = { 'bontresor_backup.json': strToU8(JSON.stringify(D.toBackup(db.receipts, db.settings.budgetCents), null, 1)) };
  for (const r of db.receipts) if (!r.deletedAt) for (const n of r.images) { const b = await readImage(n); if (b) f['images/' + n] = [b, { level: 0 }]; }
  let out = zipSync(f, { level: 6 }), ext = 'zip'; if (password) { out = unb64((await Bon.seal({ password, data: b64(out) })).data); ext = 'bontresor'; }
  const ok = await shareFile(`BonTresor-${D.today()}.${ext}`, out); if (ok) { db.settings.lastBackup = Date.now(); await save(); } return ok;
}
export const isEncrypted = (u) => strFromU8(u.slice(0, 5)) === 'BNTR1';
/** Liest ZIP, JSON oder verschluesselte Sicherung und ergaenzt den Bestand; bereits Vorhandenes wird uebersprungen. */
export async function restore(u, password) {
  if (isEncrypted(u)) u = unb64((await Bon.open({ password, data: b64(u) })).data);
  let json, im = {}; if (u[0] === 0x50 && u[1] === 0x4b) { const f = unzipSync(u), k = Object.keys(f).find((n) => n.endsWith('.json')); if (!k) throw new Error('format'); json = strFromU8(f[k]); for (const n in f) if (n.startsWith('images/') && f[n].length) im[n.slice(7)] = f[n]; } else json = strFromU8(u);
  const p = D.fromBackup(JSON.parse(json)), key = (r) => [r.productName, r.merchant, r.purchaseDate, r.amountCents, r.currency, r.createdAt].join('|'), have = new Set(db.receipts.filter((r) => !r.deletedAt).map(key)); let n = 0;
  for (const r of p.receipts) { if (have.has(key(r))) continue; const names = []; for (const i of r.images) if (im[i]) names.push(await saveImage(im[i])); db.receipts.push({ ...r, id: uid(), images: names }); n++; }
  if (p.budgetCents && !db.settings.budgetCents) db.settings.budgetCents = p.budgetCents; await save(); return { added: n, skipped: p.receipts.length - n };
}
export async function hashPin(pin, salt) { return native ? Bon.pbkdf2({ password: pin, ...(salt ? { salt } : {}) }) : { hash: btoa(pin + 'x'), salt: 's' }; }

// ---------- Erinnerungen, Haptik ----------
export async function askReminders() { if (!native) return true; try { return (await LocalNotifications.requestPermissions()).display === 'granted'; } catch { return false; } }
export async function schedule() {
  if (!native) return; try { const p = (await LocalNotifications.getPending()).notifications; if (p.length) await LocalNotifications.cancel({ notifications: p.map((n) => ({ id: n.id })) }); if (!db.settings.reminders) return;
    const now = Date.now(), n = D.reminders(db.receipts, db.settings.days, D.addDays(D.today(), -1)).map((r, i) => { const [y, m, d] = D.parts(r.at); return { id: i + 1, title: r.title, body: r.body, schedule: { at: new Date(y, m - 1, d, 9, 30) }, extra: { id: r.id } }; }).filter((x) => x.schedule.at.getTime() > now); if (n.length) await LocalNotifications.schedule({ notifications: n }); } catch { /* ohne Erlaubnis */ }
}
export const onReminder = (f) => { if (native) LocalNotifications.addListener('localNotificationActionPerformed', (e) => f(e.notification.extra?.id)); };
export const tick = () => { if (native) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); };
export const buzz = (ok = true) => { if (native) Haptics.notification({ type: ok ? NotificationType.Success : NotificationType.Error }).catch(() => {}); };
