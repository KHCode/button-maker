// Polyfills the `window.storage` API that Claude Artifacts provides natively,
// backed by the browser's localStorage instead. Only installs itself if
// `window.storage` doesn't already exist, so this is a no-op if you ever
// run the component back inside an environment that provides the real thing.
//
// Note: everything is stored in this browser's localStorage only — there's
// no real "shared" multi-user storage outside of Claude's environment, so
// the `shared` flag is accepted for API compatibility but doesn't do
// anything different here.

const PREFIX = "button-maker:";

function readAll() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(PREFIX)) {
      out[key.slice(PREFIX.length)] = localStorage.getItem(key);
    }
  }
  return out;
}

if (typeof window !== "undefined" && !window.storage) {
  window.storage = {
    async get(key) {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw === null) {
        throw new Error(`Key not found: ${key}`);
      }
      return { key, value: raw, shared: false };
    },

    async set(key, value) {
      localStorage.setItem(PREFIX + key, value);
      return { key, value, shared: false };
    },

    async delete(key) {
      const existed = localStorage.getItem(PREFIX + key) !== null;
      localStorage.removeItem(PREFIX + key);
      return { key, deleted: existed, shared: false };
    },

    async list(prefix = "") {
      const all = readAll();
      const keys = Object.keys(all).filter((k) => k.startsWith(prefix));
      return { keys, prefix, shared: false };
    },
  };
}
