// Worker entry. Cloudflare only accepts handlers as exports here, so everything else lives in relay.ts.
import { handle, type Store } from './relay';

const cache = () => (globalThis as unknown as { caches: { default: Cache } }).caches.default;
const at = (k: string) => `https://ihanda.cache/${encodeURIComponent(k)}`;
/** Cloudflare's built-in cache needs no setup or paid storage. */
const edge: Store = {
  async get(k) { return (await cache().match(at(k)))?.text() ?? null; },
  async put(k, v, s) { await cache().put(at(k), new Response(v, { headers: { 'cache-control': `max-age=${s}` } })); },
  async getBytes(k) { return (await cache().match(at(k)))?.arrayBuffer() ?? null; },
  async putBytes(k, v, s) { await cache().put(at(k), new Response(v, { headers: { 'cache-control': `max-age=${s}` } })); },
};
export default { fetch: (req: Request) => handle(req, { fetch: (...a) => fetch(...a), store: edge, now: Date.now }) };
