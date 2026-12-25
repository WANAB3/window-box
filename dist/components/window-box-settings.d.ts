import { type ConfigPresetName, type ConfigStore, type DeepPartial, type WindowBoxConfig, type WindowBoxEngine } from '../core/index.js';
import { HTMLElementBase } from './dom.js';
import type { WindowBoxElement } from './window-box.js';
/** The preset that every setting agrees with. */
export declare function matchingPreset(config: WindowBoxConfig): ConfigPresetName | null;
/** Whoever sets an angle by hand wants to see it, also on a device that would measure another one. */
export declare const anglePatch: (tiltDeg: number) => DeepPartial<WindowBoxConfig>;
/**
 * `<window-box-settings>`: the settings of the `<window-box>` that `for` names in the same tree, or of a `target`,
 * `engine` or `store` that a script sets.
 */
export declare class WindowBoxSettingsElement extends HTMLElementBase {
    static readonly observedAttributes: string[];
    private readonly root;
    private readonly controls;
    private readonly source;
    private readonly angle;
    private readonly degrees;
    private readonly outcome;
    private readonly device;
    private ownTarget;
    private ownEngine;
    private ownStore;
    private bound;
    private release;
    private awaited;
    /** `null` before the first frame. */
    private lookaheadMs;
    private shownSource;
    private permissions;
    private failure;
    private shownDevice;
    constructor();
    get htmlFor(): string;
    set htmlFor(value: string);
    get target(): WindowBoxElement | null;
    set target(value: WindowBoxElement | null);
    get engine(): WindowBoxEngine | null;
    set engine(value: WindowBoxEngine | null);
    get store(): ConfigStore | null;
    set store(value: ConfigStore | null);
    private lookUp;
    connectedCallback(): void;
    /** `moveBefore()` keeps the bindings, unless `for` now names another element. */
    connectedMoveCallback(): void;
    disconnectedCallback(): void;
    attributeChangedCallback(name: string, before: string | null, value: string | null): void;
    /** Listens to what it belongs to now, while it is on the page. */
    private bind;
    /** The element that `for` names may come later, go, or be replaced by another of that name, as frameworks do. */
    private awaitTarget;
    private edit;
    /** The number that a special value stands for now, so that nothing jumps when somebody takes over from it. */
    private inEffect;
    private press;
    private localize;
    private showBound;
    private showConfig;
    private showControl;
    private showFrame;
    /** What "automatic" stands for, also while another place is chosen, so that it can be compared. */
    private showDevice;
    private showSource;
    private showSourceText;
    private showOutcome;
}
declare global {
    interface HTMLElementTagNameMap {
        'window-box-settings': WindowBoxSettingsElement;
    }
}
