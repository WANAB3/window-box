/** `HTMLElement`, or a stand-in where the module is only imported, as on a server. */
export declare const HTMLElementBase: typeof HTMLElement;
/** What attaches a shadow tree. Its template is parsed and its stylesheet built once, for the first element. */
export declare function shadowTree(html: string, css: string): (host: HTMLElement) => ShadowRoot;
/** The `:state()` of an element, which does nothing where the browser has none. */
export declare class CustomStates {
    private readonly states;
    constructor(host: HTMLElement);
    toggle(name: string, on: boolean): void;
}
/** Hands properties that were set before the element was defined to its accessors, which they hide. */
export declare function upgradeProperties(element: HTMLElement, names: readonly string[]): void;
export type Language = 'ja' | 'en';
/** The nearest `lang`, across shadow roots: Japanese unless it names another language. */
export declare function languageOf(element: Element): Language;
