# window-box 組み込みガイド

window-box は、見る人の目の位置から「画面を窓とみなしたときの見え方」を計算します。目の位置を知る手段、計算、描画は分かれているので、Web ページにもネイティブアプリにも必要な部分だけを組み込めます。

- [Muse への取り付け方](#muse-への取り付け方)
- [1. アーキテクチャ](#1-アーキテクチャ)
- [2. スマートフォンのジャイロ](#2-スマートフォンのジャイロ)
- [3. Web サイトへの組み込み](#3-web-サイトへの組み込み)
- [4. ネイティブ／ハイブリッドアプリへの組み込み](#4-ネイティブハイブリッドアプリへの組み込み)
- [5. 設定の保存と設定画面](#5-設定の保存と設定画面)
- [6. Muse / AI コンパニオンへの組み込みパターン](#6-muse--ai-コンパニオンへの組み込みパターン)

## Muse への取り付け方

### 1. パッケージマネージャーから直接導入（npm / pnpm / bun）

```sh
npm install github:WANAB3/window-box
# または
pnpm add github:WANAB3/window-box
bun add github:WANAB3/window-box
```

ビルド済みの `dist/` を含むので、ビルドは不要です。Three.js 連携（`window-box/three`）を使う場合は `three`、カメラ顔トラッキングを使う場合は `@mediapipe/tasks-vision`（1.5 以降）をあわせて導入してください。

```sh
npm install three @mediapipe/tasks-vision
```

### 2. バンドラーなしの Muse / 組み込みサーバー（1ファイル読み込み）

[Releases（v0.1.0）](https://github.com/WANAB3/window-box/releases/tag/v0.1.0) または `dist/` の `window-box-standalone.mjs`（カメラ・Web Components 不要なら `window-box-headless.mjs`）を配置して `<script type="module">` で読み込むだけで動作します。

```html
<script type="module" src="./vendor/window-box-standalone.mjs"></script>
```

カメラで顔を追う場合は、MediaPipe のファイルも配置します。詳細は「[6. Muse / AI コンパニオンへの組み込みパターン](#6-muse--ai-コンパニオンへの組み込みパターン)」、概要は [`README.md`](../README.md) にあります。

## 1. アーキテクチャ

```mermaid
flowchart LR
  subgraph inputs[window-box/inputs]
    C[CameraInput]
    G[GyroInput]
    B[AppBridgeInput / StreamInput]
    P[PointerInput]
    L[LagMonitor]
    D[DeviceInput]
  end
  subgraph core[window-box/core]
    E[WindowBoxEngine]
    S[ConfigStore]
  end
  C & G & B & P -- push*() --> E
  L -- setRenderLagMs() --> E
  D -- setDetectedDevice() --> E
  C -- カメラの名前 --> D
  S --> E
  E -- FrameState --> W["window-box/components<br>&lt;window-box&gt;"]
  E -- FrameState --> T[window-box/three]
  E -- FrameState --> O[自前の描画]
  S <--> U["&lt;window-box-settings&gt;"]
```

| エントリーポイント | 担当 | 依存 |
|---|---|---|
| `window-box/core` | 幾何計算、ブレ補正、`WindowBoxEngine`、`ConfigStore`、`CONFIG_SCHEMA` | なし。DOM も使いません |
| `window-box/inputs` | センサーや外部からの値を `InputSink` に渡す `InputSource` の実装 | ブラウザー API。カメラだけ `@mediapipe/tasks-vision` |
| `window-box/components` | `<window-box>` と `<window-box-settings>` | DOM |
| `window-box/three` | `FrameState` を Three.js のカメラと部屋に反映。キャラクターの視線（`CompanionGazeController`） | `three` |
| `window-box` | core・inputs・components をまとめ、`<window-box>` にブラウザーの入力を自動でつなぐ | 上記（`three` を除く） |
| `window-box/headless` | `CameraInput` と `createBrowserSources` 以外の core・inputs と `CompanionGazeController` を一つのファイルにしたもの | なし |
| `window-box/standalone` | `window-box` のすべてと `CompanionGazeController` を一つのファイルにしたもの | カメラを始めるときだけ `@mediapipe/tasks-vision` |

`window-box/headless` の実体は `dist/window-box-headless.mjs` です。何も import せず、ファイル名も変わらないので、バンドラーを使わないページではこのファイルをコピーしてそのまま読み込めます（約 134 kB、gzip で約 41 kB）。`<window-box>` やカメラも使うなら、[`window-box/standalone`](#バンドラーなしで使う) の `dist/window-box-standalone.mjs`（約 205 kB、gzip で約 62 kB）にします。

```html
<script type="module">
  import { GyroInput, LagMonitor, WindowBoxEngine } from './vendor/window-box-headless.mjs';
</script>
```

入力の実装は次のとおりです。

| クラス | `kind` | 役割 |
|---|---|---|
| `CameraInput` | `camera` | `getUserMedia` の映像から顔を見つけ、両目の 3D 位置を求める |
| `GyroInput` | `gyro` | `deviceorientation` から端末の回転と画面の傾きを得る |
| `AppBridgeInput` | `external` | ネイティブアプリや親ページからの `message` を受け取る |
| `StreamInput` | `external` | 外部のトラッキングサーバーから SSE で受け取る |
| `PointerInput` | `pointer` | マウスやペンの位置を目の位置とみなす。指の操作は無視し、`allowTouch: true` で含める |
| `LagMonitor` | – | 描画してから見えるまでの遅れを測り、先読み時間に反映する |
| `DeviceInput` | – | 機種を特定し、前面カメラの位置と画面の実寸をエンジンに伝える |
| `GlowCalibrator` | – | 画面をわずかに明滅させ、顔に映る光からカメラの遅れを測る。自動では使われない |

`GlowCalibrator` は `attachToEngine()` でつなぎます。カメラには `measureLight: true` を渡し、描画の明るさには `FrameState.lightMultiplier` を掛けてください。測定が終わると、画面とカメラの遅れがエンジンに設定されます。カメラの遅れは、アプリが `light` 付きで視点を送る `'external'` でも先読みに加わります。独自の測定器は、`LightModulator` を実装して `engine.setLightModulator()` に渡します。

```ts
const camera = new CameraInput({ config: engine.config, measureLight: true });
const lag = new LagMonitor();
lag.attachToEngine(engine);
new GlowCalibrator().attachToEngine(engine, () => lag.ms);
```

エンジンは**一種類につき一つ**の入力を持ちます。`AppBridgeInput` と `StreamInput` はどちらも `external` なので、後から付けたほうが前のものを置き換えます。複数の入力が同時に届いたときは `external` > `camera` > `pointer` > `gyro` の順に優先し、上位の入力が 500 ms 途絶えると下位に切り替えます。`camera` と `external` は、3 秒届かなければ見る人がいなくなったとみなします。

### 座標系

長さは mm、角度は度、時刻は `performance.now()` のミリ秒です。

| 座標系 | 原点 | `+x` | `+y` | `+z` |
|---|---|---|---|---|
| 画面（`eye`） | 描画領域の中心 | 見る人から見て右 | 画面に沿って上 | 画面から見る人へ |
| カメラ（`rightEyeCamMm` など） | レンズ | 反転していない映像の右 | 映像の下 | レンズから遠ざかる方向 |

カメラは見る人と向かい合っているため、カメラ座標の右は見る人の左です。この変換と、画面に対するレンズの位置の補正はエンジンが行います。

`data-depth` だけは向きが逆で、**正が画面の奥、負が手前**です。

## 2. スマートフォンのジャイロ

ジャイロには三つの役割があります。画面の傾きの測定、カメラの補助、カメラなしでの視差です。

### 画面の傾きを自動で測る

`screen.tiltMode` が `'auto'` のとき、W3C の `DeviceOrientationEvent` の `beta`・`gamma` から重力に対する画面の傾きを求めます。

```text
up = (−cos β · sin γ,  sin β,  cos β · cos γ)   … 端末から見た「上」
tilt = atan2(up.z, hypot(up.x, up.y))
```

- `0°` は垂直、`90°` は机に水平に置いた状態、負の値は見る人の側へ倒れた状態です。
- 画面の法線と重力だけで決まるため、縦持ちでも横持ちでも同じ傾きなら同じ値になります。`beta` をそのまま使うと横持ちで破綻します。
- 部屋の床は `screen.maxRoomLeanDeg`（既定 90°）まで水平を保ち、それを超えると画面と一緒に傾きます。既定ではどの傾きでも床は水平です。
- 画面が見る人の側へ倒れているとき（負の値）は、寝転んで端末を上に掲げているとみなし、部屋も一緒に倒します。見え方は垂直のときと同じです。
- 画面の面内の回り（`FrameState.rollDeg`、±45° まで）も打ち消すので、端末を斜めに持っても床は水平です。箱に収まるのは 30° までなので、25° を超えた分は少しずつしか打ち消しません。机に置いたときや寝転んで見上げるときのように、回りに意味がない姿勢では 0 に近づきます。
- ジャイロがない間は `screen.tiltDeg` を使います。`tiltMode: 'fixed'` なら常に `tiltDeg` です。

部屋は大きさの変わらない箱です。寸法は窓の大きさだけで決まり（`computeRoomSize`）、傾き・回り・目の位置では変わりません。画面を寝かせていくと、窓だけが箱の中をまず上へ、それから奥へ動き、90° では天窓になって、底に床が見えます。窓の高さの 0.85 倍までの人物は、`computeTiltedGlassMatrices` の `standingDepth`（これも一定）に立たせれば、どの角度でもガラスのすぐ奥に収まります。斜めから覗くと顔が窓の外へ出ることがあるので、いつも見せたいなら `glassMatrix`・`viewMatrix` の窓を箱の中で動かします（デモの `demo/stage.ts` の `frameFigure`）。目の位置が分からない間は、机に向かう人の位置に合わせて、視点を画面の下端の側へ寄せます。

傾きの測定は視点の追跡とは別に働きます。`tracking.mode` が `'camera'` でも、`tiltMode` が `'auto'` ならジャイロを使います。

### 置き方の判定と手ブレの補正

`FrameState.posture` は端末の置き方です。

| 値 | 判定 | 傾きと回転の扱い |
|---|---|---|
| `'table'` | 約 0.35 秒静止していて、傾きが 72° 以上 | 固定する。0.5° を超えて変わったときだけゆっくり直す |
| `'stand'` | 同じく静止していて、傾きが 72° 未満 | 同上 |
| `'handheld'` | それ以外 | 震えを除く。意図して傾けた動きにはすぐ追従する |
| `'unknown'` | ジャイロの値がまだない | – |

静止は `deviceorientation` の回転の速さで判定し、`devicemotion` があればその回転と加速度も使います。`devicemotion` が拒否されても判定は働きます。静止した端末のイベントを止めるブラウザーもあるので、`GyroTracker` を直接使うときは描画のたびに `advance(nowMs)` を呼んでください。`WindowBoxEngine` は自動で呼びます。

手の震えは往復するので、平均の速さはほぼ 0 です。これを使って、意図した回転と区別します。描画には震えを除いた姿勢（`steadyQuaternion`）を使い、測ったままの姿勢は `quaternion` で得られます。両者の差は 2.5° を超えません。

### 持ち方に合わせてカメラの位置を回す

`camera.base` が `'auto'` のとき、`camera.place` とオフセットは**端末を自然な向きで持ったとき**の位置です。端末を回すと、`screen.orientation.angle` に合わせてレンズの位置も回ります。`place: 'top'` の場合は次のようになります。

| `screen.orientation.angle` | 端末の上端 | レンズの位置 |
|---|---|---|
| `0` | 上 | 上 |
| `90` | 左 | 左 |
| `180` | 下 | 下 |
| `270` | 右 | 右 |

`getUserMedia` や ARKit の映像は、端末を横にすると OS が正立させて渡します。この場合は `pictureUpright: true` を付け、レンズの位置だけを回します。`CameraInput` はこれを自動で行います。外付けカメラのように画面と一緒に回らないものは、`base` を `'down'` などに固定してください。

### 機種からカメラの位置と画面の実寸を決める

`camera.place` の既定値 `'auto'` は、特定した機種の前面カメラの位置を使います。`screen.sizeMode` が `'auto'` なら、画面の実寸も機種の画素密度から決まります。`<window-box>` がページの一部だけを占めていても、画面全体の「1 mm あたりの CSS ピクセル数」から計算するので、その部分の実寸が分かります。

位置は端末を自然な向きに持ったときのものです。新しい iPad のカメラは長辺にあり、縦に持つと右、横（`angle` が 90）に持つと上に来ます。

| 端末 | 位置 | 手がかり |
|---|---|---|
| iPhone | `top` | 画面のポイント数。X・XS・11 Pro と 12 mini・13 mini は同じ 375×812 なので、ノッチの高さ（セーフエリア）で分ける |
| iPad（第9世代まで）、mini（第6世代以降）、Air 第3世代、Pro 10.5・11 インチ（M2 まで） | `top` | 画面のポイント数 |
| iPad Pro 11・13 インチ（M4 以降） | `right` | 画面のポイント数 |
| 820×1180 の iPad（Air 第4・5世代、第10世代・A16、Air 11 インチ） | 開くまで `right` | カメラの名前 |
| 1024×1366 の iPad（Pro 12.9 インチ、Air 13 インチ） | 開くまで `top` | カメラの名前、または 90 Hz 以上の表示 |
| Android のスマートフォン | `top`。Pixel 4a〜5a、Nothing Phone (1) などは `top-left` | UA Client Hints か User-Agent の機種名 |
| Android のタブレット | 横向きが自然な端末は `top`、縦向きが自然な Galaxy Tab は `right` | 機種名と `screen.orientation` |

どの端末でも、表示した時点で分かる範囲の値を使い、手がかりが増えると更新します。許可を求めることはありません。`DetectedDeviceProfile.confidence` が確かさを表します。

| 値 | 意味 |
|---|---|
| `exact` | 機種か、画面とカメラが同じ機種のグループまで特定できた |
| `ambiguous` | カメラの位置か画面の大きさが違う機種の可能性が残る。`noteJa`・`noteEn` に内容がある |
| `heuristic` | 一覧にない端末。よくある寸法で推定した |

限界もあります。

- カメラの名前に「Landscape」や「横向き」があれば長辺、820×1180 の iPad で「FaceTime HD」があれば短辺（Air 第4世代）と判断します。「Front Camera」「前面カメラ」「Front Ultra Wide Camera」はどの iPad でもありうるので、`ambiguous` のままです。iPad Air（第5世代）はこれに当たるので、`place` に `'top'` を選ぶ必要があります。
- Safari は 120 Hz の iPad でも既定では毎秒 60 回しか描画しないため、60 Hz という測定結果は機種の判断に使いません。
- 768×1024 の iPad mini（第5世代まで）は、9.7 インチの iPad と区別できません。
- iPhone の「拡大表示」では画面のポイント数が変わり、別の機種とみなすことがあります。
- iPad の「スペースを拡大」でもポイント数が変わります。一覧にないポイント数の iPad は、縦横比から 11 インチか 13 インチの画面と推定します（`heuristic`）。カメラは長辺とみなします。
- Android のブラウザーが PC 版サイトを要求していると、特定できないことがあります。
- ブラウザーは、ページが画面のどこにあるかを教えません。`<window-box>` はページの中央を画面の中央とみなすので、アドレスバーやツールバーの厚みが上下で違うと、その差の半分だけカメラの位置がずれます。全画面では正確です。iPad の Split View のようにページが画面の片側にあるときは、大きくずれます。

画面の一部だけに描く場合も、カメラの位置は画面全体から求めます。`<window-box>` はページの中での位置を描画のたびに調べ、スクロールしても本物のカメラを基準にします。エンジンを直接使う場合は、描画領域の大きさと、画面の中央から描画領域の中央までのずれを渡します。渡さなければ、描画領域は画面の中央にあるとみなします。

```ts
engine.setViewportBounds({ boxWidthMm: 65, boxHeightMm: 70, boxOffsetXMm: 0, boxOffsetYMm: -35 }); // 右と上が正
```

位置を `'auto'` 以外にすると、機種のカメラの値は使わず、描画領域の端から測ります。`'auto'` のまま `besideMm`・`offsetXMm`・`offsetYMm`・`fovDeg` を既定値から変えると、変えた項目だけが機種の値より優先されます。

`<window-box>` は自動で検出します。エンジンを直接使うブラウザーのページでは、`DeviceInput` をつなぎます。

```ts
import { createBrowserSources } from 'window-box/inputs';

const suite = createBrowserSources({ config: engine.config });
suite.device.attachToEngine(engine);
suite.device.subscribe(profile => console.log(profile?.name, profile?.confidence));
```

`CameraInput` を単独で使うときは、同じ `DeviceInput` を `device` に渡すと、カメラの名前と画角も反映されます。一度だけ調べるなら `detectBrowserDeviceSync()` か `await detectBrowserDevice()` を使います。

ネイティブアプリは機種の識別子を知っているので、表示した時点で正確に特定できます。`matchDeviceProfile()` は DOM を使いません。

```ts
import { matchDeviceProfile } from 'window-box/core';

engine.setDetectedDevice(matchDeviceProfile({ appleMachineId: 'iPad16,3' }));                       // iOS: utsname.machine
engine.setDetectedDevice(matchDeviceProfile({ model: 'SM-S928B', screenWidthPt, screenHeightPt }));  // Android: Build.MODEL、dp
```

WebView のページには `window-box:device` で送ります。`<window-box>` では、アプリが伝えた機種がブラウザーの検出より優先されます。

### カメラとジャイロを融合する

カメラは絶対位置を測れますが、毎秒 30〜60 回で、処理の遅れもあります。手持ちでは、頭が止まっていても端末の揺れで画面から見た目の位置が動くため、カメラだけでは揺れに遅れて景色が泳ぎます。

`tracking.mode` が `'camera+gyro'` または `'auto'` のときは、次のように補います。

1. ジャイロの姿勢を四元数で 600 ms 分だけ記録しておく。
2. カメラの測定が届いたら、**撮影された時刻**の姿勢と組にして基準にする。
3. 描画のたびに、基準からいままでの端末の回転を目の位置に掛ける。

端末の回転はジャイロの速さで、頭の移動はカメラの精度で反映されます。このとき `FrameState.activeSource` は `'camera+gyro'` です。

### カメラなしで動かす

カメラの許可が得られない、顔が見えない、測定が途絶えた、のいずれでも、ジャイロだけの視差に切り替わります。頭は動いていないとみなし、端末の回転を目の移動に置き換えます。

| 設定 | 働き |
|---|---|
| `tracking.gyroSensitivity` | 端末を回したときの動きの大きさ。既定 `1` |
| `tracking.gyroRecenterSec` | いまの持ち方が正面になるまでの時間。既定 `8` 秒、`0` で戻らない |
| `recenter()` | いまの持ち方をすぐ正面にする |

ジャイロだけでは頭の位置や距離は分からず、目までの距離は画面の高さから推定した値になります。

コンパスがない端末や加速度センサーだけのアプリでは、`alpha` を `0` ではなく `null` にしてください。`0` は「北を向いている」という意味になり、画面が垂直に近いときに `gamma` が大きく跳ぶと、端末が急に回ったように見えます。`null` なら重力の向きだけから姿勢を求めるので、滑らかに動きます。

### 許可の求め方

iOS Safari は、ジャイロと加速度センサーの許可を**ユーザーの操作の中から**求める必要があります。タップの処理で最初に `requestPermissions()` を呼んでください。その前に `await` を挟むと操作の扱いが切れ、拒否されることがあります。

```ts
startButton.addEventListener('click', async () => {
  const { motion, camera } = await box.requestPermissions();
  // どちらも 'granted' | 'denied' | 'unsupported' | 'not-needed'
  if (camera !== 'granted' && motion === 'granted') showMessage('ジャイロで動かします');
});
```

いまの設定で使わないセンサーの許可は求めず、`'not-needed'` を返します。たとえば `tracking.mode` が `'gyro'` ならカメラを、`'camera'` で `tiltMode` が `'fixed'` ならジャイロを求めません。独自の入力で同じ判断をするには、`engineNeedsSource(config, 'camera')` を使います。

`camera` が `'granted'` でも、顔認識モデルの読み込みはその後に続きます。動き始めたことは `wb-source-change`、読み込みやカメラの失敗は `wb-source-error` で分かります。失敗した後は、もう一度 `requestPermissions()` を呼ぶとやり直せます。

`window-box` を import した `<window-box>` は、既定の `'auto'` では、表示しただけでカメラの許可を求めることはありません。始まり方は `tracking.mode` で変わります。

| `tracking.mode` | カメラが始まるとき |
|---|---|
| `'auto'`（既定） | すでに許可されていれば表示した時点。それ以外は `requestPermissions()` を呼んだとき |
| `'camera'`・`'camera+gyro'` | 表示した時点、またはこのモードに切り替えた時点。未許可ならブラウザーがその場で許可を求める |
| それ以外 | 使わない |

許可の状態を調べられないブラウザーでは、未許可とみなして待ちます。`phone-handheld` などのプリセットは `'camera+gyro'` にするので、最初から指定すると表示した時点で許可を求めます。待っている間もポインターやジャイロでは動きます。`show-permission-button` を付けると、許可が必要な間だけ窓の中にボタンが出ます。

`CameraInput` を直接使う場合の既定は、`start()` ですぐに許可を求める動作です。待たせるには `deferUntilGranted: true` を渡します。モードの切り替えにも反応させるには、`config` に関数ではなく `ConfigStore` を渡してください。`start()` に失敗すると例外になり、`onError` を渡していれば代わりに `onError` で伝わります。どちらの場合もカメラは待機し、次の `requestPermission()` か `start()` でやり直します。

`CameraInput.state` は `stopped`・`deferred`・`opening`・`running`・`failed` のいずれかです。ブラウザーへの問い合わせは常に一つで、その間に重なった `start()` と `requestPermission()` は同じ結果を共有します。カメラが同時に二つ開くことはありません。

カメラもジャイロも**セキュアコンテキスト**（HTTPS か `localhost`）でしか使えません。PC の開発サーバーに LAN の IP アドレスで `http://` 接続したスマートフォンでは動かないため、HTTPS のトンネルなどを使ってください。iframe に入れる場合は、親ページで許可を渡します。

```html
<iframe src="https://example.com/window" allow="camera; gyroscope; accelerometer"></iframe>
```

## 3. Web サイトへの組み込み

### HTML だけで使う

```html
<script type="module">
  import 'window-box';
</script>

<style>
  window-box { display: block; height: 60svh; }
  window-box > [data-depth] { display: grid; place-items: center; }
</style>

<window-box id="box" room="box" persist-key="my-site.window-box">
  <div data-depth="180"><img src="/moon.webp" alt=""></div>
  <div data-depth="90"><article>奥のカード</article></div>
  <div data-depth="0"><h2>ガラスの上の見出し</h2></div>
  <div data-depth="-30"><strong>手前のバッジ</strong></div>
</window-box>

<button type="button" id="start">カメラ・ジャイロを開始</button>
<window-box-settings for="box"></window-box-settings>

<script type="module">
  const box = document.querySelector('#box');
  document.querySelector('#start').addEventListener('click', () => box.requestPermissions());
</script>
```

`data-depth` を付けた要素は、窓と同じ大きさの層になります。中身はその中に配置してください。層の大きさを変えると、移動量は層の大きさに対する割合なので奥行きがずれます。

| 属性 | 設定・値 |
|---|---|
| `preset` | `desktop-monitor`・`laptop`・`phone-handheld`・`tablet-stand`・`flat-table` |
| `mode` | `tracking.mode` |
| `smoothing` | `tracking.smoothing` |
| `camera-place`・`camera-base`・`camera-mount` | `camera.place`・`camera.base`・`camera.mountFrame` |
| `tilt-mode`・`screen-tilt` | `screen.tiltMode`・`screen.tiltDeg` |
| `screen-diagonal` | `screen.diagonalInches`。`sizeMode` も `diagonal` になる |
| `screen-width-mm`・`screen-height-mm` | `screen.widthMm`・`screen.heightMm`。両方そろうと `sizeMode` も `manual` になる |
| `room` | `box`（箱）・`grid`（格子）・`none`（なし） |
| `persist-key` | 設定を `localStorage` に保存するときのキー。保存した設定は属性より優先される |
| `disabled` | 描画と入力を止める |
| `show-permission-button` | 許可が必要なとき、窓の中に許可ボタンを出す |

| イベント | `detail` |
|---|---|
| `wb-frame` | 描画のたびの `FrameState` |
| `wb-source-change` | `{ activeSource, seen }` |
| `wb-source-error` | 入力を開始できなかったときや、途中で止まったときの `{ error, kind }`。`preventDefault()` でコンソールの警告を止められる |

画面に出ていない `<window-box>` には `disabled` を付けてください。カメラも止まります。

配色は CSS 変数で変えます。共通は `--wb-bg`・`--wb-text`・`--wb-accent`・`--wb-radius`、設定画面の枠線は `--wb-border`、箱は `--wb-room-back`・`--wb-room-wall`・`--wb-room-floor`・`--wb-room-ceiling` です。箱の奥行き `--wb-room-depth` は窓の高さに対する比で、既定は `0.95` です。

### カメラの読み込み元とプライバシー

`CameraInput` は `@mediapipe/tasks-vision` を使い、映像を端末の中だけで処理します。ただし次の通信があります。

- MediaPipe は利用状況の統計を Google に送ります。利用者への説明と同意の取得はアプリの責任です。
- 顔のモデルは Google のサーバーから、Wasm は MediaPipe の CDN から読み込みます。`modelAssetUrl` と `wasmBaseUrl` で、自分のサーバーに変えられます。`@mediapipe/tasks-vision` は 1.5 以降が必要です。

顔のモデルは、一度読み込むとブラウザーの `CacheStorage`（`window-box-assets-v1`）に残り、次からは通信しません。同じ URL のまま中身を替えたときは `caches.delete('window-box-assets-v1')` で消してください。HTTPS か `localhost` 以外のページと、プライベートブラウズでは残りません。

`wasmBaseUrl` を指定すると、約 14 MB の Wasm も同じ場所に残ります。こちらはカメラを始めるたびに `HEAD` で `ETag`（なければ `Last-Modified`）を確かめ、変わったときだけ読み込み直します。どちらも返さないサーバーでは毎回読み込みます。`@mediapipe/tasks-vision` を更新したら、Wasm のフォルダーも同じ版に置き換えてください。別のオリジンに置くときは CORS の許可が必要で、`ETag` で確かめるには `Access-Control-Expose-Headers: ETag` も要ります。

映像そのものは送信しません。統計も含めて通信を一切なくすには、`camera.detector` に自前の `FaceLandmarkDetector` を渡します。この場合、MediaPipe は読み込まれません。

自分のサーバーから配信する場合や、入力を選ぶ場合は、`<window-box>` の既定の入力を差し替えます。

```ts
import { createBrowserSources, WindowBoxElement } from 'window-box';

WindowBoxElement.registerDefaultSources(({ element, engine, device, onSourceError }) => {
  const suite = createBrowserSources({
    config: element.configStore,
    device, // カメラの名前から分かったことを <window-box> に伝える
    camera: {
      deferUntilGranted: true, // 'auto' では許可されるまで待つ
      wasmBaseUrl: '/mediapipe/wasm',
      modelAssetUrl: '/mediapipe/face_landmarker.task', // 配列にすると、最初に見つかったものを使う
      onError: error => onSourceError(error, 'camera'), // 失敗を wb-source-error で伝え、やり直せるようにする
    },
    pointer: { element },
  });
  suite.lag.attachToEngine(engine);
  return {
    ...suite,
    onFrameDrawn(beganMs) {
      suite.lag.drawn(beganMs);
      return suite.lag.pause();
    },
  };
});
```

`FaceLandmarkDetector` は、MediaPipe と同じ並びの 468 点か 478 点を返すものなら、どのライブラリでも作れます。各点の `z`（奥行き）か、`{ landmarks, headTransform }` で頭の回転（MediaPipe の `facialTransformationMatrixes[0].data` と同じ並び）も返すと、横を向いた顔でも位置が安定します。

顔がカメラから 25° 以上それると、視点は両目の中間から、頭の中心をもとにした位置へ少しずつ移ります。75° で完全に切り替わります。横顔では目の位置と大きさが読み取りにくく、そのまま使うと奥行きが揺れるためです。

### CSS だけで奥行きを付ける

`<window-box>` の中では、`FrameState.cssVars` の値を CSS 変数として使えます。

```css
.shine { background-position: var(--wb-origin-x) var(--wb-origin-y); }
```

| 変数 | 内容 |
|---|---|
| `--wb-eye-x`・`--wb-eye-y`・`--wb-eye-z` | 目の位置（mm、単位なし） |
| `--wb-screen-width`・`--wb-screen-height` | 窓の大きさ（mm、単位なし） |
| `--wb-tilt` | 画面の傾き（`deg`） |
| `--wb-origin-x`・`--wb-origin-y` | 目の正面にあたる窓の上の点（`%`） |
| `--wb-perspective` | 窓の高さを 1 とした目の距離 |

### Three.js で部屋を描く

`room="none"` にして `<canvas>` を入れ、`wb-frame` のたびに描きます。描画ループを別に作る必要はありません。

```html
<window-box id="box" room="none"><canvas></canvas></window-box>
```

```ts
import * as THREE from 'three';
import 'window-box';
import { applyFrameToThreeCamera, createThreeWindowRoom } from 'window-box/three';

const box = document.querySelector('window-box')!;
const canvas = box.querySelector('canvas')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.localClippingEnabled = true; // 画面から手前へ出る部屋の部分を切り取る

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
const room = createThreeWindowRoom(); // 壁、床、照明
scene.add(room.group);

const figure = new THREE.Mesh(new THREE.SphereGeometry(20), new THREE.MeshStandardMaterial({ color: 0xf3a63a }));
figure.position.set(0, 20, -60); // 床の上、奥へ 60 mm
scene.add(figure);

box.addEventListener('wb-frame', ({ detail: state }) => {
  const width = box.clientWidth, height = box.clientHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(width, height, false);
  room.update(state, width / height);
  applyFrameToThreeCamera(camera, state, room.glassGroup);
  renderer.render(scene, camera);
});
```

`camera.updateProjectionMatrix()` は呼ばないでください。画面の中心から外れた目の投影が、左右対称のものに戻ってしまいます。画面を傾けたときに手前へはみ出す自作の物は、材質の `clippingPlanes` に `room.clippingPlane` を入れると切り取られます。

部屋の壁は、どの姿勢でも同じ場所にあります。`width` と `depth` で寸法を決めることもできますが、`computeRoomSize` の値より小さいと、窓が壁の外へ出る姿勢があります。

部屋の寸法をメートルなどで決めたいときは、`createThreeWindowRoom({ windowHeight: 2 })` のように窓の高さをその単位で渡します。`room.roomGroup` と `room.glassGroup` の子はその単位で置けます。`scene` に直接入れるものは mm のままです。

`<window-box>` の世界の単位は mm です。原点は床の高さで窓の下端の真下、`+y` が上、`+z` が見る人の側です。ガラスに付けたいものは、ガラスの中心を原点とする `state.glassMatrix` で置きます。目の位置を世界座標にすると、物を見る人に向けられます。

```ts
const eye = new THREE.Vector3(state.eye.x, state.eye.y, state.eye.z)
  .applyMatrix4(new THREE.Matrix4().fromArray(state.glassMatrix));
head.lookAt(eye);
```

キャラクターの目と首を自然に動かすには [`CompanionGazeController`](#threejs--vrm) を使います。影、視線、前後に浮かぶ物を含む例は、リポジトリの `demo/diorama.ts` にあります。

## 4. ネイティブ／ハイブリッドアプリへの組み込み

| アプリ | 方法 |
|---|---|
| JavaScript で描画する（React Native、Worker、独自の WebGL/WebGPU） | [エンジンを直接使う](#エンジンを直接使う) |
| WebView に表示し、目や姿勢はネイティブで測る | [`AppBridgeInput` に送る](#webview-のページ) |
| WebView に表示し、測定もブラウザーに任せる | [3 章](#3-web-サイトへの組み込み)と同じ。アプリ側で WebView のカメラ権限を許可する |

### エンジンを直接使う

`window-box/core` は DOM を使わないので、JavaScript が動けばどこでも使えます。入力は `push*()` で渡し、描画のたびに `frame()` を呼びます。

```ts
import { ConfigStore, WindowBoxEngine } from 'window-box/core';

const store = new ConfigStore();
store.applyPreset('phone-handheld');
const engine = new WindowBoxEngine({ store });
engine.setMeasuredScreenSize(65, 141); // 描画領域の実寸（mm）

// 端末の回転。角度と向きは W3C の deviceorientation と同じ
engine.pushGyro({ alpha, beta, gamma, screenOrientationAngle: 0 });

// カメラで測った両目（カメラ座標、mm）
engine.pushCameraEyes({ rightEyeCamMm, leftEyeCamMm, pictureUpright: true });

// 顔を見失ったとき
engine.pushLost('camera');

function draw() {
  const { projectionMatrix, viewMatrix, glassMatrix, eye } = engine.frame({
    viewportWidthPx: width, viewportHeightPx: height,
  });
  // 行列は列優先の Float32Array。そのまま uniformMatrix4fv に渡せる
  requestAnimationFrame(draw);
}
draw();
```

- `push*()` だけを使うなら `engine.start()` は不要です。`attachSource()` した入力を動かすときに呼びます。
- 目の位置が画面の座標で分かっているなら `pushScreenEyes({ x, y, z })` を使います。この値は `external` として扱われ、`tracking.mode` が `'auto'` か `'external'` のときだけ反映されます。`phone-handheld` などのプリセットは `'camera+gyro'` にするので、`store.update({ tracking: { mode: 'auto' } })` を続けてください。
- 描画をやめるときは `engine.dispose()` を呼びます。渡した `store` はその後も使えます。

**React Native**: `rAF` と GL の描画の中で上のコードを使います。姿勢は、四元数や回転行列から [W3C の角度への変換](#回転行列から-w3c-の角度へ)で求めてください。センサーライブラリの「pitch / roll / yaw」は、名前が似ていても軸の順序や単位が違うことがあります。

**Web Worker**: `OffscreenCanvas` と一緒に Worker に置けます。`performance.now()` の起点はページと Worker で違うので、時刻を渡すときは変換します。

```ts
// ページ
worker.postMessage({ ...sample, epochMs: performance.timeOrigin + performance.now() });
// Worker
onmessage = ({ data: { epochMs, ...sample } }) =>
  engine.pushGyro({ ...sample, timestampMs: epochMs - performance.timeOrigin });
```

**WebGPU**: `projectionMatrix` の奥行きは WebGL の −1〜1 です。WebGPU の 0〜1 には次のように直します。

```ts
function toWebGpuDepth(projection: Float32Array): Float32Array {
  const m = projection.slice();
  for (let i = 0; i < 16; i += 4) m[i + 2] = (m[i + 2] + m[i + 3]) / 2;
  return m;
}
```

### WebView のページ

ネイティブ側で測るなら、ページには `AppBridgeInput` だけをつなぎます。`window-box` を import するとブラウザーのカメラやジャイロもつながるので、`window-box/components` と `window-box/inputs` を使います。

```html
<window-box id="box" mode="auto"></window-box>
<script type="module">
  import 'window-box/components';
  import { AppBridgeInput } from 'window-box/inputs';

  const box = document.querySelector('#box');
  const bridge = new AppBridgeInput({ configStore: box.configStore });
  await box.engine.attachSource(bridge);
  // ageMs を撮影の瞬間から数えるなら、カメラの遅れの既定値（40 ms）を二重に引かないようにする
  box.engine.setRenderLagMs(NaN, 0);

  // 設定が変わったらアプリに保存してもらう
  box.configStore.subscribe(config => bridge.notifyHost({ type: 'window-box:config', config }));
  bridge.notifyHost({ type: 'window-box:ready', config: box.configStore.toJSON() });
</script>
```

> [!IMPORTANT]
> `AppBridgeInput` は `tracking.mode` にかかわらずメッセージを受け取るので、`window-box:config` と `window-box:screen` はいつでも届きます。ただし `window-box:eyes` が視点を動かすのは、`'auto'` か `'external'` のときだけです。`window-box:eyes` を送るアプリが `phone-handheld` などのプリセットを適用するときは、同じ `patch` に `tracking: { mode: 'auto' }` を含めてください。

### メッセージ形式

ページの `window` に `message` イベントとして届けます。必須でない項目には `?` を付けています。

| `type` | 項目 | 内容 |
|---|---|---|
| `window-box:eyes` | `x`, `y`, `z`, `ageMs?`, `timestampMs?`, `tiltDeg?`, `confidence?`, `light?` | 両目の中心。画面座標 |
| `window-box:camera-eyes` | `rightEyeCamMm`, `leftEyeCamMm`, `ageMs?`, `timestampMs?`, `gimbalPanDeg?`, `gimbalTiltDeg?`, `screenOrientationAngle?`, `pictureUpright?`, `light?` | 両目。それぞれ `{ x, y, z }`、カメラ座標 |
| `window-box:gyro` | `alpha?`, `beta`, `gamma`, `screenOrientationAngle?`, `rotationRateDegPerSec?`, `linearAcceleration?`, `ageMs?`, `timestampMs?` | W3C と同じ端末の回転と、その速さ、重力を除いた加速度（m/s²）。方位が分からなければ `alpha` は `null` か省略 |
| `window-box:world-pose` | `positionMm?`, `quaternion?`, `tiltDeg?`, `posture?`, `ambientLight?`, `ageMs?`, `timestampMs?` | AR で求めた端末の位置と姿勢。[表裏両カメラの同時利用](#表裏両カメラの同時利用)を参照 |
| `window-box:lost` | `source?` | 見る人がいなくなった |
| `window-box:screen` | `widthMm`, `heightMm`, `tiltDeg?` | 描画領域の実寸 |
| `window-box:device` | `appleMachineId?`, `model?`, `naturalOrientation?`, `screenWidthPt?`, `screenHeightPt?` | 端末の機種。iOS は `appleMachineId`、Android は `model` と画面全体の dp |
| `window-box:config` | `patch` | `ConfigStore.update()` に渡す設定の一部 |

- 長さは mm、角度は度です。ARKit などのメートルは 1000 倍してください。
- `timestampMs` は WebView の `performance.now()` の時刻です。ネイティブの時計とは起点が違うので、測ってから何ミリ秒たったかを `ageMs` で渡します。どちらもなければ、届いた時刻とみなします。
- `tiltDeg` は `screen.tiltMode` が `'auto'` のときに使われます。`window-box:screen` で送れば、目の位置を待たずに反映されます。ジャイロを送るなら不要です。
- `window-box:screen` を一度送ると、`<window-box>` は CSS ピクセルからの推定をやめます。回転や大きさの変更のたびに送り直してください。
- `screenOrientationAngle` は `0`・`90`・`180`・`270` のいずれかで、省略するとページの `screen.orientation.angle` を使います。`90` は端末の上端が見る人の左にある持ち方です。
- 目は毎秒 30〜60 回、ジャイロは 60 回程度送ります。目が動いていなくても送り続けてください。3 秒途絶えると、見る人がいなくなったとみなします。

どのプラットフォームでも、最終的に次の JavaScript を実行します。値は文字列連結ではなく、必ず JSON エンコーダーで作ってください。オブジェクトのほか、その JSON 文字列も受け付けます。

```js
window.postMessage({ type: 'window-box:eyes', x: 12.5, y: -30, z: 420, ageMs: 18 }, '*');
```

ページから `notifyHost()` で送ったメッセージは、`WindowBoxHost.postMessage`（Flutter、Android）、`webkit.messageHandlers.WindowBoxHost`（iOS）、`ReactNativeWebView.postMessage` のうち、最初に見つかったものに届きます。iOS にはオブジェクト、ほかには JSON 文字列で渡ります。iOS のハンドラー名は `channelName` で変えられます。

### 回転行列から W3C の角度へ

iOS と Android のセンサーは、どちらも端末の軸を `+x` 右、`+y` 上、`+z` 画面の外として扱い、W3C と一致します。端末座標から地球座標（`z` が上）への回転行列を `R` とすると、次の式で変換できます。

```text
alpha = atan2(−R12, R22)
beta  = asin(R32)
gamma = atan2(−R31, R33)
```

`gamma` は W3C の範囲（±90°）を超えることがありますが、同じ回転を表すのでそのまま渡せます。Android の `getRotationMatrixFromVector` は `R` を返します。iOS の `CMRotationMatrix` は逆向き（地球から端末）なので、行と列を入れ替えて読みます。

### Flutter（`webview_flutter`）

`webview_flutter` と `sensors_plus` を使う例です。前面カメラでの目の測定には任意の顔認識ライブラリを使い、結果を `eyes()` に渡します。

```dart
import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:sensors_plus/sensors_plus.dart';
import 'package:webview_flutter/webview_flutter.dart';

/// Sends to the AppBridgeInput of the page.
class WindowBoxBridge {
  WindowBoxBridge(this._controller);

  final WebViewController _controller;

  Future<void> _post(String type, Map<String, Object?> fields) {
    final message = jsonEncode({
      'type': 'window-box:$type',
      for (final MapEntry(:key, :value) in fields.entries)
        if (value != null) key: value,
    });
    return _controller.runJavaScript("window.postMessage($message, '*');");
  }

  /// The middle between the eyes in the screen frame: millimetres from the middle of the view,
  /// +x right, +y up, +z out of the glass.
  Future<void> eyes(double x, double y, double z, {int? ageMs, double? tiltDeg, double? confidence}) =>
      _post('eyes', {'x': x, 'y': y, 'z': z, 'ageMs': ageMs, 'tiltDeg': tiltDeg, 'confidence': confidence});

  Future<void> lost() => _post('lost', {});

  /// The angles of a W3C deviceorientation event, in degrees. [alpha] is null where nothing tells the heading: 0 would
  /// mean north. Without an angle of the screen the page's own counts.
  Future<void> gyro(double? alpha, double beta, double gamma, {int? screenOrientationAngle}) =>
      _post('gyro', {'alpha': alpha, 'beta': beta, 'gamma': gamma, 'screenOrientationAngle': screenOrientationAngle});

  /// The physical size of the web view.
  Future<void> screen(double widthMm, double heightMm, {double? tiltDeg}) =>
      _post('screen', {'widthMm': widthMm, 'heightMm': heightMm, 'tiltDeg': tiltDeg});

  Future<void> config(Map<String, Object?> patch) => _post('config', {'patch': patch});
}

class WindowBoxView extends StatefulWidget {
  const WindowBoxView({super.key, required this.page, required this.pixelsPerInch, this.orientation, this.savedConfig, this.onConfig});

  final Uri page;

  /// Physical pixels per inch of this device. Flutter does not know it: ask the platform or a table of models.
  final double pixelsPerInch;

  /// [alpha, beta, gamma, screenOrientationAngle], from an EventChannel that the Swift or Kotlin code below feeds.
  /// Without it the accelerometer tells the tilt, but not how the device turns about the vertical.
  final Stream<List<num>>? orientation;
  final Map<String, Object?>? savedConfig;
  final ValueChanged<Map<String, Object?>>? onConfig;

  @override
  State<WindowBoxView> createState() => _WindowBoxViewState();
}

class _WindowBoxViewState extends State<WindowBoxView> {
  late final WebViewController _controller;
  late final WindowBoxBridge bridge;
  final _subscriptions = <StreamSubscription<Object?>>[];
  Size? _size;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..addJavaScriptChannel('WindowBoxHost', onMessageReceived: _receive)
      ..loadRequest(widget.page);
    bridge = WindowBoxBridge(_controller);
  }

  void _receive(JavaScriptMessage message) {
    final data = jsonDecode(message.message) as Map<String, Object?>;
    switch (data['type']) {
      case 'window-box:ready':
        _start();
      case 'window-box:config':
        widget.onConfig?.call(data['config']! as Map<String, Object?>);
    }
  }

  void _start() {
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    _subscriptions.clear();
    if (widget.savedConfig case final saved?) {
      bridge.config({...saved, 'tracking': {...?saved['tracking'] as Map<String, Object?>?, 'mode': 'auto'}});
    }
    _sendSize();
    _subscriptions.add(switch (widget.orientation) {
      final turns? => turns.listen((event) {
          final [alpha, beta, gamma, angle] = event;
          bridge.gyro(alpha.toDouble(), beta.toDouble(), gamma.toDouble(), screenOrientationAngle: angle.toInt());
        }),
      null => accelerometerEventStream(samplingPeriod: SensorInterval.gameInterval).listen((up) {
          const degrees = 180 / math.pi;
          final size = math.sqrt(up.x * up.x + up.y * up.y + up.z * up.z);
          if (size > 0) bridge.gyro(null, math.asin(up.y / size) * degrees, math.atan2(-up.x, up.z) * degrees);
        }),
    });
  }

  void _sendSize() {
    final size = _size;
    if (size == null || !mounted) return;
    final mm = MediaQuery.devicePixelRatioOf(context) / widget.pixelsPerInch * 25.4;
    bridge.screen(size.width * mm, size.height * mm);
  }

  @override
  void dispose() {
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, constraints) {
        if (constraints.biggest != _size) {
          _size = constraints.biggest;
          WidgetsBinding.instance.addPostFrameCallback((_) => _sendSize());
        }
        return WebViewWidget(controller: _controller);
      });
}
```

ネイティブ側の姿勢を使うときは、下の Swift・Kotlin の計算結果を `EventChannel` で流します。

```dart
WindowBoxView(
  page: Uri.parse('https://app.example.com/window'),
  pixelsPerInch: 460,
  orientation: const EventChannel('window_box/orientation').receiveBroadcastStream().map((event) => (event as List).cast<num>()),
)
```

### iOS（`WKWebView`、`CoreMotion`、`ARKit`）

`CoreMotion` で姿勢を、対応機種では `ARKit` で目の位置を測ります。`ARKit` を使うなら `Info.plist` に `NSCameraUsageDescription` が必要です。ARKit が前面カメラを使っている間は、ページの `getUserMedia` と同時に使えません。

```swift
import ARKit
import CoreMotion
import WebKit

final class WindowBoxHost: NSObject, WKScriptMessageHandler, ARSessionDelegate {
  private let motion = CMMotionManager()
  private let session = ARSession()
  private weak var webView: WKWebView?
  private var sawFace = false
  var onConfig: (([String: Any]) -> Void)?

  init(webView: WKWebView) {
    self.webView = webView
    super.init()
    // The name is the `channelName` of AppBridgeInput.
    webView.configuration.userContentController.add(self, name: "WindowBoxHost")
    session.delegate = self // Called on the main queue.
  }

  func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return }
    switch type {
    case "window-box:ready": start()
    case "window-box:config": if let config = body["config"] as? [String: Any] { onConfig?(config) }
    default: break
    }
  }

  func start() {
    motion.deviceMotionUpdateInterval = 1.0 / 60
    motion.startDeviceMotionUpdates(using: .xArbitraryZVertical, to: .main) { [weak self] data, _ in
      guard let self, let data else { return }
      // It turns the earth to the device, so rows and columns change places.
      let m = data.attitude.rotationMatrix, degrees = 180 / Double.pi
      self.post([
        "type": "window-box:gyro",
        "alpha": atan2(-m.m21, m.m22) * degrees,
        "beta": asin(max(-1, min(1, m.m23))) * degrees,
        "gamma": atan2(-m.m13, m.m33) * degrees,
        "screenOrientationAngle": self.orientationAngle,
        "ageMs": (CACurrentMediaTime() - data.timestamp) * 1000,
      ])
    }
    if ARFaceTrackingConfiguration.isSupported { session.run(ARFaceTrackingConfiguration()) }
  }

  func stop() {
    motion.stopDeviceMotionUpdates()
    session.pause()
  }

  func session(_ session: ARSession, didUpdate frame: ARFrame) {
    guard let face = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first, face.isTracked else {
      if sawFace { post(["type": "window-box:lost", "source": "camera"]) }
      sawFace = false
      return
    }
    sawFace = true
    let toCamera = frame.camera.viewMatrix(for: interfaceOrientation) * face.transform
    // ARKit: metres, +y up, -z away from the lens. window-box: millimetres, +y down, +z away from the lens.
    func eye(_ transform: simd_float4x4) -> [String: Double] {
      let p = (toCamera * transform).columns.3 * 1000
      return ["x": Double(p.x), "y": Double(-p.y), "z": Double(-p.z)]
    }
    post([
      "type": "window-box:camera-eyes",
      "rightEyeCamMm": eye(face.rightEyeTransform),
      "leftEyeCamMm": eye(face.leftEyeTransform),
      "ageMs": (CACurrentMediaTime() - frame.timestamp) * 1000,
      "screenOrientationAngle": orientationAngle,
      "pictureUpright": true,
    ])
  }

  private var interfaceOrientation: UIInterfaceOrientation {
    webView?.window?.windowScene?.interfaceOrientation ?? .portrait
  }

  private var orientationAngle: Int {
    switch interfaceOrientation {
    case .landscapeRight: 90 // The top of the device is on the left.
    case .portraitUpsideDown: 180
    case .landscapeLeft: 270
    default: 0
    }
  }

  func post(_ message: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: message), let json = String(data: data, encoding: .utf8) else {
      return assertionFailure("Not JSON: \(message)")
    }
    webView?.evaluateJavaScript("window.postMessage(\(json), '*');")
  }
}
```

`WKUserContentController` はハンドラーを強く参照するので、画面を閉じるときに `removeScriptMessageHandler(forName:)` と `stop()` を呼んでください。

iOS には画面の物理的な大きさを返す API がありません。`utsname` の `machine`（`iPhone17,3` など）を `window-box:device` の `appleMachineId` で送ると、画面の実寸とカメラの位置が決まります。一覧にない機種では、ppi から求めて `window-box:screen` で送ってください。

### Android（`WebView`、`SensorManager`）

```kotlin
import android.annotation.SuppressLint
import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.view.Surface
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import kotlin.math.asin
import kotlin.math.atan2

class WindowBoxHost(private val webView: WebView, private val onConfig: (JSONObject) -> Unit) : SensorEventListener {
    private val sensors = webView.context.getSystemService(Context.SENSOR_SERVICE) as SensorManager
    private val rotation = FloatArray(9)

    /** Before the page is loaded. */
    @SuppressLint("SetJavaScriptEnabled", "JavascriptInterface")
    fun attach() {
        webView.settings.javaScriptEnabled = true
        webView.addJavascriptInterface(this, "WindowBoxHost")
    }

    /** Called by the page, on a thread of the WebView. */
    @JavascriptInterface
    fun postMessage(json: String) {
        val message = JSONObject(json)
        webView.post {
            when (message.getString("type")) {
                "window-box:ready" -> start()
                "window-box:config" -> onConfig(message.getJSONObject("config"))
            }
        }
    }

    fun start() {
        stop()
        sensors.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)?.let {
            sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME)
        }
        val metrics = webView.resources.displayMetrics
        post(
            "screen",
            "widthMm" to webView.width / metrics.xdpi * 25.4,
            "heightMm" to webView.height / metrics.ydpi * 25.4,
        )
    }

    fun stop() = sensors.unregisterListener(this)

    override fun onSensorChanged(event: SensorEvent) {
        // From the device to the earth, row by row.
        SensorManager.getRotationMatrixFromVector(rotation, event.values)
        val r = rotation
        post(
            "gyro",
            "alpha" to degrees(atan2(-r[1], r[4])),
            "beta" to degrees(asin(r[7].coerceIn(-1f, 1f))),
            "gamma" to degrees(atan2(-r[6], r[8])),
            "screenOrientationAngle" to when (webView.display?.rotation) {
                Surface.ROTATION_90 -> 90
                Surface.ROTATION_180 -> 180
                Surface.ROTATION_270 -> 270
                else -> 0
            },
        )
    }

    override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) = Unit

    /** Screen frame: millimetres from the middle of the view, +x right, +y up, +z out of the glass. */
    fun eyes(x: Double, y: Double, z: Double, ageMs: Long) = post("eyes", "x" to x, "y" to y, "z" to z, "ageMs" to ageMs)

    fun lost() = post("lost")

    fun config(patch: JSONObject) = post("config", "patch" to patch)

    private fun degrees(radians: Float) = Math.toDegrees(radians.toDouble())

    private fun post(type: String, vararg fields: Pair<String, Any>) {
        val message = JSONObject(mapOf("type" to "window-box:$type", *fields))
        webView.evaluateJavascript("window.postMessage($message, '*');", null)
    }
}
```

`onResume` で `start()`、`onPause` で `stop()` を呼びます。`addJavascriptInterface` のオブジェクトは WebView 内のすべてのページから呼べるので、信頼できるページだけを読み込んでください。`xdpi`・`ydpi` は機種によって正確でないことがあります。

### 表裏両カメラの同時利用

ネイティブの AR では、背面カメラで端末の動きを、前面カメラで見る人の目を同時に測れます。端末の動きを `window-box:world-pose`、目を `window-box:camera-eyes` か `window-box:eyes` で送ると、エンジンが一つの視点にまとめます。

| 項目 | 内容 |
|---|---|
| `positionMm` | 画面の中心の位置。世界座標（`+y` が上、右手系。ARKit・ARCore と同じ）で、原点は任意 |
| `quaternion` | いまの持ち方の画面座標から世界座標への回転。傾きと置き方もここから求める |
| `tiltDeg` | 画面の傾き。送れば `quaternion` やジャイロより優先する |
| `posture` | `'table'`・`'stand'`・`'handheld'`。机の面を認識したときなど、アプリの判断を優先させる。`'unknown'` で判定を戻す |
| `ambientLight` | 部屋の明るさ。`1` が標準で、ARKit の `ambientIntensity` では 1000 にあたる |

- カメラが目を追っている間は、測定の合間を端末の移動で補います。目が見えない間は、端末を動かした分だけ窓が部屋の中を移動します。
- `quaternion` がなければ、画面の傾きだけを考慮し、端末は世界の `-z` の方向を向いているとみなします。
- `FrameState.worldPositionMm` は最初の位置からの移動量で、`recenter()` で 0 に戻ります。`FrameState.screenShiftMm` は同じ移動量を画面座標で表したもので、世界の向きによりません。`glassMatrix` で回して窓をその分だけ動かすと、部屋が机の上に固定されて見えます。`FrameState.ambientLight` は描画の明るさに使えます。
- 毎秒 30〜60 回送ります。3 秒途絶えると、傾きと置き方の判定はジャイロに戻ります。

**iOS**: `ARWorldTrackingConfiguration` で `userFaceTrackingEnabled` を有効にします。使えるのは `supportsUserFaceTracking` が `true` の機種（A12 以降で TrueDepth カメラを備えたもの）だけです。上の例の `start()` と `session(_:didUpdate:)` を次のように変え、`CoreMotion` は止めます。

```swift
func start() {
  guard ARWorldTrackingConfiguration.supportsUserFaceTracking else { return startFrontCameraOnly() }
  let configuration = ARWorldTrackingConfiguration()
  configuration.userFaceTrackingEnabled = true
  session.run(configuration)
}

func session(_ session: ARSession, didUpdate frame: ARFrame) {
  let ageMs = (CACurrentMediaTime() - frame.timestamp) * 1000
  // Of the rear camera, with the axes of the screen as it is held now: +x right, +y up, +z toward the viewer.
  let toScreen = frame.camera.viewMatrix(for: interfaceOrientation), pose = toScreen.inverse
  if case .normal = frame.camera.trackingState {
    let q = simd_quatf(pose), p = pose.columns.3 * 1000
    post([
      "type": "window-box:world-pose", "ageMs": ageMs,
      "positionMm": ["x": Double(p.x), "y": Double(p.y), "z": Double(p.z)],
      "quaternion": ["x": Double(q.imag.x), "y": Double(q.imag.y), "z": Double(q.imag.z), "w": Double(q.real)],
      "ambientLight": Double(frame.lightEstimate?.ambientIntensity ?? 1000) / 1000,
    ])
  }
  guard let face = frame.anchors.compactMap({ $0 as? ARFaceAnchor }).first, face.isTracked else {
    if sawFace { post(["type": "window-box:lost", "source": "camera"]) }
    sawFace = false
    return
  }
  sawFace = true
  // The face is in the same world. As seen from the rear lens the viewer is behind the device, at +z.
  func eye(_ transform: simd_float4x4) -> [String: Double] {
    let p = (toScreen * face.transform * transform).columns.3 * 1000
    return ["x": Double(-p.x), "y": Double(-p.y), "z": Double(p.z)]
  }
  post([
    "type": "window-box:camera-eyes", "ageMs": ageMs,
    "rightEyeCamMm": eye(face.rightEyeTransform), "leftEyeCamMm": eye(face.leftEyeTransform),
    "screenOrientationAngle": orientationAngle, "pictureUpright": true,
  ])
}
```

この目の位置は背面レンズから測ったものです。ページの `camera.offsetXMm`・`offsetYMm` には、前面カメラでなく背面レンズの位置（縦持ちで画面の中心から右と上へ何 mm か）を設定してください。

**Android**: `CameraManager.getConcurrentCameraIds()`（API 30 以降）が前面と背面の組を返す機種でだけ、両方を同時に開けます。端末の位置は、背面カメラの ARCore が返す `Camera.getDisplayOrientedPose()` をそのまま使えます。軸は iOS の例と同じです。ただし、ARCore の動作中に前面カメラを開けるかは機種によります。開けない機種では、ARCore を使わずに前面カメラとセンサーだけで動かしてください。

```kotlin
/** Whether the front and the rear camera may be open at once. */
fun runsBothCameras(cameras: CameraManager): Boolean = Build.VERSION.SDK_INT >= 30 && cameras.concurrentCameraIds.any { ids ->
    val facing = ids.map { cameras.getCameraCharacteristics(it).get(CameraCharacteristics.LENS_FACING) }
    CameraCharacteristics.LENS_FACING_FRONT in facing && CameraCharacteristics.LENS_FACING_BACK in facing
}

fun worldPose(frame: Frame) {
    if (frame.camera.trackingState != TrackingState.TRACKING) return
    val pose = frame.camera.displayOrientedPose
    post(
        "world-pose",
        "positionMm" to JSONObject(mapOf("x" to pose.tx() * 1000, "y" to pose.ty() * 1000, "z" to pose.tz() * 1000)),
        "quaternion" to JSONObject(mapOf("x" to pose.qx(), "y" to pose.qy(), "z" to pose.qz(), "w" to pose.qw())),
    )
}
```

**ブラウザー**では、両方のカメラを同時に使えることを前提にできません。iOS Safari は、別のカメラの `getUserMedia` を始めると先のカメラを止めます（[WebKit Bug 238492](https://bugs.webkit.org/show_bug.cgi?id=238492)）。Android でも、同時に開けるかは機種とブラウザーによります。前面カメラが止まると目の位置を失うため、`CameraInput` が開くのは前面カメラだけです。端末の動きは、ジャイロと加速度センサーで補います。

### 受け取る相手を絞る

`AppBridgeInput` は、既定で次の相手だけを受け付けます。

- ページ自身と、WebView のネイティブコード
- ページを iframe に入れている親ページ（origin は問わない）
- 同じ origin のほかのページ

親ページを限定する、または別の origin の子フレームから受け取る場合は、`allowedOrigins` を指定します。指定すると、ページ自身のほかは一覧にある origin だけを受け付けます。

```ts
new AppBridgeInput({ configStore: box.configStore, allowedOrigins: ['https://app.example.com'] });
```

## 5. 設定の保存と設定画面

設定は `ConfigStore` が持ち、エンジンや画面から独立しています。`camera`・`screen`・`tracking` の三つのグループからなる、JSON にできる値です。

```ts
import { BrowserLocalStorageAdapter, ConfigStore } from 'window-box/core';

const store = new ConfigStore({
  initial: { screen: { diagonalInches: 27 } },        // reset() で戻る値
  storage: new BrowserLocalStorageAdapter(),          // 省略すると保存しない
  storageKey: 'my-app.window-box',
});

store.update({ camera: { place: 'bottom', besideMm: 12 } }); // 指定した項目だけ変える
store.applyPreset('laptop');                                  // すべての項目を置き換える
store.reset();
const stop = store.subscribe((config, previous) => {});
```

- 範囲外の数値は範囲内に収まり、不正な値は無視されます。古い版で保存した JSON もそのまま読めます。
- `'auto'` がなかった版で保存した JSON には、選んでいなくても `camera.place: 'top'` が入っています。機種の検出を使うには、`'auto'` に変えるか `reset()` を呼びます。
- `get()` の値は変更できません。変えるには `update()` を使います。

### 保存と復元

`StorageAdapter` は同期の `getItem`・`setItem`・`removeItem` です。同期の保存先（MMKV など）はそのまま包めます。非同期の保存先では、先に読んでから復元します。

```ts
import { ConfigStore } from 'window-box/core';

const store = new ConfigStore();
const saved = await AsyncStorage.getItem('window-box');
if (saved) store.fromJSON(saved);
store.subscribe(config => { void AsyncStorage.setItem('window-box', JSON.stringify(config)); });
```

`fromJSON()` は、JSON として読めない文字列では `SyntaxError` を投げます。デモの「JSON をコピー」で得た値は、`fromJSON()` か `initial` にそのまま渡せます。

### プリセット

| 名前 | 想定 | 画面 | 傾き | `tracking.mode` |
|---|---|---|---|---|
| `desktop-monitor` | 外付けモニターとその上のカメラ | 24 インチ | 0° 固定 | `camera` |
| `laptop` | ノート PC | 14 インチ | 20° 固定 | `camera` |
| `phone-handheld` | 手持ちのスマートフォン | 6.1 インチ | 自動（測れない間は 30°） | `camera+gyro` |
| `tablet-stand` | スタンドに立てたタブレット | 11 インチ | 自動（測れない間は 45°） | `camera+gyro` |
| `flat-table` | 机に寝かせたタブレット | 11 インチ | 90° 固定 | `camera+gyro` |

`screen.sizeMode` はどのプリセットでも `'auto'` で、実寸の測定値や検出した機種の寸法があればそちらを使います。`camera.place` は、`desktop-monitor` と `laptop` が `'top'`、ほかは `'auto'` です。画面サイズを固定するには、適用した後に `update({ screen: { sizeMode: 'diagonal', diagonalInches: 14 } })` とします。

### 設定画面を自動で作る

`CONFIG_SCHEMA` は全項目の種類、範囲、単位、選択肢、日本語と英語の名前と説明を持ちます。独自の設定画面はこの定義から作れます。

Web の `<window-box-settings>` も名前や範囲をここから取り、`CONFIG_SCHEMA` の 25 項目をすべて表示します。普段変えない項目は、グループごとの「詳細設定」に折りたたまれています。

| グループ | いつも見える項目 | 「詳細設定」の中の項目 |
|---|---|---|
| `camera` | `place`・`base`・`mountFrame` | `besideMm`・`offsetXMm`・`offsetYMm`・`fovDeg`・`mirror` |
| `screen` | `tiltMode`・`tiltDeg`・`sizeMode`、`sizeMode` に応じて `diagonalInches`・`widthMm`・`heightMm` | `maxRoomLeanDeg` |
| `tracking` | `mode`・`smoothing`・`gyroSensitivity`、`smoothing` が `custom` なら `easeSec`・`briskMmPerSec`・`goingMmPerSec` | `predictionMs`・`ipdMm`・`gyroRecenterSec`・`idle` |

```ts
import { CONFIG_SCHEMA, configPatch, configValue, type ConfigFieldDescriptor } from 'window-box/core';

function control(field: ConfigFieldDescriptor) {
  const value = configValue(store.get(), field.path);
  const set = (next: string | number | boolean | null) => store.update(configPatch(field.path, next));
  switch (field.type) {
    case 'enum': return picker(field.labelJa, field.options!, value, set);
    case 'number': return slider(field.labelJa, { min: field.min!, max: field.max!, step: field.step!, unit: field.unit }, value, set);
    case 'boolean': return toggle(field.labelJa, value, set);
  }
}
const screenSettings = CONFIG_SCHEMA.filter(field => field.group === 'screen').map(control);
```

`special` がある数値の項目（`camera.offsetXMm`・`camera.offsetYMm`・`tracking.predictionMs`）は、数値の代わりに `null` や `'auto'` を取ります。スライダーに「自動」の切り替えを添えてください。`<window-box-settings>` ではチェックボックスになり、外すとそのとき効いていた値から始まります。

Flutter や Swift、Kotlin で作るときは、ビルド時に JSON へ書き出してアプリに含めます。

```sh
node --input-type=module -e "import { CONFIG_SCHEMA } from 'window-box/core'; console.log(JSON.stringify(CONFIG_SCHEMA))" > config-schema.json
```

変更は `path` を `.` で分け、`{ [group]: { [key]: value } }` の形で `window-box:config` の `patch` に入れて送ります。

## 6. Muse / AI コンパニオンへの組み込みパターン

画面の中のキャラクターが「窓の向こうにいる」ように見せる方法です。描画の仕組みに合わせて選んでください。組み合わせることもできます。

| 作り | 使うもの |
|---|---|
| npm やバンドラーがないページ（Go・Rust・Python の組み込みサーバーなど） | [`window-box/standalone`](#バンドラーなしで使う)、カメラも要素も不要なら `window-box/headless` |
| Three.js で VRM を描く | [`applyFrameToThreeCamera` + `createThreeWindowRoom` + `CompanionGazeController`](#threejs--vrm) |
| HTML、画像、Live2D を重ねる | [`<window-box>` + `data-depth`、または `computeLayerShift`](#html--live2d-の-25d-レイヤー) |
| スマートフォンやデスクトップのアプリの WebView | [`AppBridgeInput` + `ConfigStore`](#アプリの-webview) |

### バンドラーなしで使う

`dist/window-box-standalone.mjs` を一つ置けば、`<window-box>` と `<window-box-settings>` を使えます。カメラを使わない間は、ほかのファイルを読み込みません。

```html
<script type="module" src="./vendor/window-box-standalone.mjs"></script>

<window-box id="box" room="box" style="display: block; height: 60svh">
  <div data-depth="120">奥へ 120 mm</div>
</window-box>
<window-box-settings for="box"></window-box-settings>
```

カメラには MediaPipe が必要です。`@mediapipe/tasks-vision` のパッケージから次のファイルをコピーします。すべて同じ版にそろえてください。

```text
vendor/
  window-box-standalone.mjs
  mediapipe/
    vision_bundle.mjs
    face_landmarker.task         … 顔のモデル。別に入手する
    wasm/
      vision_wasm_internal.js
      vision_wasm_internal.wasm
```

`mediaPipeModuleUrl` に `vision_bundle.mjs` の場所を渡します。import map は不要です。どの URL もページからの相対パスで書けます。上の `<script src>` の代わりに、次のように読み込みます。

```html
<script type="module">
  import { createBrowserSources, WindowBoxElement } from './vendor/window-box-standalone.mjs';

  WindowBoxElement.registerDefaultSources(({ element, engine, device, onSourceError }) => {
    const suite = createBrowserSources({
      config: element.configStore, device, pointer: { element },
      camera: {
        deferUntilGranted: true,
        mediaPipeModuleUrl: './vendor/mediapipe/vision_bundle.mjs',
        wasmBaseUrl: './vendor/mediapipe/wasm',
        modelAssetUrl: './vendor/mediapipe/face_landmarker.task',
        onError: error => onSourceError(error, 'camera'),
      },
    });
    suite.lag.attachToEngine(engine);
    return suite;
  });
</script>
```

- サーバーは `.mjs` を `text/javascript` で返す必要があります。`ETag` か `Last-Modified` を返すと、約 14 MB の Wasm を読み込むのは最初の一度だけになります。
- 自分のサーバーに置いても、MediaPipe は利用状況の統計を Google に送ります（[詳細](#カメラの読み込み元とプライバシー)）。
- `window-box/headless` には `CameraInput` がありません。カメラを使うなら `standalone` を選んでください。

### Three.js + VRM

`CompanionGazeController` は、キャラクターに見る人の目を見つめさせます。目はすぐに見る人へ向き、頭は少し遅れて途中まで付いていきます。VRM の読み込みには [`@pixiv/three-vrm`](https://github.com/pixiv/three-vrm) を使います。window-box はこれに依存しません。

```html
<window-box id="box" room="none"><canvas></canvas></window-box>
```

```ts
import { VRMLoaderPlugin, type VRM } from '@pixiv/three-vrm';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { computeTiltedGlassMatrices } from 'window-box';
import { applyFrameToThreeCamera, CompanionGazeController, createThreeWindowRoom } from 'window-box/three';

const WINDOW_M = 1.8; // 窓の高さを何メートルとみなすか。VRM はメートルで作られている
const EYE_YAW_DEG = 65, EYE_PITCH_DEG = 55;

const box = document.querySelector('window-box')!, canvas = box.querySelector('canvas')!;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.localClippingEnabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
const room = createThreeWindowRoom({ windowHeight: WINDOW_M });
scene.add(room.group);

const gltf = await new GLTFLoader().register(parser => new VRMLoaderPlugin(parser)).loadAsync('./companion.vrm');
const vrm: VRM = gltf.userData.vrm;
scene.add(vrm.scene);

const gaze = new CompanionGazeController({ eyeYawRangeDeg: EYE_YAW_DEG, eyePitchRangeDeg: EYE_PITCH_DEG });
const head = vrm.humanoid.getNormalizedBoneNode('head')!, headPosition = new THREE.Vector3();
head.rotation.order = 'YXZ';
let lastMs = performance.now();

box.addEventListener('wb-frame', ({ detail }) => {
  const width = box.clientWidth, height = box.clientHeight, nowMs = performance.now(), dtSec = Math.min(0.1, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  // 同じ窓をメートルで計算し直す
  const glass = computeTiltedGlassMatrices({
    eyeMm: detail.eye, screenWidthMm: detail.screenWidthMm, screenHeightMm: detail.screenHeightMm, tiltDeg: detail.tiltDeg, rollDeg: detail.rollDeg,
    maxRoomLeanDeg: box.configStore.get().screen.maxRoomLeanDeg, worldWindowHeight: WINDOW_M,
  });
  const state = { ...detail, ...glass };
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(width, height, false);
  room.update(state, width / height);
  applyFrameToThreeCamera(camera, state, room.glassGroup);
  vrm.scene.position.z = -glass.standingDepth;

  // カメラは見る人の目の位置にある
  vrm.humanoid.getRawBoneNode('head')!.getWorldPosition(headPosition);
  const look = gaze.update(headPosition, camera.position, dtSec);
  head.rotation.set(-look.headPitchRad, look.headYawRad, 0); // VRM 0.x では headPitchRad の符号を逆にする
  if (vrm.lookAt) {
    vrm.lookAt.yaw = look.pupilX * EYE_YAW_DEG;
    vrm.lookAt.pitch = -look.pupilY * EYE_PITCH_DEG; // three-vrm では下が正
  }
  vrm.update(dtSec);
  renderer.render(scene, camera);
});
```

VRM 0.x のモデルは後ろを向いているので、読み込んだ後に `VRMUtils.rotateVRM0(vrm)` を呼びます。

| 項目 | 内容 |
|---|---|
| `update(頭の位置, 見る人の目の位置, 経過秒)` | どちらも同じ世界座標。キャラクターは `+z` を向いているとみなす |
| `targetYawDeg`・`targetPitchDeg` | 見る人の方向。右（`+x`）と上が正 |
| `headYawDeg`・`headPitchDeg`、`headYawRad`・`headPitchRad` | 頭の向き。既定では左右 28°、下 16°、上 38° まで。上限は `maxHeadYawDeg`・`maxHeadPitchDeg`・`maxHeadPitchUpDeg` |
| `pupilX`・`pupilY` | 頭の向きから見た目の向き。±0.5 と ±0.4 まで。`eyeYawRangeDeg`・`eyePitchRangeDeg` を掛けると角度になる |
| `eyeLineOffset` | 頭の位置から目までの高さ。既定は `0.05`（メートル）。ほかの単位では必ず指定する |
| `reset()` | 正面を向いた状態に戻す |

### HTML / Live2D の 2.5D レイヤー

`<window-box>` の子に `data-depth` を付けると、奥行きのある層になります。Live2D の `<canvas>` もそのまま入れられます。

```html
<window-box id="box" room="box">
  <img data-depth="180" src="./room.webp" alt="">
  <canvas data-depth="60" id="companion"></canvas>
  <p data-depth="-20">こんにちは</p>
</window-box>
```

`CompanionGazeController` の値は、Live2D の標準のパラメーターに足せます。Three.js がないページでは、`window-box/standalone` か `window-box/headless` から import してください。`setParameter` は、使っている Live2D の SDK で値を足す関数です。

```js
import { CompanionGazeController } from 'window-box/standalone';

const HEAD = { x: 0, y: 30, z: -60 }; // 目のあたり。窓の中心から、右・上・手前（mm）
const gaze = new CompanionGazeController({ eyeLineOffset: 0 });
let lastMs = performance.now();

document.querySelector('#box').addEventListener('wb-frame', ({ detail: { eye } }) => {
  const nowMs = performance.now();
  const look = gaze.update(HEAD, eye, Math.min(0.1, (nowMs - lastMs) / 1000));
  lastMs = nowMs;
  setParameter('ParamAngleX', look.headYawDeg);
  setParameter('ParamAngleY', look.headPitchDeg);
  setParameter('ParamEyeBallX', look.pupilX);
  setParameter('ParamEyeBallY', look.pupilY);
});
```

`<window-box>` を使わずに自分で描くなら、`computeLayerShift(eye, depthMm)` で層のずれと大きさを求めます。結果は窓の中心を原点とする mm で、上が正です。

```js
import { computeLayerShift } from 'window-box/headless';

const { eye, screenWidthMm } = engine.frame();
const { shiftXMm, shiftYMm, scale } = computeLayerShift(eye, 60); // 奥へ 60 mm
const pxPerMm = canvas.clientWidth / screenWidthMm;
sprite.style.transform = `translate(${shiftXMm * pxPerMm}px, ${-shiftYMm * pxPerMm}px) scale(${scale})`;
```

### アプリの WebView

目や姿勢をアプリが測り、`AppBridgeInput` でページに送ります。設定は `ConfigStore` が持ち、変わるたびにアプリへ返して保存してもらいます。バンドラーがなければ、`window-box/headless` でエンジンに直接つなげます。

```js
import { AppBridgeInput, ConfigStore, WindowBoxEngine } from './vendor/window-box-headless.mjs';

const store = new ConfigStore(), engine = new WindowBoxEngine({ store });
const bridge = new AppBridgeInput({ configStore: store });
await engine.attachSource(bridge);
engine.start();
store.subscribe(config => bridge.notifyHost({ type: 'window-box:config', config }));
bridge.notifyHost({ type: 'window-box:ready', config: store.toJSON() });
```

描画のたびに `engine.frame()` を呼びます。メッセージの形式、`<window-box>` につなぐ例、Flutter・iOS・Android の実装は [4 章](#4-ネイティブハイブリッドアプリへの組み込み)にあります。Electron や Tauri のように画面がブラウザーそのものなら、[3 章](#3-web-サイトへの組み込み)と同じ方法で、カメラもページに任せられます。
