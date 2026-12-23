// Talks to public Nostr relays. Relays only keep signed events; everything private
// (team projects, entries, team lists) is encrypted before it leaves the browser.
import { SimplePool } from 'nostr-tools/pool';

export const DEFAULT_RELAYS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://nostr.mom',
];

export class RelayNet {
  constructor(relays = DEFAULT_RELAYS) {
    this.relays = [...relays];
    this.pool = new SimplePool({ enablePing: true, enableReconnect: true });
  }

  /** Resolves with how many relays accepted the event; throws if none did. */
  async publish(event) {
    const res = await Promise.allSettled(this.pool.publish(this.relays, event, { maxWait: 8000 }));
    const ok = res.filter(r => r.status === 'fulfilled').length;
    if (!ok) throw new Error('relays_unreachable');
    return ok;
  }

  query(filter, maxWait = 5000) { return this.pool.querySync(this.relays, filter, { maxWait }); }

  /** Live subscription. Returns a function that closes it. */
  subscribe(filter, onevent, oneose) {
    const s = this.pool.subscribeMany(this.relays, filter, { onevent, oneose });
    return () => { try { s.close(); } catch { /* closed */ } };
  }
}

// In-memory relay for tests and offline demos. Behaves like a relay for the filters we use.
export class MemoryNet {
  constructor() { this.events = []; this.subs = new Set(); }
  async publish(ev) {
    if (ev.kind >= 20000 && ev.kind < 30000) { for (const s of this.subs) if (match(s.f, ev)) s.cb(ev); return 1; }
    if (ev.kind >= 30000 && ev.kind < 40000) {
      const d = tag(ev, 'd');
      this.events = this.events.filter(e => !(e.kind === ev.kind && e.pubkey === ev.pubkey && tag(e, 'd') === d && e.created_at <= ev.created_at));
    }
    this.events.push(ev);
    for (const s of this.subs) if (match(s.f, ev)) s.cb(ev);
    return 1;
  }
  async query(f) { const r = this.events.filter(e => match(f, e)); return f.limit ? r.slice(-f.limit) : r; }
  subscribe(f, cb, oneose) {
    const s = { f, cb };
    this.subs.add(s);
    queueMicrotask(() => { for (const e of this.events) if (match(f, e)) cb(e); oneose?.(); });
    return () => this.subs.delete(s);
  }
}

function tag(ev, k) { return ev.tags.find(t => t[0] === k)?.[1]; }
function match(f, ev) {
  if (f.kinds && !f.kinds.includes(ev.kind)) return false;
  if (f.authors && !f.authors.includes(ev.pubkey)) return false;
  if (f.since && ev.created_at < f.since) return false;
  for (const k of Object.keys(f)) {
    if (k[0] !== '#') continue;
    const vals = ev.tags.filter(t => t[0] === k.slice(1)).map(t => t[1]);
    if (!f[k].some(v => vals.includes(v))) return false;
  }
  return true;
}
