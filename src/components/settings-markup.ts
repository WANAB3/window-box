import { CONFIG_SCHEMA, PRESETS, type ConfigFieldDescriptor, type ConfigPath } from '../core/index.js';
import type { TextKey } from './text.js';

// Texts are filled in by `data-text`, so that a change of the language touches nothing else.
const t = (key: TextKey) => `data-text="${key}"`;
const field = (path: ConfigPath): ConfigFieldDescriptor => CONFIG_SCHEMA.find(({ path: known }) => known === path)!;
const id = (path: ConfigPath) => path.replace('.', '-');

const QUICK_ANGLES = [0, 15, 30, 45, 60, 75, 90];

/** What only counts while another setting has a certain value. */
type When = `${ConfigPath}=${string}`;
type FieldOptions = { described?: boolean; when?: When };

const only = (when?: When) => when ? ` data-when="${when}"` : '';
const hint = (path: ConfigPath, described?: boolean) => described ? `<p class="hint" id="${id(path)}-hint" ${t(`${path}?`)}></p>` : '';
const describedBy = (...ids: (string | false | undefined)[]) => ids.some(Boolean) ? ` aria-describedby="${ids.filter(Boolean).join(' ')}"` : '';
const range = ({ min, max, step }: ConfigFieldDescriptor) => `min="${min}" max="${max}" step="${step}"`;

const button = (key: TextKey, attributes: string) => `<button type="button" ${attributes} ${t(key)}></button>`;

function choice(path: ConfigPath, value: string): string {
  const own = `${id(path)}-${value}`;
  return `<label class="choice" for="${own}"><input type="radio" id="${own}" name="${path}" value="${value}"><span ${t(`${path}=${value}`)}></span></label>`;
}

function radios(path: ConfigPath, { described, when }: FieldOptions = {}): string {
  return `
<fieldset class="field"${only(when)}${describedBy(described && `${id(path)}-hint`)}>
  <legend ${t(path)}></legend>
  <div class="choices">${field(path).options!.map(({ value }) => choice(path, value)).join('')}</div>
  ${hint(path, described)}
</fieldset>`;
}

/** The nine places around a screen, and before them the one that the device tells. */
function monitorMap(): string {
  const [auto, ...places] = field('camera.place').options!.map(({ value }) => choice('camera.place', value));
  return `
<fieldset class="field" part="monitor-map">
  <legend ${t('camera.place')}></legend>
  <div class="choices">${auto}</div>
  <p class="device" part="detected-device" hidden></p>
  <div class="monitor">${places.join('')}</div>
</fieldset>`;
}

function select(path: ConfigPath): string {
  const options = field(path).options!.map(({ value }) => `<option value="${value}" ${t(`${path}=${value}`)}></option>`);
  return `<div class="field"><label for="${id(path)}" ${t(path)}></label><select id="${id(path)}" name="${path}">${options.join('')}</select></div>`;
}

function number(path: ConfigPath, { described, when }: FieldOptions = {}): string {
  const own = id(path), schema = field(path);
  return `
<div class="field"${only(when)}>
  <label for="${own}" ${t(path)}></label>
  <span class="entry"><input type="number" inputmode="decimal" id="${own}" name="${path}" ${range(schema)}${describedBy(`${own}-unit`, described && `${own}-hint`)}><span id="${own}-unit">${schema.unit}</span></span>
  ${hint(path, described)}
</div>`;
}

/** A number, or the special value while the box is ticked. */
function automatic(path: ConfigPath): string {
  const own = id(path), schema = field(path);
  return `
<div class="field">
  <label for="${own}" ${t(path)}></label>
  <div class="choices">
    <label class="choice" for="${own}-special"><input type="checkbox" id="${own}-special" data-special="${path}"><span ${t(`${path}=${schema.special!.value}`)}></span></label>
    <span class="entry"><input type="number" inputmode="decimal" id="${own}" name="${path}" ${range(schema)}${describedBy(`${own}-unit`, `${own}-hint`)}><span id="${own}-unit">${schema.unit}</span></span>
  </div>
  ${hint(path, true)}
</div>`;
}

function slider(path: ConfigPath): string {
  const own = id(path), schema = field(path);
  // An <output> is a live region, and the slider already says its value.
  return `
<div class="field">
  <div class="row"><label for="${own}" ${t(path)}></label><output for="${own}" aria-live="off" data-unit="${schema.unit}"></output></div>
  <input type="range" id="${own}" name="${path}" ${range(schema)}>
</div>`;
}

