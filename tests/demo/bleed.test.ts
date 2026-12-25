import assert from 'node:assert/strict';
import { test } from 'node:test';
import { statusBarBehind } from '../../demo/bleed.js';

const safari = (version: string) => `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${version} Mobile/15E148 Safari/604.1`;
const upright = { userAgent: safari('26.4'), standalone: false, portrait: true, screenHeight: 852 };

test('the page reaches behind the status bar of an upright iPhone', () => {
  assert.deepEqual([852, 874, 844].map(screenHeight => statusBarBehind({ ...upright, screenHeight })), [59, 62, 47]);
  assert.ok(statusBarBehind({ ...upright, screenHeight: 1000 }) >= 62, 'a model that is not known yet leaves no gap');
});

test('the page stays where it is wherever that is not needed or does nothing', () => {
  const chrome = safari('26.4').replace('Version/26.4', 'CriOS/143.0.0.0'), mac = safari('26.4').replace('iPhone;', 'Macintosh;').replace('CPU iPhone OS', 'Intel Mac OS X');
  for (const other of [{ standalone: true }, { portrait: false }, { userAgent: safari('18.6') }, { userAgent: chrome }, { userAgent: mac }]) {
    assert.equal(statusBarBehind({ ...upright, ...other }), 0, JSON.stringify(other));
  }
});
