// Oyentes que un gráfico deja fuera de su SVG (contenedor, document): se
// sueltan al redibujar y en update()/destroy(), para no retener mapas viejos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseChart } from '../src/interact.js';

test('releaseChart: a redraw drops the previous listeners, and a release without renew drops the last ones', () => {
  const root = new EventTarget();
  const doc = new EventTarget();
  let calls = 0;
  for (let i = 0; i < 5; i++) {
    const { signal } = releaseChart(root, true);
    root.addEventListener('pointerenter', () => calls++, { signal });
    doc.addEventListener('keydown', () => calls++, { signal });
  }
  root.dispatchEvent(new Event('pointerenter'));
  doc.dispatchEvent(new Event('keydown'));
  assert.equal(calls, 2, 'only the last redraw listens');
  releaseChart(root);
  root.dispatchEvent(new Event('pointerenter'));
  doc.dispatchEvent(new Event('keydown'));
  assert.equal(calls, 2, 'nothing listens after update()/destroy()');
  assert.equal(root.__paAbort, null);
  assert.equal(releaseChart(null), null);
});
