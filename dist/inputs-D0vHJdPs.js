import { D as ne, P as dt, R as en, Z as r, f as i, k as a, r as o } from "./core-ag5zH7PX.js";
import { a as u, c, o as l, s, t as d } from "./device-CWZfu1Ba.js";
// src/inputs/bridge.ts
var f = [
	"camera",
	"gyro",
	"camera+gyro",
	"external",
	"pointer",
	"idle"
], p = [
	"handheld",
	"table",
	"stand",
	"unknown"
], m = 500, h = (e) => typeof e == "object" && !!e, g = (e) => typeof e == "string" ? e : void 0, _ = (e) => typeof e == "number" && Number.isFinite(e) ? e : void 0;
function v(e, t) {
	let n = performance.now(), r = _(e), i = _(t);
	return r === void 0 ? i !== void 0 && i <= n && i >= n - m ? i : n : n - Math.max(0, Math.min(m, r));
}
function y(e) {
	if (!h(e)) return null;
	let t = _(e.x), n = _(e.y), r = _(e.z);
	return t === void 0 || n === void 0 || r === void 0 ? null : {
		x: t,
		y: n,
		z: r
	};
}
function ee(e) {
	let t = y(e), n = h(e) ? _(e.w) : void 0;
	return t && n !== void 0 ? {
		...t,
		w: n
	} : void 0;
}
var b = class {
	sink;
	tiltDeg;
	constructor(e) {
		this.sink = e;
	}
	eyes(e, t, n) {
		let r = y(e);
		return r ? (this.sink.pushScreenEyes(l({
			...r,
			timestampMs: t,
			tiltDeg: _(n) ?? this.tiltDeg,
			confidence: _(e.confidence),
			light: _(e.light),
			source: "external"
		})), !0) : !1;
	}
	screen(e, t, n) {
		let r = _(n);
		r !== void 0 && (this.tiltDeg = r, this.sink.setMeasuredScreenTilt?.(r));
		let i = _(e), a = _(t);
		return i === void 0 || a === void 0 ? !1 : (this.sink.setMeasuredScreenSize(i, a), !0);
	}
}, x = class {
	kind = "external";
	alwaysOn = !0;
	host;
	options;
	out = null;
	listening = null;
	constructor(e = {}) {
		this.options = e, this.host = e.targetWindow ?? (typeof window > "u" ? void 0 : window);
	}
	start(e) {
		this.stop(), this.out = new b(e), this.listening = new AbortController();
		let { signal: t } = this.listening, n = (e) => {
			this.trusts(e) && this.receive(e.data);
		};
		this.host?.addEventListener("message", n, { signal: t }), this.host?.document?.addEventListener("message", n, { signal: t });
	}
	stop() {
		this.listening?.abort(), this.listening = this.out = null;
	}
	dispose() {
		this.stop();
	}
	receive(e) {
		let t = typeof e == "string" ? function(e) {
			try {
				return JSON.parse(e);
			} catch (e) {
				if (e instanceof SyntaxError) return null;
				throw e;
			}
		}(e) : e;
		if (!this.out || !h(t)) return !1;
		let { sink: n } = this.out;
		switch (t.type) {
			case "window-box:eyes": return this.out.eyes(t, v(t.ageMs, t.timestampMs), t.tiltDeg);
			case "window-box:camera-eyes": {
				let e = y(t.rightEyeCamMm), r = y(t.leftEyeCamMm);
				return !e || !r ? !1 : (n.pushCameraEyes(l({
					rightEyeCamMm: e,
					leftEyeCamMm: r,
					timestampMs: v(t.ageMs, t.timestampMs),
					gimbalPanDeg: _(t.gimbalPanDeg),
					gimbalTiltDeg: _(t.gimbalTiltDeg),
					light: _(t.light),
					screenOrientationAngle: c(t.screenOrientationAngle) ?? s(),
					pictureUpright: typeof t.pictureUpright == "boolean" ? t.pictureUpright : void 0
				})), !0);
			}
			case "window-box:gyro": {
				let e = _(t.beta), r = _(t.gamma);
				return e === void 0 || r === void 0 ? !1 : (n.pushGyro(l({
					alpha: _(t.alpha) ?? null,
					beta: e,
					gamma: r,
					timestampMs: v(t.ageMs, t.timestampMs),
					screenOrientationAngle: c(t.screenOrientationAngle) ?? s(),
					rotationRateDegPerSec: _(t.rotationRateDegPerSec),
					linearAcceleration: _(t.linearAcceleration)
				})), !0);
			}
			case "window-box:world-pose": {
				let e = l({
					positionMm: y(t.positionMm) ?? void 0,
					quaternion: ee(t.quaternion),
					tiltDeg: _(t.tiltDeg),
					posture: p.includes(t.posture) ? t.posture : void 0,
					ambientLight: _(t.ambientLight)
				});
				return Object.keys(e).length !== 0 && (n.pushWorldPose?.({
					...e,
					timestampMs: v(t.ageMs, t.timestampMs)
				}), !0);
			}
			case "window-box:lost": return t.source !== void 0 && !f.includes(t.source) ? !1 : (n.pushLost(t.source), !0);
			case "window-box:screen": return this.out.screen(t.widthMm, t.heightMm, t.tiltDeg);
			case "window-box:device": {
				let { naturalOrientation: e } = t, r = en({
					appleMachineId: g(t.appleMachineId),
					model: g(t.model),
					naturalOrientation: e === "portrait" || e === "landscape" ? e : void 0,
					screenWidthPt: _(t.screenWidthPt),
					screenHeightPt: _(t.screenHeightPt)
				});
				return r ? (n.setDetectedDevice?.(r), !0) : !1;
			}
			case "window-box:config": return !this.options.configStore || !h(t.patch) ? !1 : (this.options.configStore.update(t.patch), !0);
		}
		return !1;
	}
	notifyHost(e) {
		let { WindowBoxHost: t, webkit: n, ReactNativeWebView: r } = globalThis, i = n?.messageHandlers?.[this.options.channelName ?? "WindowBoxHost"];
		if (t?.postMessage) t.postMessage(JSON.stringify(e));
		else if (i) i.postMessage(e);
		else if (r?.postMessage) r.postMessage(JSON.stringify(e));
		else return !1;
		return !0;
	}
	trusts({ source: e, origin: t }) {
		let { allowedOrigins: n } = this.options, r = this.host;
		return e && e === this.host ? !0 : n ? n.includes("*") || n.includes(t) : !e && !t || !!e && e === r.parent || t !== "null" && t === r.location?.origin;
	}
}, S = 1e3, C = 3e4, te = 2, e = class {
	kind = "external";
	options;
	out = null;
	stream = null;
	listening = null;
	retry;
	retryMs = S;
	seen = !1;
	constructor(e) {
		this.options = e;
	}
	start(e) {
		this.stop(), this.out = new b(e), this.retryMs = S, this.connect();
		let { seekUrl: t, target: n = typeof window > "u" ? void 0 : window } = this.options;
		t && (this.listening = new AbortController(), n?.addEventListener("pointerdown", () => {
			this.seen || this.seek(t);
		}, {
			capture: !0,
			passive: !0,
			signal: this.listening.signal
		}));
	}
	stop() {
		clearTimeout(this.retry), this.stream?.close(), this.listening?.abort(), this.stream = this.listening = this.out = null, this.seen = !1;
	}
	dispose() {
		this.stop();
	}
	connect() {
		let e = this.options.EventSource ?? EventSource, t = this.stream = new e(this.options.url, { withCredentials: this.options.withCredentials ?? !1 });
		t.onopen = () => {
			this.retryMs = S;
		}, t.onmessage = ({ data: e }) => {
			t === this.stream && this.receive(JSON.parse(e));
		}, t.onerror = () => {
			t === this.stream && (this.lose(), t.readyState === te && (clearTimeout(this.retry), this.retry = setTimeout(() => this.connect(), this.retryMs), this.retryMs = Math.min(C, this.retryMs * 2)));
		};
	}
	receive(e) {
		if (this.out && h(e)) {
			if (e.type === "eyes") {
				let t = _(e.at_ms), n = t === void 0 ? void 0 : this.options.toLocalTime?.(t);
				this.out.eyes(e, v(e.ageMs ?? e.age, n), e.tiltDeg ?? e.tilt) && (this.seen = !0);
			} else e.type === "lost" ? this.lose() : e.type === "screen" && this.out.screen(e.widthMm ?? e.width, e.heightMm ?? e.height, e.tiltDeg ?? e.tilt);
		}
	}
	lose() {
		this.seen = !1, this.out?.sink.pushLost("external");
	}
	async seek(e) {
		let { fetch: t = globalThis.fetch, onError: n = (e) => console.warn("window-box: the camera was not asked to look.", e) } = this.options;
		try {
			let n = await t(e, {
				method: "POST",
				credentials: this.options.withCredentials ? "include" : "same-origin"
			});
			if (!n.ok) throw Error(`${e} answered ${n.status}.`);
		} catch (e) {
			n(e);
		}
	}
}, 
// src/inputs/asset-cache.ts
re = "window-box-assets-v1", w = ({ headers: e }) => e.get("etag") ?? e.get("last-modified"), T = (e) => e.status === 404 || (e.headers.get("content-type") ?? "").includes("text/html");
async function E(e) {
	try {
		if (typeof caches > "u") return {};
		let t = await caches.open(re);
		return {
			cache: t,
			kept: await t.match(e)
		};
	} catch (e) {
		return console.warn("window-box: files are not kept between visits.", e), {};
	}
}
async function D(e, t, n) {
	let r;
	try {
		r = await fetch(e, {
			method: "HEAD",
			cache: "no-cache"
		});
	} catch {
		return !0;
	}
	if (T(r)) return !1;
	let i = r.ok ? w(r) : null;
	return i === null ? n : i === w(t);
}
async function O({ body: e, headers: t }, n) {
	let r = t.has("content-encoding") ? null : Number(t.get("content-length")) || null, i = [], a = 0;
	if (e) for (let t = e.getReader();;) {
		let { done: e, value: o } = await t.read();
		if (e) break;
		i.push(o), a += o.length, n?.({
			cameBytes: a,
			totalBytes: r,
			cached: !1
		});
	}
	return new Uint8Array(await new Blob(i).arrayBuffer());
}
async function k(e, { revalidate: t = !1, strict: n = !1, onProgress: r } = {}) {
	let { cache: i, kept: a } = await E(e);
	if (a && (!t || await D(e, a, !n))) {
		let e = new Uint8Array(await a.arrayBuffer());
		return r?.({
			cameBytes: e.length,
			totalBytes: e.length,
			cached: !0
		}), e;
	}
	let o = await fetch(e, { cache: t ? "no-cache" : "default" });
	if (T(o)) return await i?.delete(e), null;
	if (!o.ok) throw Error(`${e} did not load (${o.status}).`);
	let u = await O(o, r), c = Object.fromEntries(["etag", "last-modified"].flatMap((e) => o.headers.has(e) ? [[e, o.headers.get(e)]] : []));
	try {
		await i?.put(e, new Response(u, { headers: c }));
	} catch (t) {
		console.warn(`window-box: ${e} is not kept for the next visit.`, t);
	}
	return u;
}
// src/inputs/camera.ts
var A = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task", ie = 400, ae = 500, oe = 3, j = (e) => e.getTracks().forEach((e) => e.stop()), M = () => /* @__PURE__ */ Error("The camera was taken away.");
async function se(e) {
	for (let t of e) {
		let e = await k(t);
		if (e) return e;
	}
	throw Error(`There is no face model at ${e.join(" or ")}.`);
}
async function ce(e) {
	try {
		let t = await k(e, {
			revalidate: !0,
			strict: !0
		});
		return t && new Blob([t], { type: "application/wasm" });
	} catch (t) {
		return console.warn(`window-box: ${e} is not kept between visits.`, t), null;
	}
}
var le = (e) => fetch(e).then(({ body: e }) => e?.cancel()).then(() => !0, () => !1);
async function ue({ mediaPipeModuleUrl: e, wasmBaseUrl: t, modelAssetUrl: n = A }) {
	let [{ FaceLandmarker: r, files: i, wasm: a }, o] = await Promise.all([(async () => {
		var n;
		let { FaceLandmarker: r, FilesetResolver: i } = await ((n = e) === void 0 ? import("@mediapipe/tasks-vision") : import(
			/* @vite-ignore */
			/* webpackIgnore: true */
			new URL(n, globalThis.document?.baseURI).href
)), a = await i.forVisionTasks(t);
		return {
			FaceLandmarker: r,
			files: a,
			wasm: t === void 0 ? null : await ce(a.wasmBinaryPath)
		};
	})(), se(typeof n == "string" ? [n] : n)]), u = a && URL.createObjectURL(a), c;
	try {
		let e = u && await le(u) ? {
			...i,
			wasmBinaryPath: u
		} : i, t = (t) => r.createFromOptions(e, {
			baseOptions: {
				modelAssetBuffer: o,
				delegate: t
			},
			runningMode: "VIDEO",
			numFaces: 1,
			outputFacialTransformationMatrixes: !0
		});
		c = await t("GPU").catch(() => t("CPU"));
	} finally {
		u && URL.revokeObjectURL(u);
	}
	return {
		detect(e, t) {
			let { faceLandmarks: [n], facialTransformationMatrixes: r } = c.detectForVideo(e, t);
			return n ? {
				landmarks: n,
				headTransform: r?.[0]?.data
			} : null;
		},
		dispose: () => c.close()
	};
}
function de() {
	let e = document.createElement("video");
	return e.muted = e.playsInline = e.autoplay = !0, e.setAttribute("playsinline", ""), e.setAttribute("muted", ""), e.style.cssText = "position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0.001;pointer-events:none;z-index:-1", e.setAttribute("aria-hidden", "true"), document.body?.append(e), e;
}
var et = (e, t) => {
	if (typeof e.requestVideoFrameCallback == "function") {
		let n = e.requestVideoFrameCallback(t);
		return () => e.cancelVideoFrameCallback(n);
	}
	let n = e.currentTime, r = (a) => {
		e.currentTime === n ? i = requestAnimationFrame(r) : t(a);
	}, i = requestAnimationFrame(r);
	return () => cancelAnimationFrame(i);
};
async function tt() {
	try {
		return (await navigator.permissions.query({ name: "camera" })).state === "granted";
	} catch {
		return !1;
	}
}
var N = class e {
	static SIDE = 16;
	context = typeof OffscreenCanvas > "u" ? null : new OffscreenCanvas(e.SIDE, e.SIDE).getContext("2d", { willReadFrequently: !0 });
	measure(t, n) {
		if (!this.context) return;
		let r = (e, t) => {
			let n = Math.max(0, Math.min(...e)) * t;
			return [n, Math.min(1, Math.max(...e)) * t - n];
		}, [i, a] = r(n.map(({ x: e }) => e), t.videoWidth), [o, u] = r(n.map(({ y: e }) => e), t.videoHeight);
		if (!(a >= 1 && u >= 1)) return;
		let c = e.SIDE;
		this.context.drawImage(t, i, o, a, u, 0, 0, c, c);
		let { data: l } = this.context.getImageData(0, 0, c, c), s = 0;
		for (let e = 0; e < l.length; e += 4) s += .2126 * l[e] + .7152 * l[e + 1] + .0722 * l[e + 2];
		return s / (c * c);
	}
}, P = (e, t, n = !1) => ({
	sink: e,
	state: t,
	canAsk: n,
	opened: null,
	unwatch() {},
	stream: null,
	video: null,
	detector: null,
	detecting: !1,
	failures: 0,
	cancelFrame() {},
	lookedMs: -1e400,
	lastDetectorMs: -1e400,
	seenMs: null,
	range: new i()
}), F = class {
	kind = "camera";
	options;
	config;
	meter;
	session = null;
	question = null;
	allowed = !1;
	constructor(e = {}) {
		this.options = e, this.config = u(e.config), this.meter = e.measureLight ? new N() : null;
	}
	get state() {
		return this.session?.state ?? "stopped";
	}
	get activeStream() {
		return this.session?.stream ?? null;
	}
	get needsPermission() {
		return this.waits(this.session) && this.session.canAsk;
	}
	async requestPermission() {
		if (this.activeStream) return "granted";
		if (!this.mediaDevices()) return "unsupported";
		this.waits(this.session) && this.begin(this.session, { asker: "tap" });
		try {
			return await this.ask(), "granted";
		} catch (e) {
			let t = e?.name;
			if (t === "NotAllowedError" || t === "SecurityError") return "denied";
			if (t === "NotFoundError") return "unsupported";
			throw e;
		}
	}
	async start(e) {
		if (this.session?.sink === e && !this.waits(this.session)) return this.session.opened;
		this.stop();
		let t = this.options.deferUntilGranted && !this.allowed && !this.question && this.config().tracking.mode === "auto", n = this.wait(e, "deferred");
		if (t) {
			let e = await tt();
			if (this.session !== n || n.state !== "deferred") return;
			if (!e) {
				n.canAsk = this.mediaDevices() !== void 0;
				return;
			}
		}
		await this.begin(n);
	}
	stop() {
		let { session: e } = this;
		e && (this.session = null, this.release(e));
	}
	dispose() {
		this.stop();
	}
	waits(e) {
		return e?.state === "deferred" || e?.state === "failed";
	}
	wait(e, t, n = !1) {
		let r = this.session = P(e, t, n), { config: i } = this.options;
		return i && typeof i != "function" && (r.unwatch = i.subscribe(({ tracking: { mode: e } }, t) => {
			this.session === r && this.waits(r) && e !== t.tracking.mode && (e === "camera" || e === "camera+gyro") && this.begin(r);
		})), r;
	}
	ask() {
		return this.question ??= this.open().then((e) => {
			this.question = null, this.allowed = !0, this.session?.state === "opening" ? this.session.stream = e : j(e);
		}, (e) => {
			throw this.question = null, e;
		});
	}
	begin(e, { asker: t } = {}) {
		return e.state = "opening", e.unwatch(), e.opened = this.run(e).catch((n) => {
			if (this.session !== e) return;
			let r = t === "tap" && !e.stream;
			this.waitAgain(e, n), r || this.report(n);
		});
	}
	async run(e) {
		await this.ask();
		let { stream: t } = e;
		if (this.session !== e || !t) return;
		let n = t.getTracks()[0]?.label;
		n && this.options.device?.learn({ cameraTrackLabel: n });
		for (let n of t.getTracks()) n.onended = () => this.fail(e, M());
		let r = e.video = (this.options.createVideo ?? de)();
		if (r.srcObject = t, await Promise.all([r.play(), this.equip(e)]), this.session === e) {
			if (t.getTracks().some(({ readyState: e }) => e === "ended")) throw M();
			r.videoWidth === 0 && await this.firstPicture(e, r), this.session === e && (e.state = "running", this.options.cameraLagMs !== void 0 && e.sink.setRenderLagMs(NaN, this.options.cameraLagMs), this.next(e));
		}
	}
	async equip(e) {
		e.detector = await this.loadDetector(), this.session !== e && this.dropDetector(e);
	}
	firstPicture(e, t) {
		return new Promise((n) => {
			e.cancelFrame = n;
			for (let e of ["loadeddata", "resize"]) t.addEventListener(e, () => {
				t.videoWidth > 0 && n();
			});
		});
	}
	fail(e, t) {
		this.session === e && (e.sink.pushLost("camera"), this.waitAgain(e, t), this.report(t));
	}
	waitAgain(e, t) {
		this.stop(), this.wait(e.sink, "failed", this.mediaDevices() !== void 0 && t?.name !== "NotFoundError");
	}
	report(e) {
		if (!this.options.onError) throw e;
		this.options.onError(e);
	}
	release(e) {
		e.unwatch(), e.cancelFrame(), e.stream && j(e.stream), e.stream = null, e.video && (e.video.srcObject = null), this.options.createVideo || e.video?.remove(), e.detecting || this.dropDetector(e);
	}
	mediaDevices() {
		return this.options.mediaDevices ?? (typeof navigator > "u" ? void 0 : navigator.mediaDevices);
	}
	async open() {
		let e = this.mediaDevices();
		if (!e) throw Error("There is no camera access here. Browsers give it to pages served over HTTPS only.");
		return e.getUserMedia({
			audio: !1,
			video: {
				facingMode: "user",
				width: { ideal: 640 },
				height: { ideal: 480 },
				frameRate: { ideal: 60 },
				...this.options.videoConstraints
			}
		});
	}
	async loadDetector() {
		let { detector: e } = this.options;
		return e ? typeof e == "function" ? e() : e : ue(this.options);
	}
	dropDetector(e) {
		e.detector !== this.options.detector && e.detector?.dispose?.(), e.detector = null;
	}
	next(e) {
		e.cancelFrame = (this.options.scheduleFrame ?? et)(e.video, (t, n) => {
			this.look(e, t, n).catch((t) => this.fail(e, t));
		});
	}
	async look(e, t, { captureTime: n = t } = {}) {
		let r = Math.abs(n - t) < ae ? n : t, i = e.video;
		if (i.videoWidth > 0 && r > e.lookedMs) {
			e.lookedMs = r, e.detecting = !0, e.lastDetectorMs = Math.max(e.lastDetectorMs + 1, Math.floor(r));
			let t;
			try {
				t = await e.detector.detect(i, e.lastDetectorMs), e.failures = 0;
			} catch (t) {
				if (this.session !== e) return;
				if (!e.stream.getTracks().every(({ readyState: e }) => e !== "ended") || ++e.failures > oe) throw t;
				console.warn("window-box: a picture of the camera was not understood.", t);
			} finally {
				e.detecting = !1, this.session !== e && this.dropDetector(e);
			}
			if (this.session !== e) return;
			t !== void 0 && this.tell(e, t && "landmarks" in t ? t : { landmarks: t ?? [] }, r);
		}
		this.next(e);
	}
	tell(e, { landmarks: t, headTransform: n }, r) {
		this.options.onLandmarks?.(t.length ? t : null);
		let { camera: i, tracking: a } = this.config(), o = e.video, u = dt(t, {
			widthPx: o.videoWidth,
			heightPx: o.videoHeight,
			fovDeg: ne(i, this.options.device?.profile).fovDeg,
			ipdMm: a.ipdMm,
			headTransform: n
		});
		if (u) {
			e.seenMs = r;
			let { rightEyeCamMm: n, leftEyeCamMm: a, stabilizedEyeCamMm: c, headCenterCamMm: d, facingShare: f } = u, p = Math.hypot(d.x, d.y, d.z), m = 1 - e.range.hold(p, f, r) / p, h = (e) => {
				let t = (t) => e[t] + c[t] - d[t] * m - (n[t] + a[t]) / 2;
				return {
					x: t("x"),
					y: t("y"),
					z: t("z")
				};
			};
			e.sink.pushCameraEyes(l({
				rightEyeCamMm: h(n),
				leftEyeCamMm: h(a),
				timestampMs: r,
				pictureUpright: this.options.pictureUpright ?? i.base === "auto",
				screenOrientationAngle: s(),
				light: this.meter?.measure(o, t)
			}));
		} else e.seenMs !== null && r - e.seenMs >= (this.options.lostTimeoutMs ?? ie) && (e.seenMs = null, e.sink.pushLost("camera"));
	}
}, 
// src/inputs/gyro.ts
I = () => globalThis.DeviceOrientationEvent;
function L(...e) {
	return e.every(Number.isFinite) && e.length > 0 ? Math.hypot(...e) : void 0;
}
async function R() {
	try {
		await globalThis.DeviceMotionEvent?.requestPermission?.();
	} catch (e) {
		console.warn("window-box: the motion of the device is not told.", e);
	}
}
var z = class e {
	kind = "gyro";
	target;
	angle;
	answer = null;
	sink = null;
	listening = null;
	last = null;
	motion = {};
	constructor({ target: e, getScreenOrientationAngle: t } = {}) {
		this.target = e ?? (typeof window > "u" ? void 0 : window), this.angle = t ?? (() => s() ?? 0);
	}
	static isSupported(e = globalThis) {
		return e?.DeviceOrientationEvent !== void 0;
	}
	static needsPermission() {
		return typeof I()?.requestPermission == "function";
	}
	get permissionState() {
		return e.isSupported() ? e.needsPermission() ? this.answer ?? "prompt" : "granted" : "unsupported";
	}
	async requestPermission() {
		if (!e.isSupported()) return "unsupported";
		if (e.needsPermission()) {
			try {
				let [e] = await Promise.all([I().requestPermission(), R()]);
				if (e === "prompt") return "denied";
				this.answer = e;
			} catch (e) {
				if (e?.name !== "NotAllowedError") throw e;
				return "denied";
			}
			if (this.answer !== "granted") return "denied";
		}
		return this.listen(), "granted";
	}
	start(e) {
		this.stop(), this.sink = e, this.listen();
	}
	stop() {
		this.listening?.abort(), this.listening = this.sink = this.last = null, this.motion = {};
	}
	dispose() {
		this.stop();
	}
	listen() {
		if (this.listening?.abort(), !this.sink || !this.target) return;
		this.listening = new AbortController();
		let { signal: e } = this.listening;
		this.target.addEventListener("deviceorientation", (e) => this.receive(e), { signal: e }), this.target.addEventListener("devicemotion", (e) => {
			let { rotationRate: t, acceleration: n } = e;
			this.motion = {
				rotationRateDegPerSec: L(t?.alpha, t?.beta, t?.gamma),
				linearAcceleration: L(n?.x, n?.y, n?.z)
			};
		}, { signal: e });
		let t = () => {
			this.last && this.push(this.last);
		};
		this.target.addEventListener("orientationchange", t, { signal: e }), typeof screen < "u" && screen.orientation?.addEventListener?.("change", t, { signal: e });
	}
	receive({ alpha: e, beta: t, gamma: n, timeStamp: r }) {
		Number.isFinite(t) && Number.isFinite(n) && (this.answer = "granted", this.push(l({
			alpha: e,
			beta: t,
			gamma: n,
			timestampMs: r,
			...this.motion
		})), this.motion = {});
	}
	push(e) {
		this.last = e, this.sink?.pushGyro({
			...e,
			screenOrientationAngle: this.angle()
		});
	}
}, 
// src/inputs/lag.ts
B = 10, nt = 33, rt = 100, V = 41, it = 60, H = 4e3, at = 12e4, U = (e) => [...e].sort((e, t) => e - t)[e.length >> 1], W = class {
	box = null;
	observer = null;
	sinks = /* @__PURE__ */ new Map();
	count = 0;
	asked = null;
	nextMs = 0;
	late = [];
	pausedMs = -1e400;
	patienceMs = H;
	vain = 0;
	constructor() {
		typeof document < "u" && typeof PerformanceObserver < "u" && PerformanceObserver.supportedEntryTypes?.includes("element") && (this.box = document.createElement("div"), this.box.setAttribute("aria-hidden", "true"), this.box.style.cssText = "position:fixed;inset:0 auto auto 0;z-index:1;pointer-events:none;font:12px sans-serif;color:#888;opacity:.02", (document.body ?? document.documentElement).append(this.box), this.observer = new PerformanceObserver((e) => this.told(e.getEntries())), this.observer.observe({ type: "element" }));
	}
	get ms() {
		return (this.late.length ? Math.min(rt, U(this.late)) : nt) + B;
	}
	get stuck() {
		return this.vain >= 3;
	}
	drawn(e) {
		if (!this.box || e < this.nextMs) return;
		this.nextMs = e + (this.late.length > 2 && U(this.late) < V ? 2500 : 300), this.asked = {
			name: `window-box-lag-${++this.count}`,
			beganMs: e
		};
		let t = document.createElement("div");
		t.setAttribute("elementtiming", this.asked.name), t.textContent = ".", this.box.replaceChildren(t);
	}
	pause() {
		if (this.late.length < 3) return 0;
		if (U(this.late) < V) return this.vain = 0, this.patienceMs = H, 0;
		let e = performance.now();
		return e - this.pausedMs < this.patienceMs ? 0 : (this.pausedMs = e, this.vain++, this.patienceMs = Math.min(at, this.patienceMs * 2), this.remember([]), it);
	}
	attachToEngine(e, t) {
		return this.sinks.set(e, t), e.setRenderLagMs(this.ms, t), () => {
			this.sinks.delete(e);
		};
	}
	dispose() {
		this.observer?.disconnect(), this.box?.remove(), this.sinks.clear();
	}
	told(e) {
		for (let { identifier: t, renderTime: n } of e) {
			if (!this.asked || t !== this.asked.name) continue;
			let e = n - this.asked.beganMs;
			this.asked = null, this.remember([...this.late.slice(-4), e]);
		}
	}
	remember(e) {
		let t = this.ms;
		if (this.late = e, this.ms !== t) for (let [e, t] of this.sinks) e.setRenderLagMs(this.ms, t);
	}
}, G = 3600, K = 300, ot = .032, st = [
	[2.1, 0],
	[3.3, 1],
	[4.9, 2]
], ct = 120, q = 3, lt = 2e4, J = 1500, ut = 200;
function Y(e) {
	return e < 0 || e > G ? 1 : 1 + ot * st.reduce((t, [n, r]) => t + Math.sin(2 * Math.PI * n * e / 1e3 + r), 0) * Math.min(1, e / K, (G - e) / K);
}
function X(e, t) {
	if (t.length < 60) return null;
	let n = t.length >> 1, [r, i, a] = [
		t,
		t.slice(0, n),
		t.slice(n)
	].map((t) => function(e, t) {
		let n = t[0][0], r = t.map(([, e]) => e), i = t.map(([e]) => {
			let t = (e - n) / 1e3;
			return [
				1,
				t,
				t * t,
				t * t * t
			];
		}), a = Z(i, r).error, o = null;
		for (let n = 20; n <= 260; n += 2) {
			let { error: a, values: u } = Z(i.map((r, i) => [...r, e(t[i][0] - n)]), r);
			u[4] > 0 && (!o || a < o.error) && (o = {
				delay: n,
				error: a
			});
		}
		return o && o.error < a * .7 ? o.delay : null;
	}(e, t));
	return r != null && i != null && a != null && Math.abs(i - a) <= 16 ? r : null;
}
function Z(e, t) {
	let n = e[0].length, r = Array.from({ length: n }, (r, i) => [...Array.from({ length: n }, (t, n) => e.reduce((e, t) => e + t[i] * t[n], i === n ? 1e-9 : 0)), e.reduce((e, n, r) => e + n[i] * t[r], 0)]);
	for (let e = 0; e < n; e++) {
		let t = e;
		for (let i = e + 1; i < n; i++) Math.abs(r[i][e]) > Math.abs(r[t][e]) && (t = i);
		[r[e], r[t]] = [r[t], r[e]];
		for (let t = 0; t < n; t++) {
			if (t === e || !r[e][e]) continue;
			let i = r[t][e] / r[e][e];
			for (let a = e; a <= n; a++) r[t][a] -= i * r[e][a];
		}
	}
	let i = r.map((e, t) => e[t] ? e[n] / e[t] : 0);
	return {
		values: i,
		error: e.reduce((e, n, r) => e + (t[r] - n.reduce((e, t, n) => e + t * i[n], 0)) ** 2, 0)
	};
}
var t = class {
	listeners = /* @__PURE__ */ new Set();
	found = null;
	faces = [];
	beganMs = null;
	sinceMs = 0;
	lastMs = -1e400;
	triesLeft = q;
	constructor(e) {
		e && this.listeners.add(e);
	}
	get delayMs() {
		return this.found;
	}
	attachToEngine(e, t = () => e.renderLagMs) {
		let n = (n) => {
			let r = t();
			e.setRenderLagMs(r), e.setCalibratedSourceLagMs(Math.max(0, Math.min(ct, n - r)));
		}, r = e.setLightModulator(this);
		return this.listeners.add(n), this.found !== null && n(this.found), () => {
			r(), this.listeners.delete(n);
		};
	}
	multiplierAt(e) {
		return this.beganMs === null ? 1 : Y(e - this.beganMs);
	}
	onFaceLight(e, t) {
		if (this.triesLeft <= 0 || !Number.isFinite(t)) return;
		if (e - this.lastMs > ut && (this.sinceMs = e), this.lastMs = e, this.beganMs === null) {
			if (e - this.sinceMs < J) return;
			this.beganMs = performance.now(), this.faces = [];
			return;
		}
		let n = this.beganMs;
		if (e > n + 200 && this.faces.push([e, t]), e < n + G + 250 && this.sinceMs < n) return;
		this.beganMs = null, this.sinceMs = e + lt, this.triesLeft--;
		let r = X((e) => Y(e - n), this.faces);
		if (r !== null) {
			this.triesLeft = 0, this.found = r;
			for (let e of [...this.listeners]) e(r);
		}
	}
	reset() {
		this.found = this.beganMs = null, this.faces = [], this.lastMs = -1e400, this.triesLeft = q;
	}
	dispose() {
		this.reset(), this.triesLeft = 0;
	}
}, 
// src/inputs/pointer.ts
Q = (e) => Math.max(0, Math.min(1, e)), $ = class {
	kind = "pointer";
	target;
	bounds;
	config;
	loseOnLeave;
	allowTouch;
	listening = null;
	constructor({ element: e, getBounds: t, config: n, loseOnLeave: r = !1, allowTouch: i = !1 } = {}) {
		this.target = e ?? (typeof document > "u" ? void 0 : document.documentElement), this.bounds = t ?? (e && "getBoundingClientRect" in e ? () => e.getBoundingClientRect() : () => ({
			left: 0,
			top: 0,
			width: innerWidth,
			height: innerHeight
		})), this.config = u(n), this.loseOnLeave = r, this.allowTouch = i;
	}
	start(e) {
		this.stop(), this.listening = new AbortController();
		let t = {
			passive: !0,
			signal: this.listening.signal
		}, n = (e, n) => this.target?.addEventListener(e, (e) => {
			(this.allowTouch || e.pointerType !== "touch") && n(e);
		}, t);
		n("pointermove", (t) => this.follow(e, t)), n("pointerdown", (t) => this.follow(e, t)), this.loseOnLeave && n("pointerleave", () => e.pushLost("pointer"));
	}
	stop() {
		this.listening?.abort(), this.listening = null;
	}
	dispose() {
		this.stop();
	}
	follow(e, { clientX: t, clientY: n, timeStamp: i }) {
		let o = this.bounds();
		if (!(o.width > 0 && o.height > 0)) return;
		let { widthMm: u, heightMm: c } = r(this.config().screen, { aspect: o });
		e.pushScreenEyes({
			x: (Q((t - o.left) / o.width) - .5) * u,
			y: (.5 - Q((n - o.top) / o.height)) * c,
			z: a(c),
			timestampMs: i,
			source: "pointer"
		});
	}
};
// src/inputs/index.ts
function n({ config: e, device: t = new d(), ...n } = {}) {
	let r = new F({
		config: e,
		device: t,
		...n.camera
	}), i = new z(n.gyro), a = new x({
		configStore: e,
		...n.bridge
	}), c = new $({
		config: e,
		...n.pointer
	}), l = new W(), s = [
		r,
		i,
		a,
		c
	], f = u(e), p = (e) => o(f(), e), m = () => p("gyro") && i.permissionState === "prompt";
	return t.detect(), {
		camera: r,
		gyro: i,
		bridge: a,
		pointer: c,
		lag: l,
		device: t,
		sources: s,
		async requestPermissions() {
			let [e, t] = await Promise.all([p("gyro") ? i.requestPermission() : "not-needed", p("camera") ? r.requestPermission() : "not-needed"]);
			return {
				motion: e,
				camera: t
			};
		},
		needsMotionPermission: m,
		needsPermission: () => m() || p("camera") && r.needsPermission,
		dispose() {
			for (let e of s) e.dispose();
			l.dispose();
		}
	};
}
export { X as a, A as c, W as i, x as l, $ as n, z as o, t as r, F as s, n as t, e as u };
