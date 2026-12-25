// What Sweep keeps, and how it is read back. No page access here.

/**
 * @typedef {Object} Swept      one screenshot that was moved to the Trash
 * @property {string} from      where it was
 * @property {string} dir       folder of the kept copy, inside sweep/kept
 * @property {string} at        ISO
 * @property {boolean} back     it was put back
 *
 * @typedef {Object} Data       support folder, sweep/data.json
 * @property {boolean} started  the person pressed Start once
 * @property {boolean} on
 * @property {boolean} notify   a notification for each screenshot
 * @property {boolean} hidden   start with the window hidden
 * @property {string[]} spared  put back by the person, so never swept again
 * @property {Swept[]} swept    newest first
 */

export const KEEP_MS = 3_600_000; // how long a copy is kept for Put Back and for pasting
const LIST = 50, SPARED = 500;

const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const list = (x) => (Array.isArray(x) ? x : []);
const isPath = (x) => typeof x === 'string' && x.startsWith('/');

/** @returns {Data} */
export function parseData(data) {
  const d = obj(data);
  return {
    v: 1, started: d.started === true, on: d.on === true, notify: d.notify !== false, hidden: d.hidden === true,
    spared: list(d.spared).filter(isPath).slice(-SPARED),
    swept: list(d.swept).map(obj).filter((e) => isPath(e.from) && /^\d+-\d+$/.test(e.dir) && !isNaN(Date.parse(e.at)))
      .map((e) => ({ from: e.from, dir: e.dir, at: e.at, back: e.back === true })).slice(0, LIST),
  };
}
export const add = (data, entries) => ({ ...data, swept: [...entries, ...data.swept].slice(0, LIST) });
export const putBack = (data, entry) => ({
  ...data, spared: [...data.spared, entry.from].slice(-SPARED),
  swept: data.swept.map((e) => (e === entry ? { ...e, back: true } : e)),
});

export const nameOf = (path) => path.slice(path.lastIndexOf('/') + 1);
export const folderName = (path) => nameOf(path) || path;
/** Folders of kept copies that can go: older than an hour, and not what the clipboard holds. */
export const expired = (dirs, holding, now) => dirs.filter((d) => /^\d+-\d+$/.test(d) && d !== holding && now - parseInt(d, 10) > KEEP_MS);
