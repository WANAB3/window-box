import type { CameraPlace } from './types.js';
/** A place that is known, not left to the device. */
export type ResolvedCameraPlace = Exclude<CameraPlace, 'auto'>;
/** A device whose screen and front camera are known. Lengths hold in its natural orientation (`ScreenOrientationAngle` 0). */
export type DetectedDeviceProfile = {
    id: string;
    name: string;
    kind: 'phone' | 'tablet' | 'desktop' | 'unknown';
    /**
     * - `'exact'`: the signals fit one device, or several with the same screen and camera.
     * - `'ambiguous'`: they also fit devices with another screen or camera; the notes say which.
     * - `'heuristic'`: an unknown device, taken for a usual one of its kind.
     */
    confidence: 'exact' | 'ambiguous' | 'heuristic';
    /** Of the whole screen. */
    widthMm: number;
    heightMm: number;
    /** As in `CameraRigConfig`, around the whole screen. */
    camera: {
        place: ResolvedCameraPlace;
        besideMm: number;
        offsetXMm: number | null;
        offsetYMm: number | null;
        fovDeg: number;
    };
    noteJa?: string;
    noteEn?: string;
};
/** What tells one device from another. All of it is optional; a browser and a native app know different parts. */
export type DeviceSignals = {
    /** Apple's hardware identifier, which only a native host knows, such as `'iPhone17,1'`. */
    appleMachineId?: string;
    /** Android's `Build.MODEL` or the model of the UA client hints, such as `'Pixel 9 Pro'` or `'SM-S928B'`. */
    model?: string;
    userAgent?: string;
    platform?: string;
    maxTouchPoints?: number;
    /** The whole screen in CSS pixels, points or dp, in any orientation. */
    screenWidthPt?: number;
    screenHeightPt?: number;
    devicePixelRatio?: number;
    /** The safe area above the page of the upright device: about 59 to 62 with a Dynamic Island, 44 to 50 with a notch. */
    safeAreaTopPx?: number;
    naturalOrientation?: 'portrait' | 'landscape';
    /** `MediaStreamTrack.label` of the open front camera. */
    cameraTrackLabel?: string;
    /** What the display can do. Safari draws 60 pictures a second on faster ones too, so 60 from there says nothing. */
    refreshHz?: number;
};
/** The device that the signals fit, or null for one that is neither a phone nor a tablet, or of which too little is known. */
export declare function matchDeviceProfile(signals: DeviceSignals): DetectedDeviceProfile | null;
/** How many CSS pixels, points or dp of its whole screen make a millimetre on that device. */
export declare function pxPerMmOf({ widthMm, heightMm }: DetectedDeviceProfile, screenWidthPt: number, screenHeightPt: number): number;
