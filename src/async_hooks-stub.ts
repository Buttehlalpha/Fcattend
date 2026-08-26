// Stub for Node.js async_hooks – used by TanStack Start internals
class AsyncLocalStorage {
  run(store: any, callback: () => any) { return callback(); }
  getStore() { return undefined; }
  disable() { return this; }
  enable() { return this; }
  enterWith(store: any) { /* no‑op */ }
}

export { AsyncLocalStorage };
export default { AsyncLocalStorage };