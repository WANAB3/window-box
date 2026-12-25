import type { TestContext } from 'node:test';
import type { InputSink } from '../../src/core/index.js';

type Sink = Required<InputSink>;
export type Call = { [M in keyof Sink]: [M, ...Parameters<Sink[M]>] }[keyof Sink];

/** Writes down what an input tells. */
export class FakeSink implements InputSink {
  calls: Call[] = [];
  pushScreenEyes(...args: Parameters<InputSink['pushScreenEyes']>): void { this.calls.push(['pushScreenEyes', ...args]); }
  pushCameraEyes(...args: Parameters<InputSink['pushCameraEyes']>): void { this.calls.push(['pushCameraEyes', ...args]); }
  pushGyro(...args: Parameters<InputSink['pushGyro']>): void { this.calls.push(['pushGyro', ...args]); }
  pushLost(...args: Parameters<InputSink['pushLost']>): void { this.calls.push(['pushLost', ...args]); }
  setMeasuredScreenSize(...args: Parameters<InputSink['setMeasuredScreenSize']>): void { this.calls.push(['setMeasuredScreenSize', ...args]); }
  setMeasuredScreenTilt(...args: Parameters<Sink['setMeasuredScreenTilt']>): void { this.calls.push(['setMeasuredScreenTilt', ...args]); }
  setRenderLagMs(...args: Parameters<InputSink['setRenderLagMs']>): void { this.calls.push(['setRenderLagMs', ...args]); }
  setDetectedDevice(...args: Parameters<Sink['setDetectedDevice']>): void { this.calls.push(['setDetectedDevice', ...args]); }
  pushWorldPose(...args: Parameters<Sink['pushWorldPose']>): void { this.calls.push(['pushWorldPose', ...args]); }
  /** What was told since the last call. */
  take(): Call[] { return this.calls.splice(0); }
}

/** An event with those fields, which may replace its own. */
export function fakeEvent(type: string, fields: object = {}): Event {
  const event = new Event(type);
  for (const [name, value] of Object.entries(fields)) Object.defineProperty(event, name, { value });
  return event;
}

/** Puts globals in place for the length of a test. */
export function stub(t: TestContext, globals: Record<string, unknown>): void {
  for (const [name, value] of Object.entries(globals)) {
    const was = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => { if (was) Object.defineProperty(globalThis, name, was); else delete (globalThis as Record<string, unknown>)[name]; });
  }
}

/** The `CacheStorage` of a browser, and what is in it. */
export function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const caches = {
    async open(name: string) {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        match: async (url: string) => store.get(url)?.clone(),
        put: async (url: string, response: Response) => { store.set(url, response); },
        delete: async (url: string) => store.delete(url),
      };
    },
    delete: async (name: string) => stores.delete(name),
  };
  return { caches, stores };
}

export function deferred<T>(): { promise: Promise<T>; resolve(value: T): void; reject(error: unknown): void } {
  let resolve!: (value: T) => void, reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

/** Lets everything that waits for resolved promises go on. */
export const settle = () => new Promise<void>(resolve => setImmediate(resolve));