function checkbox(path: ConfigPath): string {
  return `<div class="field"><label class="choice" for="${id(path)}"><input type="checkbox" id="${id(path)}" name="${path}"${describedBy(`${id(path)}-hint`)}><span ${t(path)}></span></label>${hint(path, true)}</div>`;
}

const advanced = (content: string) => `<details><summary ${t('advanced')}></summary>${content}</details>`;

const section = (key: TextKey, content: string) => `<fieldset class="section"><legend ${t(key)}></legend>${content}</fieldset>`;

export const SETTINGS_HTML = `
<div class="bar">
  <div part="status" role="status">
    <strong class="source"></strong>
    <span class="angle" aria-live="off" hidden><span ${t('angle')}></span>: <span class="degrees"></span></span>
    <span class="outcome"></span>
  </div>
  ${button('allow', 'class="primary" data-action="allow"')}
  ${button('recenter', 'data-action="recenter"')}
</div>
<form part="form" novalidate>
  <fieldset class="section wide" part="presets">
    <legend ${t('presets')}></legend>
    <div class="choices">${Object.keys(PRESETS).map(name => button(`preset.${name}` as TextKey, `data-preset="${name}" aria-pressed="false"`)).join('')}</div>
  </fieldset>
  ${section('section.camera', `
    ${monitorMap()}
    ${radios('camera.base', { described: true })}
    ${radios('camera.mountFrame')}
    ${advanced(`
      ${number('camera.besideMm', { described: true })}
      ${automatic('camera.offsetXMm')}
      ${automatic('camera.offsetYMm')}
      ${number('camera.fovDeg', { described: true })}
      ${checkbox('camera.mirror')}`)}`)}
  ${section('section.screen', `
    ${radios('screen.tiltMode')}
    ${slider('screen.tiltDeg')}
    <div class="choices angles">${QUICK_ANGLES.map(angle => `<button type="button" data-angle="${angle}" aria-pressed="false">${angle}°</button>`).join('')}</div>
    ${radios('screen.sizeMode')}
    ${number('screen.diagonalInches', { when: 'screen.sizeMode=diagonal' })}
    ${number('screen.widthMm', { when: 'screen.sizeMode=manual' })}
    ${number('screen.heightMm', { when: 'screen.sizeMode=manual' })}
    ${advanced(number('screen.maxRoomLeanDeg', { described: true }))}`)}
  ${section('section.tracking', `
    ${select('tracking.mode')}
    ${radios('tracking.smoothing')}
    ${number('tracking.easeSec', { described: true, when: 'tracking.smoothing=custom' })}
    ${number('tracking.briskMmPerSec', { described: true, when: 'tracking.smoothing=custom' })}
    ${number('tracking.goingMmPerSec', { described: true, when: 'tracking.smoothing=custom' })}
    ${slider('tracking.gyroSensitivity')}
    ${advanced(`
      ${automatic('tracking.predictionMs')}
      ${number('tracking.ipdMm', { described: true })}
      ${number('tracking.gyroRecenterSec', { described: true })}
      ${radios('tracking.idle', { described: true })}`)}
    ${button('reset', 'data-action="reset"')}`)}
</form>`;

