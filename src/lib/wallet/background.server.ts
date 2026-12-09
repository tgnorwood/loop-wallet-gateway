// Work that must finish even if whoever asked for it hangs up. On Cloudflare a request's work is cancelled
// when the client disconnects, which could stop a transaction halfway through being sent: never recorded,
// never confirmed. `keepAlive` tells the platform to let it finish.
import { AsyncLocalStorage } from "node:async_hooks";

type WaitUntil = (p: Promise<unknown>) => void;
export const background = new AsyncLocalStorage<WaitUntil | undefined>();

export function keepAlive<T>(work: Promise<T>): Promise<T> {
  background.getStore()?.(work.catch(() => undefined));
  return work;
}
