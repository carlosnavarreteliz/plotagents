import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plot, safePlot } from '../src/index.js';

const data = [
  { row: 'A', label: 'North', value: 300 }, { row: 'A', label: 'Centre', value: 600 }, { row: 'A', label: 'South', value: 100 },
  { row: 'B', label: 'Far north', value: 200 }, { row: 'B', label: 'Centre', value: 1300 }, { row: 'B', label: 'South', value: 500 },
];
const spec = { type: 'ribbon', data, width: 720, locale: 'en' };

const widths = (svg) => [...svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/g)].map((m) => ({ x: +m[1], y: +m[2], w: +m[3] }));

test('ribbon: one mark per part, in data order, with its share of the row', () => {
  const svg = plot(spec);
  assert.equal((svg.match(/class="pa-m"/g) || []).length, 6);
  assert.match(svg, /data-tip="North\n300 · 30% of A"/);
  const r = widths(svg);
  // In order within a row: each part starts after the previous one.
  assert.ok(r[0].x < r[1].x && r[1].x < r[2].x);
  assert.equal(r[0].y, r[1].y);
});

test('ribbon: shared scale makes row length follow the total; share fills every row', () => {
  const len = (svg, y) => widths(svg).filter((r) => r.y === y).reduce((s, r) => s + r.w, 0);
  const s = plot(spec);
  const ys = [...new Set(widths(s).map((r) => r.y))];
  const ratio = len(s, ys[1]) / len(s, ys[0]);
  assert.ok(Math.abs(ratio - 2) < 0.05, `ratio ${ratio}`);
  const p = plot({ ...spec, scale: 'share' });
  const pys = [...new Set(widths(p).map((r) => r.y))];
  assert.ok(Math.abs(len(p, pys[1]) - len(p, pys[0])) < 1);
});

test('ribbon: rows meta, breaks, highlight, links and tooltip details', () => {
  const svg = plot({
    ...spec, rows: [{ id: 'B', label: 'Later', note: 'prelim.', href: '/b/' }, { id: 'A', label: 'Earlier' }],
    breaks: [{ before: 'A', label: 'A war' }], highlight: 'B',
    href: 'link', detail: 'more', data: data.map((r) => ({ ...r, link: '/x/', more: 'line one\nline two' })),
  });
  assert.ok(svg.indexOf('>Later<') < svg.indexOf('>Earlier<'));
  assert.match(svg, /prelim\.<\/tspan>/);
  assert.match(svg, /stroke-dasharray="3 3"/);
  assert.match(svg, />A war</);
  assert.match(svg, /opacity="0\.32"/);
  assert.match(svg, /<a href="\/b\/" class="pa-link">/);
  assert.match(svg, /line one\nline two"/);
});

test('ribbon: a name goes inside only when it fits', () => {
  const svg = plot({ ...spec, width: 260 });
  assert.ok(!/>Far north</.test(svg));
  assert.ok(safePlot(spec).ok);
});
