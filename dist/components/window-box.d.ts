import { ConfigStore, WindowBoxEngine, type CameraBase, type CameraMountFrame, type CameraPlace, type ConfigPresetName, type FrameState, type InputSource, type InputSourceKind, type SmoothingPreset, type TiltMode, type TrackingMode } from '../core/index.js';
import { DeviceInput } from '../inputs/device.js';
import { HTMLElementBase } from './dom.js';
export type DefaultSourcesContext = {
    element: WindowBoxElement;
    engine: WindowBoxEngine;
    /** What the element knows about the phone or tablet; `CameraInput` adds to it. */
    device: DeviceInput;
    /** To be told when an input fails after it has started; dispatches `wb-source-error`. */
    onSourceError: (error: unknown, kind?: InputSourceKind) => void;
};
/** `'not-needed'`: the settings do not use it now, so nobody was asked. */
export type PermissionResult = 'granted' | 'denied' | 'unsupported' | 'not-needed';
export type PermissionResults = {
    motion: PermissionResult;
    camera: PermissionResult;
};
export type ManagedSourceSuite = {
    sources: InputSource[];
    /** Whether an input waits for a tap that calls `requestPermissions`. Asked at every picture. */
    needsPermission?: () => boolean;
    /** Called within the user's gesture. */
    requestPermissions?: () => Promise<PermissionResults>;
    /** Told when each picture is drawn; returns for how long the next one should wait. */
    onFrameDrawn?: (beganMs: number) => number;
    dispose?: () => void;
};
export type DefaultSourcesFactory = (ctx: DefaultSourcesContext) => ManagedSourceSuite;
export type WindowBoxRoom = 'box' | 'grid' | 'none';
export type SourceChange = {
    activeSource: InputSourceKind;
    seen: boolean;
};
export type SourceError = {
    error: unknown;
    kind?: InputSourceKind;
};
/**
 * `<window-box>`: a window with depth behind it.
 *
 * Children with `data-depth="<mm>"` are layers that far behind the glass, or before it when negative. Attributes hold
 * what the page asks for and properties what is set now, as with the `value` of an `<input>`.
 *
 * Events: `wb-frame`, `wb-source-change` and, when an input does not start, the cancelable `wb-source-error`.
 */
export declare class WindowBoxElement extends HTMLElementBase {
    static readonly observedAttributes: string[];
    /** What makes the inputs of every `<window-box>`, also of those that are on the page already. */
    static registerDefaultSources(factory: DefaultSourcesFactory | null): void;
    readonly configStore: ConfigStore;
    readonly engine: WindowBoxEngine;
    private readonly elementEngine;
    private readonly states;
    private readonly viewport;
    private readonly stage;
    private readonly slotElement;
    private readonly permissionBar;
    private readonly permissionButton;
    private readonly permissionStatus;
    /** Made when the element is first shown. */
    private device;
    private suite;
    private resizeObserver;
    private reducedMotion;
    private animationFrame;
    private pause;
    private width;
    private height;
    /** The key that settings are kept under, once those that were kept there are restored. */
    private keptUnder;
    private refused;
    private permissionShown;
    /** What the status tells: the last failure, or else the last answers. */
    private failure;
    private answers;
    private shown;
    private readonly shownVars;
    private layers;
    private readonly transforms;
    constructor();
    private readonly read;
    private write;
    private applyAttribute;
    /** The preset that the markup names. Settings may have changed since. */
    get preset(): ConfigPresetName | null;
    set preset(value: ConfigPresetName | null);
    get mode(): TrackingMode;
    set mode(value: TrackingMode | null);
    get cameraPlace(): CameraPlace;
    set cameraPlace(value: CameraPlace | null);
    get cameraBase(): CameraBase;
    set cameraBase(value: CameraBase | null);
    get cameraMount(): CameraMountFrame;
    set cameraMount(value: CameraMountFrame | null);
    get tiltMode(): TiltMode;
    set tiltMode(value: TiltMode | null);
    get screenTilt(): number;
    set screenTilt(value: number | null);
    get screenDiagonal(): number;
    set screenDiagonal(value: number | null);
    get screenWidthMm(): number;
    set screenWidthMm(value: number | null);
    get screenHeightMm(): number;
    set screenHeightMm(value: number | null);
    get smoothing(): SmoothingPreset;
    set smoothing(value: SmoothingPreset | null);
    get room(): WindowBoxRoom;
    set room(value: WindowBoxRoom | null);
    get persistKey(): string | null;
    set persistKey(value: string | null);
    get disabled(): boolean;
    set disabled(value: boolean);
    get showPermissionButton(): boolean;
    set showPermissionButton(value: boolean);
    attributeChangedCallback(name: string, before: string | null, value: string | null): void;
    /** What the visitor chose last time wins over the attributes, so it waits until all of them are there. */
    private restore;
    connectedCallback(): void;
    /** `moveBefore()` keeps everything running; without this method it would be a removal and an insertion. */
    connectedMoveCallback(): void;
    disconnectedCallback(): void;
    private toggle;
    private activate;
    private deactivate;
    private measure;
    /**
     * The element may be a part of the page, but its pixels are as large as those of the whole screen. No browser tells
     * where the page is on the screen, so its middle counts as that of the screen.
     */
    private estimateBounds;
    private findDevice;
    private startSources;
    private addSources;
    /** Starts those that do not run yet. */
    private attach;
    private removeSources;
    private sourceFailed;
    /** The way the device is held now becomes the middle. */
    recenter(): void;
    /** Asks for the camera and the motion sensors, as far as the settings need them. Call it from a click: iOS only asks then. */
    requestPermissions(): Promise<PermissionResults>;
    private permissionNeeded;
    private showPermission;
    private scheduleFrame;
    private readonly drawFrame;
    private showVars;
    private collectLayers;
    private releaseLayer;
    private showLayers;
    private showSource;
}
declare global {
    interface HTMLElementTagNameMap {
        'window-box': WindowBoxElement;
    }
    interface HTMLElementEventMap {
        'wb-frame': CustomEvent<FrameState>;
        'wb-source-change': CustomEvent<SourceChange>;
        'wb-source-error': CustomEvent<SourceError>;
    }
}
