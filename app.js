// Sweep: one state object, the commands that change it, and the wiring to the Mac.
import { SUPPORT, abs, askAccess, el, installStrip, isToday, jsonFile, openDesk, run, savedTheme, setIcon, setTheme, setupList, toast, when } from './kit.js';
import { KEEP_MS, add, expired, folderName, nameOf, parseData, putBack } from './data.js';
import { drawIcon, trayIcon } from './icon.js';
import { samePicture } from './same.js';
import { sampleData, samplePicture } from './sample.js';
import { clipboardWatcher } from './watch.js';

const DIR = `${SUPPORT}/sweep`, KEPT = `${DIR}/kept`;
const $ = (id) => document.getElementById(id);

let desk = null, file = null, watcher = null;
const S = {
  data: parseData(),
  watch: { kind: 'off' },      // see watch.js
  folder: '',                  // where macOS saves screenshots, '' until the watcher said so
  denied: false,               // macOS does not let us look into it
  kept: new Set(),             // folders of kept copies that are there now
  holding: '',                 // the one the clipboard points at
  problem: '',                 // the last thing that went wrong, until it works again
};
const live = () => file !== null;
const keptPath = (e) => `${KEPT}/${e.dir}/${nameOf(e.from)}`;
const tell = (text) => (document.hidden && live() ? notify(text) : toast(text));
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { console.warn(e); tell(e.message); } };

function change(data) {
  S.data = data;
  file?.save(data).then(() => fixed('save'), (e) => broke('save', `Your changes could not be saved: ${e.message}`));
  draw(); drawTray();
}
let broken = '';
function broke(what, text) { broken = what; S.problem = text; draw(); }
function fixed(what) { if (broken === what) { broken = ''; S.problem = ''; draw(); } }

// ---------- sweeping

const notify = (body) => desk.d.notification.show({ body }).catch((e) => console.warn('notification:', e.message));

/** Moves these files to the Trash. Copies of them are in kept/dir already. */
async function sweep(paths, dir) {
  const gone = [];
  for (const from of paths) {
    if (S.data.spared.includes(from)) continue;
    try { await desk.d.shell.trashItem(from); gone.push({ from, dir, at: new Date().toISOString(), back: false }); fixed('trash'); }
    catch (e) {
      broke('trash', `${nameOf(from)} could not be moved to the Trash, so it is still there. macOS said: ${e.message}`);
      if (document.hidden) notify('A copied screenshot could not be moved to the Trash. Open Sweep to see why.');
    }
  }
  if (!gone.length) return;
  S.kept.add(dir);
  change(add(S.data, gone));
  if (S.data.notify) notify(gone.length > 1 ? `${gone.length} copied screenshots are in the Trash. You can paste them.` : 'The copied screenshot is in the Trash. You can paste it.');
}

const bitmap = async (path) => createImageBitmap(new Blob([await desk.d.fs.readFile(path)]));

const HANDLE = {
  ready(e) { S.folder = e.folder; S.denied = false; S.holding = e.holding; draw(); return prune(); },
  denied(e) { S.folder = e.folder; S.denied = true; watcher.stop(); draw(); drawTray(); },
  other() { S.holding = ''; },
  async shots(e) { S.holding = e.dir; S.kept.add(e.dir); await sweep(e.shots, e.dir); },
  /** A picture has no file name, so it is compared with every screenshot of its size. */
  async picture(e) {
    S.holding = '';
    const box = `${KEPT}/${e.dir}`, copied = await bitmap(`${box}/clipboard.png`);
    let match = null;
    for (const path of e.like) if (!match && samePicture(copied, await bitmap(path))) match = path;
    if (match && !S.data.spared.includes(match)) {
      await copyFile(match, abs(desk, `${box}/${nameOf(match)}`));
      await desk.d.fs.rm(`${box}/clipboard.png`, { force: true });
      await sweep([match], e.dir);
    } else await desk.d.fs.rm(box, { recursive: true, force: true });
  },
};
let events = Promise.resolve(); // one at a time, in the order they were copied
const onEvent = (e) => { events = events.then(() => HANDLE[e.t](e)).catch((x) => { console.warn(x); broke('event', `One copy could not be checked, so nothing was moved. ${x.message}`); }); };

/** With its dates and marks. Never over a file that is there. */
async function copyFile(from, to) {
  const r = await run(desk, '/bin/cp', ['-pn', from, to]);
  if (r.code !== 0) throw new Error(`The file could not be copied: ${r.err.trim() || `code ${r.code}`}`);
}

async function restore(e) {
  if (await desk.d.fs.exists(e.from)) throw new Error('A file with that name is there already.');
  await copyFile(abs(desk, keptPath(e)), e.from);
  change(putBack(S.data, e));
  tell(`It is back in ${folderName(e.from.slice(0, e.from.lastIndexOf('/')))}. Sweep leaves it alone from now on.`);
}

