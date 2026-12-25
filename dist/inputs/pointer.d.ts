import { type InputSink, type InputSource } from '../core/index.js';
import { type ConfigSource } from './shared.js';
export type PointerBounds = {
    left: number;
    top: number;
    width: number;
    height: number;
};
export type PointerInputOptions = {
    /** What the pointer moves over; the whole page if left out. */
    element?: HTMLElement | EventTarget;
    /** The drawn area in the coordinates of `clientX` and `clientY`; the box of the element if left out. */
    getBounds?: () => PointerBounds;
    config?: ConfigSource;
    /** The eye idles once the pointer has left. Otherwise it stays where the pointer was. */
    loseOnLeave?: boolean;
    /** A finger moves the eye too. If left out it does not: it is there to press and scroll, and it covers what it touches. */
    allowTouch?: boolean;
};
/** Puts the eye straight before the pointer, for a screen without any sensor. */
export declare class PointerInput implements InputSource {
    readonly kind: 'pointer';
    private readonly target;
    private readonly bounds;
    private readonly config;
    private readonly loseOnLeave;
    private readonly allowTouch;
    private listening;
    constructor({ element, getBounds, config, loseOnLeave, allowTouch }?: PointerInputOptions);
    start(sink: InputSink): void;
    stop(): void;
    dispose(): void;
    private follow;
}
