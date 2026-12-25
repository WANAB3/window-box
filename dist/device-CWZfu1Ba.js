import { R as e, U as t } from "./core-ag5zH7PX.js";
// src/inputs/shared.ts
function n(e) {
	return e ? typeof e == "function" ? e : () => e.get() : () => t;
}
function r(e) {
	if (typeof e == "number" && Number.isFinite(e) && e % 90 == 0) return (e % 360 + 360) % 360;
}
function i() {
	let { screen: e, orientation: t } = globalThis;
	return r(e?.orientation?.angle) ?? r(t);
}
function a(e) {
	return Object.fromEntries(Object.entries(e).filter(([, e]) => e !== void 0));
}
// src/inputs/device.ts
var o = 15, s = 1e3, c = 90, l = () => globalThis.navigator, u = ({ screenWidthPt: e = 0, screenHeightPt: t = 0 }, n, r) => Math.min(e, t) === n && Math.max(e, t) === r;
function d() {
	let { userAgent: e, platform: t, maxTouchPoints: n, userAgentData: r } = l() ?? {}, { screen: i, devicePixelRatio: o } = globalThis, s = a({
		userAgent: e,
		platform: r?.platform || t,
		maxTouchPoints: n,
		devicePixelRatio: o,
		screenWidthPt: i?.width,
		screenHeightPt: i?.height,
		naturalOrientation: function() {
			let { type: e, angle: t } = globalThis.screen?.orientation ?? {};
			if (e && typeof t == "number") return e.startsWith("landscape") === (t % 180 == 0) ? "landscape" : "portrait";
		}()
	}), c = /iPhone/.test(e ?? "") && u(s, 375, 812) ? function() {
		if (typeof document > "u" || !document.documentElement) return;
		let e = document.createElement("div");
		e.style.cssText = "position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;width:max(env(safe-area-inset-left,0px),env(safe-area-inset-right,0px));height:env(safe-area-inset-top,0px)", document.documentElement.append(e);
		let { width: t, height: n } = e.getBoundingClientRect();
		return e.remove(), Math.max(t, n) || void 0;
	}() : void 0;
	return a({
		...s,
		safeAreaTopPx: c
	});
}
async function f() {
	try {
		return (await l()?.userAgentData?.getHighEntropyValues?.(["model"]))?.model || void 0;
	} catch {}
}
var p = class {
	known;
	signals;
	found;
	asked = null;
	listeners = /* @__PURE__ */ new Set();
	constructor(t = {}) {
		this.known = t, this.signals = {
			...d(),
			...t
		}, this.found = e(this.signals);
	}
	get profile() {
		return this.found;
	}
	detect() {
		return this.asked ??= this.ask();
	}
	async ask() {
		let e = await f();
		if (e && this.learn({ model: e }), this.found?.confidence === "ambiguous" && u(this.signals, 1024, 1366)) {
			let e = await (typeof requestAnimationFrame == "function" ? new Promise((e) => {
				let t = [], n = (t) => {
					clearTimeout(r), cancelAnimationFrame(a), e(t);
				}, r = setTimeout(n, s), i = (e) => {
					if (t.push(e), t.length <= o) a = requestAnimationFrame(i);
					else {
						let e = t.slice(1).map((e, n) => e - t[n]).sort((e, t) => e - t);
						n(1e3 / e[7]);
					}
				}, a = requestAnimationFrame(i);
			}) : Promise.resolve(void 0));
			e !== void 0 && e >= c && this.learn({ refreshHz: e });
		}
		return this.found;
	}
	learn(t) {
		this.signals = {
			...this.signals,
			...t,
			...this.known
		};
		let n = e(this.signals);
		if (JSON.stringify(n) !== JSON.stringify(this.found)) {
			this.found = n;
			for (let e of [...this.listeners]) e(n);
		}
	}
	subscribe(e) {
		return this.listeners.add(e), () => {
			this.listeners.delete(e);
		};
	}
	attachToEngine(e) {
		return this.found && e.setDetectedDevice?.(this.found), this.subscribe((t) => e.setDetectedDevice?.(t));
	}
};
function m(e) {
	return new p(e).profile;
}
function h(e) {
	return new p(e).detect();
}
export { n as a, r as c, d as i, h as n, a as o, m as r, i as s, p as t };