/** Deletes kept copies that are older than an hour. The screenshots themselves stay in the Trash. */
async function prune() {
  const dirs = (await desk.d.fs.readdir(KEPT)).filter((f) => f.isDirectory).map((f) => f.name), old = expired(dirs, S.holding, Date.now());
  for (const d of old) await desk.d.fs.rm(`${KEPT}/${d}`, { recursive: true, force: true });
  const left = new Set(dirs.filter((d) => !old.includes(d)));
  if (old.length || left.size !== S.kept.size) { S.kept = left; draw(); drawTray(); }
}

function setOn(on) {
  if (on) { S.denied = false; watcher?.start(); } else watcher?.stop();
  change({ ...S.data, on });
}

// ---------- drawing

const canRestore = (e) => !e.back && (live() ? S.kept.has(e.dir) : Date.now() - Date.parse(e.at) < KEEP_MS);
const place = () => (S.folder ? folderName(S.folder) : 'Desktop');

function statusText() {
  if (!S.data.on) return 'Off. Copied screenshots stay where they are.';
  if (S.watch.kind === 'failing') return `Sweep cannot read the clipboard right now, so nothing is moved. It tries again every minute.${S.watch.why ? ` macOS said: ${S.watch.why}` : ''}`;
  return `Copy a screenshot from your ${place()} and the file goes to the Trash. What you copied still pastes.`;
}

const pictures = new Map(); // dir/name -> canvas, so a redraw does not read the files again
function thumb(e, i) {
  const key = keptPath(e);
  if (!pictures.has(key)) {
    const c = el('canvas.thumb', { width: 144, height: 92, 'aria-hidden': 'true' });
    if (live() && !S.kept.has(e.dir)) return c; // an empty frame
    pictures.set(key, c);
    const paint = (img) => { const s = Math.max(144 / img.width, 92 / img.height); c.getContext('2d').drawImage(img, (144 - img.width * s) / 2, 0, img.width * s, img.height * s); };
    if (live()) bitmap(key).then(paint, () => {}); else paint(samplePicture(i));
  }
  return pictures.get(key);
}

function row(e, i) {
  const at = when(e.at);
  return el('li', {}, thumb(e, i), el('div', {}, el('strong', {}, nameOf(e.from)), el('small', {}, e.back ? `${at}, put back` : `${at}, in the Trash`)),
    canRestore(e) && el('button.ct-btn.ct-btn--outline.k-sm', { type: 'button', 'aria-label': `Put back ${nameOf(e.from)}`, onclick: guard(() => (live() ? restore(e) : change(putBack(S.data, e)))) }, 'Put Back'));
}
const option = (label, key) => el('label.ct-switch', {}, el('input', { type: 'checkbox', role: 'switch', checked: S.data[key], onchange: (e) => change({ ...S.data, [key]: e.target.checked }) }), label);

let steps = null; // the setup list while it is on screen
function draw() {
  if (!S.data.started) return;
  steps = null;
  const top = document.querySelector('.list')?.scrollTop ?? 0, focus = document.activeElement?.closest('main') ? [...$('main').querySelectorAll('button,input')].indexOf(document.activeElement) : -1;
  const { swept } = S.data, today = swept.filter((e) => isToday(e.at) && !e.back).length;
  $('main').replaceChildren(
    el('section.on', {}, el('label.ct-switch', {}, el('input', { type: 'checkbox', role: 'switch', checked: S.data.on, onchange: (e) => setOn(e.target.checked) }), 'Sweep Copied Screenshots'), el('p', { role: 'status' }, statusText())),
    ...(S.denied ? [el('div.notice', {}, el('p', {}, `macOS does not let Sweep look into your ${place()} folder, so nothing is moved. Allow it under Files & Folders, then switch Sweep off and on.`), el('button.k-link', { type: 'button', onclick: guard(() => run(desk, 'open', ['x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders'])) }, 'Open Mac Settings'))] : []),
    ...(S.problem ? [el('div.notice', {}, el('p', {}, S.problem), el('button.k-link', { type: 'button', onclick: () => { broken = ''; S.problem = ''; draw(); } }, 'Dismiss'))] : []),
    el('div.head', {}, el('h2', {}, today ? `${today} Swept Today` : 'Swept'), live() && el('button.k-link', { type: 'button', onclick: guard(openTrash) }, 'Open Trash')),
    swept.length ? el('ul.list', {}, ...swept.map(row)) : el('p.empty', {}, 'Nothing yet. Copy a screenshot to try it. For an hour you can put it back from here, and after that it is in your Trash until you empty it.'),
    el('div.options', {}, option('Tell me each time', 'notify'), live() && option('Start hidden in the menu bar', 'hidden')));
  const list = document.querySelector('.list'); if (list) list.scrollTop = top;
  if (focus >= 0) $('main').querySelectorAll('button,input')[focus]?.focus();
}
const openTrash = () => run(desk, 'open', [abs(desk, '~/.Trash')]);

