// src/core/config.ts
var m = 25.4, u = a({
	camera: {
		place: "auto",
		base: "auto",
		mountFrame: "screen",
		besideMm: 0,
		offsetXMm: null,
		offsetYMm: null,
		fovDeg: 67,
		mirror: !1
	},
	screen: {
		sizeMode: "auto",
		widthMm: 344,
		heightMm: 194,
		diagonalInches: 15.6,
		tiltMode: "auto",
		tiltDeg: 0,
		maxRoomLeanDeg: 90
	},
	tracking: {
		mode: "auto",
		smoothing: "balanced",
		easeSec: .3,
		briskMmPerSec: 60,
		goingMmPerSec: 110,
		predictionMs: "auto",
		ipdMm: 63,
		gyroSensitivity: 1,
		gyroRecenterSec: 8,
		idle: "auto"
	}
}), e = (e, t, n) => ({
	value: e,
	labelJa: t,
	labelEn: n
}), y = a([
	{
		path: "camera.place",
		type: "enum",
		labelJa: "カメラの位置",
		labelEn: "Camera position",
		descriptionJa: "画面から見てカメラがどこにあるか。自動ではスマートフォンやタブレットの機種から決めます。",
		descriptionEn: "Where the camera is around the screen. Automatic knows it from the model of the phone or tablet.",
		options: [
			e("auto", "自動（機種から特定）", "Automatic (from the device)"),
			e("top-left", "左上", "Top left"),
			e("top", "上", "Top"),
			e("top-right", "右上", "Top right"),
			e("left", "左", "Left"),
			e("center", "中央", "Centre"),
			e("right", "右", "Right"),
			e("bottom-left", "左下", "Bottom left"),
			e("bottom", "下", "Bottom"),
			e("bottom-right", "右下", "Bottom right")
		]
	},
	{
		path: "camera.base",
		type: "enum",
		labelJa: "カメラの底の向き",
		labelEn: "Camera base points",
		descriptionJa: "見る人から見て、カメラの底がどちらを向いているか。自動では端末の持ち方に合わせます。",
		descriptionEn: "Where the bottom of the camera points as you see it. Automatic follows how the device is held.",
		options: [
			e("auto", "自動", "Automatic"),
			e("down", "下", "Down"),
			e("left", "左", "Left"),
			e("up", "上", "Up"),
			e("right", "右", "Right")
		]
	},
	{
		path: "camera.mountFrame",
		type: "enum",
		labelJa: "カメラの固定先",
		labelEn: "Camera is fixed to",
		descriptionJa: "画面を傾けたとき、カメラも一緒に傾くか、机に水平なままか。",
		descriptionEn: "Whether the camera tilts with the screen or stays level on the desk.",
		options: [e("screen", "画面と一体", "The screen"), e("level", "机に水平", "The desk (level)")]
	},
	{
		path: "camera.besideMm",
		type: "number",
		min: -50,
		max: 500,
		step: 1,
		unit: "mm",
		labelJa: "画面の端からカメラまで",
		labelEn: "Distance from the screen edge",
		descriptionJa: "画面の端からレンズまでの距離。画面の内側にあるときはマイナス。",
		descriptionEn: "From the edge of the screen to the lens. Negative when the lens is inside the screen."
	},
	{
		path: "camera.offsetXMm",
		type: "number",
		min: -2e3,
		max: 2e3,
		step: 1,
		unit: "mm",
		special: {
			value: null,
			labelJa: "位置から計算",
			labelEn: "From the position"
		},
		labelJa: "カメラの横位置",
		labelEn: "Camera offset, sideways",
		descriptionJa: "画面の中心から右へ何 mm か。",
		descriptionEn: "Millimetres to the right of the middle of the screen."
	},
	{
		path: "camera.offsetYMm",
		type: "number",
		min: -2e3,
		max: 2e3,
		step: 1,
		unit: "mm",
		special: {
			value: null,
			labelJa: "位置から計算",
			labelEn: "From the position"
		},
		labelJa: "カメラの縦位置",
		labelEn: "Camera offset, upwards",
		descriptionJa: "画面の中心から上へ何 mm か。",
		descriptionEn: "Millimetres above the middle of the screen."
	},
	{
		path: "camera.fovDeg",
		type: "number",
		min: 20,
		max: 150,
		step: .5,
		unit: "°",
		labelJa: "カメラの画角",
		labelEn: "Camera field of view",
		descriptionJa: "映像の長い辺の画角。顔までの距離の計算に使います。",
		descriptionEn: "What the longer side of the picture sees. The distance of the face depends on it."
	},
	{
		path: "camera.mirror",
		type: "boolean",
		labelJa: "左右反転したカメラ",
		labelEn: "Mirrored camera",
		descriptionJa: "カメラの映像が鏡のように左右反転しているときにオン。",
		descriptionEn: "Turn on when the camera delivers a mirrored picture."
	},
	{
		path: "screen.sizeMode",
		type: "enum",
		labelJa: "画面サイズの決め方",
		labelEn: "Screen size from",
		descriptionJa: "画面の実際の大きさをどう決めるか。",
		descriptionEn: "How the physical size of the screen is known.",
		options: [
			e("auto", "自動", "Automatic"),
			e("diagonal", "インチで指定", "Diagonal"),
			e("manual", "幅と高さで指定", "Width and height")
		]
	},
	{
		path: "screen.widthMm",
		type: "number",
		min: 30,
		max: 5e3,
		step: 1,
		unit: "mm",
		labelJa: "画面の幅",
		labelEn: "Screen width",
		descriptionJa: "表示部分の実際の幅。",
		descriptionEn: "The physical width of the drawn area."
	},
	{
		path: "screen.heightMm",
		type: "number",
		min: 30,
		max: 5e3,
		step: 1,
		unit: "mm",
		labelJa: "画面の高さ",
		labelEn: "Screen height",
		descriptionJa: "表示部分の実際の高さ。",
		descriptionEn: "The physical height of the drawn area."
	},
	{
		path: "screen.diagonalInches",
		type: "number",
		min: 2,
		max: 200,
		step: .1,
		unit: "inch",
		labelJa: "画面サイズ（対角）",
		labelEn: "Screen diagonal",
		descriptionJa: "表示部分の対角の長さ。",
		descriptionEn: "The diagonal of the drawn area."
	},
	{
		path: "screen.tiltMode",
		type: "enum",
		labelJa: "画面の角度モード",
		labelEn: "Screen angle from",
		descriptionJa: "自動ではジャイロで測り、測れないときは下の角度を使います。",
		descriptionEn: "Automatic measures it with the gyroscope and uses the angle below when it cannot.",
		options: [e("auto", "自動（ジャイロ）", "Automatic (gyroscope)"), e("fixed", "固定", "Fixed")]
	},
	{
		path: "screen.tiltDeg",
		type: "number",
		min: 0,
		max: 90,
		step: 1,
		unit: "°",
		labelJa: "画面の角度",
		labelEn: "Screen angle",
		descriptionJa: "0° は垂直、90° は机に水平に寝かせた状態。",
		descriptionEn: "0° is upright, 90° lies flat on a table."
	},
	{
		path: "screen.maxRoomLeanDeg",
		type: "number",
		min: 0,
		max: 90,
		step: 1,
		unit: "°",
		labelJa: "部屋を水平に保つ角度",
		labelEn: "Keep the room level up to",
		descriptionJa: "90° ならテーブルに寝かせても部屋は水平のままで、上から箱を覗き込む見え方になります。画面の傾きがこの角度を超えると、部屋も画面と一緒に傾きます。",
		descriptionEn: "At 90° the room stays level even on a table, where you look into the box from above. When the screen leans further than this, the room leans with it."
	},
	{
		path: "tracking.mode",
		type: "enum",
		labelJa: "トラッキング方式",
		labelEn: "Tracking",
		descriptionJa: "目の位置を何で知るか。",
		descriptionEn: "What tells where your eyes are.",
		options: [
			e("auto", "自動", "Automatic"),
			e("camera+gyro", "カメラ＋ジャイロ", "Camera and gyroscope"),
			e("camera", "カメラ", "Camera"),
			e("gyro", "ジャイロ", "Gyroscope"),
			e("external", "外部入力", "External"),
			e("pointer", "マウス・ペン", "Mouse or pen"),
			e("off", "オフ", "Off")
		]
	},
	{
		path: "tracking.smoothing",
		type: "enum",
		labelJa: "ブレ補正",
		labelEn: "Smoothing",
		descriptionJa: "くっきりは素早く追従し、なめらかは揺れを強く抑えます。",
		descriptionEn: "Crisp follows quickly, smooth holds the picture still.",
		options: [
			e("crisp", "くっきり", "Crisp"),
			e("balanced", "標準", "Balanced"),
			e("smooth", "なめらか", "Smooth"),
			e("custom", "カスタム", "Custom")
		]
	},
	{
		path: "tracking.easeSec",
		type: "number",
		min: .01,
		max: 2,
		step: .01,
		unit: "s",
		labelJa: "追従にかける時間",
		labelEn: "Easing time",
		descriptionJa: "静止しているときに追従する時間。カスタムのときだけ使います。",
		descriptionEn: "How long the picture takes to follow a head at rest. Custom smoothing only."
	},
	{
		path: "tracking.briskMmPerSec",
		type: "number",
		min: 1,
		max: 1e3,
		step: 1,
		unit: "mm/s",
		labelJa: "追従を速める速さ",
		labelEn: "Brisk speed",
		descriptionJa: "頭がこの速さで動くと追従時間が半分になります。カスタムのときだけ使います。",
		descriptionEn: "The head speed that halves the easing time. Custom smoothing only."
	},
	{
		path: "tracking.goingMmPerSec",
		type: "number",
		min: 1,
		max: 1e3,
		step: 1,
		unit: "mm/s",
		labelJa: "先読みを始める速さ",
		labelEn: "Foresight speed",
		descriptionJa: "これより速い動きは行き先を予測して描きます。カスタムのときだけ使います。",
		descriptionEn: "A faster head is drawn where it is going. Custom smoothing only."
	},
	{
		path: "tracking.predictionMs",
		type: "number",
		min: 0,
		max: 200,
		step: 1,
		unit: "ms",
		special: {
			value: "auto",
			labelJa: "自動",
			labelEn: "Automatic"
		},
		labelJa: "先読み時間",
		labelEn: "Prediction",
		descriptionJa: "表示とカメラの遅れをどれだけ先読みで補うか。",
		descriptionEn: "How much of the lag of the screen and the camera is foreseen."
	},
	{
		path: "tracking.ipdMm",
		type: "number",
		min: 40,
		max: 80,
		step: .5,
		unit: "mm",
		labelJa: "左右の目の間隔",
		labelEn: "Distance between the eyes",
		descriptionJa: "顔までの距離を測る物差しになります。平均は 63 mm。",
		descriptionEn: "The ruler for the distance of the face. 63 mm on average."
	},
	{
		path: "tracking.gyroSensitivity",
		type: "number",
		min: 0,
		max: 3,
		step: .1,
		unit: "×",
		labelJa: "ジャイロの感度",
		labelEn: "Gyroscope sensitivity",
		descriptionJa: "端末を傾けたときに景色がどれだけ動くか。",
		descriptionEn: "How far the view moves when the device turns."
	},
	{
		path: "tracking.gyroRecenterSec",
		type: "number",
		min: 0,
		max: 120,
		step: .5,
		unit: "s",
		labelJa: "正面に戻る時間",
		labelEn: "Recentering time",
		descriptionJa: "今の持ち方が正面になるまでの時間。0 で戻りません。",
		descriptionEn: "How long until the way the device is held becomes the middle. 0 is never."
	},
	{
		path: "tracking.idle",
		type: "enum",
		labelJa: "誰もいないとき",
		labelEn: "Without a viewer",
		descriptionJa: "見ている人がいないときの視点の動き。",
		descriptionEn: "What the view does when nobody is seen.",
		options: [
			e("auto", "自動", "Automatic"),
			e("wander", "ゆっくり動く", "Wander"),
			e("still", "止まる", "Stand still")
		]
	}
].map((e) => ({
	...e,
	group: e.path.split(".")[0],
	defaultValue: l(u, e.path)
}))), i = a({
	"desktop-monitor": f({
		camera: {
			place: "top",
			base: "down",
			besideMm: 40
		},
		screen: {
			widthMm: 531,
			heightMm: 299,
			diagonalInches: 24,
			tiltMode: "fixed"
		},
		tracking: { mode: "camera" }
	}),
	laptop: f({
		camera: {
			place: "top",
			base: "down",
			besideMm: 6
		},
		screen: {
			widthMm: 302,
			heightMm: 189,
			diagonalInches: 14,
			tiltMode: "fixed",
			tiltDeg: 20
		},
		tracking: { mode: "camera" }
	}),
	"phone-handheld": f({
		camera: {
			place: "auto",
			base: "auto",
			mountFrame: "screen",
			fovDeg: 70
		},
		screen: {
			widthMm: 65,
			heightMm: 141,
			diagonalInches: 6.1,
			tiltMode: "auto",
			tiltDeg: 30
		},
		tracking: { mode: "camera+gyro" }
	}),
	"tablet-stand": f({
		camera: {
			place: "auto",
			base: "auto",
			fovDeg: 70
		},
		screen: {
			widthMm: 163,
			heightMm: 227,
			diagonalInches: 11,
			tiltMode: "auto",
			tiltDeg: 45
		},
		tracking: { mode: "camera+gyro" }
	}),
	"flat-table": f({
		camera: {
			place: "auto",
			base: "auto",
			fovDeg: 70
		},
		screen: {
			widthMm: 163,
			heightMm: 227,
			diagonalInches: 11,
			tiltMode: "fixed",
			tiltDeg: 90
		},
		tracking: { mode: "camera+gyro" }
	})
});
function a(e) {
	return typeof e == "object" && e && Object.values(e).forEach(a), Object.freeze(e);
}
function o(e, t, n) {
	let r = e * m / Math.hypot(t, n);
	return {
		widthMm: t * r,
		heightMm: n * r
	};
}
function s({ sizeMode: e, widthMm: t, heightMm: n, diagonalInches: r }, { aspect: i, measured: a } = {}) {
	if (e === "manual") return {
		widthMm: t,
		heightMm: n
	};
	if (e === "auto" && a) return i ? {
		widthMm: a.heightMm * i.width / i.height,
		heightMm: a.heightMm
	} : { ...a };
	let { width: s, height: c } = i ?? {
		width: t,
		height: n
	};
	return o(e === "diagonal" ? r : Math.hypot(t, n) / m, s, c);
}
function c(e) {
	return typeof e == "object" && !!e;
}
function l(e, t) {
	let [n, r] = t.split("."), i = c(e) && Object.hasOwn(e, n) ? e[n] : void 0;
	return c(i) && Object.hasOwn(i, r) ? i[r] : void 0;
}
function t(e, t) {
	let [n, r] = e.split(".");
	return { [n]: { [r]: t } };
}
function d(e, t) {
	if (e.special && t === e.special.value) return e.special.value;
	switch (e.type) {
		case "enum": return e.options.find(({ value: e }) => e === t)?.value;
		case "boolean": return typeof t == "boolean" ? t : void 0;
		case "number": return typeof t == "number" && !Number.isNaN(t) ? Math.max(e.min, Math.min(e.max, t)) : void 0;
	}
}
function f(e, t = u) {
	let n = {
		camera: {},
		screen: {},
		tracking: {}
	};
	for (let r of y) {
		let [i, a] = r.path.split("."), o = d(r, l(e, r.path));
		n[i][a] = o === void 0 ? l(t, r.path) : o;
	}
	return a(n);
}
var p = class {
	items = /* @__PURE__ */ new Map();
	getItem(e) {
		return this.items.get(e) ?? null;
	}
	setItem(e, t) {
		this.items.set(e, t);
	}
	removeItem(e) {
		this.items.delete(e);
	}
}, n = class {
	memory = new p();
	attempt(e) {
		try {
			let { localStorage: t } = globalThis;
			if (t) return e(t);
		} catch {}
		return e(this.memory);
	}
	getItem(e) {
		return this.memory.getItem(e) ?? this.attempt((t) => t.getItem(e));
	}
	setItem(e, t) {
		this.memory.removeItem(e), this.attempt((n) => n.setItem(e, t));
	}
	removeItem(e) {
		this.memory.removeItem(e), this.attempt((t) => t.removeItem(e));
	}
}, h = class {
	config;
	initial;
	listeners = /* @__PURE__ */ new Set();
	storage;
	storageKey;
	constructor({ initial: e, storage: t, storageKey: n = "window-box.config" } = {}) {
		this.initial = f(e), this.storage = t, this.storageKey = n, this.config = this.restored();
	}
	restored() {
		let e = this.storage?.getItem(this.storageKey);
		if (!e) return this.initial;
		try {
			return f(JSON.parse(e), this.initial);
		} catch (e) {
			if (e instanceof SyntaxError) return this.initial;
			throw e;
		}
	}
	get() {
		return this.config;
	}
	update(e) {
		return this.replace(f(e, this.config));
	}
	applyPreset(e) {
		return this.replace(i[e]);
	}
	reset() {
		return this.replace(this.initial);
	}
	subscribe(e) {
		return this.listeners.add(e), () => {
			this.listeners.delete(e);
		};
	}
	toJSON() {
		return this.config;
	}
	fromJSON(e) {
		return this.replace(f(typeof e == "string" ? JSON.parse(e) : e, this.initial));
	}
	replace(e) {
		let t = this.config;
		if (y.every(({ path: n }) => l(t, n) === l(e, n))) return t;
		this.config = e, this.storage?.setItem(this.storageKey, JSON.stringify(e));
		for (let n of [...this.listeners]) n(e, t);
		return e;
	}
}, 
// src/core/devices.ts
g = 70, _ = 600, v = (e, t, n = null) => ({
	place: e,
	besideMm: t,
	offsetXMm: null,
	offsetYMm: n,
	fovDeg: g
}), r = v("top", -6), b = v("top", -5), x = v("top", -4.5), S = v("right", 4, 9), C = [
	{
		id: "iphone-4.7",
		name: "iPhone SE (2nd / 3rd gen) / 8",
		points: [375, 667],
		dpr: 2,
		pixels: [750, 1334],
		ppi: 326,
		camera: v("top", 7),
		machines: {
			"iPhone 6s": "8,1",
			"iPhone 7": "9,1 9,3",
			"iPhone 8": "10,1 10,4",
			"iPhone SE (2nd gen)": "12,8",
			"iPhone SE (3rd gen)": "14,6"
		}
	},
	{
		id: "iphone-5.5",
		name: "iPhone 8 Plus",
		points: [414, 736],
		dpr: 3,
		pixels: [1080, 1920],
		ppi: 401,
		camera: v("top", 8),
		machines: {
			"iPhone 6s Plus": "8,2",
			"iPhone 7 Plus": "9,2 9,4",
			"iPhone 8 Plus": "10,2 10,5"
		}
	},
	{
		id: "iphone-5.8",
		name: "iPhone X / XS / 11 Pro",
		points: [375, 812],
		dpr: 3,
		pixels: [1125, 2436],
		ppi: 458,
		camera: x,
		machines: {
			"iPhone X": "10,3 10,6",
			"iPhone XS": "11,2",
			"iPhone 11 Pro": "12,3"
		}
	},
	{
		id: "iphone-mini",
		name: "iPhone 12 mini / 13 mini",
		points: [375, 812],
		dpr: 3,
		pixels: [1080, 2340],
		ppi: 476,
		camera: x,
		machines: {
			"iPhone 12 mini": "13,1",
			"iPhone 13 mini": "14,4"
		}
	},
	{
		id: "iphone-6.1-lcd",
		name: "iPhone XR / 11",
		points: [414, 896],
		dpr: 2,
		pixels: [828, 1792],
		ppi: 326,
		camera: b,
		machines: {
			"iPhone XR": "11,8",
			"iPhone 11": "12,1"
		}
	},
	{
		id: "iphone-6.5",
		name: "iPhone XS Max / 11 Pro Max",
		points: [414, 896],
		dpr: 3,
		pixels: [1242, 2688],
		ppi: 458,
		camera: b,
		machines: {
			"iPhone XS Max": "11,4 11,6",
			"iPhone 11 Pro Max": "12,5"
		}
	},
	{
		id: "iphone-6.1-notch",
		name: "iPhone 12 / 13 / 14 / 16e",
		points: [390, 844],
		dpr: 3,
		pixels: [1170, 2532],
		ppi: 460,
		camera: b,
		machines: {
			"iPhone 12": "13,2",
			"iPhone 12 Pro": "13,3",
			"iPhone 13": "14,5",
			"iPhone 13 Pro": "14,2",
			"iPhone 14": "14,7",
			"iPhone 16e": "17,5"
		}
	},
	{
		id: "iphone-6.7-notch",
		name: "iPhone 12 Pro Max / 13 Pro Max / 14 Plus",
		points: [428, 926],
		dpr: 3,
		pixels: [1284, 2778],
		ppi: 458,
		camera: b,
		machines: {
			"iPhone 12 Pro Max": "13,4",
			"iPhone 13 Pro Max": "14,3",
			"iPhone 14 Plus": "14,8"
		}
	},
	{
		id: "iphone-6.1",
		name: "iPhone 14 Pro / 15 / 15 Pro / 16",
		points: [393, 852],
		dpr: 3,
		pixels: [1179, 2556],
		ppi: 460,
		camera: r,
		machines: {
			"iPhone 14 Pro": "15,2",
			"iPhone 15": "15,4",
			"iPhone 15 Pro": "16,1",
			"iPhone 16": "17,3"
		}
	},
	{
		id: "iphone-6.7",
		name: "iPhone 14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus",
		points: [430, 932],
		dpr: 3,
		pixels: [1290, 2796],
		ppi: 460,
		camera: r,
		machines: {
			"iPhone 14 Pro Max": "15,3",
			"iPhone 15 Plus": "15,5",
			"iPhone 15 Pro Max": "16,2",
			"iPhone 16 Plus": "17,4"
		}
	},
	{
		id: "iphone-6.3",
		name: "iPhone 16 Pro / 17 / 17 Pro",
		points: [402, 874],
		dpr: 3,
		pixels: [1206, 2622],
		ppi: 460,
		camera: r,
		machines: {
			"iPhone 16 Pro": "17,1",
			"iPhone 17 Pro": "18,1",
			"iPhone 17": "18,3"
		}
	},
	{
		id: "iphone-6.9",
		name: "iPhone 16 Pro Max / 17 Pro Max",
		points: [440, 956],
		dpr: 3,
		pixels: [1320, 2868],
		ppi: 460,
		camera: r,
		machines: {
			"iPhone 16 Pro Max": "17,2",
			"iPhone 17 Pro Max": "18,2"
		}
	},
	{
		id: "iphone-air",
		name: "iPhone Air",
		points: [420, 912],
		dpr: 3,
		pixels: [1260, 2736],
		ppi: 460,
		camera: r,
		machines: { "iPhone Air": "18,4" }
	}
], w = [
	{
		id: "ipad-mini-8.3",
		name: "iPad mini (6th gen / A17 Pro)",
		points: [744, 1133],
		dpr: 2,
		pixels: [1488, 2266],
		ppi: 326,
		camera: v("top", 5),
		machines: {
			"iPad mini (6th gen)": "14,1 14,2",
			"iPad mini (A17 Pro)": "16,1 16,2"
		}
	},
	{
		id: "ipad-9.7",
		name: "iPad (up to 6th gen)",
		points: [768, 1024],
		dpr: 2,
		pixels: [1536, 2048],
		ppi: 264,
		camera: v("top", 9),
		machines: {
			"iPad Air 2": "5,3 5,4",
			"iPad Pro 9.7\"": "6,3 6,4",
			"iPad (5th gen)": "6,11 6,12",
			"iPad (6th gen)": "7,5 7,6"
		}
	},
	{
		id: "ipad-mini-7.9",
		name: "iPad mini (5th gen)",
		points: [768, 1024],
		dpr: 2,
		pixels: [1536, 2048],
		ppi: 326,
		camera: v("top", 9),
		machines: {
			"iPad mini 4": "5,1 5,2",
			"iPad mini (5th gen)": "11,1 11,2"
		}
	},
	{
		id: "ipad-10.2",
		name: "iPad (7th–9th gen)",
		points: [810, 1080],
		dpr: 2,
		pixels: [1620, 2160],
		ppi: 264,
		camera: v("top", 9),
		machines: {
			"iPad (7th gen)": "7,11 7,12",
			"iPad (8th gen)": "11,6 11,7",
			"iPad (9th gen)": "12,1 12,2"
		}
	},
	{
		id: "ipad-10.5",
		name: "iPad Air (3rd gen) / iPad Pro 10.5\"",
		points: [834, 1112],
		dpr: 2,
		pixels: [1668, 2224],
		ppi: 264,
		camera: v("top", 8),
		machines: {
			"iPad Pro 10.5\"": "7,3 7,4",
			"iPad Air (3rd gen)": "11,3 11,4"
		}
	},
	{
		id: "ipad-pro-11",
		name: "iPad Pro 11\" (1st–4th gen)",
		points: [834, 1194],
		dpr: 2,
		pixels: [1668, 2388],
		ppi: 264,
		camera: v("top", 5),
		machines: {
			"iPad Pro 11\" (1st gen)": "8,1 8,2 8,3 8,4",
			"iPad Pro 11\" (2nd gen)": "8,9 8,10",
			"iPad Pro 11\" (M1)": "13,4 13,5 13,6 13,7",
			"iPad Pro 11\" (M2)": "14,3 14,4"
		}
	},
	{
		id: "ipad-pro-11-long-edge",
		name: "iPad Pro 11\" (M4 / M5)",
		points: [834, 1210],
		dpr: 2,
		pixels: [1668, 2420],
		ppi: 264,
		camera: S,
		machines: {
			"iPad Pro 11\" (M4)": "16,3 16,4",
			"iPad Pro 11\" (M5)": "17,1 17,2"
		}
	},
	{
		id: "ipad-pro-13-long-edge",
		name: "iPad Pro 13\" (M4 / M5)",
		points: [1032, 1376],
		dpr: 2,
		pixels: [2064, 2752],
		ppi: 264,
		camera: S,
		machines: {
			"iPad Pro 13\" (M4)": "16,5 16,6",
			"iPad Pro 13\" (M5)": "17,3 17,4"
		}
	},
	{
		id: "ipad-10.9",
		name: "iPad (10th gen / A16)",
		points: [820, 1180],
		dpr: 2,
		pixels: [1640, 2360],
		ppi: 264,
		camera: v("right", 5),
		machines: {
			"iPad (10th gen)": "13,18 13,19",
			"iPad (A16)": "15,7 15,8"
		}
	},
	{
		id: "ipad-air-11-long-edge",
		name: "iPad Air 11\" (M2 / M3)",
		points: [820, 1180],
		dpr: 2,
		pixels: [1640, 2360],
		ppi: 264,
		camera: S,
		machines: {
			"iPad Air 11\" (M2)": "14,8 14,9",
			"iPad Air 11\" (M3)": "15,3 15,4"
		}
	},
	{
		id: "ipad-air-10.9",
		name: "iPad Air (4th / 5th gen)",
		points: [820, 1180],
		dpr: 2,
		pixels: [1640, 2360],
		ppi: 264,
		camera: v("top", 5),
		machines: {
			"iPad Air (4th gen)": "13,1 13,2",
			"iPad Air (5th gen)": "13,16 13,17"
		}
	},
	{
		id: "ipad-pro-12.9",
		name: "iPad Pro 12.9\"",
		points: [1024, 1366],
		dpr: 2,
		pixels: [2048, 2732],
		ppi: 264,
		camera: v("top", 5),
		machines: {
			"iPad Pro 12.9\" (1st gen)": "6,7 6,8",
			"iPad Pro 12.9\" (2nd gen)": "7,1 7,2",
			"iPad Pro 12.9\" (3rd gen)": "8,5 8,6 8,7 8,8",
			"iPad Pro 12.9\" (4th gen)": "8,11 8,12",
			"iPad Pro 12.9\" (M1)": "13,8 13,9 13,10 13,11",
			"iPad Pro 12.9\" (M2)": "14,5 14,6"
		}
	},
	{
		id: "ipad-air-13-long-edge",
		name: "iPad Air 13\" (M2 / M3)",
		points: [1024, 1366],
		dpr: 2,
		pixels: [2048, 2732],
		ppi: 264,
		camera: S,
		machines: {
			"iPad Air 13\" (M2)": "14,10 14,11",
			"iPad Air 13\" (M3)": "15,5 15,6"
		}
	}
];
function T({ id: e, name: t, pixels: [n, r], ppi: i, camera: a }, o = {}) {
	return {
		id: e,
		name: t,
		kind: e.startsWith("ipad") ? "tablet" : "phone",
		confidence: "exact",
		widthMm: n * m / i,
		heightMm: r * m / i,
		camera: { ...a },
		...o
	};
}
var E = /^(iPhone|iPad)(\d+,\d+)$/i, D = (e, t) => ({
	confidence: "ambiguous",
	noteJa: e,
	noteEn: t
}), O = D("同じ画面サイズに、カメラが短辺の機種と長辺の機種があります。違っていたら位置を選んでください。", "Devices with this screen have the camera at the short or at the long edge. Choose the position if this one is wrong.");
function ee(e = "") {
	return /landscape|横向き/i.test(e) ? "long" : /facetime\s*hd/i.test(e) ? "short" : null;
}
function te(e, { safeAreaTopPx: t = 0, cameraTrackLabel: n, refreshHz: r = 0 }) {
	let [i] = e, a = (t) => e.find((e) => e.id === t), o = ee(n);
	switch (e.length > 1 && `${i.points}@${i.dpr}`) {
		case "375,812@3": return t >= 48 ? T(a("iphone-mini")) : T(a("iphone-5.8"), t > 0 ? {} : D("iPhone 12 mini / 13 mini の可能性もあります。その場合、画面は約 8% 小さくなります。", "It may also be an iPhone 12 mini or 13 mini, whose screen is about 8% smaller."));
		case "768,1024@2": return T(a("ipad-9.7"), D("iPad mini（第5世代まで）の可能性もあります。その場合、画面は対角 7.9 インチです。", "It may also be an iPad mini (up to the 5th gen), whose screen measures 7.9 inches."));
		case "820,1180@2": {
			if (o === "short") return T(a("ipad-air-10.9"));
			let e = a("ipad-10.9"), t = a("ipad-air-11-long-edge");
			return T(e, {
				name: `${e.name} / ${t.name}`,
				camera: v("right", 4.5, 4.5),
				...o ? {} : O
			});
		}
		case "1024,1366@2": {
			let e = o === "long" || r > 0 && r < 75;
			return T(a(e ? "ipad-air-13-long-edge" : "ipad-pro-12.9"), e || r >= 90 ? {} : O);
		}
		default: return T(i);
	}
}
var ne = {
	widthMm: 160,
	heightMm: 230
}, re = {
	widthMm: 198,
	heightMm: 264
}, ie = {
	widthMm: 199,
	heightMm: 265
};
function ae(e, [t, n]) {
	let { userAgent: r = "", appleMachineId: i = "", devicePixelRatio: a } = e, o = /iPhone|iPod/.test(r + i) || t < _, s = (o ? C : w).filter((e) => e.points[0] === t && e.points[1] === n && (a ?? e.dpr) === e.dpr);
	if (s.length) return te(s, e);
	let c = a ?? (o ? 3 : 2), l = c * m / (o ? c === 2 ? 326 : 460 : 264);
	return {
		id: o ? "iphone" : "ipad",
		name: o ? "iPhone" : "iPad",
		kind: o ? "phone" : "tablet",
		confidence: "heuristic",
		...o ? {
			widthMm: t * l,
			heightMm: n * l
		} : function(e, t, n) {
			if (e / t > .72 && t > 1400) return re;
			if (t > 1150) return ne;
			let r = Math.min(n, ie.widthMm / e, ie.heightMm / t);
			return {
				widthMm: e * r,
				heightMm: t * r
			};
		}(t, n, l),
		camera: { ...o ? b : S }
	};
}
var k = v("top", -4), oe = v("top-left", -6), se = [
	{
		model: /^Pixel Tablet/,
		id: "pixel-tablet",
		kind: "tablet",
		sizes: { "Pixel Tablet": ["Pixel Tablet", 10.95] }
	},
	{
		model: /^Pixel (4a|5)/,
		id: "pixel-corner",
		camera: oe,
		sizes: {
			"Pixel 4a (5G)": ["Pixel 4a (5G)", 6.2],
			"Pixel 4a": ["Pixel 4a", 5.8],
			"Pixel 5a": ["Pixel 5a", 6.34],
			"Pixel 5": ["Pixel 5", 6]
		}
	},
	{
		model: /^Pixel.*Fold/,
		id: "pixel-fold"
	},
	{
		model: /^Pixel ([6-9]|10)/,
		id: "pixel",
		camera: k,
		sizes: {
			"Pixel 6a": ["Pixel 6a", 6.1],
			"Pixel 6 Pro": ["Pixel 6 Pro", 6.7],
			"Pixel 6": ["Pixel 6", 6.4],
			"Pixel 7a": ["Pixel 7a", 6.1],
			"Pixel 7 Pro": ["Pixel 7 Pro", 6.7],
			"Pixel 7": ["Pixel 7", 6.3],
			"Pixel 8a": ["Pixel 8a", 6.1],
			"Pixel 8 Pro": ["Pixel 8 Pro", 6.7],
			"Pixel 8": ["Pixel 8", 6.2],
			"Pixel 9a": ["Pixel 9a", 6.3],
			"Pixel 9 Pro XL": ["Pixel 9 Pro XL", 6.8],
			"Pixel 9 Pro": ["Pixel 9 Pro", 6.3],
			"Pixel 9": ["Pixel 9", 6.3],
			"Pixel 10 Pro XL": ["Pixel 10 Pro XL", 6.8],
			"Pixel 10 Pro": ["Pixel 10 Pro", 6.3],
			"Pixel 10": ["Pixel 10", 6.3]
		}
	},
	{
		model: /^SM-(S[79]\d|G99|A5)/,
		id: "galaxy",
		maker: "Galaxy",
		camera: k,
		sizes: {
			"SM-G990": ["Galaxy S21 FE", 6.4],
			"SM-G991": ["Galaxy S21", 6.2],
			"SM-G996": ["Galaxy S21+", 6.7],
			"SM-G998": ["Galaxy S21 Ultra", 6.8],
			"SM-S901": ["Galaxy S22", 6.1],
			"SM-S906": ["Galaxy S22+", 6.6],
			"SM-S908": ["Galaxy S22 Ultra", 6.8],
			"SM-S911": ["Galaxy S23", 6.1],
			"SM-S916": ["Galaxy S23+", 6.6],
			"SM-S918": ["Galaxy S23 Ultra", 6.8],
			"SM-S711": ["Galaxy S23 FE", 6.4],
			"SM-S921": ["Galaxy S24", 6.2],
			"SM-S926": ["Galaxy S24+", 6.7],
			"SM-S928": ["Galaxy S24 Ultra", 6.8],
			"SM-S721": ["Galaxy S24 FE", 6.7],
			"SM-S931": ["Galaxy S25", 6.2],
			"SM-S936": ["Galaxy S25+", 6.7],
			"SM-S937": ["Galaxy S25 Edge", 6.7],
			"SM-S938": ["Galaxy S25 Ultra", 6.9]
		}
	},
	{
		model: /^SM-(X[25789]|T)/,
		id: "galaxy-tab",
		maker: "Galaxy Tab",
		kind: "tablet",
		sizes: {
			"SM-T87": ["Galaxy Tab S7", 11],
			"SM-T97": ["Galaxy Tab S7+", 12.4],
			"SM-X70": ["Galaxy Tab S8", 11],
			"SM-X80": ["Galaxy Tab S8+", 12.4],
			"SM-X90": ["Galaxy Tab S8 Ultra", 14.6],
			"SM-X71": ["Galaxy Tab S9", 11],
			"SM-X81": ["Galaxy Tab S9+", 12.4],
			"SM-X91": ["Galaxy Tab S9 Ultra", 14.6],
			"SM-X82": ["Galaxy Tab S10+", 12.4],
			"SM-X92": ["Galaxy Tab S10 Ultra", 14.6]
		}
	},
	{
		model: /^(A063|Nothing Phone \(1\))/,
		id: "nothing-phone-1",
		camera: oe,
		sizes: {
			A063: ["Nothing Phone (1)", 6.55],
			Nothing: ["Nothing Phone (1)", 6.55]
		}
	},
	{
		model: /^(A065|A142|A024|A059|Nothing)/,
		id: "nothing-phone",
		maker: "Nothing Phone",
		camera: k
	},
	{
		model: /^(XQ-|SO-|SOG|Xperia)/,
		id: "xperia",
		maker: "Xperia",
		camera: v("top", 3)
	},
	{
		model: /^(SH-|SHG|AQUOS)/,
		id: "aquos",
		maker: "AQUOS",
		camera: k
	},
	{
		model: /^(IN20|KB20|LE21|NE22)/,
		id: "oneplus-corner",
		maker: "OnePlus",
		camera: oe
	}
];
function ce(e = "") {
	let t = e.match(/Android [^;)]*;\s*(?:[a-z]{2}-[A-Za-z]{2};\s*)?([^;)]+?)(?:\s+Build\/[^;)]*)?(?:;\s*wv)?\)/)?.[1] ?? "";
	return t === "K" ? "" : t;
}
function le(e) {
	let { userAgent: t = "", maxTouchPoints: n = 0, screenWidthPt: r = 0, screenHeightPt: i = 0 } = e, a = r > 0 && i > 0 ? [Math.min(r, i), Math.max(r, i)] : null, s = e.model?.trim() ?? "", c = e.appleMachineId || (E.test(s) ? s : ""), l = function(e) {
		let [, t, n] = e.trim().match(E) ?? [];
		if (!t || !n) return null;
		for (let e of t.toLowerCase() === "ipad" ? w : C) {
			let t = Object.keys(e.machines).find((t) => e.machines[t].split(" ").includes(n));
			if (t) return T(e, { name: t });
		}
		return null;
	}(c);
	if (l) return l;
	if (/^(iPhone|iPad)/.test(c) || /^(iPhone|iPad|iPod)/i.test(s) || /iPhone|iPad|iPod/.test(t) || /Macintosh/.test(t) && n >= 5) return a && ae(e, a);
	let u = (s || ce(t)).replace(/^SAMSUNG /, "");
	return u || /Android/.test(t) || e.platform === "Android" ? function(e, t, n) {
		let r = se.find(({ model: e }) => e.test(t)), i = e.naturalOrientation ? e.naturalOrientation === "landscape" : r?.id === "pixel-tablet", a = r?.kind ?? (i || n && n[0] >= _ ? "tablet" : "phone"), s = Object.entries(r?.sizes ?? {}).find(([e]) => t.startsWith(e))?.[1];
		if (!s && !n) return null;
		let [c, l] = n ?? (a === "tablet" ? [10, 16] : [9, 20]), u = a === "tablet" ? 5.2 : 6.3, d = s ? o(s[1], c, l) : {
			widthMm: c / u,
			heightMm: l / u
		}, f = r?.maker && !t.startsWith(r.maker) ? `${r.maker} ` : "";
		return {
			id: r?.id ?? `android-${a}`,
			name: s?.[0] ?? (t ? f + t : a === "tablet" ? "Android tablet" : "Android phone"),
			kind: a,
			confidence: s ? "exact" : "heuristic",
			widthMm: i ? d.heightMm : d.widthMm,
			heightMm: i ? d.widthMm : d.heightMm,
			camera: a === "phone" ? { ...r?.camera ?? k } : v(r?.kind === "tablet" && !i ? "right" : "top", 5)
		};
	}(e, u, a) : null;
}
function ue({ widthMm: e, heightMm: t }, n, r) {
	return Math.max(n, r) / Math.max(e, t);
}
// src/core/face.ts
var A = /* @__PURE__ */ new Map([
	[10, [
		0,
		8.262,
		4.482
	]],
	[151, [
		0,
		6.545,
		5.027
	]],
	[9, [
		0,
		4.886,
		5.385
	]],
	[8, [
		0,
		4.019,
		5.285
	]],
	[67, [
		-3.524,
		8.006,
		3.729
	]],
	[297, [
		3.524,
		8.006,
		3.729
	]],
	[109, [
		-1.891,
		8.236,
		4.275
	]],
	[338, [
		1.891,
		8.236,
		4.275
	]],
	[54, [
		-6.279,
		6.615,
		1.426
	]],
	[284, [
		6.279,
		6.615,
		1.426
	]],
	[21, [
		-7.088,
		5.435,
		.1
	]],
	[251, [
		7.088,
		5.435,
		.1
	]],
	[103, [
		-5.133,
		7.486,
		2.66
	]],
	[332, [
		5.133,
		7.486,
		2.66
	]],
	[162, [
		-7.556,
		4.107,
		-.992
	]],
	[389, [
		7.556,
		4.107,
		-.992
	]],
	[127, [
		-7.743,
		2.365,
		-2.005
	]],
	[356, [
		7.743,
		2.365,
		-2.005
	]],
	[234, [
		-7.664,
		.673,
		-2.436
	]],
	[454, [
		7.664,
		.673,
		-2.436
	]],
	[93, [
		-7.542,
		-1.049,
		-2.431
	]],
	[323, [
		7.542,
		-1.049,
		-2.431
	]],
	[168, [
		0,
		3.271,
		5.236
	]],
	[6, [
		0,
		2.473,
		5.789
	]],
	[197, [
		0,
		1.728,
		6.317
	]],
	[195, [
		0,
		1.059,
		6.775
	]],
	[5, [
		0,
		.366,
		7.243
	]],
	[4, [
		0,
		-.463,
		7.587
	]],
	[1, [
		0,
		-1.127,
		7.476
	]],
	[122, [
		-.563,
		2.308,
		5.567
	]],
	[351, [
		.563,
		2.308,
		5.567
	]],
	[196, [
		-.517,
		1.584,
		6.148
	]],
	[419, [
		.517,
		1.584,
		6.148
	]],
	[3, [
		-.464,
		.955,
		6.634
	]],
	[248, [
		.464,
		.955,
		6.634
	]],
	[236, [
		-.885,
		.659,
		6.233
	]],
	[456, [
		.885,
		.659,
		6.233
	]],
	[33, [
		-4.446,
		2.664,
		3.173
	]],
	[133, [
		-1.856,
		2.585,
		3.758
	]],
	[362, [
		1.856,
		2.585,
		3.758
	]],
	[263, [
		4.446,
		2.664,
		3.173
	]]
]), de = (e, t) => {
	let n = A.get(e), r = A.get(t);
	return [
		(n[0] + r[0]) / 2,
		(n[1] + r[1]) / 2,
		(n[2] + r[2]) / 2
	];
}, j = {
	right: de(33, 133),
	left: de(362, 263)
}, et = [
	0,
	2,
	-3.2
], tt = new Map([...A].map(([e, t]) => {
	let [n, r, i] = t.map((e, t) => e - et[t]), a = Math.hypot(n, r, i);
	return [e, [
		n / a,
		r / a,
		i / a
	]];
})), 
// src/core/geometry.ts
M = Math.PI / 180;
function nt(e) {
	return Math.max(300, Math.min(600, 250 + e));
}
var N = Object.freeze({
	x: 0,
	y: 0,
	z: 0,
	w: 1
});
function P(e, t) {
	return {
		x: e.w * t.x + e.x * t.w + e.y * t.z - e.z * t.y,
		y: e.w * t.y - e.x * t.z + e.y * t.w + e.z * t.x,
		z: e.w * t.z + e.x * t.y - e.y * t.x + e.z * t.w,
		w: e.w * t.w - e.x * t.x - e.y * t.y - e.z * t.z
	};
}
function F({ x: e, y: t, z: n, w: r }) {
	return {
		x: -e,
		y: -t,
		z: -n,
		w: r
	};
}
function I({ x: e, y: t, z: n, w: r }, i) {
	let a = 2 * (t * i.z - n * i.y), o = 2 * (n * i.x - e * i.z), s = 2 * (e * i.y - t * i.x);
	return {
		x: i.x + r * a + t * s - n * o,
		y: i.y + r * o + n * a - e * s,
		z: i.z + r * s + e * o - t * a
	};
}
function L(e, t, n) {
	let r = e.x * t.x + e.y * t.y + e.z * t.z + e.w * t.w, i = r < 0 ? -1 : 1, a = Math.acos(Math.min(1, Math.abs(r))), o = Math.sin(a), [s, c] = o < 1e-6 ? [1 - n, n] : [Math.sin((1 - n) * a) / o, Math.sin(n * a) / o], l = (e, t) => e * s + t * c * i, u = l(e.x, t.x), d = l(e.y, t.y), f = l(e.z, t.z), p = l(e.w, t.w), m = Math.hypot(u, d, f, p);
	return {
		x: u / m,
		y: d / m,
		z: f / m,
		w: p / m
	};
}
var R = (e) => ({
	x: 0,
	y: 0,
	z: Math.sin(e * M / 2),
	w: Math.cos(e * M / 2)
});
function rt(e) {
	return {
		down: 0,
		right: 90,
		up: 180,
		left: 270
	}[e];
}
function it(e, t) {
	let { x: n, y: r } = t;
	switch (e) {
		case "down": return { ...t };
		case "right": return {
			...t,
			x: r,
			y: -n
		};
		case "up": return {
			...t,
			x: -n,
			y: -r
		};
		case "left": return {
			...t,
			x: -r,
			y: n
		};
	}
}
function at(e, t) {
	return it(e === "left" ? "right" : e === "right" ? "left" : e, t);
}
function ot(e, t, { x: n, y: r, z: i }) {
	let a = Math.sin(t * M), o = Math.cos(t * M), s = Math.sin(e * M), c = Math.cos(e * M), l = r * o - i * a, u = r * a + i * o;
	return {
		x: n * c - u * s,
		y: l,
		z: n * s + u * c
	};
}
function st(e, t, n, r) {
	return at(e, ot(t, n, it(e, r)));
}
var ct = {
	"top-left": [-1, 1],
	top: [0, 1],
	"top-right": [1, 1],
	left: [-1, 0],
	center: [0, 0],
	right: [1, 0],
	"bottom-left": [-1, -1],
	bottom: [0, -1],
	"bottom-right": [1, -1]
}, lt = {
	0: "down",
	90: "right",
	180: "up",
	270: "left"
};
function ut(e, [t, n]) {
	switch (e) {
		case 0: return [t, n];
		case 90: return [-n, t];
		case 180: return [-t, -n];
		case 270: return [n, -t];
	}
}
function dt(e, t) {
	if (e.place !== "auto") return {
		...e,
		place: e.place
	};
	let n = t?.camera;
	return n ? {
		...e,
		place: n.place,
		besideMm: e.besideMm === u.camera.besideMm ? n.besideMm : e.besideMm,
		offsetXMm: e.offsetXMm ?? n.offsetXMm,
		offsetYMm: e.offsetYMm ?? n.offsetYMm,
		fovDeg: e.fovDeg === u.camera.fovDeg ? n.fovDeg : e.fovDeg
	} : {
		...e,
		place: "top"
	};
}
function en(e) {
	let { camera: t, screenWidthMm: n, screenHeightMm: r, screenOrientationAngle: i = 0, detectedDevice: a, boxOffsetXMm: o = 0, boxOffsetYMm: s = 0 } = e, c = dt(t, a), l = t.place === "auto" && a || null, u = l || c.base === "auto" ? i : 0, d = u % 180 != 0, f = l?.widthMm ?? (d ? r : n), p = l?.heightMm ?? (d ? n : r), [m, h] = ct[c.place], [g, _] = ut(u, [c.offsetXMm ?? m * (f / 2 + c.besideMm), c.offsetYMm ?? h * (p / 2 + (m === 0 ? c.besideMm : 0))]);
	return l ? {
		x: g - o,
		y: _ - s
	} : {
		x: g,
		y: _
	};
}
function tn(e, t) {
	let { camera: n, screenTiltDeg: r, screenOrientationAngle: i = 0, gimbalPanDeg: a = 0, gimbalTiltDeg: o = 0, pictureUpright: s = !1 } = t, { x: c, y: l, z: u } = at(n.base === "auto" ? s ? "down" : lt[i] : n.base, ot(a, o, n.mirror ? {
		...e,
		x: -e.x
	} : e)), d = en(t);
	if (n.mountFrame === "screen") return {
		x: d.x - c,
		y: d.y - l,
		z: u
	};
	let f = Math.sin(r * M), p = Math.cos(r * M);
	return {
		x: d.x - c,
		y: d.y - l * p - u * f,
		z: u * p - l * f
	};
}
function nn({ x: e, y: t, z: n }) {
	let r = Math.hypot(e, t);
	if (r < 1e-6) return 0;
	let i = B(r, .04, .22), a = B(t / r, .05, .35), o = B(Math.asin(Math.max(-1, Math.min(1, n))) / M, -45, -25);
	return Math.max(-oi, Math.min(oi, Math.atan2(e, t) / M)) * i * a * o;
}
function rn(e, t) {
	let { x: n, y: r, z: i } = an(e, t);
	return Math.atan2(i, Math.hypot(n, r)) / M;
}
function an(e, t) {
	let n = e * M, r = t * M;
	return {
		x: -Math.cos(n) * Math.sin(r),
		y: Math.sin(n),
		z: Math.cos(n) * Math.cos(r)
	};
}
function on({ x: e, y: t, z: n }) {
	let r = Math.hypot(e, t, 1 + n);
	return r < 1e-6 ? {
		x: 1,
		y: 0,
		z: 0,
		w: 0
	} : {
		x: t / r,
		y: -e / r,
		z: 0,
		w: (1 + n) / r
	};
}
function sn(e, t, n, r = 0) {
	if (e === null) return P(on(an(t, n)), R(-r));
	let i = t * M / 2, a = n * M / 2, o = {
		x: Math.sin(i),
		y: 0,
		z: 0,
		w: Math.cos(i)
	}, s = {
		x: 0,
		y: Math.sin(a),
		z: 0,
		w: Math.cos(a)
	};
	return P(P(P(R(e), o), s), R(-r));
}
var cn = Object.freeze({
	x: Math.SQRT1_2,
	y: 0,
	z: 0,
	w: Math.SQRT1_2
}), ln = (e) => P(cn, e);
function un({ x: e, y: t, z: n, w: r }) {
	let i = Math.hypot(e, t, n), a = i < 1e-9 ? 2 : 2 * Math.atan2(i, Math.abs(r)) / i, o = r < 0 ? -1 : 1;
	return {
		x: e * a * o / M,
		y: t * a * o / M,
		z: n * a * o / M
	};
}
var dn = ({ x: e, y: t, z: n }) => Math.hypot(e, t, n), z = (e, t) => t > 0 ? 1 - Math.exp(-e / t) : 1, B = (e, t, n) => {
	let r = Math.max(0, Math.min(1, (e - t) / (n - t)));
	return r * r * (3 - 2 * r);
}, er = 600, tr = 120, nr = Math.tan(55 * M), rr = 1.3, ir = 3, ar = 2.5, or = .18, sr = .35, cr = 1.5, lr = 72, ur = 250, dr = 1.6, ei = 6, ti = 1.1, ni = .14, ri = .5, ii = 1.5, ai = .4, oi = 45, si = .6, ci = 2.5, li = .15, ui = 3.5, di = 10, ea = .25, ta = .1, na = .9, ra = 4.5, ia = .6;
function aa(e, t) {
	let n = Math.max(0, Math.sin(e * M));
	return -.3 * t * n * n;
}
function V(e) {
	let t = Math.max(tr, e.z), n = Math.hypot(e.x, e.y), r = n > nr * t ? nr * t / n : 1;
	return {
		x: e.x * r,
		y: e.y * r,
		z: t
	};
}
var oa = class e {
	now = null;
	steady = N;
	reference = N;
	anchor = null;
	history = [];
	angle = 0;
	tilt = 0;
	measured = 0;
	clockMs = -1e400;
	smooth = N;
	speed = 0;
	means = [{
		x: 0,
		y: 0,
		z: 0
	}, {
		x: 0,
		y: 0,
		z: 0
	}];
	turning = 0;
	motion = null;
	calm = null;
	lock = null;
	told = "unknown";
	recenterSec = 0;
	get active() {
		return this.now !== null;
	}
	get tiltDeg() {
		return this.tilt;
	}
	get rollDeg() {
		return this.now ? nn(I(F(this.steady), {
			x: 0,
			y: 0,
			z: 1
		})) : 0;
	}
	get rawTiltDeg() {
		return this.measured;
	}
	get screenOrientationAngle() {
		return this.angle;
	}
	get quaternion() {
		return this.now ?? N;
	}
	get steadyQuaternion() {
		return this.now ? this.steady : N;
	}
	get referenceQuaternion() {
		return this.reference;
	}
	get posture() {
		return this.told === "unknown" ? this.now ? this.lock ? this.lock.tilt >= lr ? "table" : "stand" : "handheld" : "unknown" : this.told;
	}
	tellPosture(e) {
		this.told = e, e === "handheld" && (this.lock = this.calm = null);
	}
	update({ alpha: e, beta: t, gamma: n, screenOrientationAngle: r = this.angle, rotationRateDegPerSec: i, linearAcceleration: a }, o, s = 0) {
		if (this.take(sn(e, t, n, r), rn(t, n), r, o, s) && (i !== void 0 || a !== void 0)) {
			let e = this.motion ? z((o - this.motion.ms) / 1e3, .1) : 1, t = this.motion ?? {
				speed: 0,
				force: 0
			};
			this.motion = {
				ms: o,
				speed: t.speed + ((i ?? 0) - t.speed) * e,
				force: t.force + ((a ?? 0) - t.force) * e
			};
		}
	}
	updateFromWorld(e, t, n = 0) {
		let r = ln(e), i = I(r, {
			x: 0,
			y: 0,
			z: 1
		});
		this.take(r, Math.asin(Math.max(-1, Math.min(1, i.z))) / M, this.angle, t, n);
	}
	rebase(e) {
		if (!this.now) return;
		let t = P(e, F(this.now)), n = (e) => P(t, e);
		this.now = e, [this.steady, this.smooth, this.reference] = [
			n(this.steady),
			n(this.smooth),
			n(this.reference)
		], this.history = this.history.map((e) => ({
			ms: e.ms,
			q: n(e.q),
			steady: n(e.steady)
		})), this.anchor && this.anchorToCamera(this.anchor.eye, n(this.anchor.at));
	}
	take(e, t, n, r, i) {
		if (r < (this.history.at(-1)?.ms ?? r)) return !1;
		if (this.now === null) this.steady = this.smooth = this.reference = e, this.tilt = t, this.clockMs = r;
		else if (n !== this.angle) {
			let t = R(this.angle - n);
			this.reference = P(this.reference, t), this.steady = this.smooth = e, this.means = [{
				x: 0,
				y: 0,
				z: 0
			}, {
				x: 0,
				y: 0,
				z: 0
			}], this.history = [], this.anchor = null;
		}
		for (this.now = e, this.measured = t, this.angle = n, this.recenterSec = i, this.advance(r), this.history.push({
			ms: r,
			q: e,
			steady: this.steady
		}); this.history.length > 2 && this.history[0].ms < r - er;) this.history.shift();
		return !0;
	}
	advance(e) {
		let t = (e - this.clockMs) / 1e3;
		if (this.now && t > 0 && (this.clockMs = e, this.watch(this.now, t, e), this.steadyTurn(this.now, t), this.steadyTilt(t), this.recenterSec > 0)) {
			let e = this.posture === "table" ? Math.min(ia, this.recenterSec) : this.recenterSec;
			this.reference = L(this.reference, this.steady, z(t, e));
		}
	}
	watch(e, t, n) {
		let r = L(this.smooth, e, z(t, .05)), i = un(P(r, F(this.smooth)));
		this.smooth = r, this.speed += (dn(i) / t - this.speed) * z(t, .08);
		let [a, o] = this.means, s = z(t, li);
		for (let e of [
			"x",
			"y",
			"z"
		]) a[e] += (i[e] / t - a[e]) * s, o[e] += (a[e] - o[e]) * s;
		let c = this.motion && n - this.motion.ms < ur ? this.motion : null, l = Math.max(this.speed, c?.speed ?? 0);
		if (this.lock) {
			let { lock: e } = this;
			if (this.told !== "table" && this.told !== "stand" && (l > ir || Math.abs(this.measured - e.tilt) > ar)) {
				this.lock = this.calm = null;
				return;
			}
			e.mean += (this.measured - e.mean) * z(t, 1), Math.abs(e.mean - e.tilt) > ri && (e.tilt = e.mean);
		} else this.told === "handheld" || !(l < rr) ? this.calm = null : (this.calm ??= {
			sec: 0,
			tilt: this.measured
		}, this.calm.sec += t, this.calm.tilt += (this.measured - this.calm.tilt) * Math.min(1, t / this.calm.sec), this.calm.sec >= ((c?.force ?? 0) < or ? sr : cr) && (this.lock = {
			tilt: this.calm.tilt,
			mean: this.calm.tilt,
			reached: !1
		}));
	}
	steadyTurn(e, t) {
		let n = ((e, t) => dn(un(P(F(e), t))))(this.steady, e);
		if (n > ra) {
			this.steady = e, this.turning = 1;
			return;
		}
		let r = B(dn(this.means[1]), ui, di);
		this.turning += (r - this.turning) * z(t, r > this.turning ? ta : na);
		let i = this.lock ? 1 : Math.min(1, (n / ea) ** 2), a = z(t, si * (1 - this.turning) ** 2) * (this.turning + (1 - this.turning) * i), o = ci * (1 - this.turning);
		this.steady = L(this.steady, e, n * (1 - a) > o ? 1 - o / n : a);
	}
	steadyTilt(e) {
		let { lock: t } = this, n = (t?.tilt ?? this.measured) - this.tilt, r = Math.abs(n), i = ti * (ni / ti) ** B(r, dr, ei);
		t && (t.reached ||= r < .02, i = t.reached ? ii : Math.min(ai, i)), this.tilt += n * z(e, i) * (t ? 1 : Math.min(1, (r / ri) ** 2));
	}
	reset() {
		Object.assign(this, new e());
	}
	quaternionAt(e) {
		return this.recall(e, "q", this.quaternion);
	}
	steadyQuaternionAt(e) {
		return this.recall(e, "steady", this.steadyQuaternion);
	}
	recall(e, t, n) {
		let r = this.history.findIndex((t) => t.ms >= e);
		if (r < 0) return n;
		let i = this.history[r], a = this.history[r - 1];
		return a ? L(a[t], i[t], (e - a.ms) / (i.ms - a.ms)) : i[t];
	}
	recenter() {
		this.reference = this.steadyQuaternion;
	}
	parallaxEye(e, t = 1) {
		let { x: n, y: r, z: i } = I(P(F(this.steadyQuaternion), this.reference), {
			x: 0,
			y: 0,
			z: e
		});
		return V({
			x: n * t,
			y: r * t + aa(this.tilt, e),
			z: i
		});
	}
	anchorToCamera(e, t = this.steadyQuaternion) {
		this.anchor = {
			at: t,
			eye: { ...e },
			earth: I(t, e)
		};
	}
	releaseAnchor() {
		this.anchor = null;
	}
	turnSinceAnchor(e = this.steadyQuaternion) {
		return this.anchor ? P(F(e), this.anchor.at) : N;
	}
	predictShift() {
		if (!this.anchor) return {
			x: 0,
			y: 0,
			z: 0
		};
		let { eye: e, earth: t } = this.anchor, n = I(F(this.steadyQuaternion), t);
		return {
			x: n.x - e.x,
			y: n.y - e.y,
			z: n.z - e.z
		};
	}
}, sa = Math.max(...[...A.values()].map(([e]) => e)), ca = Math.hypot(...et.map((e, t) => (j.right[t] + j.left[t]) / 2 - e)), H = (e, t) => e[0] * t[0] + e[1] * t[1] + e[2] * t[2], U = (e, t) => [
	e[1] * t[2] - e[2] * t[1],
	e[2] * t[0] - e[0] * t[2],
	e[0] * t[1] - e[1] * t[0]
], la = (e) => Math.max(-1, Math.min(1, e)), W = (e) => {
	let t = Math.sqrt(H(e, e));
	return [
		e[0] / t,
		e[1] / t,
		e[2] / t
	];
};
function ua(e) {
	let t = e.length;
	for (let n = 0; n < t; n++) {
		let r = n;
		for (let i = n + 1; i < t; i++) Math.abs(e[i][n]) > Math.abs(e[r][n]) && (r = i);
		[e[n], e[r]] = [e[r], e[n]];
		let i = e[n];
		if (!(Math.abs(i[n]) > 1e-30)) return null;
		for (let r = 0; r < t; r++) {
			if (r === n) continue;
			let a = e[r][n] / i[n];
			for (let o = n; o <= t; o++) e[r][o] -= a * i[o];
		}
	}
	return e.map((e, n) => e[t] / e[n]);
}
var da = ([e, t, n], r) => [
	H(e, r),
	H(t, r),
	H(n, r)
], eo = ({ rows: e, t }, n) => {
	let [r, i, a] = da(e, n);
	return [
		r + t[0],
		i + t[1],
		a + t[2]
	];
}, to = .1, G = (e) => e[2][2] < to && e.every((e) => e.every(Number.isFinite)), no = [
	[
		1,
		0,
		0
	],
	[
		0,
		-1,
		0
	],
	[
		0,
		0,
		-1
	]
], ro = {
	from: .4,
	to: -.05,
	share: .05
}, io = {
	frontal: .2,
	turned: .1
}, ao = 20, oo = 42;
function so({ rows: e, t }, n) {
	let r = B(Math.acos(la((e[0][2] * t[0] + e[1][2] * t[1] + e[2][2] * t[2]) / -Math.hypot(...t))) / M, ao, oo), i = (io.frontal + (io.turned - io.frontal) * r) * n / t[2];
	return {
		hides: r,
		weigh: ({ normal: t, u: n, v: a }, o) => {
			let [s, c, l] = da(e, t), u = B(-(s * n + c * a + l) / Math.hypot(n, a, 1), ro.to, ro.from);
			return (1 - r * (1 - ro.share) * (1 - u)) * (o > i ? (i / o) ** 2 : 1);
		}
	};
}
function co(e, t, n, r) {
	let i = Array.from({ length: 6 }, () => [
		0,
		0,
		0,
		0,
		0,
		0,
		0
	]), { hides: a, weigh: o } = so(e, n), s = 0, c = 0;
	for (let n of t) {
		let [t, r, a] = eo(e, n.point), l = t / a, u = r / a, d = 1 / a, f = n.u - l, p = n.v - u, m = t - e.t[0], h = r - e.t[1], g = a - e.t[2], _ = o(n, Math.hypot(f, p));
		for (let [e, t, n, r] of [[
			d,
			0,
			-l * d,
			f
		], [
			0,
			d,
			-u * d,
			p
		]]) {
			let a = [
				n * h - t * g,
				e * g - n * m,
				t * m - e * h,
				e,
				t,
				n,
				r
			];
			for (let e = 0; e < 6; e++) for (let t = 0; t < 7; t++) i[e][t] += _ * a[e] * a[t];
			s += _ * r * r;
		}
		c += _;
	}
	if (r) {
		let t = (e, t) => [
			e[0][t],
			e[1][t],
			e[2][t]
		], o = lo * a * (n / e.t[2]) ** 2;
		for (let n of [
			0,
			1,
			2
		]) U(t(e.rows, n), t(r, n)).forEach((e, t) => {
			i[t][6] += o * e / 2;
		});
		for (let e of [
			0,
			1,
			2
		]) i[e][e] += o;
	}
	let l = ua(i);
	if (!l) return null;
	let [u, d, f, p, m, h] = l, g = Math.hypot(u, d, f), _ = g > 0 ? Math.sin(g / 2) / g : .5, v = {
		x: u * _,
		y: d * _,
		z: f * _,
		w: Math.cos(g / 2)
	}, y = [
		0,
		1,
		2
	].map((t) => I(v, {
		x: e.rows[0][t],
		y: e.rows[1][t],
		z: e.rows[2][t]
	})), b = (e) => [
		y[0][e],
		y[1][e],
		y[2][e]
	];
	return {
		pose: {
			rows: [
				b("x"),
				b("y"),
				b("z")
			],
			t: [
				e.t[0] + p,
				e.t[1] + m,
				e.t[2] + h
			]
		},
		error: Math.sqrt(s / c),
		moved: g + Math.hypot(p, m, h) / Math.abs(e.t[2])
	};
}
var lo = 5, uo = 30, es = .22, ts = 25, ns = 75;
function rs(e, { widthPx: t, heightPx: n, fovDeg: r, ipdMm: i, headTransform: a }) {
	let o = Math.max(t, n) / 2 / Math.tan(r * M / 2), s = i / Math.hypot(...j.right.map((e, t) => e - j.left[t])), c = ([e, t, n]) => [
		e * s,
		t * s,
		n * s
	], l = sa * s, u = [];
	for (let [r, i] of A) {
		let a = e[r];
		if (!a || !Number.isFinite(a.x) || !Number.isFinite(a.y)) return null;
		let { x: s, y: l, z: d = 0 } = a;
		u.push({
			point: c(i),
			normal: tt.get(r),
			u: (s - .5) * t / o,
			v: (l - .5) * n / o,
			depth: Number.isFinite(d) ? d * t / o : 0
		});
	}
	let d = function(e, t) {
		let n = (t) => {
			let n = Array.from({ length: 4 }, () => [
				0,
				0,
				0,
				0,
				0
			]);
			for (let r of e) {
				let e = [
					...r.point,
					1,
					t(r)
				];
				for (let t = 0; t < 4; t++) for (let r = 0; r < 5; r++) n[t][r] += e[t] * e[r];
			}
			return ua(n)?.slice(0, 3) ?? null;
		}, r = n(({ v: e }) => e), i = n(({ depth: e }) => e);
		if (r && i && H(i, i) > .1 * H(r, r)) {
			let e = W(i), t = W(U(r, e)), n = [
				t,
				U(e, t),
				e
			];
			if (G(n)) return {
				rows: n,
				told: !0
			};
		}
		if (t) {
			let e = W([
				t[0],
				t[4],
				t[8]
			]), n = W([
				-t[1],
				-t[5],
				-t[9]
			]), r = [
				e,
				n,
				U(e, n)
			];
			if (G(r)) return {
				rows: r,
				told: !0
			};
		}
		let a = n(({ u: e }) => e);
		if (!a || !r) return {
			rows: no,
			told: !1
		};
		let o = W(a), s = W(U(o, r)), c = [
			o,
			U(s, o),
			s
		];
		return {
			rows: G(c) ? c : no,
			told: !1
		};
	}(u, a), f = function(e, t, n) {
		let r = Array.from({ length: 3 }, () => [
			0,
			0,
			0,
			0
		]), { weigh: i } = so({
			rows: e,
			t: [
				0,
				0,
				1
			]
		}, n);
		for (let n of t) {
			let [t, a, o] = da(e, n.point), s = i(n, 0);
			for (let [e, i] of [[[
				1,
				0,
				-n.u
			], n.u * o - t], [[
				0,
				1,
				-n.v
			], n.v * o - a]]) {
				let t = [...e, i];
				for (let e = 0; e < 3; e++) for (let n = 0; n < 4; n++) r[e][n] += s * t[e] * t[n];
			}
		}
		let a = ua(r);
		return a && a[2] > n ? {
			rows: e,
			t: a
		} : null;
	}(d.rows, u, l), p = 1e400;
	for (let e = 0; f && e < uo; e++) {
		let e = co(f, u, l, d.told ? d.rows : null);
		if (!e) return null;
		if ({pose: f, error: p} = e, e.moved < 1e-7) break;
	}
	if (!f || !G(f.rows) || !(p * f.t[2] < es * l)) return null;
	let { rows: m } = f, h = (e) => {
		let [t, n, r] = eo(f, c(e));
		return {
			x: t,
			y: n,
			z: r
		};
	}, g = h(j.right), _ = h(j.left), v = h(et), y = dn(v);
	if (!(g.z > 0 && _.z > 0 && y > ca * s)) return null;
	let b = 1 - B(Math.acos(la(-(m[0][2] * v.x + m[1][2] * v.y + m[2][2] * v.z) / y)) / M, ts, ns), x = 1 - ca * s / y, S = (e) => v[e] * x + ((g[e] + _[e]) / 2 - v[e] * x) * b;
	return {
		rightEyeCamMm: g,
		leftEyeCamMm: _,
		headCenterCamMm: v,
		headYawDeg: Math.atan2(m[0][2], -m[2][2]) / M,
		headPitchDeg: Math.asin(la(-m[1][2])) / M,
		facingShare: b,
		stabilizedEyeCamMm: {
			x: S("x"),
			y: S("y"),
			z: S("z")
		},
		errorPx: p * o
	};
}
// src/core/filter.ts
var is = [
	"x",
	"y",
	"z"
], as = 200, os = .5, ss = 2, cs = 1, ls = 30, us = .35, ds = 40, ec = 4, tc = {
	crisp: {
		easeSec: .14,
		briskMmPerSec: 40,
		goingMmPerSec: 70
	},
	balanced: {
		easeSec: .3,
		briskMmPerSec: 60,
		goingMmPerSec: 110
	},
	smooth: {
		easeSec: .55,
		briskMmPerSec: 90,
		goingMmPerSec: 160
	}
};
function nc({ smoothing: e, easeSec: t, briskMmPerSec: n, goingMmPerSec: r }) {
	return e === "custom" ? {
		easeSec: t,
		briskMmPerSec: n,
		goingMmPerSec: r
	} : tc[e];
}
var K = (e, t) => 1 - Math.exp(-e / t), q = .25, rc = (e) => q * q * (e / q - 1 + Math.exp(-e / q)), ic = [
	4,
	0,
	0,
	2500,
	0,
	25e3
], ac = class {
	drive;
	place = 0;
	speed = 0;
	acceleration = 0;
	p = [...ic];
	constructor(e) {
		this.drive = e;
	}
	start(e) {
		this.place = e, this.speed = this.acceleration = 0, this.p = [...ic];
	}
	sample(e, t, n) {
		let { drive: r } = this, i = Math.exp(-t / q), a = rc(t), o = q * (1 - i);
		this.place += this.speed * t + this.acceleration * a, this.speed += this.acceleration * o, this.acceleration *= i;
		let [s, c, l, u, d, f] = this.p, p = s + t * c + a * l, m = c + t * u + a * d, h = l + t * d + a * f, g = u + o * d, _ = d + o * f, v = p + t * m + a * h + r * t ** 5 / 20, y = m + o * h + r * t ** 4 / 8, b = i * h + r * t ** 3 / 6, x = g + o * _ + r * t ** 3 / 3, S = i * _ + r * t * t / 2, C = i * i * f + r * t, w = v + n, T = v / w, E = y / w, D = b / w, O = e - this.place;
		this.place += T * O, this.speed += E * O, this.acceleration += D * O, this.p = [
			v - T * v,
			y - T * y,
			b - T * b,
			x - E * y,
			S - E * b,
			C - D * b
		];
	}
	after(e) {
		return this.place + this.speed * e + this.acceleration * rc(e);
	}
}, oc = {
	x: 2e7,
	y: 2e7,
	z: 2e4
}, sc = 15, cc = class {
	smoothing;
	heads = is.map((e) => ({
		axis: e,
		path: new ac(oc[e]),
		noise: e === "z" ? 1 : .04,
		before: [],
		shown: 0
	}));
	last = null;
	drawn = null;
	tracked = !1;
	lostMs = null;
	weight = 0;
	speed = 0;
	leaning = 0;
	samples = 0;
	constructor(e = tc.balanced) {
		this.smoothing = e;
	}
	get seen() {
		return this.tracked;
	}
	lost() {
		this.tracked = !1;
	}
	giveUp() {
		this.tracked = !1, this.lostMs = -1e400;
	}
	sample(e, t, { fresh: n = !1 } = {}) {
		if (![
			e.x,
			e.y,
			e.z,
			t
		].every(Number.isFinite)) return !1;
		let r = this.last === null ? 1e400 : (t - this.last) / 1e3;
		if (!n && r <= 0) return !1;
		let i = n || !this.tracked || r > os;
		for (let t of this.heads) {
			let n = e[t.axis];
			if (i) t.path.start(n), t.before = [n];
			else {
				if (t.before.push(n), t.before.length > 4) {
					t.before.shift();
					let [e, n, i, a] = t.before, o = (a - 3 * i + 3 * n - e) ** 2 / 20;
					t.noise += (Math.min(o, 9 * t.noise) - t.noise) * Math.min(1, r / .7), t.noise = Math.max(.0016, Math.min(100, t.noise));
				}
				t.path.sample(n, r, sc * t.noise);
			}
		}
		this.samples = i ? 1 : this.samples + 1;
		let [a, o, s] = this.heads.map((e) => e.path.speed), c = (e, t) => this.samples <= ec ? 0 : e + (t - e) * K(r, t > e ? .03 : .8);
		return this.leaning = c(this.leaning, Math.abs(s)), this.speed = c(this.speed, Math.hypot(a, o, s * this.distanceShare())), this.last = t, this.tracked = !0, this.lostMs = null, !0;
	}
	distanceShare() {
		return us + .5 * Math.max(0, Math.min(1, (this.leaning - ds) / 100));
	}
	distanceTo(e, t, n) {
		let [r, i, a] = this.heads.map((e) => e.path.place), o = I(t, {
			x: r,
			y: i,
			z: a
		});
		return Math.hypot(e.x - o.x - n.x, e.y - o.y - n.y, e.z - o.z - n.z);
	}
	shift(e) {
		for (let t of this.heads) t.path.place += e[t.axis], t.shown += e[t.axis], t.before = t.before.map((n) => n + e[t.axis]);
	}
	rotate(e) {
		let t = [
			[(e) => e.path.place, (e, t) => {
				e.path.place = t;
			}],
			[(e) => e.path.speed, (e, t) => {
				e.path.speed = t;
			}],
			[(e) => e.path.acceleration, (e, t) => {
				e.path.acceleration = t;
			}],
			[(e) => e.shown, (e, t) => {
				e.shown = t;
			}],
			...this.heads[0].before.map((e, t) => [(e) => e.before[t], (e, n) => {
				e.before[t] = n;
			}])
		];
		for (let [n, r] of t) {
			let [t, i, a] = this.heads.map(n), o = I(e, {
				x: t,
				y: i,
				z: a
			});
			for (let e of this.heads) r(e, o[e.axis]);
		}
	}
	at(e, { screenHeightMm: t, still: n = !1, turn: r, shift: i, idleShift: a, tiltDeg: o = 0 }) {
		let { easeSec: s, briskMmPerSec: c, goingMmPerSec: l } = this.smoothing, u = nt(t), d = e / 1e3, f = n ? {
			x: 0,
			y: 0
		} : {
			x: u * .16 * Math.sin(d * .45),
			y: u * .04 * Math.sin(d * .31)
		}, p = {
			x: f.x,
			y: t * .12 + f.y + aa(o, u),
			z: u
		}, m = a ? V({
			x: p.x + a.x,
			y: p.y + a.y,
			z: p.z + a.z
		}) : p, h = this.drawn === null ? 0 : Math.max(0, Math.min(.1, (e - this.drawn) / 1e3));
		this.drawn = e;
		let g = this.weight < .001;
		this.tracked || (this.lostMs ??= e);
		let _ = this.tracked || !g && e - this.lostMs < 2e3;
		if (this.weight += (+!!_ - this.weight) * K(h, _ ? .14 : cs), this.last === null || this.weight < .001 && !this.tracked) return m;
		let v = this.weight * this.weight * (3 - 2 * this.weight), y = s / (1 + this.speed / c), b = Math.max(0, Math.min(1, this.speed / ls - 1)) * this.speed ** 2 / (this.speed ** 2 + l ** 2), x = Math.max(0, Math.min(as, e - this.last)) / 1e3 + y;
		if (this.tracked) for (let e of this.heads) {
			let { axis: t, path: n } = e, r = n.place + (n.after(x) - n.place) * b * (t === "z" ? this.distanceShare() : 1);
			e.shown = g ? r : e.shown + (r - e.shown) * K(h, y);
		}
		let [S, C, w] = this.heads.map((e) => e.shown), T = r ? I(r, {
			x: S,
			y: C,
			z: w
		}) : {
			x: S,
			y: C,
			z: w
		};
		if (i) for (let e of is) T[e] += i[e];
		return {
			x: m.x + (T.x - m.x) * v,
			y: m.y + (T.y - m.y) * v,
			z: m.z + (T.z - m.z) * v
		};
	}
}, lc = .95, uc = 1.5, dc = class {
	range = 0;
	last = -1e400;
	hold(e, t, n) {
		let r = (n - this.last) / 1e3, i = Math.max(0, Math.min(1, (lc - t) / .44999999999999996));
		return this.last = n, this.range += (e - this.range) * (i > 0 && r < os ? K(Math.max(0, r), uc * i) : 1), this.range;
	}
}, 
// src/core/frustum.ts
J = Math.PI / 180, el = 1.06, tl = .26, nl = .51, rl = {
	up: 1.06,
	back: .32
}, il = 1.25, al = 1.5, ol = {
	share: 1.62,
	more: .4
}, sl = {
	share: .9,
	more: -.13
}, cl = .008, ll = 25, ul = 30;
function dl(e, t, n, r, i, a) {
	return e.fill(0), e[0] = 2 * t.z / n, e[5] = 2 * t.z / r, e[8] = -2 * t.x / n, e[9] = -2 * t.y / r, e[10] = -(a + i) / (a - i), e[11] = -1, e[14] = -2 * a * i / (a - i), e;
}
function eu(e, t) {
	let n = ul * J;
	return Math.atan2(t, e) <= n ? Math.hypot(e, t) : e * Math.cos(n) + t * Math.sin(n);
}
function tu(e, t) {
	let n = eu(t, e) / 2 + cl * t;
	return {
		roomWidth: eu(e, t) + 2 * cl * t,
		roomHeight: Math.max(ol.share * n + ol.more * t, 2 * n),
		roomFront: sl.share * n + sl.more * t,
		roomDepth: Math.max(el * t, n + rl.back * t),
		standingDepth: tl * t
	};
}
function nu(e) {
	let { eyeMm: t, screenWidthMm: n, screenHeightMm: r, tiltDeg: i, rollDeg: a = 0, maxRoomLeanDeg: o, worldWindowHeight: s = r } = e, c = s / r, l = n * c, u = function(e) {
		let t = Math.abs(e) - ll;
		return t <= 0 ? e : Math.sign(e) * (ul - 5 * Math.exp(-t / 5));
	}(a) * J, d = Math.max(0, Math.min(o, i)), f = Math.cos(d * J), p = Math.sin(d * J), m = Math.cos(u), h = Math.sin(u), g = Math.max(nl * s, (s * m + l * Math.abs(h)) / 2 + cl * s), _ = g + (rl.up * s - g) * p ** il, v = -rl.back * s * (1 - f) ** al, y = {
		x: t.x * c,
		y: t.y * c,
		z: Math.max(s * .14, t.z * c)
	}, [b, x, S, C, w, T, E, D] = [
		m,
		h * f,
		-h * p,
		-h,
		m * f,
		-m * p,
		p,
		f
	], { near: O = Math.min(y.z * .25, s * .03), far: ee = y.z + s * 8 } = e;
	return {
		projectionMatrix: dl(/* @__PURE__ */ new Float32Array(16), y, l, s, O, ee),
		glassMatrix: new Float32Array([
			b,
			x,
			S,
			0,
			C,
			w,
			T,
			0,
			0,
			E,
			D,
			0,
			0,
			_,
			v,
			1
		]),
		viewMatrix: new Float32Array([
			b,
			C,
			0,
			0,
			x,
			w,
			E,
			0,
			S,
			T,
			D,
			0,
			-(x * _ + S * v) - y.x,
			-(w * _ + T * v) - y.y,
			-(E * _ + D * v) - y.z,
			1
		]),
		leanDeg: d,
		...tu(l, s)
	};
}
function ru(e, t) {
	let n = Math.max(-.9 * e.z, t), r = e.z / (e.z + n);
	return {
		shiftXMm: (1 - r) * e.x,
		shiftYMm: (1 - r) * e.y,
		scale: r
	};
}
var Y = (e, t = 4) => String(Number(e.toFixed(t)) || 0);
function iu(e, t, n, r) {
	let { shiftXMm: i, shiftYMm: a, scale: o } = ru(e, t);
	return `translate(${Y(100 * i / n)}%, ${Y(-100 * a / r)}%) scale(${Y(o, 5)})`;
}
function au({ eye: e, tiltDeg: t, screenWidthMm: n, screenHeightMm: r }) {
	return {
		"--wb-eye-x": Y(e.x, 3),
		"--wb-eye-y": Y(e.y, 3),
		"--wb-eye-z": Y(e.z, 3),
		"--wb-screen-width": Y(n, 3),
		"--wb-screen-height": Y(r, 3),
		"--wb-tilt": `${Y(t, 3)}deg`,
		"--wb-origin-x": `${Y(50 + 100 * e.x / n)}%`,
		"--wb-origin-y": `${Y(50 - 100 * e.y / r)}%`,
		"--wb-perspective": Y(e.z / r, 5)
	};
}
// src/core/engine.ts
var ou = 43, su = 200, cu = 500, lu = 100, X = 3e3, uu = .09, du = .03, ed = 600, td = 50, nd = 5e3, rd = {
	external: 3,
	camera: 2,
	pointer: 1,
	gyro: 0
}, Z = () => globalThis.performance?.now() ?? Date.now(), Q = (...e) => e.every(Number.isFinite), id = (e, t, n) => Math.max(t, Math.min(n, e)), ad = (e) => e === "idle" ? null : e === "camera+gyro" ? "camera" : e;
function $({ tracking: { mode: e } }, t) {
	return e === "auto" || e === t || e === "camera+gyro" && (t === "camera" || t === "gyro");
}
function od(e, t) {
	return t === "idle" ? !1 : t === "camera+gyro" ? od(e, "camera") || od(e, "gyro") : $(e, t) || t === "gyro" && e.screen.tiltMode === "auto";
}
var sd = class {
	config;
	gyro = new oa();
	filter;
	onSourceError;
	sources = /* @__PURE__ */ new Map();
	listeners = /* @__PURE__ */ new Set();
	unsubscribe;
	running = !1;
	disposed = !1;
	driver = null;
	missing = null;
	heardMs = -1e400;
	raw = null;
	tiltTarget = null;
	tiltShown = null;
	rollShown = null;
	drawnMs = null;
	measured = null;
	boxOffset = {
		boxOffsetXMm: 0,
		boxOffsetYMm: 0
	};
	aspect = null;
	device = null;
	lagMs = 43;
	cameraLagMs = 40;
	calibratedSourceLagMs = null;
	lightModulator = null;
	cameraAngle;
	worldMs = -1e400;
	worldTiltMs = -1e400;
	worldTurnMs = -1e400;
	turnedMs = -1e400;
	places = [];
	origin = null;
	anchorPlace = null;
	ambientLight = null;
	constructor({ store: e, config: t, onSourceError: n } = {}) {
		this.config = e ?? new h({ initial: t }), this.onSourceError = n, this.filter = new cc(nc(this.config.get().tracking)), this.unsubscribe = this.config.subscribe((e) => {
			this.filter.smoothing = nc(e.tracking);
			let t = this.driver ?? this.missing;
			t && !$(e, t) && this.lose(), this.sync();
		});
	}
	async attachSource(e) {
		this.sources.get(e.kind)?.source !== e && (this.detachSource(e.kind), this.sources.set(e.kind, {
			source: e,
			state: "idle"
		})), await this.launch(e.kind);
	}
	detachSource(e) {
		let t = this.sources.get(e);
		t && (this.sources.delete(e), this.halt(e, t), t.source.dispose?.());
	}
	async start() {
		if (this.disposed) throw Error("This WindowBoxEngine is disposed.");
		this.running = !0;
		let e = (await Promise.allSettled([...this.sources.keys()].map((e) => this.launch(e)))).find((e) => e.status === "rejected");
		if (e) throw e.reason;
	}
	stop() {
		this.running = !1;
		for (let [e, t] of this.sources) this.halt(e, t);
		this.lose();
	}
	dispose() {
		this.stop();
		for (let e of [...this.sources.keys()]) this.detachSource(e);
		this.disposed = !0, this.lightModulator = null, this.unsubscribe(), this.listeners.clear();
	}
	wants(e, t) {
		return t.alwaysOn === !0 || od(this.config.get(), e);
	}
	async launch(e) {
		let t = this.sources.get(e);
		if (t && t.state !== "started" && this.running && this.wants(e, t.source)) {
			t.state = "started";
			try {
				await t.source.start(this);
			} catch (e) {
				throw t.state = "failed", e;
			}
		}
	}
	halt(e, t) {
		t.state !== "idle" && (t.state = "idle", t.source.stop(), this.eyeIsFrom(e) && this.lose(), e !== "camera" && e !== "pointer" && (e !== "external" || this.tiltTarget !== "gyro") && (this.tiltTarget = null), (e === "gyro" || e === "camera+gyro") && (this.leaveAnchor(), this.gyro.reset()), e === "external" && this.forgetWorld());
	}
	async sync() {
		await Promise.all([...this.sources].map(async ([e, t]) => {
			if (!this.wants(e, t.source)) return this.halt(e, t);
			try {
				await this.launch(e);
			} catch (t) {
				if (!this.onSourceError) throw t;
				this.onSourceError(t, e);
			}
		}));
	}
	pushScreenEyes({ x: e, y: t, z: n, timestampMs: r = Z(), tiltDeg: i, light: a, confidence: o = 1, source: s = "external" }) {
		let c = ad(s);
		!this.disposed && c && o > 0 && (i !== void 0 && this.setMeasuredScreenTilt(i), this.tellLight(r, a), this.accept(c, {
			x: e,
			y: t,
			z: n
		}, r));
	}
	pushCameraEyes(e) {
		let { rightEyeCamMm: t, leftEyeCamMm: n, timestampMs: r = Z(), gimbalPanDeg: i = 0, gimbalTiltDeg: a = 0, pictureUpright: o, light: s } = e;
		if (this.disposed || !Q(i, a)) return;
		this.tellLight(r, s), !this.gyro.active && this.cameraAngle !== void 0 && e.screenOrientationAngle !== void 0 && e.screenOrientationAngle !== this.cameraAngle && this.giveUp(), this.cameraAngle = e.screenOrientationAngle;
		let { widthMm: c, heightMm: l } = this.screenSize(), u = tn({
			x: (t.x + n.x) / 2,
			y: (t.y + n.y) / 2,
			z: (t.z + n.z) / 2
		}, {
			camera: this.config.get().camera,
			screenWidthMm: c,
			screenHeightMm: l,
			screenTiltDeg: this.tilt(),
			screenOrientationAngle: e.screenOrientationAngle ?? this.gyro.screenOrientationAngle,
			gimbalPanDeg: i,
			gimbalTiltDeg: a,
			pictureUpright: o,
			detectedDevice: this.device,
			...this.boxOffset
		});
		this.accept("camera", u, r);
	}
	pushGyro(e) {
		let { alpha: t, beta: n, gamma: r, timestampMs: i = Z() } = e;
		if (this.disposed || !Q(n, r, i) || t !== null && !Q(t)) return;
		let a = this.gyro.screenOrientationAngle, { screenOrientationAngle: o = a } = e;
		i - this.worldTurnMs < X && o === a || (this.worldTurnMs > -1e400 && o === a && this.gyro.rebase(sn(t, n, r, o)), this.worldTurnMs = -1e400, this.gyro.update(e, i, this.config.get().tracking.gyroRecenterSec), o !== a && this.lose(), this.useTurn(i));
	}
	useTurn(e) {
		e - this.worldTiltMs >= X && (this.tiltTarget = "gyro"), this.turnedMs = e, this.seeByTurn(e);
	}
	seeByTurn(e) {
		let { x: t, y: n, z: r } = this.gyro.parallaxEye(nt(this.screenSize().heightMm), this.config.get().tracking.gyroSensitivity), i = this.shiftSince(this.origin) ?? {
			x: 0,
			y: 0,
			z: 0
		};
		this.accept("gyro", V({
			x: t + i.x,
			y: n + i.y,
			z: r + i.z
		}), e);
	}
	pushWorldPose({ positionMm: e, quaternion: t, tiltDeg: n, posture: r, ambientLight: i, timestampMs: a = Z() }) {
		if (!(this.disposed || !Q(a) || a < this.worldMs)) {
			if (this.worldMs = a, r && this.gyro.tellPosture(r), i !== void 0 && Number.isFinite(i) && (this.ambientLight = Math.max(0, i)), e && Q(e.x, e.y, e.z)) {
				let t = {
					x: e.x,
					y: e.y,
					z: e.z
				};
				for (this.origin ??= t, this.places.push({
					ms: a,
					at: t
				}); this.places.length > 2 && this.places[0].ms < a - ed;) this.places.shift();
			}
			t && this.turnInWorld(t, a), n !== void 0 && Number.isFinite(n) && (this.worldTiltMs = a, this.setMeasuredScreenTilt(n)), this.gyro.active && this.useTurn(a);
		}
	}
	turnInWorld({ x: e, y: t, z: n, w: r }, i) {
		let a = Math.hypot(e, t, n, r);
		if (!(a > 1e-6 && a < 1e400)) return;
		let o = {
			x: e / a,
			y: t / a,
			z: n / a,
			w: r / a
		};
		i - this.worldTurnMs >= X && this.gyro.rebase(ln(o)), this.worldTurnMs = i, this.gyro.updateFromWorld(o, i, this.config.get().tracking.gyroRecenterSec);
	}
	forgetWorld() {
		this.anchorPlace = this.origin = this.ambientLight = null, this.places = [], this.worldMs = this.worldTiltMs = this.worldTurnMs = -1e400, this.gyro.tellPosture("unknown");
	}
	placeAt(e) {
		let { places: t } = this, n = t.findIndex((t) => t.ms >= e), r = t.at(n), i = t[n - 1];
		if (!r || n <= 0 || !i) return r?.at ?? null;
		let a = (e - i.ms) / (r.ms - i.ms), o = (e) => i.at[e] + (r.at[e] - i.at[e]) * a;
		return {
			x: o("x"),
			y: o("y"),
			z: o("z")
		};
	}
	shiftSince(e, t = this.places.at(-1)?.at ?? null, n = this.gyro.steadyQuaternion) {
		if (!e || !t) return null;
		let r = {
			x: e.x - t.x,
			y: e.y - t.y,
			z: e.z - t.z
		};
		if (this.worldTurnMs > -1e400) return I(F(n), I(cn, r));
		let i = (this.tiltShown ?? this.tilt()) * Math.PI / 180, a = Math.sin(i), o = Math.cos(i);
		return {
			x: r.x,
			y: r.y * o - r.z * a,
			z: r.y * a + r.z * o
		};
	}
	pushLost(e) {
		this.driver && (e === void 0 || this.eyeIsFrom(e)) && (this.filter.lost(), this.missing = this.driver, this.driver = this.raw = null);
	}
	eyeIsFrom(e) {
		let t = this.driver ?? this.missing;
		return t !== null && (ad(e) === t || e === "camera+gyro" && t === "gyro");
	}
	setMeasuredScreenSize(e, t) {
		Q(e, t) && e > 10 && t > 10 && (this.measured = {
			widthMm: e,
			heightMm: t
		});
	}
	setViewportBounds({ boxWidthMm: e, boxHeightMm: t, boxOffsetXMm: n = 0, boxOffsetYMm: r = 0 }) {
		this.setMeasuredScreenSize(e, t), this.setBoxOffset(n, r);
	}
	setBoxOffset(e, t) {
		Q(e, t) && (this.boxOffset = {
			boxOffsetXMm: e,
			boxOffsetYMm: t
		});
	}
	setDetectedDevice(e) {
		this.device = e;
	}
	get detectedDevice() {
		return this.device;
	}
	setMeasuredScreenTilt(e) {
		Number.isFinite(e) && (this.tiltTarget = id(e, -90, 90));
	}
	setRenderLagMs(e, t) {
		Number.isFinite(e) && (this.lagMs = id(e, 0, su)), t !== void 0 && Number.isFinite(t) && (this.cameraLagMs = id(t, 0, su));
	}
	setCalibratedSourceLagMs(e) {
		(e === null || Number.isFinite(e)) && (this.calibratedSourceLagMs = e === null ? null : id(e, 0, su));
	}
	sourceLagMs(e) {
		return e !== "camera" && e !== "external" ? 0 : this.calibratedSourceLagMs ?? (e === "camera" ? this.cameraLagMs : 0);
	}
	get renderLagMs() {
		return this.lagMs;
	}
	setLightModulator(e) {
		return this.lightModulator = e, () => {
			this.lightModulator === e && (this.lightModulator = null);
		};
	}
	tellLight(e, t) {
		t !== void 0 && Q(e, t) && this.lightModulator?.onFaceLight(e, t);
	}
	recenter() {
		this.missing && this.lose(), this.gyro.recenter(), this.origin = this.places.at(-1)?.at ?? null;
	}
	lose() {
		this.filter.lost(), this.leaveAnchor(), this.driver = this.missing = this.raw = null, this.heardMs = -1e400;
	}
	giveUp() {
		this.lose(), this.filter.giveUp();
	}
	leaveAnchor() {
		let e = this.shiftSince(this.anchorPlace);
		this.filter.rotate(this.gyro.turnSinceAnchor()), e && this.filter.shift(e), this.gyro.releaseAnchor(), this.anchorPlace = null;
	}
	accept(e, t, n) {
		let r = this.config.get();
		if (!$(r, e) || !Q(t.x, t.y, t.z, n) || !(t.z > td && Math.max(Math.abs(t.x), Math.abs(t.y), t.z) < nd) || this.driver && rd[e] < rd[this.driver] && n - this.heardMs < cu) return;
		let i = this.driver ?? this.missing;
		if (e === "gyro" && (i === "camera" || i === "external") && n - this.heardMs < 2e3) return;
		let a = e !== i, o = e === "camera" && $(r, "gyro") && this.gyro.active;
		if (!a && n <= this.heardMs) return;
		let s = n - this.sourceLagMs(e), c = e === "camera" ? this.placeAt(s) : null, l = o ? this.poseAt(s, t, c) : void 0;
		if (a) this.leaveAnchor();
		else {
			this.filter.rotate(this.gyro.turnSinceAnchor(l));
			let e = this.shiftSince(this.anchorPlace, c, l);
			e && this.filter.shift(e);
		}
		this.filter.sample(t, n, { fresh: a }) && (l ? this.gyro.anchorToCamera(t, l) : this.gyro.releaseAnchor(), this.anchorPlace = c, this.driver = e, this.missing = null, this.heardMs = n, this.raw = t);
	}
	poseAt(e, t, n) {
		let r = this.gyro.quaternionAt(e), i = this.gyro.steadyQuaternionAt(e), a = (e) => this.filter.distanceTo(t, this.gyro.turnSinceAnchor(e), this.shiftSince(this.anchorPlace, n, e) ?? {
			x: 0,
			y: 0,
			z: 0
		});
		return a(r) < a(i) ? r : i;
	}
	subscribe(e) {
		return this.listeners.add(e), () => {
			this.listeners.delete(e);
		};
	}
	tilt() {
		let { tiltMode: e, tiltDeg: t } = this.config.get().screen;
		return e !== "auto" || this.tiltTarget === null ? t : this.tiltTarget === "gyro" ? this.gyro.tiltDeg : this.tiltTarget;
	}
	roll() {
		return this.config.get().screen.tiltMode === "auto" ? this.gyro.rollDeg : 0;
	}
	worldPosition() {
		let e = this.places.at(-1)?.at, { origin: t } = this;
		return e && t ? {
			x: e.x - t.x,
			y: e.y - t.y,
			z: e.z - t.z
		} : null;
	}
	screenSize() {
		return s(this.config.get().screen, {
			aspect: this.aspect,
			measured: this.measured ?? this.deviceScreenSize()
		});
	}
	deviceScreenSize() {
		if (!this.device) return null;
		let { widthMm: e, heightMm: t } = this.device, { aspect: n } = this, r = (this.gyro.active || !n ? this.gyro.screenOrientationAngle % 180 != 0 : n.width > n.height != e > t) ? {
			widthMm: t,
			heightMm: e
		} : {
			widthMm: e,
			heightMm: t
		};
		if (!n) return r;
		let i = Math.min(r.widthMm / n.width, r.heightMm / n.height);
		return {
			widthMm: n.width * i,
			heightMm: n.height * i
		};
	}
	frame({ nowMs: e = Z(), viewportWidthPx: t = 0, viewportHeightPx: n = 0, worldWindowHeight: r, reducedMotion: i = !1 } = {}) {
		let { screen: a, tracking: o } = this.config.get();
		if (t > 0 && n > 0) {
			let e = this.aspect && this.aspect.width > this.aspect.height != t > n;
			this.aspect = {
				width: t,
				height: n
			}, e && this.missing && this.giveUp();
		}
		let { widthMm: s, heightMm: c } = this.screenSize();
		(this.driver === "camera" || this.driver === "external") && e - this.heardMs > X && this.lose(), e - this.worldMs > X && this.gyro.active && this.gyro.tellPosture("unknown"), this.gyro.advance(e), this.gyro.active && e - this.turnedMs > lu && this.seeByTurn(e);
		let l = this.drawnMs === null ? 0 : Math.max(0, e - this.drawnMs) / 1e3, u = this.tilt();
		this.drawnMs = e;
		let d = a.tiltMode === "auto" && this.tiltTarget === "gyro" ? du : uu;
		this.tiltShown = this.tiltShown === null ? u : this.tiltShown + (u - this.tiltShown) * K(l, d);
		let f = this.tiltShown, p = this.roll(), m = this.rollShown = this.rollShown === null ? p : this.rollShown + (p - this.rollShown) * K(l, du), h = o.predictionMs === "auto" ? this.lagMs + this.sourceLagMs(this.driver) : o.predictionMs, g = this.driver === "camera" || this.missing === "camera", _ = g && this.gyro.active ? this.gyro.turnSinceAnchor() : void 0, v = this.shiftSince(this.origin), y = this.filter.at(e + h, {
			screenHeightMm: c,
			tiltDeg: f,
			turn: _,
			shift: g && this.shiftSince(this.anchorPlace) || void 0,
			idleShift: v ?? void 0,
			still: o.idle === "still" || o.idle === "auto" && i
		});
		y.z = Math.max(td, y.z);
		let { projectionMatrix: b, viewMatrix: x, glassMatrix: S } = nu({
			eyeMm: y,
			screenWidthMm: s,
			screenHeightMm: c,
			tiltDeg: f,
			rollDeg: m,
			maxRoomLeanDeg: a.maxRoomLeanDeg,
			worldWindowHeight: r
		}), C = this.driver === "camera" && this.gyro.active && $(this.config.get(), "gyro"), w = {
			eye: y,
			rawEye: this.raw && { ...this.raw },
			tiltDeg: f,
			rollDeg: m,
			posture: this.gyro.posture,
			worldPositionMm: this.worldPosition(),
			screenShiftMm: v && {
				x: -v.x,
				y: -v.y,
				z: -v.z
			},
			ambientLight: this.ambientLight,
			screenWidthMm: s,
			screenHeightMm: c,
			seen: this.driver !== null,
			activeSource: C ? "camera+gyro" : this.driver ?? "idle",
			lookaheadMs: h,
			lightMultiplier: this.lightModulator?.multiplierAt(e) ?? 1,
			projectionMatrix: b,
			viewMatrix: x,
			glassMatrix: S,
			cssVars: au({
				eye: y,
				tiltDeg: f,
				screenWidthMm: s,
				screenHeightMm: c
			})
		};
		for (let e of [...this.listeners]) e(w);
		return w;
	}
};
export { nn as A, n as B, en as C, dt as D, P as E, st as F, p as G, h as H, it as I, l as J, i as K, ln as L, at as M, L as N, aa as O, rs as P, le as R, F as S, rt as T, u as U, y as V, m as W, f as X, o as Y, s as Z, N as _, ru as a, rn as b, tu as c, ss as d, dc as f, oa as g, nc as h, au as i, I as j, nt as k, nu as l, K as m, sd as n, iu as o, tc as p, t as q, od as r, dl as s, ou as t, cc as u, cn as v, V as w, sn as x, tn as y, ue as z };
