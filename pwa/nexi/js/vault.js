const DB = 'nexi';
const STORE = 'vault';
const ITERATIONS = 600000;
const enc = new TextEncoder();
const dec = new TextDecoder();
let key = null;
let salt = null;
let queue = Promise.resolve();

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = action(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

async function derive(pass, s) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: s, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export const exists = async () => Boolean(await run('readonly', s => s.get('data')));

export async function create(pass, state) {
  salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(pass, salt);
  await save(state);
}

export async function unlock(pass) {
  const record = await run('readonly', s => s.get('data'));
  const candidate = await derive(pass, record.salt);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv }, candidate, record.data);
  key = candidate;
  salt = record.salt;
  return JSON.parse(dec.decode(plain));
}

export function save(state) {
  const k = key;
  const s = salt;
  if (!k) return Promise.resolve();
  const bytes = enc.encode(JSON.stringify(state));
  queue = queue.catch(() => {}).then(async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, bytes);
    await run('readwrite', store => store.put({ salt: s, iv, data }, 'data'));
  });
  return queue;
}

export function lock() {
  key = null;
  salt = null;
}

export async function destroy() {
  await queue.catch(() => {});
  lock();
  await run('readwrite', s => s.clear());
}
