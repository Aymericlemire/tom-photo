// Verifie le calcul et les limites du deplacement parallaxe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parallaxOffset } from '../../public/js/components/parallax.js';

test('parallax follows scrolling in both directions and stays within the image overscan', () => {
  const viewport = 800;
  const height = 400;
  const entering = parallaxOffset(700, height, viewport);
  const centered = parallaxOffset(200, height, viewport);
  const leaving = parallaxOffset(-300, height, viewport);
  assert.ok(entering < centered && centered < leaving);
  assert.equal(centered, 0);
  assert.equal(parallaxOffset(-10000, height, viewport), height * 0.12);
  assert.equal(parallaxOffset(10000, height, viewport), -height * 0.12);
  assert.equal(parallaxOffset(-10000, height, viewport, 0.42), height * 0.42);
  assert.equal(parallaxOffset(0, 0, viewport), 0);
});
