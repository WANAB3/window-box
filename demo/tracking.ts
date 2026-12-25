import type { WindowBoxElement } from '../src/components/index.js';
import type { CameraInput, FaceLandmark } from '../src/inputs/index.js';
import type { DevicePosture, InputSourceKind } from '../src/core/index.js';

/** What follows the viewer now, or '' where the settings want no camera and the page has nothing to tell. */
export function describeTracking(source: InputSourceKind, camera: CameraInput['state'], turns: boolean): string {
  if (source === 'camera+gyro') return '🟢 顔トラ＋ジャイロ追跡中';
  if (source === 'camera') return '🟢 顔トラ追跡中';
  if (source === 'external') return '🟢 外部入力で追跡中';
  if (camera === 'opening') return '🟡 カメラ準備中';
  if (camera === 'running') return turns ? '🟡 ジャイロのみ（顔未検出）' : '🟡 顔未検出';
  if (turns) return '🟡 ジャイロのみ（カメラ未開始）';
  return camera === 'stopped' ? '' : '⚪ 未開始（「カメラ・ジャイロを開始」をタップ）';
}

const POSTURES: Readonly<Record<DevicePosture, string>> = {
  table: 'テーブル置き（上から覗き込み）', stand: 'スタンド固定', handheld: '手持ち（手ブレ補正）', unknown: '',
};
// From here on a phone in the hand is looked into from above, as one on a table.
const LOOKED_INTO_DEG = 60;

/** How the device is kept, or '' where nothing tells it. */
export const describePosture = (posture: DevicePosture, tiltDeg: number): string =>
  posture === 'handheld' && tiltDeg >= LOOKED_INTO_DEG ? '手持ち・上向き覗き込み（手ブレ補正）' : POSTURES[posture];

// The corners of each eye in MediaPipe's face mesh.
const EYES = [[33, 133], [362, 263]] as const;

/** The badge, and a small mirrored picture of the camera that shows whether the face is in it and found. */
export function createTrackingHud(hud: HTMLElement) {
  const badge = hud.querySelector<HTMLElement>('[role="status"]')!, kept = hud.querySelector<HTMLElement>('#posture')!, toggle = hud.querySelector('button')!;
  const preview = hud.querySelector<HTMLElement>('.preview')!, video = preview.querySelector('video')!, dots = [...preview.querySelectorAll('i')];
  let open = false;
  toggle.addEventListener('click', () => {
    open = !open;
    toggle.setAttribute('aria-pressed', String(open));
  });
  return {
    /** To be told a few times a second. */
    update(box: WindowBoxElement, camera: CameraInput | undefined, source: InputSourceKind, posture: string): void {
      const message = describeTracking(source, camera?.state ?? 'stopped', box.engine.gyro.active), stream = camera?.activeStream ?? null;
      if (badge.textContent !== message) badge.textContent = message;
      if (kept.textContent !== posture) kept.textContent = posture;
      toggle.hidden = !stream;
      preview.hidden = !open || !stream;
      const shown = preview.hidden ? null : stream;
      if (video.srcObject !== shown) video.srcObject = shown;
    },
    mark(landmarks: FaceLandmark[] | null): void {
      if (preview.hidden) return;
      preview.classList.toggle('found', landmarks !== null);
      dots.forEach((dot, index) => {
        dot.hidden = !landmarks;
        if (!landmarks) return;
        const [a, b] = EYES[index]!.map(corner => landmarks[corner]!) as [FaceLandmark, FaceLandmark];
        dot.style.left = `${(a.x + b.x) * 50}%`;
        dot.style.top = `${(a.y + b.y) * 50}%`;
      });
    },
  };
}
