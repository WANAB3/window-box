import { B as e, C as se, H, J, K as i, U as a, V, X, Z as ee, n as te, o as ne, q, r as l, z as re } from "./core-ag5zH7PX.js";
import { s as ie, t as ae } from "./device-CWZfu1Ba.js";
// src/components/config-attributes.ts
var u = {
	preset: V.map(({ path: e }) => e),
	mode: ["tracking.mode"],
	"camera-place": ["camera.place"],
	"camera-base": ["camera.base"],
	"camera-mount": ["camera.mountFrame"],
	"tilt-mode": ["screen.tiltMode"],
	"screen-tilt": ["screen.tiltDeg"],
	"screen-diagonal": ["screen.diagonalInches", "screen.sizeMode"],
	"screen-width-mm": ["screen.widthMm", "screen.sizeMode"],
	"screen-height-mm": ["screen.heightMm", "screen.sizeMode"],
	smoothing: ["tracking.smoothing"]
}, d = Object.keys(u), f = (e) => Object.hasOwn(u, e), p = (e) => e !== null && Object.hasOwn(i, e);
function oe(e, t) {
	return V.find((t) => t.path === e).type === "number" ? t.trim() ? Number(t) : NaN : t;
}
function m(e) {
	let t = e("preset"), n = p(t) ? i[t] : a, r = (e, t) => {
		n = X(q(e, t), n);
	};
	for (let t of d) {
		let n = e(t);
		t !== "preset" && n !== null && r(u[t][0], oe(u[t][0], n));
	}
	return e("screen-width-mm") !== null && e("screen-height-mm") !== null ? r("screen.sizeMode", "manual") : e("screen-diagonal") !== null && r("screen.sizeMode", "diagonal"), n;
}
// src/components/dom.ts
var h = typeof HTMLElement > "u" ? class {} : HTMLElement;
function t(e, t) {
	let n, r;
	return (i) => {
		let a = i.attachShadow({ mode: "open" });
		if (n || (n = document.createElement("template"), n.innerHTML = e), a.append(n.content.cloneNode(!0)), typeof CSSStyleSheet < "u" && "replaceSync" in CSSStyleSheet.prototype) r || (r = new CSSStyleSheet(), r.replaceSync(t)), a.adoptedStyleSheets = [r];
		else {
			let e = document.createElement("style");
			e.textContent = t, a.append(e);
		}
		return a;
	};
}
var g = class {
	states;
	constructor(e) {
		let t = "attachInternals" in e ? e.attachInternals().states : void 0;
		try {
			t?.add("idle"), t?.delete("idle"), this.states = t;
		} catch {}
	}
	toggle(e, t) {
		t ? this.states?.add(e) : this.states?.delete(e);
	}
};
function _(e, t) {
	for (let n of t) {
		if (!Object.hasOwn(e, n)) continue;
		let t = e[n];
		delete e[n], e[n] = t;
	}
}
function v(e) {
	for (let t = e; t;) {
		let e = t.closest("[lang]")?.getAttribute("lang");
		if (e) return /^ja\b/i.test(e) ? "ja" : "en";
		let n = t.getRootNode();
		t = "host" in n ? n.host : null;
	}
	return "ja";
}
// src/components/text.ts
var n = {
	allow: {
		ja: "カメラ・ジャイロを許可",
		en: "Allow camera and motion"
	},
	recenter: {
		ja: "正面をリセット",
		en: "Recentre"
	},
	reset: {
		ja: "既定に戻す",
		en: "Restore defaults"
	},
	angle: {
		ja: "現在の画面角度",
		en: "Screen angle now"
	},
	idle: {
		ja: "待機中",
		en: "Idle"
	},
	unbound: {
		ja: "未接続",
		en: "Not connected"
	},
	failed: {
		ja: "許可を求められませんでした",
		en: "Could not ask for permission"
	},
	camera: {
		ja: "カメラ",
		en: "Camera"
	},
	motion: {
		ja: "ジャイロ",
		en: "Motion"
	},
	granted: {
		ja: "許可されました",
		en: "allowed"
	},
	denied: {
		ja: "拒否されています",
		en: "denied"
	},
	unsupported: {
		ja: "この端末では使えません",
		en: "not available here"
	},
	"not-needed": {
		ja: "いまの設定では許可は不要です",
		en: "These settings need no permission"
	},
	input: {
		ja: "入力",
		en: "Input"
	},
	detected: {
		ja: "自動検出",
		en: "Detected"
	},
	broken: {
		ja: "使えません。もう一度お試しください",
		en: "not working, please try again"
	},
	presets: {
		ja: "端末",
		en: "Device"
	},
	"section.camera": {
		ja: "カメラの位置と向き",
		en: "Camera position and direction"
	},
	"section.screen": {
		ja: "画面の角度とサイズ",
		en: "Screen angle and size"
	},
	"section.tracking": {
		ja: "トラッキングとブレ補正",
		en: "Tracking and smoothing"
	},
	advanced: {
		ja: "詳細設定",
		en: "Advanced"
	},
	"preset.desktop-monitor": {
		ja: "デスクトップ",
		en: "Desktop"
	},
	"preset.laptop": {
		ja: "ノートPC",
		en: "Laptop"
	},
	"preset.phone-handheld": {
		ja: "スマホ手持ち",
		en: "Phone in hand"
	},
	"preset.tablet-stand": {
		ja: "タブレット台",
		en: "Tablet on a stand"
	},
	"preset.flat-table": {
		ja: "机に水平",
		en: "Flat on a table"
	}
}, b = {
	"top-left": {
		ja: "左上カメラ",
		en: "camera at the top left"
	},
	top: {
		ja: "上辺カメラ",
		en: "camera at the top edge"
	},
	"top-right": {
		ja: "右上カメラ",
		en: "camera at the top right"
	},
	left: {
		ja: "左辺カメラ",
		en: "camera at the left edge"
	},
	center: {
		ja: "中央カメラ",
		en: "camera in the middle"
	},
	right: {
		ja: "右辺カメラ",
		en: "camera at the right edge"
	},
	"bottom-left": {
		ja: "左下カメラ",
		en: "camera at the bottom left"
	},
	bottom: {
		ja: "下辺カメラ",
		en: "camera at the bottom edge"
	},
	"bottom-right": {
		ja: "右下カメラ",
		en: "camera at the bottom right"
	}
}, x = new Map(Object.entries(n));
for (let { path: e, labelJa: t, labelEn: n, descriptionJa: r, descriptionEn: i, options: a = [], special: X } of V) {
	x.set(e, {
		ja: t,
		en: n
	}), x.set(`${e}?`, {
		ja: r,
		en: i
	}), X && x.set(`${e}=${X.value}`, {
		ja: X.labelJa,
		en: X.labelEn
	});
	for (let t of a) x.set(`${e}=${t.value}`, {
		ja: t.labelJa,
		en: t.labelEn
	});
}
function S(e, t) {
	let n = x.get(e);
	if (!n) throw Error(`No text for ${e}.`);
	return n[t];
}
var C = (e, t) => S(e === "idle" ? "idle" : `tracking.mode=${e}`, t);
function ce({ name: e, camera: t, noteJa: n, noteEn: r }, i) {
	let a = i === "ja" ? n : r;
	return `${S("detected", i)}: ${e} — ${b[t.place][i]}${a ? ` (${a})` : ""}`;
}
var w = (e, t) => ["camera", "motion"].filter((t) => e[t] !== "not-needed").map((n) => `${S(n, t)}: ${S(e[n], t)}`).join(" / ") || S("not-needed", t), T = (e) => e instanceof Error && e.name === "NotAllowedError", E = ({ error: e, kind: t }, n) => `${t ? C(t, n) : S("input", n)}: ${S(T(e) ? "denied" : "broken", n)}`, 
// src/components/window-box.ts
D = 6.2, O = 4.1, k = [
	"preset",
	"mode",
	"cameraPlace",
	"cameraBase",
	"cameraMount",
	"tiltMode",
	"screenTilt",
	"screenDiagonal",
	"screenWidthMm",
	"screenHeightMm",
	"smoothing",
	"room",
	"persistKey",
	"disabled",
	"showPermissionButton"
], le = t("\n<div class=\"viewport\" part=\"viewport\">\n  <div class=\"stage\" part=\"stage\" data-room=\"box\">\n    <div class=\"room\" part=\"room\" aria-hidden=\"true\">\n      <div class=\"wall back\"></div>\n      <div class=\"wall ceiling\"></div>\n      <div class=\"wall floor\"></div>\n      <div class=\"wall left\"></div>\n      <div class=\"wall right\"></div>\n    </div>\n    <slot></slot>\n  </div>\n  <div class=\"permission-bar\" part=\"permission-bar\" hidden>\n    <button type=\"button\" part=\"permission-button\"></button>\n    <p role=\"status\"></p>\n  </div>\n</div>", "\n:host {\n  --_wb-bg: var(--wb-bg, Canvas);\n  --_wb-text: var(--wb-text, CanvasText);\n  --_wb-accent: var(--wb-accent, #3b82f6);\n  --_wb-radius: var(--wb-radius, 0.75rem);\n  --_wb-room-bg: var(--wb-room-bg, transparent);\n  --_wb-room-wall: var(--wb-room-wall, #d9d3c7);\n  --_wb-room-floor: var(--wb-room-floor, #a98a68);\n  --_wb-room-ceiling: var(--wb-room-ceiling, #efebe3);\n  --_wb-room-back: var(--wb-room-back, #c8c1b3);\n  --_wb-room-line: var(--wb-room-line, #4fd1ff);\n  --_wb-room-grid-bg: var(--wb-room-grid-bg, #0b1220);\n  /* In heights of the window. */\n  --_wb-room-depth: var(--wb-room-depth, 0.95);\n  display: block;\n  position: relative;\n  container-type: inline-size;\n  /* Safari may make a size container in a grid as wide as the whole grid. */\n  max-inline-size: 100%;\n  min-block-size: var(--wb-min-height, 15rem);\n}\n:host([hidden]), [hidden] { display: none !important; }\n.viewport { position: absolute; inset: 0; overflow: clip; container-type: size; background: var(--_wb-room-bg); }\n.stage { position: absolute; inset: 0; }\n.room {\n  --depth: calc(var(--_wb-room-depth) * 100cqh);\n  position: absolute; inset: 0; pointer-events: none;\n  perspective: calc(var(--wb-perspective, 2.5) * 100cqh);\n  perspective-origin: var(--wb-origin-x, 50%) var(--wb-origin-y, 50%);\n  /* Without it Firefox leaves out walls that are seen edge-on in what overflow: clip cuts. */\n  transform-style: preserve-3d;\n}\n.stage[data-room=\"none\"] .room { display: none; }\n.wall { position: absolute; inset: 0; background: var(--shade), var(--paint); }\n.back { --paint: var(--_wb-room-back); --shade: radial-gradient(rgb(0 0 0 / 0.12), rgb(0 0 0 / 0.38)); transform: translateZ(calc(-1 * var(--depth))); }\n.floor, .ceiling { block-size: var(--depth); }\n.left, .right { inline-size: var(--depth); }\n.floor { --paint: var(--_wb-room-floor); --shade: linear-gradient(to top, transparent, rgb(0 0 0 / 0.5)); inset-block-start: auto; transform-origin: bottom; transform: rotateX(90deg); }\n.ceiling { --paint: var(--_wb-room-ceiling); --shade: linear-gradient(to bottom, transparent, rgb(0 0 0 / 0.36)); inset-block-end: auto; transform-origin: top; transform: rotateX(-90deg); }\n.left { --paint: var(--_wb-room-wall); --shade: linear-gradient(to right, rgb(0 0 0 / 0.06), rgb(0 0 0 / 0.42)); left: 0; right: auto; transform-origin: left; transform: rotateY(90deg); }\n.right { --paint: var(--_wb-room-wall); --shade: linear-gradient(to left, rgb(0 0 0 / 0.02), rgb(0 0 0 / 0.36)); left: auto; right: 0; transform-origin: right; transform: rotateY(-90deg); }\n.stage[data-room=\"grid\"] .wall {\n  --line: max(1px, 0.3cqh);\n  background:\n    linear-gradient(to right, var(--_wb-room-line) var(--line), transparent 0) 0 0 / calc((100% - var(--line)) / var(--columns, 8)) 100%,\n    linear-gradient(to bottom, var(--_wb-room-line) var(--line), transparent 0) 0 0 / 100% calc((100% - var(--line)) / var(--rows, 5)),\n    var(--_wb-room-grid-bg);\n}\n.stage[data-room=\"grid\"] :is(.left, .right) { --columns: 5; }\n/* A layer has the size of the window, which computeLayerTransformCss() asks for. */\n::slotted([data-depth]), ::slotted(canvas) { position: absolute; inset: 0; box-sizing: border-box; }\n::slotted([data-depth]) { transform-origin: center; will-change: transform; }\n::slotted(canvas) { display: block; inline-size: 100%; block-size: 100%; }\n.permission-bar {\n  position: absolute; inset-inline: 0; inset-block-end: 0; box-sizing: border-box;\n  display: flex; flex-direction: column; align-items: stretch; gap: 0.5rem;\n  padding: 1rem max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left));\n}\n.permission-bar > * {\n  margin: 0; box-sizing: border-box; padding: 0.5rem 1.25rem; border-radius: var(--_wb-radius);\n  background: var(--_wb-bg); color: var(--_wb-text); font: inherit; font-size: max(1rem, 1em);\n}\n/* Without display: none, or a screen reader would not hear of the first message. */\n.permission-bar > p:empty { position: absolute; padding: 0; }\nbutton { min-block-size: 48px; border: 2px solid var(--_wb-accent); cursor: pointer; }\nbutton:focus-visible { outline: 3px solid var(--_wb-accent); outline-offset: 3px; }\n@media (pointer: coarse) { button { min-block-size: 52px; } }\n@container (min-width: 32rem) { .permission-bar { flex-direction: row; align-items: center; justify-content: center; } }\n"), ue = class extends te {
	known = !1;
	placed = !1;
	told = !1;
	onDevice = () => {};
	setDetectedDevice(e) {
		this.told = !0, super.setDetectedDevice(e), this.onDevice();
	}
	guessDevice(e) {
		this.told || (super.setDetectedDevice(e), this.onDevice());
	}
	setMeasuredScreenSize(e, t) {
		this.known = !0, super.setMeasuredScreenSize(e, t);
	}
	setViewportBounds(e) {
		this.placed = !0, super.setViewportBounds(e);
	}
	estimateBounds({ boxWidthMm: e, boxHeightMm: t, boxOffsetXMm: n, boxOffsetYMm: r }) {
		this.known || super.setMeasuredScreenSize(e, t), this.placed || this.setBoxOffset(n, r);
	}
}, de = class extends H {
	authored;
	constructor(e) {
		super(), this.authored = e;
	}
	reset() {
		return this.fromJSON(this.authored());
	}
}, A = new e(), j = /* @__PURE__ */ new Set(), M = null, N = class extends h {
	static observedAttributes = [
		...d,
		"room",
		"persist-key",
		"disabled",
		"show-permission-button",
		"lang"
	];
	static registerDefaultSources(e) {
		M = e;
		for (let e of j) e.removeSources(), e.addSources();
	}
	configStore;
	engine;
	elementEngine;
	states;
	viewport;
	stage;
	slotElement;
	permissionBar;
	permissionButton;
	permissionStatus;
	device = null;
	suite = null;
	resizeObserver = null;
	reducedMotion = null;
	animationFrame = 0;
	pause;
	width = 0;
	height = 0;
	keptUnder = null;
	refused = !1;
	permissionShown = !1;
	failure = null;
	answers = null;
	shown = {
		activeSource: "idle",
		seen: !1
	};
	shownVars = /* @__PURE__ */ new Map();
	layers = [];
	transforms = /* @__PURE__ */ new Map();
	constructor() {
		super(), this.configStore = new de(() => m(this.read)), this.configStore.subscribe((e) => {
			this.keptUnder && A.setItem(this.keptUnder, JSON.stringify(e));
		}), this.engine = this.elementEngine = new ue({
			store: this.configStore,
			onSourceError: (e, t) => this.sourceFailed(e, t)
		}), this.elementEngine.onDevice = () => {
			j.has(this) && this.estimateBounds();
		}, this.states = new g(this), this.states.toggle("idle", !0);
		let e = le(this), t = (t) => e.querySelector(t);
		this.viewport = t(".viewport"), this.stage = t(".stage"), this.slotElement = t("slot"), this.permissionBar = t(".permission-bar"), this.permissionButton = t("button"), this.permissionStatus = t("[role=\"status\"]"), this.slotElement.addEventListener("slotchange", () => this.collectLayers()), this.permissionButton.addEventListener("click", () => {
			this.requestPermissions().catch((e) => this.sourceFailed(e));
		});
	}
	read = (e) => this.getAttribute(e);
	write(e, t) {
		t === null ? this.removeAttribute(e) : this.getAttribute(e) === String(t) && f(e) ? this.applyAttribute(e) : this.setAttribute(e, String(t));
	}
	applyAttribute(e) {
		this.configStore.update(function(e, t) {
			let n = m(t), r = {};
			for (let t of u[e]) {
				let [e, i] = t.split(".");
				(r[e] ??= {})[i] = J(n, t);
			}
			return r;
		}(e, this.read));
	}
	get preset() {
		let e = this.getAttribute("preset");
		return p(e) ? e : null;
	}
	set preset(e) {
		this.write("preset", e);
	}
	get mode() {
		return this.configStore.get().tracking.mode;
	}
	set mode(e) {
		this.write("mode", e);
	}
	get cameraPlace() {
		return this.configStore.get().camera.place;
	}
	set cameraPlace(e) {
		this.write("camera-place", e);
	}
	get cameraBase() {
		return this.configStore.get().camera.base;
	}
	set cameraBase(e) {
		this.write("camera-base", e);
	}
	get cameraMount() {
		return this.configStore.get().camera.mountFrame;
	}
	set cameraMount(e) {
		this.write("camera-mount", e);
	}
	get tiltMode() {
		return this.configStore.get().screen.tiltMode;
	}
	set tiltMode(e) {
		this.write("tilt-mode", e);
	}
	get screenTilt() {
		return this.configStore.get().screen.tiltDeg;
	}
	set screenTilt(e) {
		this.write("screen-tilt", e);
	}
	get screenDiagonal() {
		return this.configStore.get().screen.diagonalInches;
	}
	set screenDiagonal(e) {
		this.write("screen-diagonal", e);
	}
	get screenWidthMm() {
		return this.configStore.get().screen.widthMm;
	}
	set screenWidthMm(e) {
		this.write("screen-width-mm", e);
	}
	get screenHeightMm() {
		return this.configStore.get().screen.heightMm;
	}
	set screenHeightMm(e) {
		this.write("screen-height-mm", e);
	}
	get smoothing() {
		return this.configStore.get().tracking.smoothing;
	}
	set smoothing(e) {
		this.write("smoothing", e);
	}
	get room() {
		let e = this.getAttribute("room");
		return e === "grid" || e === "none" ? e : "box";
	}
	set room(e) {
		this.write("room", e);
	}
	get persistKey() {
		return this.getAttribute("persist-key") || null;
	}
	set persistKey(e) {
		this.write("persist-key", e);
	}
	get disabled() {
		return this.hasAttribute("disabled");
	}
	set disabled(e) {
		this.toggleAttribute("disabled", !!e);
	}
	get showPermissionButton() {
		return this.hasAttribute("show-permission-button");
	}
	set showPermissionButton(e) {
		this.toggleAttribute("show-permission-button", !!e);
	}
	attributeChangedCallback(e, t, n) {
		if (t !== n) {
			if (f(e)) return this.applyAttribute(e);
			switch (e) {
				case "room":
					this.stage.dataset.room = this.room;
					break;
				case "persist-key":
					this.isConnected && this.restore();
					break;
				case "disabled":
					this.isConnected && this.toggle();
					break;
				case "show-permission-button":
				case "lang": this.showPermission();
			}
		}
	}
	restore() {
		let e = this.persistKey;
		e !== this.keptUnder && (this.keptUnder = null, e && this.configStore.fromJSON(new H({
			initial: this.configStore.get(),
			storage: A,
			storageKey: e
		}).get()), this.keptUnder = e);
	}
	connectedCallback() {
		this.isConnected && (_(this, k), this.restore(), this.toggle());
	}
	connectedMoveCallback() {}
	disconnectedCallback() {
		this.isConnected || this.toggle();
	}
	toggle() {
		let e = this.isConnected && !this.disabled;
		e !== j.has(this) && (e ? this.activate() : this.deactivate());
	}
	activate() {
		j.add(this), this.reducedMotion = matchMedia("(prefers-reduced-motion: reduce)"), this.resizeObserver = new ResizeObserver(([e]) => {
			e && this.measure(e.contentRect.width, e.contentRect.height);
		}), this.resizeObserver.observe(this.viewport), this.findDevice(), this.measure(this.viewport.clientWidth, this.viewport.clientHeight), this.collectLayers(), this.startSources(), this.addSources(), this.scheduleFrame();
	}
	deactivate() {
		j.delete(this), cancelAnimationFrame(this.animationFrame), clearTimeout(this.pause), this.resizeObserver?.disconnect(), this.resizeObserver = this.reducedMotion = null, this.engine.stop(), this.removeSources(), this.showSource({
			activeSource: "idle",
			seen: !1
		});
	}
	measure(e, t) {
		this.width = e, this.height = t, this.estimateBounds();
	}
	estimateBounds() {
		let { detectedDevice: e } = this.engine, t = e ? re(e, screen.width, screen.height) : matchMedia("(pointer: coarse)").matches ? D : O, { left: n, top: r, width: i, height: a } = this.viewport.getBoundingClientRect();
		this.elementEngine.estimateBounds({
			boxWidthMm: this.width / t,
			boxHeightMm: this.height / t,
			boxOffsetXMm: (n + i / 2 - innerWidth / 2) / t,
			boxOffsetYMm: (innerHeight / 2 - r - a / 2) / t
		});
	}
	findDevice() {
		if (this.device) return this.device;
		let e = this.device = new ae();
		return e.subscribe((e) => this.elementEngine.guessDevice(e)), this.elementEngine.guessDevice(e.profile), e.detect(), e;
	}
	startSources() {
		this.engine.start().catch((e) => this.sourceFailed(e));
	}
	addSources() {
		this.refused = !1, this.failure = this.answers = null, this.suite = M?.({
			element: this,
			engine: this.engine,
			device: this.findDevice(),
			onSourceError: (e, t) => this.sourceFailed(e, t)
		}) ?? null, this.attach(this.suite?.sources ?? []), this.showPermission();
	}
	attach(e) {
		for (let t of e) this.engine.attachSource(t).catch((e) => this.sourceFailed(e, t.kind));
	}
	removeSources() {
		let { suite: e } = this;
		this.suite = null;
		for (let { kind: t } of e?.sources ?? []) this.engine.detachSource(t);
		e?.dispose?.(), this.showPermission();
	}
	sourceFailed(e, t) {
		if (!j.has(this)) return;
		T(e) && (this.refused = !0), this.failure = {
			error: e,
			kind: t
		}, this.showPermission();
		let n = new CustomEvent("wb-source-error", {
			detail: {
				error: e,
				kind: t
			},
			bubbles: !0,
			cancelable: !0
		});
		this.dispatchEvent(n) && console.warn(`<window-box>: ${t ?? "an input"} did not start.`, e);
	}
	recenter() {
		this.engine.recenter();
	}
	async requestPermissions() {
		this.failure = null;
		let e = await (this.suite?.requestPermissions?.() ?? {
			motion: "unsupported",
			camera: "unsupported"
		});
		return this.answers = e, e.camera !== "not-needed" && (this.refused = e.camera === "denied"), this.showPermission(), j.has(this) && (e.camera === "denied" ? this.attach(this.suite?.sources.filter(({ kind: e }) => e !== "camera") ?? []) : this.startSources()), e;
	}
	permissionNeeded() {
		return this.refused && l(this.configStore.get(), "camera") || (this.suite?.needsPermission?.() ?? !1);
	}
	showPermission() {
		let e = this.permissionShown = this.permissionNeeded();
		this.states.toggle("permission-needed", e);
		let t = v(this);
		this.permissionButton.textContent = S("allow", t);
		let n = this.failure ? E(this.failure, t) : this.answers ? w(this.answers, t) : "";
		this.permissionStatus.textContent !== n && (this.permissionStatus.textContent = n), this.permissionBar.hidden = !(e && this.showPermissionButton);
	}
	scheduleFrame(e = 0) {
		e > 0 ? this.pause = setTimeout(() => this.scheduleFrame(), e) : this.animationFrame = requestAnimationFrame(this.drawFrame);
	}
	drawFrame = () => {
		let e = performance.now(), t;
		try {
			this.engine.detectedDevice && this.estimateBounds();
			let n = this.engine.frame({
				nowMs: e,
				viewportWidthPx: this.width,
				viewportHeightPx: this.height,
				reducedMotion: this.reducedMotion?.matches
			});
			this.showVars(n.cssVars), this.showLayers(n), this.showSource(n), this.permissionNeeded() !== this.permissionShown && this.showPermission(), this.dispatchEvent(new CustomEvent("wb-frame", { detail: n })), t = this.suite?.onFrameDrawn?.(e);
		} finally {
			j.has(this) && this.scheduleFrame(t);
		}
	};
	showVars(e) {
		for (let [t, n] of Object.entries(e)) this.shownVars.get(t) !== n && (this.shownVars.set(t, n), this.stage.style.setProperty(t, n));
	}
	collectLayers() {
		this.layers = this.slotElement.assignedElements().filter((e) => "dataset" in e);
		for (let e of this.transforms.keys()) this.layers.includes(e) || this.releaseLayer(e);
	}
	releaseLayer(e) {
		this.transforms.delete(e) && e.style.removeProperty("transform");
	}
	showLayers({ eye: e, screenWidthMm: t, screenHeightMm: n }) {
		for (let r of this.layers) {
			let i = Number.parseFloat(r.dataset.depth ?? "");
			if (Number.isNaN(i)) {
				this.releaseLayer(r);
				continue;
			}
			let a = ne(e, i, t, n);
			this.transforms.get(r) !== a && (this.transforms.set(r, a), r.style.transform = a);
		}
	}
	showSource({ activeSource: e, seen: t }) {
		(e !== this.shown.activeSource || t !== this.shown.seen) && (this.shown = {
			activeSource: e,
			seen: t
		}, (e === "camera" || e === "camera+gyro") && (this.refused = !1, this.failure = null), this.states.toggle("tracking", t), this.states.toggle("idle", !t), this.states.toggle("gyro", e === "gyro" || e === "camera+gyro"), this.dispatchEvent(new CustomEvent("wb-source-change", {
			detail: {
				activeSource: e,
				seen: t
			},
			bubbles: !0
		})));
	}
}, 
// src/components/settings-markup.ts
P = (e) => `data-text="${e}"`, F = (e) => V.find(({ path: t }) => t === e), I = (e) => e.replace(".", "-"), r = [
	0,
	15,
	30,
	45,
	60,
	75,
	90
], R = (e) => e ? ` data-when="${e}"` : "", z = (e, t) => t ? `<p class="hint" id="${I(e)}-hint" ${P(`${e}?`)}></p>` : "", B = (...e) => e.some(Boolean) ? ` aria-describedby="${e.filter(Boolean).join(" ")}"` : "", o = ({ min: e, max: t, step: n }) => `min="${e}" max="${t}" step="${n}"`, y = (e, t) => `<button type="button" ${t} ${P(e)}></button>`;
function U(e, t) {
	let n = `${I(e)}-${t}`;
	return `<label class="choice" for="${n}"><input type="radio" id="${n}" name="${e}" value="${t}"><span ${P(`${e}=${t}`)}></span></label>`;
}
function W(e, { described: t, when: n } = {}) {
	return `
<fieldset class="field"${R(n)}${B(t && `${I(e)}-hint`)}>
  <legend ${P(e)}></legend>
  <div class="choices">${F(e).options.map(({ value: t }) => U(e, t)).join("")}</div>
  ${z(e, t)}
</fieldset>`;
}
function G(e, { described: t, when: n } = {}) {
	let r = I(e), i = F(e);
	return `
<div class="field"${R(n)}>
  <label for="${r}" ${P(e)}></label>
  <span class="entry"><input type="number" inputmode="decimal" id="${r}" name="${e}" ${o(i)}${B(`${r}-unit`, t && `${r}-hint`)}><span id="${r}-unit">${i.unit}</span></span>
  ${z(e, t)}
</div>`;
}
function K(e) {
	let t = I(e), n = F(e);
	return `
<div class="field">
  <label for="${t}" ${P(e)}></label>
  <div class="choices">
    <label class="choice" for="${t}-special"><input type="checkbox" id="${t}-special" data-special="${e}"><span ${P(`${e}=${n.special.value}`)}></span></label>
    <span class="entry"><input type="number" inputmode="decimal" id="${t}" name="${e}" ${o(n)}${B(`${t}-unit`, `${t}-hint`)}><span id="${t}-unit">${n.unit}</span></span>
  </div>
  ${z(e, !0)}
</div>`;
}
function c(e) {
	let t = I(e), n = F(e);
	return `
<div class="field">
  <div class="row"><label for="${t}" ${P(e)}></label><output for="${t}" aria-live="off" data-unit="${n.unit}"></output></div>
  <input type="range" id="${t}" name="${e}" ${o(n)}>
</div>`;
}
var L = (e) => `<details><summary ${P("advanced")}></summary>${e}</details>`, Y = (e, t) => `<fieldset class="section"><legend ${P(e)}></legend>${t}</fieldset>`, 
// src/components/window-box-settings.ts
et = t(`
<div class="bar">
  <div part="status" role="status">
    <strong class="source"></strong>
    <span class="angle" aria-live="off" hidden><span ${P("angle")}></span>: <span class="degrees"></span></span>
    <span class="outcome"></span>
  </div>
  ${y("allow", "class=\"primary\" data-action=\"allow\"")}
  ${y("recenter", "data-action=\"recenter\"")}
</div>
<form part="form" novalidate>
  <fieldset class="section wide" part="presets">
    <legend ${P("presets")}></legend>
    <div class="choices">${Object.keys(i).map((e) => y(`preset.${e}`, `data-preset="${e}" aria-pressed="false"`)).join("")}</div>
  </fieldset>
  ${Y("section.camera", `
    ${function() {
	let [e, ...t] = F("camera.place").options.map(({ value: e }) => U("camera.place", e));
	return `
<fieldset class="field" part="monitor-map">
  <legend ${P("camera.place")}></legend>
  <div class="choices">${e}</div>
  <p class="device" part="detected-device" hidden></p>
  <div class="monitor">${t.join("")}</div>
</fieldset>`;
}()}
    ${W("camera.base", { described: !0 })}
    ${W("camera.mountFrame")}
    ${L(`
      ${G("camera.besideMm", { described: !0 })}
      ${K("camera.offsetXMm")}
      ${K("camera.offsetYMm")}
      ${G("camera.fovDeg", { described: !0 })}
      ${function(e) {
	return `<div class="field"><label class="choice" for="${I(e)}"><input type="checkbox" id="${I(e)}" name="${e}"${B(`${I(e)}-hint`)}><span ${P(e)}></span></label>${z(e, !0)}</div>`;
}("camera.mirror")}`)}`)}
  ${Y("section.screen", `
    ${W("screen.tiltMode")}
    ${c("screen.tiltDeg")}
    <div class="choices angles">${r.map((e) => `<button type="button" data-angle="${e}" aria-pressed="false">${e}°</button>`).join("")}</div>
    ${W("screen.sizeMode")}
    ${G("screen.diagonalInches", { when: "screen.sizeMode=diagonal" })}
    ${G("screen.widthMm", { when: "screen.sizeMode=manual" })}
    ${G("screen.heightMm", { when: "screen.sizeMode=manual" })}
    ${L(G("screen.maxRoomLeanDeg", { described: !0 }))}`)}
  ${Y("section.tracking", `
    ${function(e) {
	let t = F(e).options.map(({ value: t }) => `<option value="${t}" ${P(`${e}=${t}`)}></option>`);
	return `<div class="field"><label for="${I(e)}" ${P(e)}></label><select id="${I(e)}" name="${e}">${t.join("")}</select></div>`;
}("tracking.mode")}
    ${W("tracking.smoothing")}
    ${G("tracking.easeSec", {
	described: !0,
	when: "tracking.smoothing=custom"
})}
    ${G("tracking.briskMmPerSec", {
	described: !0,
	when: "tracking.smoothing=custom"
})}
    ${G("tracking.goingMmPerSec", {
	described: !0,
	when: "tracking.smoothing=custom"
})}
    ${c("tracking.gyroSensitivity")}
    ${L(`
      ${K("tracking.predictionMs")}
      ${G("tracking.ipdMm", { described: !0 })}
      ${G("tracking.gyroRecenterSec", { described: !0 })}
      ${W("tracking.idle", { described: !0 })}`)}
    ${y("reset", "data-action=\"reset\"")}`)}
</form>`, "\n:host {\n  --_wb-bg: var(--wb-bg, Canvas);\n  --_wb-text: var(--wb-text, CanvasText);\n  --_wb-accent: var(--wb-accent, #3b82f6);\n  --_wb-border: var(--wb-border, color-mix(in srgb, var(--_wb-text) 50%, transparent));\n  --_wb-quiet: color-mix(in srgb, var(--_wb-text) 72%, var(--_wb-bg));\n  --_wb-chosen: color-mix(in srgb, var(--_wb-accent) 18%, var(--_wb-bg));\n  --_wb-radius: var(--wb-radius, 0.75rem);\n  display: block;\n  container-type: inline-size;\n  /* Safari may make a size container in a grid as wide as the whole grid. */\n  max-inline-size: 100%;\n  background: var(--_wb-bg);\n  color: var(--_wb-text);\n  accent-color: var(--_wb-accent);\n}\n:host([hidden]), [hidden] { display: none !important; }\n*, ::before { box-sizing: border-box; }\n.bar { display: grid; gap: 0.5rem; padding: 1rem; border-block-end: 1px solid var(--_wb-border); }\n[part~=\"status\"] { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 1rem; min-block-size: 1.5em; }\n.angle, output { font-variant-numeric: tabular-nums; }\n.outcome { flex-basis: 100%; }\n.outcome:empty { display: none; }\nform { display: grid; gap: 2rem; padding: 1rem; }\nfieldset { min-inline-size: 0; margin: 0; padding: 0; border: 0; }\nlegend { padding: 0; }\n.section > legend { margin-block-end: 0.75rem; font-size: 1.125em; font-weight: 700; }\n.field { margin-block-end: 1.25rem; }\n.field > legend, .field > label:not(.choice), .row { margin-block-end: 0.5rem; font-weight: 600; }\n.field > label:not(.choice) { display: block; }\n.row { display: flex; justify-content: space-between; gap: 1rem; }\n.hint { margin-block: 0.5rem 0; color: var(--_wb-quiet); font-size: 0.875em; }\ninput, select, button { margin: 0; font: inherit; font-size: max(1rem, 1em); color: inherit; }\nbutton, select, summary, .choice, input:not([type=\"radio\"], [type=\"checkbox\"]) { min-block-size: 48px; }\nbutton, select, .choice, input[type=\"number\"] { border: 1px solid var(--_wb-border); border-radius: var(--_wb-radius); background: var(--_wb-bg); }\nbutton, .choice { padding: 0.5rem 0.875rem; cursor: pointer; touch-action: manipulation; }\nbutton.primary { border: 2px solid var(--_wb-accent); font-weight: 600; }\nbutton[aria-pressed=\"true\"], .choice:has(:checked) { border-color: var(--_wb-accent); background: var(--_wb-chosen); box-shadow: inset 0 0 0 1px var(--_wb-accent); }\n/* Safari gives its own menu no height. */\nselect {\n  appearance: none; inline-size: 100%; padding-inline: 0.75rem 2.5rem;\n  background-image: linear-gradient(45deg, transparent 50%, currentColor 0), linear-gradient(-45deg, transparent 50%, currentColor 0);\n  background-position: right 1.25rem center, right 0.875rem center; background-size: 0.375rem 0.375rem; background-repeat: no-repeat;\n}\ninput[type=\"range\"] { display: block; inline-size: 100%; }\ninput[type=\"radio\"], input[type=\"checkbox\"] { flex: none; inline-size: 1.25rem; block-size: 1.25rem; }\n.entry { display: flex; align-items: center; gap: 0.5rem; }\n.entry > input { inline-size: 8rem; padding-inline: 0.75rem; }\n.entry:has(:disabled) { opacity: 0.5; }\ndetails { margin-block-end: 1.25rem; }\n:is(button, input, select, summary):focus-visible { outline: 3px solid var(--_wb-accent); outline-offset: 2px; }\n.choice:has(:focus-visible) { outline: 3px solid var(--_wb-accent); outline-offset: 2px; }\n.choice > :focus-visible { outline: none; }\nfieldset:disabled { opacity: 0.5; }\nfieldset fieldset:disabled { opacity: 1; }\n.choices { display: flex; flex-wrap: wrap; gap: 0.5rem; }\n.choice { display: inline-flex; align-items: center; gap: 0.5rem; }\n.device { margin-block: 0.75rem 0; }\n.angles { display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.25rem; margin-block-end: 1.25rem; }\n.angles > button { padding-inline: 0; }\n/* The frame of a screen that runs through the middle of the outer cells: each spot sits where the lens would. */\n.monitor { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem 0.5rem; max-inline-size: 26rem; margin-block-start: 1rem; }\n.monitor::before { content: \"\"; position: absolute; inset: 24px calc(100% / 6); border: 3px solid var(--_wb-text); border-radius: 0.5rem; background: color-mix(in srgb, var(--_wb-text) 8%, transparent); }\n.monitor > .choice { position: relative; justify-self: center; padding-inline: 0.625rem; white-space: nowrap; }\nsummary { display: flex; align-items: center; gap: 0.5rem; cursor: pointer; font-weight: 600; }\nsummary::before { content: \"▸\"; }\ndetails[open] > summary::before { content: \"▾\"; }\nsummary::-webkit-details-marker { display: none; }\n@media (pointer: coarse) {\n  button, select, summary, .choice, input:not([type=\"radio\"], [type=\"checkbox\"]) { min-block-size: 52px; }\n  .monitor::before { inset-block: 26px; }\n}\n@container (min-width: 32rem) {\n  .bar { grid-template-columns: 1fr auto auto; align-items: center; }\n}\n@container (min-width: 48rem) {\n  form { grid-template-columns: 1fr 1fr; column-gap: 3rem; }\n  .wide { grid-column: 1 / -1; }\n}\n@container (min-width: 76rem) { form { grid-template-columns: repeat(3, 1fr); } }\n"), s = (e) => ({ screen: {
	tiltDeg: e,
	tiltMode: "fixed"
} }), Z = (e) => V.find((t) => t.path === e)?.special?.value, Q = class extends h {
	static observedAttributes = ["for", "lang"];
	root;
	controls;
	source;
	angle;
	degrees;
	outcome;
	device;
	ownTarget = null;
	ownEngine = null;
	ownStore = null;
	bound = {
		target: null,
		engine: null,
		store: null
	};
	release = [];
	awaited = null;
	lookaheadMs = null;
	shownSource = "idle";
	permissions = null;
	failure = null;
	shownDevice = null;
	constructor() {
		super(), this.root = et(this);
		let e = (e) => this.root.querySelector(e);
		this.controls = [...this.root.querySelectorAll("[name]")], this.source = e(".source"), this.angle = e(".angle"), this.degrees = e(".degrees"), this.outcome = e(".outcome"), this.device = e(".device");
		let t = e("form");
		t.addEventListener("submit", (e) => e.preventDefault()), t.addEventListener("input", (e) => {
			e.target.type === "range" && this.edit(e.target);
		}), t.addEventListener("change", (e) => this.edit(e.target)), this.root.addEventListener("click", (e) => {
			let t = e.target.closest("button");
			t && this.press(t.dataset);
		});
	}
	get htmlFor() {
		return this.getAttribute("for") ?? "";
	}
	set htmlFor(e) {
		this.setAttribute("for", e);
	}
	get target() {
		return this.ownTarget ?? this.lookUp();
	}
	set target(e) {
		this.ownTarget = e, this.bind();
	}
	get engine() {
		return this.ownEngine ?? this.target?.engine ?? null;
	}
	set engine(e) {
		this.ownEngine = e, this.bind();
	}
	get store() {
		return this.ownStore ?? this.engine?.config ?? null;
	}
	set store(e) {
		this.ownStore = e, this.bind();
	}
	lookUp() {
		let e = this.getRootNode(), t = this.htmlFor && "getElementById" in e ? e.getElementById(this.htmlFor) : null;
		return t && "configStore" in t ? t : null;
	}
	connectedCallback() {
		this.isConnected && (_(this, [
			"htmlFor",
			"target",
			"engine",
			"store"
		]), this.localize(), this.bind());
	}
	connectedMoveCallback() {
		this.bind();
	}
	disconnectedCallback() {
		this.bind();
	}
	attributeChangedCallback(e, t, n) {
		t !== n && (e === "for" ? this.bind() : this.localize());
	}
	bind() {
		let { target: e, engine: t, store: n } = this.isConnected ? this : {
			target: null,
			engine: null,
			store: null
		};
		if (this.awaitTarget(), this.isConnected && e === this.bound.target && t === this.bound.engine && n === this.bound.store) return this.showBound();
		for (let e of this.release.splice(0)) e();
		if (this.bound = {
			target: e,
			engine: t,
			store: n
		}, this.lookaheadMs = null, this.isConnected) {
			if (n && this.release.push(n.subscribe((e, t) => this.showConfig(e, t))), t && this.release.push(t.subscribe((e) => this.showFrame(e))), e) {
				let t = ({ detail: { activeSource: e } }) => {
					this.showSource(e), !this.failure || e !== "camera" && e !== "camera+gyro" || (this.failure = null, this.showOutcome());
				};
				e.addEventListener("wb-source-change", t);
				let n = (e) => {
					this.failure = e.detail, this.showOutcome();
				};
				e.addEventListener("wb-source-error", n), this.release.push(() => {
					e.removeEventListener("wb-source-change", t), e.removeEventListener("wb-source-error", n);
				});
			}
			this.permissions = this.failure = null, this.angle.hidden = !0, this.showBound(), this.showOutcome(), this.showSource("idle"), n && this.showConfig(n.get());
		}
	}
	awaitTarget() {
		this.awaited?.disconnect(), this.awaited = null, this.isConnected && !this.ownTarget && this.htmlFor && (this.awaited = new MutationObserver(() => {
			this.lookUp() !== this.bound.target && this.bind();
		}), this.awaited.observe(this.getRootNode(), {
			childList: !0,
			subtree: !0,
			attributes: !0,
			attributeFilter: ["id"]
		}));
	}
	edit(e) {
		let { store: t } = this.bound, n = e.dataset.special;
		t && n && t.update(q(n, e.checked ? Z(n) : this.inEffect(n, t.get())));
		let r = e.name;
		if (!t || !r) return;
		let i = e.type === "checkbox" ? e.checked : e.type !== "number" && e.type !== "range" ? e.value : e.value === "" ? NaN : Number(e.value);
		t.update(r === "screen.tiltDeg" ? s(i) : q(r, i)), this.showControl(e, t.get());
	}
	inEffect(e, t) {
		let { engine: n } = this.bound;
		if (e === "tracking.predictionMs") return Math.round(this.lookaheadMs ?? n?.renderLagMs ?? 43);
		let { widthMm: r, heightMm: i } = n?.screenSize() ?? ee(t.screen), a = n?.gyro.active ? n.gyro.screenOrientationAngle : ie() ?? 0, V = t.camera.base === "auto" && a % 180 != 0, X = se({
			camera: t.camera,
			screenWidthMm: V ? i : r,
			screenHeightMm: V ? r : i,
			screenTiltDeg: 0,
			detectedDevice: n?.detectedDevice
		});
		return Math.round(e === "camera.offsetXMm" ? X.x : X.y);
	}
	press({ action: e, preset: t, angle: n }) {
		let { target: r, engine: i, store: a } = this.bound;
		t !== void 0 && p(t) && a?.applyPreset(t), n !== void 0 && a?.update(s(Number(n))), e === "reset" && a?.reset(), e === "recenter" && (r ?? i)?.recenter(), e === "allow" && r && (this.failure = null, r.requestPermissions().then((e) => {
			this.permissions = e, this.showOutcome();
		}, (e) => {
			this.permissions = "failed", this.showOutcome(), console.warn("<window-box-settings>: asking for permission failed.", e);
		}));
	}
	localize() {
		let e = v(this);
		for (let t of this.root.querySelectorAll("[data-text]")) t.textContent = S(t.dataset.text, e);
		this.showSourceText(), this.showOutcome(), this.showDevice();
	}
	showBound() {
		let { target: e, engine: t, store: n } = this.bound;
		for (let e of this.root.querySelectorAll(".section")) e.disabled = !n;
		for (let n of this.root.querySelectorAll(".bar button")) n.hidden = !(n.dataset.action === "allow" ? e : t);
	}
	showConfig(e, t) {
		for (let n of this.controls) {
			let r = n.name;
			t && J(e, r) === J(t, r) || this.showControl(n, e);
		}
		for (let t of this.root.querySelectorAll("[data-when]")) {
			let [n, r] = t.dataset.when.split("=");
			t.hidden = J(e, n) !== r;
		}
		this.showDevice();
		let n = function(e) {
			return Object.keys(i).find((t) => V.every(({ path: n }) => J(e, n) === J(i[t], n))) ?? null;
		}(e), r = e.screen.tiltMode === "fixed" ? String(e.screen.tiltDeg) : null;
		for (let e of this.root.querySelectorAll("[aria-pressed]")) e.setAttribute("aria-pressed", String(e.dataset.preset ? e.dataset.preset === n : e.dataset.angle === r));
	}
	showControl(e, t) {
		let n = e.name, r = J(t, n), i = Z(n);
		if (i !== void 0) {
			let t = r === i;
			this.root.querySelector(`[data-special="${n}"]`).checked = t, e.disabled = t, e.value = t ? "" : String(r);
			return;
		}
		if (e.type === "radio" ? e.checked = e.value === r : e.type === "checkbox" ? e.checked = r === !0 : e.value !== String(r) && (e.value = String(r)), e.type !== "range") return;
		let a = this.root.querySelector(`output[for="${e.id}"]`);
		a.textContent = a.dataset.unit === "×" ? `×${r}` : `${r}${a.dataset.unit}`, e.setAttribute("aria-valuetext", a.textContent);
	}
	showFrame({ activeSource: e, tiltDeg: t, lookaheadMs: n }) {
		this.lookaheadMs = n, this.showSource(e), this.bound.engine?.detectedDevice !== this.shownDevice && this.showDevice();
		let r = `${Math.round(t) || 0}°`;
		this.degrees.textContent !== r && (this.degrees.textContent = r), this.angle.hidden = !1;
	}
	showDevice() {
		let e = this.shownDevice = this.bound.engine?.detectedDevice ?? null;
		this.device.hidden = !e, this.device.textContent = e ? ce(e, v(this)) : "";
	}
	showSource(e) {
		this.shownSource = e, this.showSourceText();
	}
	showSourceText() {
		let e = v(this), t = this.bound.engine ? C(this.shownSource, e) : this.bound.store ? "" : S("unbound", e);
		this.source.textContent !== t && (this.source.textContent = t);
	}
	showOutcome() {
		let { permissions: e, failure: t } = this, n = v(this);
		this.outcome.textContent = t ? E(t, n) : e === null ? "" : e === "failed" ? S("failed", n) : w(e, n);
	}
};
// src/components/index.ts
function $() {
	typeof customElements < "u" && (customElements.get("window-box") || customElements.define("window-box", N), customElements.get("window-box-settings") || customElements.define("window-box-settings", Q));
}
$();
export { Q as n, N as r, $ as t };
