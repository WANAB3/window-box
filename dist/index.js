import { A, B, C, D, E, F, G as ee, H as te, I as ne, J, K, L, M, N, O, P, R, S, T, U, V, W, X, Y, Z, _, a, b, c, d, f, g, h, i, j, k, l, m as re, n, o, p, q, r, s, t, u, v, w, x, y, z } from "./core-ag5zH7PX.js";
import { i as m, n as I, r as e, t as G } from "./device-CWZfu1Ba.js";
import { n as ie, r as H, t as ae } from "./components-Be3eKgnl.js";
import { a as oe, c as se, i as ce, l as le, n as ue, o as Q, r as de, s as et, t as $, u as tt } from "./inputs-D0vHJdPs.js";
// src/index.ts
H.registerDefaultSources(({ element: A, engine: B, device: C, onSourceError: D }) => {
	let E = $({
		config: B.config,
		device: C,
		pointer: { element: A },
		camera: {
			deferUntilGranted: !0,
			onError: (A) => D(A, "camera")
		}
	}), F = E.lag.attachToEngine(B);
	return {
		sources: E.sources,
		needsPermission: E.needsPermission,
		requestPermissions: () => E.requestPermissions(),
		onFrameDrawn(A) {
			return E.lag.drawn(A), E.lag.pause();
		},
		dispose() {
			F(), E.dispose();
		}
	};
});
export { le as AppBridgeInput, B as BrowserLocalStorageAdapter, V as CONFIG_SCHEMA, et as CameraInput, te as ConfigStore, U as DEFAULT_CONFIG, se as DEFAULT_FACE_MODEL_URL, G as DeviceInput, u as EyeFilter, de as GlowCalibrator, Q as GyroInput, g as GyroTracker, d as HOLD_LOST_SEC, f as HeadRange, _ as IDENTITY, ce as LagMonitor, W as MM_PER_INCH, ee as MemoryStorageAdapter, K as PRESETS, ue as PointerInput, p as SMOOTHING_PRESETS, tt as StreamInput, t as USUAL_RENDER_LAG_MS, v as WORLD_TO_EARTH, H as WindowBoxElement, n as WindowBoxEngine, ie as WindowBoxSettingsElement, re as approach, y as cameraToScreen, i as computeCssParallaxVars, a as computeLayerShift, o as computeLayerTransformCss, s as computeOffAxisPerspective, c as computeRoomSize, b as computeScreenTiltFromOrientation, l as computeTiltedGlassMatrices, q as configPatch, J as configValue, $ as createBrowserSources, ae as defineWindowBoxElements, I as detectBrowserDevice, e as detectBrowserDeviceSync, x as deviceOrientationToQuaternion, Y as dimensionsFromDiagonal, r as engineNeedsSource, oe as estimateGlowDelayMs, S as invertQuaternion, C as lensPosition, w as limitAside, R as matchDeviceProfile, T as mountRollDegrees, E as multiplyQuaternions, X as normalizeConfig, z as pxPerMmOf, m as readDeviceSignals, D as resolveCameraRig, Z as resolveScreenSize, h as resolveSmoothing, O as restOffsetY, k as restViewingDistanceMm, A as rollFromUp, j as rotateVector, M as sensorToUpright, N as slerpQuaternions, P as solveEyesFromLandmarks, F as toBaseFrame, ne as uprightToSensor, L as worldToEarth };
