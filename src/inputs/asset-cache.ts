/** Where the browser keeps large files between visits, also on pages for which Safari keeps nothing in its HTTP cache. */
export const ASSET_CACHE = 'window-box-assets-v1';

export type AssetProgress = { cameBytes: number; totalBytes: number | null; cached: boolean };
export type AssetOptions = {
  /** Asks the server first whether it has another version. Without an answer the kept one counts. */
  revalidate?: boolean;
  /** With `revalidate`: loads the file anew also when the server does not tell its version, for one that must fit others. */
  strict?: boolean;
  onProgress?: (progress: AssetProgress) => void;
};

const versionOf = ({ headers }: Response) => headers.get('etag') ?? headers.get('last-modified');
// Some servers answer with a page of theirs instead of a 404.
const isMissing = (response: Response) => response.status === 404 || (response.headers.get('content-type') ?? '').includes('text/html');

async function lookUp(url: string): Promise<{ cache?: Cache; kept?: Response }> {
  try {
    // Only pages served over HTTPS have it, and in a sandboxed frame already asking for it throws.
    if (typeof caches === 'undefined') return {};
    const cache = await caches.open(ASSET_CACHE);
    return { cache, kept: await cache.match(url) };
  } catch (error) {
    console.warn('window-box: files are not kept between visits.', error);
    return {};
  }
}

/** Whether the server has the version that is kept; false also when the file is gone. `untold` is for one that tells none. */
async function isCurrent(url: string, kept: Response, untold: boolean): Promise<boolean> {
  let head: Response;
  try {
    head = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
  } catch {
    // Offline: what is kept is all there is.
    return true;
  }
  if (isMissing(head)) return false;
  const version = head.ok ? versionOf(head) : null;
  return version === null ? untold : version === versionOf(kept);
}

async function readBytes({ body, headers }: Response, onProgress: AssetOptions['onProgress']): Promise<Uint8Array<ArrayBuffer>> {
  // Of what is sent compressed the length is another.
  const totalBytes = headers.has('content-encoding') ? null : Number(headers.get('content-length')) || null;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let cameBytes = 0;
  if (body) for (const reader = body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    cameBytes += value.length;
    onProgress?.({ cameBytes, totalBytes, cached: false });
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

/** The file at `url`, from the browser's `CacheStorage` if it was loaded before, or null when there is none. */
export async function fetchCachedBytes(url: string, { revalidate = false, strict = false, onProgress }: AssetOptions = {}): Promise<Uint8Array<ArrayBuffer> | null> {
  const { cache, kept } = await lookUp(url);
  if (kept && (!revalidate || await isCurrent(url, kept, !strict))) {
    const bytes = new Uint8Array(await kept.arrayBuffer());
    onProgress?.({ cameBytes: bytes.length, totalBytes: bytes.length, cached: true });
    return bytes;
  }
  const response = await fetch(url, { cache: revalidate ? 'no-cache' : 'default' });
  if (isMissing(response)) {
    await cache?.delete(url);
    return null;
  }
  if (!response.ok) throw new Error(`${url} did not load (${response.status}).`);
  const bytes = await readBytes(response, onProgress);
  const headers = Object.fromEntries(['etag', 'last-modified'].flatMap(name => response.headers.has(name) ? [[name, response.headers.get(name)!]] : []));
  try {
    await cache?.put(url, new Response(bytes, { headers }));
  } catch (error) {
    // There may be no space left. The file is there all the same.
    console.warn(`window-box: ${url} is not kept for the next visit.`, error);
  }
  return bytes;
}

/** Lets go of all that is kept, so that everything is loaded anew. */
export async function clearAssetCache(): Promise<void> {
  try {
    if (typeof caches !== 'undefined') await caches.delete(ASSET_CACHE);
  } catch (error) {
    // A page that may not have the store has kept nothing in it. Any other failure is one to be told.
    if ((error as Error | null)?.name !== 'SecurityError') throw error;
  }
}
