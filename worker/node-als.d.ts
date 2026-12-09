// The Worker gets Cloudflare's runtime types, not Node's, and the one Node API
// it uses (with the nodejs_als compatibility flag in wrangler.jsonc) is this.
declare module "node:async_hooks" {
  export class AsyncLocalStorage<T> {
    run<R>(store: T, callback: () => R): R;
    getStore(): T | undefined;
  }
}