const icons = {};
async function drawTray() {
  if (!live() || (await desk.d.permissions.state('menu-bar')) !== 'granted') return;
  const working = S.data.on && !S.denied && S.watch.kind !== 'failing', last = S.data.swept.find(canRestore);
  await desk.d.tray.set({
    icon: icons[working] ??= trayIcon(working), toolTip: working ? 'Copied screenshots go to the Trash' : 'Not sweeping',
    menu: [
      { label: working ? 'Copied screenshots go to the Trash' : S.data.on ? 'Not sweeping. Open the window to see why' : 'Off', enabled: false },
      { type: 'separator' },
      { label: 'Sweep Copied Screenshots', type: 'checkbox', checked: S.data.on, click: () => setOn(!S.data.on) },
      { label: last ? `Put Back ${nameOf(last.from)}` : 'Put Back', enabled: !!last, click: guard(() => restore(last)) },
      { type: 'separator' },
      { label: 'Open Trash', click: guard(openTrash) },
      { label: 'Open Window', click: guard(() => desk.d.window.show()) },
    ],
  }).catch((e) => console.warn('menu bar:', e.message));
}

// ---------- starting

async function openFiles() {
  await desk.d.fs.mkdir(KEPT, { recursive: true });
  const f = jsonFile(desk, `${DIR}/data.json`, parseData);
  S.data = await f.load(); file = f;
  watcher = clipboardWatcher(desk, abs(desk, KEPT), onEvent, (s) => {
    if (S.denied) return; // it was stopped because of that
    const was = S.watch.kind; S.watch = s;
    if (s.kind !== was) { draw(); drawTray(); }
  });
}

function begin() {
  draw(); drawTray();
  prune().catch(console.warn);
  if (S.data.on) watcher.start();
  setInterval(() => prune().catch(console.warn), 60_000);
}

/** The person says once, with a button that names it, that files may go to the Trash. */
function setup() {
  const list = el('ul.k-steps'), start = el('button.ct-btn', { type: 'button', disabled: true, onclick: guard(async () => {
    if (!live()) await openFiles();
    S.data = { ...S.data, started: true, on: true };
    await file.save(S.data);
    begin();
  }) }, 'Start Sweeping');
  $('main').replaceChildren(el('section.setup', {}, el('h2', {}, 'Clear Copied Screenshots'),
    el('p', {}, 'When you copy a screenshot, Sweep moves the file to the Trash. What you copied still pastes, and for an hour you can put the file back with one click.'),
    el('p', {}, 'It only touches files that macOS marked as screenshots, in the folder where your Mac saves them. Move one to another folder to keep it.'),
    list, start));
  steps = setupList(list, [{
    id: 'access', title: 'Allow Sweep to work on this Mac', label: 'Allow Access',
    detail: 'It needs to see what you copy and to move files. macOS may also ask about your Desktop folder.',
    check: async () => (await desk.d.permissions.state('full-access')) === 'granted' && !!(desk.home ||= await desk.d.os.homedir()),
    act: async () => { const got = await askAccess(desk); if (got['full-access'] !== 'granted') { if (got['full-access'] === 'denied') await desk.d.permissions.manage(); else throw new Error('Access was not allowed, so Sweep cannot start.'); } },
  }], (ok) => { start.disabled = !ok; });
}

function preview() {
  document.body.dataset.kind = 'web';
  S.data = sampleData(); S.watch = { kind: 'running' };
  draw();
}

async function boot() {
  setTheme(savedTheme());
  desk = await openDesk();
  if (desk.kind === 'web') { preview(); return installStrip($('strip'), desk, 'Sweep'); }
  setIcon(desk, drawIcon);
  if (!desk.mac) { preview(); $('strip').hidden = false; $('strip').textContent = 'Sweep only works on a Mac. On this computer it shows sample data.'; return; }
  document.body.classList.add('inset');
  desk.d.window.setOptions({ titleBarStyle: 'hiddenInset', width: 400, height: 600, minWidth: 360, minHeight: 440 }).catch(console.warn);
  if (!desk.home) return setup();
  await openFiles();
  if (!S.data.started) return setup();
  begin();
  if (S.data.hidden && S.data.on && (await desk.d.permissions.state('menu-bar')) === 'granted') await desk.d.window.hide();
}
addEventListener('focus', () => { steps?.refresh(); if (live() && S.data.started) { drawTray(); draw(); } });
boot().catch((e) => { console.error(e); toast(`Sweep could not start: ${e.message}`, null, 60_000); });
