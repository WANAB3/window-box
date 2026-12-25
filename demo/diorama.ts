import { VRMUtils } from '@pixiv/three-vrm';
import * as THREE from 'three';
import { computeTiltedGlassMatrices, type FrameState, type WindowBoxElement } from '../src/index.js';
import { applyFrameToThreeCamera } from '../src/three/index.js';
import type { Figure } from './figure.js';
import { createRoom } from './room.js';
import { frameFigure, moveWindow, turnToWorld, type Aids } from './stage.js';

// Of the height of the window, as `computeTiltedGlassMatrices` has it, and of its width.
const TALL = 0.85, WIDE = 0.92;
// While nobody has moved in yet.
const NOBODY = { tall: 1, wide: 0, chin: 0.86, head: { x: 0, y: 0.93, z: 0 } };
const MOST_PIXELS = 4e6;
// A shadow may be a little behind whoever throws it, and it takes a third of the frame.
const SHADOW_EVERY = 3;

/** What the exposure of the room is multiplied by where AR tells how light it is around the device. */
const underLight = (ambient: number | null) => ambient === null ? 1 : Math.max(0.65, Math.min(1.2, ambient ** 0.35));

export type Diorama = {
  render(state: FrameState): void;
  /** The mean colour along the upper edge of the picture, for CSS. Only right after `render`. */
  upperTone(): string;
  /** Lets a figure move in, in place of the one before. */
  show(figure: Figure): void;
};

/**
 * A room behind the glass of `box`, drawn on `canvas` for each frame of the box. `aidsAfter` tells what helps the viewer, so
 * many seconds after the last frame. Throws where there is no WebGL.
 */
export function createDiorama(canvas: HTMLCanvasElement, box: WindowBoxElement, aidsAfter: (seconds: number) => Aids): Diorama {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  // Only for its exposure, by which the whole room glows.
  renderer.toneMapping = THREE.LinearToneMapping;

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), room = createRoom(), place = new THREE.Group();
  scene.add(room.group, place);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let figure: Figure | null = null, lastMs = performance.now(), driftSec = 0, frames = 0;

  return {
    show(next) {
      if (figure) VRMUtils.deepDispose(figure.object);
      figure = next;
      place.clear();
      place.add(next.object);
    },
    render(state) {
      const width = box.clientWidth, height = box.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(MOST_PIXELS / (width * height)));
      if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
      if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) renderer.setSize(width, height, false);

      const nowMs = performance.now(), seconds = Math.min(0.1, (nowMs - lastMs) / 1000);
      lastMs = nowMs;
      if (!calm.matches) driftSec += seconds;

      // The room has the units of the figure. One that is scaled would swing its hair differently.
      const body = figure ?? NOBODY, { tall, wide } = body, { screenWidthMm, screenHeightMm } = state, aspect = screenWidthMm / screenHeightMm;
      const h = Math.max(tall / TALL, wide / (WIDE * aspect)), w = aspect * h, unit = h / screenHeightMm;
      const still = computeTiltedGlassMatrices({
        eyeMm: state.eye, screenWidthMm, screenHeightMm, tiltDeg: state.tiltDeg, rollDeg: state.rollDeg,
        maxRoomLeanDeg: box.configStore.get().screen.maxRoomLeanDeg, worldWindowHeight: h,
      });
      const shift = state.screenShiftMm && turnToWorld(still, state.screenShiftMm);
      const moved = shift ? moveWindow(still, w, h, tall, { x: shift.x * unit, y: shift.y * unit, z: shift.z * unit }) : still;
      const { frame, stands, out, feet, lean } = frameFigure(moved, w, h, body, aidsAfter(seconds));
      room.update(w, h, tall, frame, stands, out, driftSec);
      applyFrameToThreeCamera(camera, { ...state, ...frame }, room.glass);
      place.position.copy(feet);
      place.rotation.x = -lean;
      place.updateMatrixWorld(true);
      figure?.update(camera.position, seconds, driftSec);

      renderer.toneMappingExposure = state.lightMultiplier * underLight(state.ambientLight);
      renderer.shadowMap.needsUpdate = frames++ % SHADOW_EVERY === 0;
      renderer.render(scene, camera);
    },
    upperTone() {
      const gl = renderer.getContext(), width = gl.drawingBufferWidth, row = new Uint8Array(4 * width), sums = [0, 0, 0];
      gl.readPixels(0, gl.drawingBufferHeight - 1, width, 1, gl.RGBA, gl.UNSIGNED_BYTE, row);
      row.forEach((value, i) => { if (i % 4 < 3) sums[i % 4]! += value; });
      return `#${sums.map(sum => Math.round(sum / width).toString(16).padStart(2, '0')).join('')}`;
    },
  };
}
