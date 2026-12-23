// Web Worker that runs one robot program, isolated from the page and the network.
import { createRunner } from './runner-core.js';

// Programs must not reach the network or the page.
for (const k of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches', 'BroadcastChannel', 'Worker', 'SharedWorker']) {
  try { Object.defineProperty(self, k, { value: undefined, configurable: false, writable: false }); } catch { /* ignore */ }
}

const runner = createRunner(self.postMessage.bind(self));
self.onmessage = (ev) => {
  const m = ev.data;
  if (m.type === 'start') runner.start(m);
  else if (m.type === 'tick') runner.onTick(m.n, m.snap);
};
