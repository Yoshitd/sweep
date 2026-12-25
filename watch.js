// Keeps one clipboard watcher running and turns its output into events. No DOM.
import { WATCHER } from './mac.js';

/** Splits a stream into whole lines, however it was cut up. */
export function lineReader(onLine) {
  let rest = '';
  return (chunk) => {
    const parts = (rest + chunk).split('\n');
    rest = parts.pop();
    for (const p of parts) if (p.trim()) onLine(p);
  };
}

const str = (x) => typeof x === 'string', paths = (x) => Array.isArray(x) && x.length > 0 && x.every((p) => str(p) && p.startsWith('/'));
const isDir = (x) => /^\d+-\d+$/.test(x); // how the watcher names a folder of kept copies
const SHAPES = {
  ready: (e) => str(e.folder) && (e.holding === '' || isDir(e.holding)),
  denied: (e) => str(e.folder),
  shots: (e) => isDir(e.dir) && paths(e.shots),
  picture: (e) => isDir(e.dir) && paths(e.like),
  other: () => true,
};
/** One printed line to an event, or null when it is not one. */
export function parseEvent(line) {
  let e;
  try { e = JSON.parse(line); } catch { return null; }
  return Object.hasOwn(SHAPES, e?.t) && SHAPES[e.t](e) ? e : null;
}

export const FAILING_AFTER = 3;
const STEADY = 60_000; // a run this long was healthy, so its end is not a failure
/** Milliseconds before start number `fails` + 1. */
export const delayFor = (fails) => (fails === 0 ? 0 : Math.min(60_000, 1000 * 2 ** (fails - 1)));

/**
 * State, one of:
 *   {kind:'off'}  {kind:'starting'}  {kind:'running'}
 *   {kind:'failing', why}   it ended early several times in a row; it still tries again by itself
 * @param {(e:object)=>void} onEvent
 * @param {(s:object)=>void} onState
 */
export function clipboardWatcher(desk, kept, onEvent, onState) {
  let proc = null, timer = 0, fails = 0;
  const set = (s) => onState(s);

  function start() {
    clearTimeout(timer);
    let err = '', ended = false;
    const began = Date.now();
    const p = proc = desk.d.childProcess.spawn('/usr/bin/osascript', ['-l', 'JavaScript', '-e', WATCHER, kept], { env: { HOME: desk.home, LANG: 'en_US.UTF-8', PATH: '/usr/bin:/bin' } });
    if (fails < FAILING_AFTER) set({ kind: 'starting' });
    let live = false;
    p.stdout.on('data', lineReader((line) => {
      if (proc !== p) return; // stopped meanwhile
      const e = parseEvent(line);
      if (!e) return;
      if (!live) { live = true; set({ kind: 'running' }); }
      onEvent(e);
    }));
    p.stderr.on('data', (s) => { err = (err + s).slice(-400); });
    const end = (why) => {
      if (ended || proc !== p) return;
      ended = true; proc = null;
      fails = Date.now() - began >= STEADY ? 0 : fails + 1;
      if (fails >= FAILING_AFTER) set({ kind: 'failing', why });
      else if (fails) set({ kind: 'starting' });
      timer = setTimeout(start, delayFor(fails));
    };
    p.on('error', (e) => end(e.message));
    p.on('close', () => end(err.trim()));
  }

  return {
    start() { if (!proc) { fails = 0; start(); } },
    stop() {
      clearTimeout(timer);
      const p = proc; proc = null;
      p?.kill().catch(() => {}); // already gone
      set({ kind: 'off' });
    },
  };
}
