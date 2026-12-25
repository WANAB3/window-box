/** Where the browser keeps large files between visits, also on pages for which Safari keeps nothing in its HTTP cache. */
export declare const ASSET_CACHE = "window-box-assets-v1";
export type AssetProgress = {
    cameBytes: number;
    totalBytes: number | null;
    cached: boolean;
};
export type AssetOptions = {
    /** Asks the server first whether it has another version. Without an answer the kept one counts. */
    revalidate?: boolean;
    /** With `revalidate`: loads the file anew also when the server does not tell its version, for one that must fit others. */
    strict?: boolean;
    onProgress?: (progress: AssetProgress) => void;
};
/** The file at `url`, from the browser's `CacheStorage` if it was loaded before, or null when there is none. */
export declare function fetchCachedBytes(url: string, { revalidate, strict, onProgress }?: AssetOptions): Promise<Uint8Array<ArrayBuffer> | null>;
/** Lets go of all that is kept, so that everything is loaded anew. */
export declare function clearAssetCache(): Promise<void>;
