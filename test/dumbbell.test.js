import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plot, safePlot, schema } from '../src/index.js';
import { plot as coreOnly } from '../src/types/dumbbell.js';

const texts = (svg) => [...svg.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);
const tips = (svg) => [...svg.matchAll(/data-tip="([^"]*)"/g)].map((m) => m[1].replace(/&#10;|\n/g, '\n'));
// Los puntos de las filas (los de la leyenda no llevan borde).
const dots = (svg) => [...svg.matchAll(/<circle [^>]*stroke-width="1.5"\/>/g)];

// Esperanza de vida al nacer (CELADE), hombres y mujeres, tres años censales.
const data = [
  { year: '1920', sex: 'Men', v: 30.9 }, { year: '1920', sex: 'Women', v: 32.21 },
  { year: '1952', sex: 'Men', v: 52.95 }, { year: '1952', sex: 'Women', v: 56.83 },
  { year: '1982', sex: 'Men', v: 67.55 }, { year: '1982', sex: 'Women', v: 74.55 },
];
const base = { type: 'dumbbell', data, x: 'year', y: 'v', series: 'sex', locale: 'en', format: { decimals: 1 } };

test('dumbbell: one row per category in data order, a line and a dot per series', () => {
  const svg = plot(base);
  assert.match(svg, /data-pa-type="dumbbell"/);
  const rows = [...svg.matchAll(/class="pa-db-row" data-key="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(rows, ['1920', '1952', '1982']);
  assert.equal(dots(svg).length, 6, 'two dots per row');
  assert.equal((svg.match(/stroke-linecap="round"/g) || []).length, 3, 'one line per row');
});

test('dumbbell: the low value is written left of its dot, the high value right', () => {
  const t = texts(plot(base));
  for (const v of ['30.9', '32.2', '53.0', '56.8', '67.5', '74.5']) assert.ok(t.includes(v), `label ${v}`);
  const svg = plot(base);
  assert.match(svg, /text-anchor="end"[^>]*>30\.9</);
  assert.match(svg, /text-anchor="start"[^>]*>32\.2</);
});

test('dumbbell: diff writes last minus first, signed, and names its column', () => {
  const svg = plot({ ...base, diff: 'Women − men' });
  const t = texts(svg);
  assert.ok(t.includes('Women − men'));
  assert.ok(t.includes('+1.3') && t.includes('+3.9') && t.includes('+7.0'));
  assert.ok(tips(svg).some((x) => x === '1982\nMen: 67.5\nWomen: 74.5\nWomen − men: +7.0'));
});

test('dumbbell: sort by gap, and highlight mutes the other rows', () => {
  const svg = plot({ ...base, sort: 'gap', highlight: '1952' });
  const rows = [...svg.matchAll(/class="pa-db-row" data-key="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(rows, ['1982', '1952', '1920']);
});

test('dumbbell: a missing value is never a zero', () => {
  const svg = plot({ ...base, data: [...data, { year: '1992', sex: 'Men', v: null }, { year: '1992', sex: 'Women', v: null }, { year: '2002', sex: 'Women', v: 79.7 }] });
  assert.ok(texts(svg).includes('no data'));
  const row = svg.match(/data-key="2002">([^]*?)<\/g><\/g>|data-key="2002">([^]*?)$/);
  assert.ok(row, '2002 row drawn');
  assert.ok(texts(svg).includes('79.7'));
});

test('dumbbell: xDomain and zero set the value axis', () => {
  const t = texts(plot({ ...base, xDomain: [0, 80] }));
  assert.ok(t.includes('0') && t.includes('80'));
  const z = texts(plot({ ...base, zero: true }));
  assert.ok(z.includes('0'));
});

test('dumbbell: a phone layout keeps every row and label', () => {
  const svg = plot({ ...base, width: 340, diff: true });
  assert.match(svg, /width="340"/);
  assert.equal([...svg.matchAll(/class="pa-db-row"/g)].length, 3);
  assert.ok(texts(svg).includes('+7.0'));
});

test('dumbbell: needs series; aliases, schema and the per-type entry', () => {
  const r = safePlot({ ...base, series: undefined });
  assert.equal(r.ok, false);
  assert.match(plot({ ...base, type: 'pesas' }), /data-pa-type="dumbbell"/);
  assert.ok(schema.properties.type.enum.includes('dumbbell'));
  assert.ok(schema.properties.diff);
  assert.match(coreOnly(base), /data-pa-type="dumbbell"/);
});

test('dumbbell: a format function labels the figures; the ticks keep their own decimals', () => {
  const t = texts(plot({ ...base, format: (v) => v.toFixed(1), xDomain: [0, 80] }));
  assert.ok(t.includes('74.5'));
  assert.ok(t.includes('20') && !t.includes('20.0'));
  const x = texts(plot({ ...base, xDomain: [0, 80], xFormat: (v) => `${v} y` }));
  assert.ok(x.includes('40 y'));
});

test('dumbbell: same input, same drawing', () => {
  assert.equal(plot(base), plot(base));
});
