import assert from 'node:assert/strict';
import test from 'node:test';

test('the elements and the Three.js adapter can be imported where there is no DOM', async () => {
  assert.equal(typeof (globalThis as { HTMLElement?: unknown }).HTMLElement, 'undefined');
  const { WindowBoxElement, WindowBoxSettingsElement, defineWindowBoxElements } = await import('../../src/components/index.js');
  assert.equal(typeof WindowBoxElement, 'function');
  assert.equal(typeof WindowBoxSettingsElement, 'function');
  defineWindowBoxElements();
  WindowBoxElement.registerDefaultSources(() => ({ sources: [] }));
  WindowBoxElement.registerDefaultSources(null);
  await import('../../src/three/index.js');
});