export const SETTINGS_CSS = `
:host {
  --_wb-bg: var(--wb-bg, Canvas);
  --_wb-text: var(--wb-text, CanvasText);
  --_wb-accent: var(--wb-accent, #3b82f6);
  --_wb-border: var(--wb-border, color-mix(in srgb, var(--_wb-text) 50%, transparent));
  --_wb-quiet: color-mix(in srgb, var(--_wb-text) 72%, var(--_wb-bg));
  --_wb-chosen: color-mix(in srgb, var(--_wb-accent) 18%, var(--_wb-bg));
  --_wb-radius: var(--wb-radius, 0.75rem);
  display: block;
  container-type: inline-size;
  /* Safari may make a size container in a grid as wide as the whole grid. */
  max-inline-size: 100%;
  background: var(--_wb-bg);
  color: var(--_wb-text);
  accent-color: var(--_wb-accent);
}
:host([hidden]), [hidden] { display: none !important; }
*, ::before { box-sizing: border-box; }
.bar { display: grid; gap: 0.5rem; padding: 1rem; border-block-end: 1px solid var(--_wb-border); }
[part~="status"] { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.25rem 1rem; min-block-size: 1.5em; }
.angle, output { font-variant-numeric: tabular-nums; }
.outcome { flex-basis: 100%; }
.outcome:empty { display: none; }
form { display: grid; gap: 2rem; padding: 1rem; }
fieldset { min-inline-size: 0; margin: 0; padding: 0; border: 0; }
legend { padding: 0; }
.section > legend { margin-block-end: 0.75rem; font-size: 1.125em; font-weight: 700; }
.field { margin-block-end: 1.25rem; }
.field > legend, .field > label:not(.choice), .row { margin-block-end: 0.5rem; font-weight: 600; }
.field > label:not(.choice) { display: block; }
.row { display: flex; justify-content: space-between; gap: 1rem; }
.hint { margin-block: 0.5rem 0; color: var(--_wb-quiet); font-size: 0.875em; }
input, select, button { margin: 0; font: inherit; font-size: max(1rem, 1em); color: inherit; }
button, select, summary, .choice, input:not([type="radio"], [type="checkbox"]) { min-block-size: 48px; }
button, select, .choice, input[type="number"] { border: 1px solid var(--_wb-border); border-radius: var(--_wb-radius); background: var(--_wb-bg); }
button, .choice { padding: 0.5rem 0.875rem; cursor: pointer; touch-action: manipulation; }
button.primary { border: 2px solid var(--_wb-accent); font-weight: 600; }
button[aria-pressed="true"], .choice:has(:checked) { border-color: var(--_wb-accent); background: var(--_wb-chosen); box-shadow: inset 0 0 0 1px var(--_wb-accent); }
/* Safari gives its own menu no height. */
select {
  appearance: none; inline-size: 100%; padding-inline: 0.75rem 2.5rem;
  background-image: linear-gradient(45deg, transparent 50%, currentColor 0), linear-gradient(-45deg, transparent 50%, currentColor 0);
  background-position: right 1.25rem center, right 0.875rem center; background-size: 0.375rem 0.375rem; background-repeat: no-repeat;
}
input[type="range"] { display: block; inline-size: 100%; }
input[type="radio"], input[type="checkbox"] { flex: none; inline-size: 1.25rem; block-size: 1.25rem; }
.entry { display: flex; align-items: center; gap: 0.5rem; }
.entry > input { inline-size: 8rem; padding-inline: 0.75rem; }
.entry:has(:disabled) { opacity: 0.5; }
details { margin-block-end: 1.25rem; }
:is(button, input, select, summary):focus-visible { outline: 3px solid var(--_wb-accent); outline-offset: 2px; }
.choice:has(:focus-visible) { outline: 3px solid var(--_wb-accent); outline-offset: 2px; }
.choice > :focus-visible { outline: none; }
fieldset:disabled { opacity: 0.5; }
fieldset fieldset:disabled { opacity: 1; }
.choices { display: flex; flex-wrap: wrap; gap: 0.5rem; }
.choice { display: inline-flex; align-items: center; gap: 0.5rem; }
.device { margin-block: 0.75rem 0; }
.angles { display: grid; grid-template-columns: repeat(7, 1fr); gap: 0.25rem; margin-block-end: 1.25rem; }
.angles > button { padding-inline: 0; }
/* The frame of a screen that runs through the middle of the outer cells: each spot sits where the lens would. */
.monitor { position: relative; display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem 0.5rem; max-inline-size: 26rem; margin-block-start: 1rem; }
.monitor::before { content: ""; position: absolute; inset: 24px calc(100% / 6); border: 3px solid var(--_wb-text); border-radius: 0.5rem; background: color-mix(in srgb, var(--_wb-text) 8%, transparent); }
.monitor > .choice { position: relative; justify-self: center; padding-inline: 0.625rem; white-space: nowrap; }
summary { display: flex; align-items: center; gap: 0.5rem; cursor: pointer; font-weight: 600; }
summary::before { content: "▸"; }
details[open] > summary::before { content: "▾"; }
summary::-webkit-details-marker { display: none; }
@media (pointer: coarse) {
  button, select, summary, .choice, input:not([type="radio"], [type="checkbox"]) { min-block-size: 52px; }
  .monitor::before { inset-block: 26px; }
}
@container (min-width: 32rem) {
  .bar { grid-template-columns: 1fr auto auto; align-items: center; }
}
@container (min-width: 48rem) {
  form { grid-template-columns: 1fr 1fr; column-gap: 3rem; }
  .wide { grid-column: 1 / -1; }
}
@container (min-width: 76rem) { form { grid-template-columns: repeat(3, 1fr); } }
`;
