import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plot, safePlot } from '../src/index.js';
import { parseAge } from '../src/charts/pyramid.js';
import { currentView } from '../src/views-client.js';

// Two censuses with different brackets: decennial with an open «70 y más» and
// an unknown-age row; quinquennial up to «80 y más».
const rows = (brackets, k = 1) => brackets.flatMap(([edad, n]) => [{ edad, sexo: 'H', n: n * k }, { edad, sexo: 'M', n: n * k * 1.02 }]);
const old = rows([['0-9', 2000], ['10-19', 1600], ['20-29', 1200], ['30-49', 1400], ['50-69', 600], ['70 y más', 100], ['Ignorada', 50]]);
const recent = rows([['0-4', 500], ['5-9', 520], ['10-14', 540], ['15-19', 560], ['20-39', 2300], ['40-59', 2100], ['60-79', 1200], ['80 y más', 300]]);
const base = { type: 'pyramid', age: 'edad', sex: 'sexo', value: 'n', percent: true, perYear: true, width: 720, locale: 'es' };

test('parseAge reads the usual bracket labels', () => {
  assert.deepEqual(parseAge('0-4'), { lo: 0, hi: 5 });
  assert.deepEqual(parseAge('0 a 4 años'), { lo: 0, hi: 5 });
  assert.deepEqual(parseAge('7–14'), { lo: 7, hi: 15 });
  assert.deepEqual(parseAge('80 y más'), { lo: 80, open: true });
  assert.deepEqual(parseAge('65 años y más'), { lo: 65, open: true });
  assert.deepEqual(parseAge('80+'), { lo: 80, open: true });
  assert.deepEqual(parseAge('Menos de 1'), { lo: 0, hi: 1 });
  assert.deepEqual(parseAge('5'), { lo: 5, hi: 6 });
  assert.deepEqual(parseAge('Ignorada'), { unknown: true });
  assert.equal(parseAge('niños'), null);
});

test('perYear: bar height follows the bracket width, length the value per year of age', () => {
  const svg = plot({ ...base, data: old });
  // A right-side bar (barPath "right", radius 2): M x,y H x1−2 Q… V y1−2 Q… — read its box from its tooltip.
  const box = (age) => {
    const m = new RegExp(`data-tip="${age} · M[^"]*"><rect[^>]*/><path d="M([\\d.]+),([\\d.]+)H([\\d.]+)Q[^V]*V([\\d.]+)`).exec(svg);
    return { w: +m[3] + 2 - +m[1], h: +m[4] + 2 - +m[2] };
  };
  const a = box('0-9'), b = box('30-49');
  // 30-49 covers 20 years, 0-9 ten: twice as tall (each bar loses 1 px to the gap).
  assert.ok(Math.abs((b.h + 1) / (a.h + 1) - 2) < 0.02, `${a.h} vs ${b.h}`);
  // Per year of age: 2000 / 10 = 200 vs 1400 / 20 = 70.
  assert.ok(Math.abs(a.w / b.w - 200 / 70) < 0.05, `${a.w} vs ${b.w}`);
  assert.match(svg, /por año de edad/);
});

