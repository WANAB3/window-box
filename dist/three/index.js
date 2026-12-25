import { AmbientLight as e, BufferGeometry as t, Color as n, DirectionalLight as r, Float32BufferAttribute as i, Group as a, LineBasicMaterial as o, LineSegments as s, Mesh as p, MeshStandardMaterial as l, Plane as u, PlaneGeometry as d, Vector3 as f } from "three";
import { c } from "../core-ag5zH7PX.js";
// src/three/adapter.ts
function m(e, t, n) {
	e.projectionMatrix.fromArray(t.projectionMatrix), e.projectionMatrixInverse.copy(e.projectionMatrix).invert(), e.matrixAutoUpdate = !1, e.matrixWorldInverse.fromArray(t.viewMatrix), e.matrix.copy(e.matrixWorldInverse).invert(), e.matrix.decompose(e.position, e.quaternion, e.scale), e.matrixWorld.copy(e.matrix), n && (n.matrixAutoUpdate = !1, n.matrix.fromArray(t.glassMatrix).scale(n.scale), n.updateMatrixWorld(!0));
}
var h = 8, g = Math.PI / 2;
function _(m = {}) {
	let { wallColor: _ = 0xd9d3c7, floorColor: v = 0xa98a68, gridColor: y = 7037526 } = m, b = new a(), x = new a(), S = new a(), C = new u();
	b.add(x, S), S.matrixAutoUpdate = !1;
	let w = (e) => new l({
		color: e,
		roughness: .95,
		clippingPlanes: [C],
		polygonOffset: !0,
		polygonOffsetFactor: 1,
		polygonOffsetUnits: 1
	}), T = w(_), E = w(v), D = new o({
		color: y,
		transparent: !0,
		opacity: .35,
		clippingPlanes: [C]
	}), O = new d(), k = function(e) {
		let n = [];
		for (let t = 0; t <= e; t++) {
			let r = t / e - .5;
			n.push(r, -.5, 0, r, .5, 0, -.5, r, 0, .5, r, 0);
		}
		return new t().setAttribute("position", new i(n, 3));
	}(h), A = (e, t = T, n = 0, r = 0) => {
		let i = new p(O, t);
		return i.name = e, i.rotation.set(n, r, 0), i.add(new s(k, D)), x.add(i), i;
	}, j = A("floor", E, -g), M = A("ceiling", T, g), N = A("front", T, 0, Math.PI), P = A("back"), F = A("left", T, 0, g), I = A("right", T, 0, -g), L = new r(new n(0xfff4e0), 2);
	L.position.set(-.4, 1, .9), L.target.position.set(0, 0, 0), x.add(new e(0xffffff, 1.1), L, L.target);
	let R = new f(), z = new f();
	return {
		group: b,
		roomGroup: x,
		glassGroup: S,
		clippingPlane: C,
		update(e, t = e.screenWidthMm / e.screenHeightMm) {
			let { glassMatrix: n, viewMatrix: r, projectionMatrix: i } = e, a = m.windowHeight ?? e.screenHeightMm, { roomWidth: o, roomHeight: s, roomFront: p, roomDepth: l } = c(a * Math.max(t, e.screenWidthMm / e.screenHeightMm), a), u = m.width ?? o, d = m.depth ?? l, f = p + d, h = (p - d) / 2;
			j.scale.set(u, f, 1), j.position.set(0, 0, h), M.scale.set(u, f, 1), M.position.set(0, s, h), M.visible = n[10] > .03, N.scale.set(u, s, 1), N.position.set(0, s / 2, p), P.scale.set(u, s, 1), P.position.set(0, s / 2, -d), F.scale.set(f, s, 1), F.position.set(-u / 2, s / 2, h), I.scale.set(f, s, 1), I.position.set(u / 2, s / 2, h);
			let g = 2 * -(r[2] * n[12] + r[6] * n[13] + r[10] * n[14] + r[14]) / i[5] / a;
			x.scale.setScalar(g), S.scale.setScalar(g), S.matrix.fromArray(n).scale(S.scale), b.updateMatrixWorld(!0), C.setFromNormalAndCoplanarPoint(R.setFromMatrixColumn(S.matrixWorld, 2).normalize().negate(), z.setFromMatrixPosition(S.matrixWorld));
		},
		dispose() {
			for (let e of [
				O,
				k,
				T,
				E,
				D
			]) e.dispose();
			L.dispose();
		}
	};
}
// src/three/gaze.ts
var v = .5, y = .4, b = .65, x = .4, S = 180 / Math.PI, C = (e, t) => Math.max(-t, Math.min(t, e)), w = class {
	options;
	eyeYaw = 0;
	eyePitch = 0;
	headYaw = 0;
	headPitch = 0;
	constructor({ headYawShare: e = .62, maxHeadYawDeg: t = 28, headPitchShare: n = .5, maxHeadPitchDeg: r = 16, maxHeadPitchUpDeg: i = 38, eyeRatePerSec: a = 16, headRatePerSec: o = 4.5, eyeYawRangeDeg: s = 65, eyePitchRangeDeg: p = 55, eyeLineOffset: l = .05 } = {}) {
		this.options = {
			headYawShare: e,
			maxHeadYawDeg: t,
			headPitchShare: n,
			maxHeadPitchDeg: r,
			maxHeadPitchUpDeg: i,
			eyeRatePerSec: a,
			headRatePerSec: o,
			eyeYawRangeDeg: s,
			eyePitchRangeDeg: p,
			eyeLineOffset: l
		};
	}
	update(e, t, n) {
		let { options: r } = this, i = t.x - e.x, a = Math.max(0, t.z - e.z), o = t.y - e.y - r.eyeLineOffset, s = Math.atan2(i, Math.max(a, Math.abs(o) * x, .001)) * S, p = Math.atan2(o, Math.hypot(a, i)) * S, l = p > 0 ? Math.min(r.maxHeadPitchUpDeg, p * Math.max(r.headPitchShare, b)) : Math.max(-r.maxHeadPitchDeg, p * r.headPitchShare), u = Math.max(0, n), d = 1 - Math.exp(-r.eyeRatePerSec * u), f = 1 - Math.exp(-r.headRatePerSec * u);
		return this.eyeYaw += (s - this.eyeYaw) * d, this.eyePitch += (p - this.eyePitch) * d, this.headYaw += (C(s * r.headYawShare, r.maxHeadYawDeg) - this.headYaw) * f, this.headPitch += (l - this.headPitch) * f, {
			targetYawDeg: s,
			targetPitchDeg: p,
			headYawDeg: this.headYaw,
			headPitchDeg: this.headPitch,
			headYawRad: this.headYaw / S,
			headPitchRad: this.headPitch / S,
			pupilX: C((this.eyeYaw - this.headYaw) / r.eyeYawRangeDeg, v),
			pupilY: C((this.eyePitch - this.headPitch) / r.eyePitchRangeDeg, y)
		};
	}
	reset() {
		this.eyeYaw = this.eyePitch = this.headYaw = this.headPitch = 0;
	}
};
export { w as CompanionGazeController, m as applyFrameToThreeCamera, _ as createThreeWindowRoom };
