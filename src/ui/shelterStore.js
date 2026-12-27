import { selectedChallenge } from '../data/challenges.js';
import { M6 } from '../data/m6.js';
import { SAVE_VERSION, WORLD } from '../data/balance.js';

export const MANUAL_SHELVES = Object.freeze(['A','B','C']);
const keys = new Set([...MANUAL_SHELVES, 'previous', 'recovery']);
// A trial has its own persistent IndexedDB, including slots A/B/C and its
// latest save. Never borrow storage space from the regular localStorage save.
export const trialProfile = selectedChallenge(globalThis.location?.search);
const databaseName = 'demi-vie-shelters' + (trialProfile ? '-trial-' + trialProfile.id : '');
const metadata = 'shelters', contents = 'contents';

export function localSave() {
  if (trialProfile) return null;
  try { return globalThis.localStorage?.getItem(M6.SAVE_KEY) ?? null; }
  catch { return null; }
}

// Only accept documents produced for the game's grid. Check lengths before
// constructing a world. Early files predate the optional water-quality layer.
export function parseShelter(serialized) {
  const data = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
  const world = data?.world;
  if (!data || data.saveVersion !== SAVE_VERSION || !Number.isSafeInteger(data.tick) || data.tick < 0
      || world?.width !== WORLD.WIDTH || world?.height !== WORLD.HEIGHT
      || ['colonists','excavations','jobs','stocks','doors','journal','events'].some(k=>!Array.isArray(data[k]))) {
    throw new Error('importError');
  }
  for(const key of ['materials','states','deposits','water','waterQuality','visibility','cellExcavation']) {
    if (key==='waterQuality' && world[key]==null) continue;
    const bytes = WORLD.WIDTH * WORLD.HEIGHT * (key==='cellExcavation' ? 2 : 1);
    if (typeof world[key] !== 'string' || world[key].length !== 4 * Math.ceil(bytes/3)) throw new Error('importError');
  }
  return data;
}

export function shelfSummary(serialized, slot) {
  const data = parseShelter(serialized);
  return {
    slot, seed: String(data.seed).slice(0,40), tick:data.tick,
    living:data.colonists.filter(c => !c.dead && c.health > 0).length,
    total:data.colonists.length, finished: Boolean(data.exodus?.result),
  };
}

// A slot has two rows committed together. Listing the library never needs
// to decompress a city or reconstruct its simulation.
function openDatabase(database) {
  return new Promise((resolve,reject) => {
    const req = globalThis.indexedDB.open(database, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(metadata);
      req.result.createObjectStore(contents);
    };
    let blocked = false;
    req.onerror = () => reject(req.error ?? new Error('archiveUnavailable'));
    req.onblocked = () => { blocked = true; reject(new Error('archiveUnavailable')); };
    req.onsuccess = () => {
      const db = req.result;
      if (blocked) { db.close(); return; }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

async function transaction(stores, mode, run, database = databaseName) {
  const db = await openDatabase(database);
  try {
    return await new Promise((resolve,reject) => {
      const tx = db.transaction(stores,mode);
      tx.onabort = () => reject(tx.error ?? new Error('archiveUnavailable'));
      tx.oncomplete = () => resolve(request?.result);
      let request;
      try { request = run(tx); }
      catch(error) { tx.abort(); reject(error); }
    });
  } finally { db.close(); }
}

export const archiveIndex = () => transaction([metadata], 'readonly', tx => tx.objectStore(metadata).getAll());

// Only the challenge id and its starting tick are shared across runs. Keep
// progress out of the free-play save, including its localStorage quota.
const trialProgress = 'demi-vie-trials-progress';
export const earnedTrials = () => transaction([metadata], 'readonly',
  tx => tx.objectStore(metadata).getAll(),trialProgress);
export const earnTrial = ({id,tick}) => transaction([metadata], 'readwrite',
  tx => tx.objectStore(metadata).put({id,tick},id),trialProgress);

export async function packSave(raw) {
  const blob = new Blob([raw], { type:'application/json' });
  if (typeof CompressionStream === 'function' && typeof DecompressionStream === 'function') {
    try {
      const packed = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
      if (packed.size < blob.size) return { blob:packed, gzip:true };
    } catch { /* Older browsers can store the JSON as-is. */ }
  }
  return { blob, gzip:false };
}

export async function unpackSave(record) {
  if (!record?.blob) throw new Error('loadError');
  const raw = record.gzip
    ? await new Response(record.blob.stream().pipeThrough(new DecompressionStream('gzip'))).text()
    : await record.blob.text();
  return raw;
}

export async function readShelf(slot) {
  if (slot === 'local') return localSave();
  if (!keys.has(slot)) throw new Error('loadError');
  const record = await transaction([contents], 'readonly', tx => tx.objectStore(contents).get(slot));
  return unpackSave(record);
}

export async function writeShelf(slot, serialized) {
  if (!keys.has(slot)) throw new Error('saveError');
  const summary = shelfSummary(serialized,slot);
  const record = await packSave(serialized);
  summary.savedAt = Date.now();
  if (slot === 'recovery') summary.preferred = true;
  await transaction([metadata,contents], 'readwrite', tx => {
    tx.objectStore(contents).put(record,slot);
    tx.objectStore(metadata).put(summary,slot);
  });
  return summary;
}

// A smaller city can fit the normal save again. Keep the rescue copy
// available for explicit loading, but Continue should now use the new save.
export function preferLocal() {
  return transaction([metadata], 'readwrite', tx => {
    const table = tx.objectStore(metadata);
    const get = table.get('recovery');
    get.onsuccess = () => {
      if (get.result?.preferred) table.put({...get.result,preferred:false}, 'recovery');
    };
  });
}
