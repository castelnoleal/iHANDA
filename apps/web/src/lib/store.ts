/** Small IndexedDB cache. Falls back to memory when storage is blocked or full. */
const mem = new Map<string, unknown>();
let dbp: Promise<IDBDatabase> | null = null;
const db = () => (dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('wx', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('cache');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const t = (await db()).transaction('cache', mode);
  const r = f(t.objectStore('cache'));
  return new Promise((res, rej) => { t.oncomplete = () => res(r.result); t.onerror = t.onabort = () => rej(t.error); });
}
export async function cacheGet<T>(k: string): Promise<T | undefined> {
  try { return ((await run('readonly', (s) => s.get(k))) as T | undefined) ?? (mem.get(k) as T | undefined); } catch { return mem.get(k) as T | undefined; }
}
export async function cacheSet(k: string, v: unknown): Promise<void> {
  try { await run('readwrite', (s) => s.put(v, k)); mem.delete(k); } catch { mem.set(k, v); }
}
export async function cacheDelete(k: string) { mem.delete(k); try { await run('readwrite', (s) => s.delete(k)); } catch { /* already gone */ } }
export async function cacheClear() { mem.clear(); try { await run('readwrite', (s) => s.clear()); } catch { /* nothing stored */ } }

export function loadLocal<T extends object>(k: string, d: T): T {
  try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return v && typeof v === 'object' ? (Array.isArray(d) ? v : { ...d, ...v }) : d; } catch { return d; }
}
export function saveLocal(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* keep going in memory */ } }
