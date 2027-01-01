const bridge = window.NexiNative;
const waiting = new Map();
let counter = 0;

export const isNative = Boolean(bridge);

if (bridge) {
  bridge.onmessage = e => {
    const data = JSON.parse(e.data);
    const job = waiting.get(data.id);
    if (!job) return;
    waiting.delete(data.id);
    clearTimeout(job.timer);
    if (data.error) job.reject(new Error(data.error));
    else job.resolve(data);
  };
}

export function call(type, payload = {}) {
  const id = ++counter;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(id);
      reject(new Error('El teléfono no respondió.'));
    }, 120000);
    waiting.set(id, { resolve, reject, timer });
    bridge.postMessage(JSON.stringify({ ...payload, type, id }));
  });
}
