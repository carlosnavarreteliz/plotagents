import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plot, safePlot } from '../src/index.js';

const data = [['Arica', 87], ['Tarapacá', 112], ['Antofagasta', 131], ['Biobío', 78]].map(([r, v]) => ({ r, v }));
const base = { type: 'bar', data, x: 'r', y: 'v', baseline: 100, width: 720, locale: 'es' };
// Columns (barPath "up"/"down", after a hit rect): M x,yBase V… Qx,yEnd — where each starts and ends.
const cols = (svg) => [...svg.matchAll(/<g class="pa-m" data-tip="([^"\n]+)\n?([^"]*)"><rect[^>]*\/><path d="M[\d.]+,([\d.]+)V[\d.]+Q[\d.]+,([\d.]+)/g)].map((m) => ({ c: m[1], tip: m[2], y0: +m[3], y1: +m[4] }));

test('baseline: columns diverge from 100, up above it and down below it, from one line', () => {
  const svg = plot(base);
  const c = cols(svg);
  assert.equal(c.length, 4);
  const starts = new Set(c.map((k) => k.y0));
  assert.equal(starts.size, 1, 'every bar starts at the base');
  const up = c.find((k) => k.c === 'Antofagasta'), down = c.find((k) => k.c === 'Biobío');
  assert.ok(up.y1 < up.y0 && down.y1 > down.y0);
  // 131 is 31 above, 78 is 22 below: lengths in that ratio (rounded ends aside).
  assert.ok(Math.abs((up.y0 - up.y1) / (down.y1 - down.y0) - 31 / 22) < 0.12);
});

test('baseline: labels, tooltips, axis and refLines stay in the original scale', () => {
  const svg = plot({ ...base, labels: false, refLines: [{ y: 120, label: 'Meta' }], baselineLabel: 'Chile' });
  assert.match(svg, /data-tip="Antofagasta\n131"/);
  assert.ok(!/>31</.test(svg) && !/>-22</.test(svg) && !/>−22</.test(svg));
  assert.match(svg, />Meta · 120</);
  assert.match(svg, />Chile · 100</);
  assert.match(svg, />140</);
  assert.match(svg, />80</);
  const lab = plot(base);
  assert.match(lab, />131</);
  assert.match(lab, />78</);
});

test('baseline: horizontal bars keep the base label off the first bar; phone too', () => {
  for (const width of [720, 358]) {
    const svg = plot({ ...base, horizontal: true, baselineLabel: 'Chile', width });
    const label = /<text x="[\d.]+" y="([\d.]+)"[^>]*>Chile · 100</.exec(svg);
    assert.ok(label, 'base label written');
    const firstBar = Math.min(...[...svg.matchAll(/<g class="pa-m"[^>]*><path d="M[\d.]+,([\d.]+)/g)].map((m) => +m[1]));
    assert.ok(+label[1] < firstBar, `label at ${label[1]}, first bar at ${firstBar}`);
  }
});

test('baseline: validates, false drops the line, stacked bars ignore it', () => {
  const r = safePlot({ ...base, baselineLabel: 'Chile' });
  assert.ok(r.ok);
  assert.deepEqual(r.warnings, []);
  assert.ok(!/Chile · 100/.test(plot({ ...base, baselineLabel: false })));
  const stacked = { type: 'bar', data: data.map((d) => ({ ...d, s: 'a' })).concat(data.map((d) => ({ ...d, s: 'b' }))), x: 'r', y: 'v', series: 's', stack: true };
  assert.equal(plot({ ...stacked, baseline: 100 }), plot(stacked));
});
