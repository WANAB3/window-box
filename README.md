# window-box

画面を、奥に部屋がある窓に変えるライブラリです。カメラやジャイロで見る人の目の位置を追い、その位置から見える景色を描きます。

- **Web Components**: `<window-box>` に HTML を入れ、`data-depth` で奥行きを付けるだけ。WebGL は不要
- **Three.js**: 目の位置に合わせた投影と、画面を傾けても床が水平な部屋
- **スマートフォン**: ジャイロで画面の傾きを測り、カメラの遅れと手ブレを補い、カメラなしでも視差を出す
- **テーブル置き**: 寝かせると画面が箱の天窓になり、上から部屋を覗き込める
- **Muse / AI コンパニオン**: VRM や Live2D のキャラクターが、見る人の目を追って見つめ返す
- **アプリ**: DOM に依存しないエンジンと、Flutter・iOS・Android の WebView 用ブリッジ。ネイティブ AR なら[表裏両方のカメラ](docs/app-embedding.md#表裏両カメラの同時利用)を同時に使える
- **機種の自動検出**: iPhone・iPad・Android の前面カメラの位置と画面の実寸を、機種から自動で設定
- **設定**: カメラの位置、画面の角度、ブレ補正を一つの JSON で管理。設定画面付き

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

カメラで顔を追う場合は、MediaPipe のファイルも配置します。詳細は [`docs/app-embedding.md`](docs/app-embedding.md) の「[6. Muse / AI コンパニオンへの組み込みパターン](docs/app-embedding.md#6-muse--ai-コンパニオンへの組み込みパターン)」にあります。

## クイックスタート

### Web Components

```html
<script type="module">
  import 'window-box';
</script>

<style>
  window-box { display: block; height: 60svh; }
  window-box > [data-depth] { display: grid; place-items: center; }
</style>

<window-box id="box" room="box" persist-key="my-site.window-box">
  <div data-depth="120">奥へ 120 mm</div>
  <div data-depth="-30">手前へ 30 mm</div>
</window-box>
<button type="button" onclick="document.querySelector('#box').requestPermissions()">カメラ・ジャイロを開始</button>
<window-box-settings for="box"></window-box-settings>
```

映像は端末の中だけで処理され、送信されません。ただし、MediaPipe は利用状況の統計を Google に送ります。通信を一切なくすには、`CameraInput` に自前の `detector` を渡してください（[詳細](docs/app-embedding.md#カメラの読み込み元とプライバシー)）。

### ヘッドレスエンジン

```ts
import { WindowBoxEngine } from 'window-box/core';

const engine = new WindowBoxEngine();
engine.setMeasuredScreenSize(302, 189);
engine.pushScreenEyes({ x: 40, y: 20, z: 520 }); // 画面の中心から、右・上・手前（mm）

const { projectionMatrix, viewMatrix, cssVars } = engine.frame();
```

Three.js、React Native、Flutter、iOS、Android の例は[組み込みガイド](docs/app-embedding.md)にあります。

## エントリーポイント

| import | 内容 |
|---|---|
| `window-box` | `core`・`inputs`・`components` のすべて。`<window-box>` にブラウザーの入力を自動でつなぐ |
| `window-box/core` | エンジン、幾何計算、設定。DOM も依存パッケージも不要 |
| `window-box/inputs` | カメラ、ジャイロ、機種の検出、アプリのブリッジ、SSE、ポインター、遅延の測定 |
| `window-box/components` | `<window-box>` と `<window-box-settings>` |
| `window-box/three` | Three.js のカメラと部屋、キャラクターの視線（`CompanionGazeController`） |
| `window-box/headless` | カメラ以外の `core`・`inputs` を、依存のない一つの ES モジュールにまとめたもの。バンドラーなしで使える |
| `window-box/standalone` | `window-box` のすべてを一つの ES モジュールにまとめたもの。バンドラーなしで `<window-box>` とカメラを使える |

## Muse / AI コンパニオンへの組み込みパターン

| 作り | 使うもの |
|---|---|
| 1. バンドラーなし（Go・Rust・Python の組み込みサーバーなど） | `window-box/standalone` の一ファイルと `mediaPipeModuleUrl`。カメラも要素も不要なら `window-box/headless` |
| 2. Three.js + VRM | `applyFrameToThreeCamera` + `createThreeWindowRoom` + `CompanionGazeController` |
| 3. HTML / Live2D の 2.5D レイヤー | `<window-box>` + `data-depth`、自前の描画なら `computeLayerShift` |
| 4. スマートフォン・デスクトップアプリの WebView | `AppBridgeInput` + `ConfigStore` |

バンドラーなしなら、`dist/window-box-standalone.mjs` をコピーして読み込むだけです。

```html
<script type="module" src="./vendor/window-box-standalone.mjs"></script>
<window-box room="box" style="display: block; height: 60svh">
  <canvas data-depth="60" id="companion"></canvas>
</window-box>
```

キャラクターの視線は、頭と見る人の目の位置から求めます。結果は VRM のボーンにも Live2D のパラメーターにも使えます。

```ts
const gaze = new CompanionGazeController();
const { headYawRad, headPitchRad, pupilX, pupilY } = gaze.update(headPosition, viewerEyePosition, dtSec);
```

カメラの設定と、それぞれの動くコードは[組み込みガイドの 6 章](docs/app-embedding.md#6-muse--ai-コンパニオンへの組み込みパターン)にあります。

## 機種の自動検出

`camera.place` の既定値 `'auto'` では、スマートフォンやタブレットの機種を特定し、前面カメラの位置と画面の実寸を設定します。カメラの位置を選んだり、インチ数を入力したりする必要はありません。

| 端末 | 特定できる時点 | カメラの位置（自然な向き） |
|---|---|---|
| iPhone | 表示した時点 | 上辺 |
| iPad（第9世代まで）、mini、Air（第5世代まで）、Pro（M2 まで） | 表示した時点。Air 第4世代はカメラを開いた後、Pro 12.9 インチは仮に上辺とする。Air 第5世代は特定できない（下記） | 上辺（短辺） |
| iPad（第10世代・A16）、Air（M2 以降）、Pro（M4 以降） | 表示した時点。Air 13 インチはカメラを開いた後 | 右辺（長辺）。横に持つと上に来る |
| Android | 表示した時点で推定し、機種名が分かればすぐに更新 | 上辺か左上。タブレットは長辺 |

820×1180 の iPad は、カメラの名前が「FaceTime HD」なら Air 第4世代（上辺）、「Landscape」や「横向き」を含めば長辺の機種と分かります。iPad Air（第5世代）は、画面のポイント数も「Front Ultra Wide」というカメラの名前も長辺の機種と同じなので、自動では右辺とみなします。特に縦に持って使うときは、カメラの位置に `'top'`（上辺）を選んでください。

特定できない端末では、カメラは上辺にあるとみなします。違っていたら設定画面で位置を選べます。仕組みと限界は[組み込みガイド](docs/app-embedding.md#機種からカメラの位置と画面の実寸を決める)にあります。

## スマートフォンのジャイロ

| 役割 | 設定 |
|---|---|
| 画面の傾きを測る（縦持ちでも横持ちでも 0° 垂直〜90° 水平） | `screen.tiltMode: 'auto'` |
| 端末の向きに合わせて前面カメラの位置を回す | `camera.base: 'auto'` |
| カメラの測定の合間を端末の回転で補う | `tracking.mode: 'camera+gyro'` |
| 手持ち・スタンド・テーブル置きを見分け、手ブレで空間が揺れるのを防ぐ | 自動。`FrameState.posture` で分かる |
| カメラが使えないときにジャイロだけで視差を出す | `'auto'`・`'camera+gyro'` では自動。ジャイロだけなら `'gyro'` |

iOS Safari ではタップの処理から `requestPermissions()` を呼ぶ必要があります。カメラとジャイロは HTTPS か `localhost` でのみ使えます。

## 設定

| グループ | 主な項目 |
|---|---|
| `camera` | `place`（画面のどこにあるか。`'auto'` は機種から特定）、`base`（底の向き）、`mountFrame`（画面と一体か水平か）、`besideMm`、`offsetXMm`・`offsetYMm`、`fovDeg`、`mirror` |
| `screen` | `sizeMode`、`widthMm`・`heightMm`、`diagonalInches`、`tiltMode`、`tiltDeg`、`maxRoomLeanDeg` |
| `tracking` | `mode`、`smoothing`、`predictionMs`、`ipdMm`、`gyroSensitivity`、`gyroRecenterSec`、`idle`。`smoothing: 'custom'` では `easeSec`・`briskMmPerSec`・`goingMmPerSec` も |

プリセットは `desktop-monitor`、`laptop`、`phone-handheld`、`tablet-stand`、`flat-table` です。各項目の範囲、選択肢、日本語と英語の説明は `CONFIG_SCHEMA` にあります。

## 開発

```sh
npm run dev        # http://localhost:5173/demo/ でデモを開く
npm test
npm run typecheck
npm run build      # dist/ は GitHub から直接入れるために git で管理している。変更したら一緒にコミットする
npm run build:demo # デモを dist-demo/ に書き出す。どのサーバーのどのパスにも置ける
```

デモの部屋には `demo/models/avatar.vrm` のキャラクターが立ちます。ファイルがなければ猫が立ちます。デモの「VRMファイルを選ぶ」やドラッグ＆ドロップで、手元の VRM も開けます。箱の大きさは変わらず、窓が箱の中を動いて顔を画面に残します（顔固定）。2 本指のピンチ、ホイール、右のスライダーで 4.5 倍まで大きくできます（倍率調整。手持ちの間は、設定で「常時オン」にしない限り働きません）。「UIを隠す」か `h`・`Esc` キーで部屋だけの表示になります。どれも「設定」で切り替えられます。`demo/models/` は git の管理外です。`dist-demo/` には、あればこのキャラクターも入ります。公開するときは気をつけてください。

デモは MediaPipe の Wasm を自分のサーバーから読み込みます。顔のモデルも、[`face_landmarker.task`](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) を `demo/mediapipe/` に置けば同じです。なければ Google から読み込みます。