test('open bracket hatched and named; unknown age written apart, never spread', () => {
  const svg = plot({ ...base, data: old });
  assert.match(svg, /<pattern /);
  assert.match(svg, /data-dashed="1"/);
  assert.match(svg, />70 y más</);
  assert.match(svg, /Tramo abierto: dibujado de 70 a 100 años/);
  assert.match(svg, /Ignorada: H [\d,]+ ?% · M [\d,]+ ?% \(no se reparte entre los tramos\)/);
  // The unknown row is not an age bracket: no bar or tooltip for it.
  assert.ok(!/data-tip="Ignorada ·/.test(svg));
});

test('an unreadable bracket stops with a fix instead of being dropped', () => {
  const r = safePlot({ ...base, data: [...old, { edad: 'niños', sexo: 'H', n: 1 }] });
  assert.equal(r.ok, false);
  assert.match(r.errors[0].message, /niños/);
});

test('views: one group per census, shared scale, CSS switching, compare outline on top', () => {
  const spec = { ...base, compareData: recent, compareLabel: 'Censo 2024', views: [{ id: 'c1895', label: '1895', data: old }, { id: 'c2024', label: '2024', data: recent }] };
  const r = safePlot(spec);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.deepEqual(r.warnings, []);
  const svg = r.svg;
  assert.match(svg, /data-view="c1895"/);
  assert.match(svg, /data-views="c1895 c2024"/);
  assert.match(svg, /class="pv0"/);
  assert.match(svg, /class="pv1"/);
  assert.match(svg, /:not\(\[data-view="c2024"\]\) \.pv1\{display:none\}/);
  // The shared outline is drawn after both view groups (on top) and once.
  assert.equal((svg.match(/class="pa-compare"/g) || []).length, 2); // one path per side
  assert.ok(svg.lastIndexOf('class="pv1"') < svg.indexOf('class="pa-compare"'));
  // The unknown note lives only in the view that has it.
  const pv1 = svg.slice(svg.indexOf('class="pv1"'));
  assert.ok(!/no se reparte/.test(pv1.slice(0, pv1.indexOf('pa-compare'))));
});

test('viewSelector: rules keyed on an ancestor, readable by currentView', () => {
  const svg = plot({ ...base, views: [{ id: 'a', data: old }, { id: 'b', data: recent }], viewSelector: '#p:has(input[value={id}]:checked)' });
  assert.match(svg, /#p:has\(input\[value=b\]:checked\) \.pa-v[\w]+ \.pv0\{display:none\}/);
  // currentView with a stub element: the selector matches → view "b".
  const fake = {
    matches: (sel) => sel.startsWith('svg[data-views]') ? true : sel.includes('value=b'),
    getAttribute: (k) => (k === 'data-views' ? 'a b' : k === 'data-view' ? 'a' : null),
    querySelectorAll: () => [{ textContent: svg.match(/<style>([\s\S]*?)<\/style>/)[1] }],
  };
  assert.equal(currentView(fake), 'b');
});

test('views without perYear must share brackets; with the same brackets they draw rows', () => {
  const r = safePlot({ ...base, perYear: false, views: [{ id: 'a', data: old }, { id: 'b', data: recent }] });
  assert.equal(r.ok, false);
  assert.match(r.errors[0].fix, /perYear/);
  const same = plot({ ...base, perYear: false, views: [{ id: 'a', data: old }, { id: 'b', data: rows([['0-9', 1], ['10-19', 2], ['20-29', 3], ['30-49', 4], ['50-69', 5], ['70 y más', 6]]) }] });
  assert.match(same, />0-9</);
});

test('views cannot change the frame', () => {
  const r = safePlot({ ...base, views: [{ id: 'a', data: old }, { id: 'b', data: recent, perYear: false }] });
  assert.equal(r.ok, false);
});

test('facet shares the value scale across pyramids (_domains)', () => {
  const data = [...old.map((r) => ({ ...r, yr: 'A' })), ...old.map((r) => ({ ...r, yr: 'B', n: r.n * 3 }))];
  const svg = plot({ type: 'pyramid', facet: 'yr', data, age: 'edad', sex: 'sexo', value: 'n', ageUnknown: 'Ignorada', width: 720 });
  const widest = (p) => Math.max(...[...p.matchAll(/<path d="M([\d.]+),[\d.]+H([\d.]+)/g)].map((m) => Math.abs(+m[2] - +m[1])));
  const [a, b] = svg.split('<svg x=').slice(1).map(widest);
  assert.ok(b > a * 2.5, `${a} vs ${b}`);
});

test('dashed open brackets render through plotWithVars (var() theme, two skins)', () => {
  const v = (n, fb) => `var(${n}, ${fb})`;
  const skins = [{ theme: { surface: v('--paper', '#fbf7f1'), ink: v('--ink', '#2f2a24') } }, { when: 'html.c', theme: { surface: v('--paper', '#ffffff'), ink: v('--ink', '#10202f') } }];
  assert.doesNotThrow(() => plot({ ...base, skins, compareData: recent, views: [{ id: 'a', data: old }, { id: 'b', data: recent }] }));
});
