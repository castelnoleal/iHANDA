// Worker entry. Cloudflare only accepts handlers as exports here, so everything else lives in relay.ts.
import { handle, type Store } from './relay';

/** Cloudflare's built-in cache needs no setup or paid storage. */
const edge: Store = {
  async get(k) { const c = (globalThis as unknown as { caches: { default: Cache } }).caches.default; return (await c.match(`https://ihanda.cache/${encodeURIComponent(k)}`))?.text() ?? null; },
  async put(k, v, s) { const c = (globalThis as unknown as { caches: { default: Cache } }).caches.default; await c.put(`https://ihanda.cache/${encodeURIComponent(k)}`, new Response(v, { headers: { 'cache-control': `max-age=${s}` } })); },
};
export default { fetch: (req: Request) => handle(req, { fetch: (...a) => fetch(...a), store: edge, now: Date.now }) };
