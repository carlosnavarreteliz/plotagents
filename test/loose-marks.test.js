import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plot, safePlot } from '../src/index.js';

// Censos irregulares: nadie contó entre ellos, así que nada los une.
const census = [[1854, 1439120], [1865, 1819223], [1875, 2075971], [1895, 2695625], [1907, 3231022], [1920, 3731573], [1930, 4287445], [1940, 5023539]]
  .map(([year, pop]) => ({ year, pop, figure: 'Final' }));
const withPrelim = [...census, { year: 1895, pop: 2712145, figure: 'Preliminary' }];
const base = { type: 'line', data: census, x: 'year', y: 'pop', locale: 'en', width: 720, height: 360 };

// barPath (rounded top): M x0,base V… Q… H x1−r Q x1,… — the second Q starts at the right edge.
const cols = (svg) => [...svg.matchAll(/<path d="M([\d.]+),[\d.]+V[\d.]+Q[^H"]*H[\d.]+Q([\d.]+),[^"]*"[^>]*fill="(?!none)/g)].map((m) => ({ x0: +m[1], x1: +m[2] }));
const dots = (svg) => [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/g)].map((m) => ({ x: +m[1], y: +m[2], r: +m[3] }));

test('connect: false draws one dot per value and no line between them', () => {
  const svg = plot({ ...base, connect: false });
  const g = svg.match(/<g class="pa-m"[^>]*>([\s\S]*?)<\/g>/)[1];
  assert.ok(!/<path[^>]*fill="none"/.test(g), 'no connecting path');
  assert.equal((g.match(/<circle /g) || []).length, 8);
  assert.match(svg, /Dots at their dates, not connected/);
});

test('dots sit at their true x: spacing follows the years, not the order', () => {
  const xs = dots(plot({ ...base, connect: false })).slice(0, 8).map((d) => d.x);
  const per = (i, j) => (xs[j] - xs[i]) / (census[j].year - census[i].year);
  // 1875→1895 (20 years) is twice as wide as 1865→1875 (10 years).
  assert.ok(Math.abs(per(1, 2) - per(2, 3)) < 0.05, `${per(1, 2)} vs ${per(2, 3)}`);
});

test('mark: "column" draws fixed-width columns from zero at their x', () => {
  const svg = plot({ ...base, mark: 'column', barWidth: 12 });
  const c = cols(svg);
  assert.equal(c.length, 8);
  for (const k of c) assert.ok(Math.abs(k.x1 - k.x0 - 12) < 0.05, `width ${k.x1 - k.x0}`);
  const mid = c.map((k) => (k.x0 + k.x1) / 2);
  assert.ok(Math.abs((mid[3] - mid[2]) / 20 - (mid[2] - mid[1]) / 10) < 0.05);
  assert.match(svg, /Columns at their dates/);
  // The first and last column stay inside the SVG.
  assert.ok(c[0].x0 > 0 && c[7].x1 < 720);
});

test('columns narrow only when neighbours would touch', () => {
  const c = cols(plot({ ...base, mark: 'column', barWidth: 60, width: 358 }));
  const mid = c.map((k) => (k.x0 + k.x1) / 2);
  for (let i = 1; i < c.length; i++) assert.ok(c[i].x0 > c[i - 1].x1, 'no overlap');
  assert.ok(c[0].x1 - c[0].x0 < 60);
  assert.ok(mid[1] > mid[0]);
});

test('a dashed second figure at the same x: hatched column beside, hollow ring around', () => {
  const spec = { ...base, data: withPrelim, series: 'figure', dashed: ['Preliminary'], dashedLabel: 'Preliminary' };
  const c = plot({ ...spec, mark: 'column' });
  assert.equal((c.match(/data-dashed="1"/g) || []).length >= 1, true);
  assert.match(c, /fill="url\(#[^"]+-h0\)"/);
  const d = plot({ ...spec, connect: false });
  const ring = dots(d).find((q) => /fill="none"/.test(d.slice(d.indexOf(`cx="${q.x}" cy="${q.y}" r="${q.r}"`), d.indexOf(`cx="${q.x}" cy="${q.y}" r="${q.r}"`) + 120)));
  assert.ok(ring, 'the preliminary dot is an unfilled ring');
  assert.match(d, /Preliminary/);
});

test('spans: true writes the average change per year between consecutive counts', () => {
  const svg = plot({ ...base, connect: false, spans: true });
  assert.equal((svg.match(/class="pa-span"/g) || []).length, 7);
  // (1819223 − 1439120) / 11 = 34555
  assert.match(svg, /data-tip="1854–1865\n\+34,555 a year"/);
  const ch = plot({ ...base, connect: false, spans: 'change' });
  assert.match(ch, /data-tip="1854–1865\n\+380,103"/);
  const own = plot({ ...base, connect: false, spans: [{ from: 1875, to: 1895, label: 'War in between' }] });
  assert.equal((own.match(/class="pa-span"/g) || []).length, 1);
  assert.match(own, />War in between</);
});

test('spans grow the SVG when it has no fixed height, and wrap or stack on a phone', () => {
  const free = { ...base, height: undefined };
  const h = (svg) => +svg.match(/viewBox="0 0 [\d.]+ ([\d.]+)"/)[1];
  assert.ok(h(plot({ ...free, connect: false, spans: true })) > h(plot({ ...free, connect: false })));
  const phone = plot({ ...free, connect: false, spans: true, width: 358 });
  assert.ok(/<line [^>]*stroke-width="0.75"/.test(phone) || />a year</.test(phone), 'stacked rows or wrapped lines');
});

test('xTicks: "data" labels every census year; annotations take a range', () => {
  const svg = plot({ ...base, connect: false, xTicks: 'data', annotations: [{ x: 1879, to: 1884, label: 'War of the Pacific' }] });
  for (const y of [1854, 1865, 1875, 1895, 1907, 1920, 1930, 1940]) assert.match(svg, new RegExp(`>${y}<`));
  assert.match(svg, /<rect class="pa-xband"/);
  assert.match(svg, />War of the Pacific</);
});

test('loose marks validate, and connected lines are unchanged', () => {
  const r = safePlot({ ...base, data: withPrelim, series: 'figure', mark: 'column', spans: true, xTicks: 'data', dashed: ['Preliminary'], annotations: [{ x: 1879, to: 1884, label: 'War' }] });
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.deepEqual(r.warnings.filter((w) => /Unknown option/.test(w.message)), []);
  assert.ok(/fill="none"/.test(plot(base)));
});

// The site draws every chart with two skins whose colours are `var(--x, fallback)`.
// plotWithVars draws once with the fallbacks (hex) and once with rgba() probes and
// requires both drawings to differ only in colours: a hatch pattern built one way
// for hex and another for rgba() used to throw.
test('dashed loose marks render through plotWithVars (var() colours, two skins)', () => {
  const v = (name, fb) => `var(${name}, ${fb})`;
  const theme = (i) => ({ extends: 'papel', surface: v('--paper', ['#fbf7f1', '#ffffff'][i]), ink: v('--ink', ['#2f2a24', '#10202f'][i]), muted: v('--ink-3', ['#9d9284', '#8496a8'][i]), grid: v('--line-soft', ['#ebe2d3', '#eaeff5'][i]) });
  const skins = [
    { theme: theme(0), colors: { Final: v('--accent', '#5a6fae'), Preliminary: v('--accent', '#5a6fae') } },
    { when: 'html:not(.painted)', theme: theme(1), colors: { Final: v('--accent', '#0b3f8c'), Preliminary: v('--accent', '#0b3f8c') } },
  ];
  const spec = { ...base, data: withPrelim, series: 'figure', dashed: ['Preliminary'], dashedLabel: 'Preliminary', crosshair: false, skins };
  for (const extra of [{ mark: 'column' }, { connect: false }, { mark: 'column', theme: undefined, skins: skins.map(({ colors, ...s }) => s) }]) {
    const svg = plot({ ...spec, ...extra });
    if (extra.mark === 'column') assert.match(svg, /<pattern /);
    else assert.match(svg, /fill="none"[^>]*data-dashed="1"/);
    assert.match(svg, /var\(--accent, #5a6fae\)|--pa-s\d/);
  }
  // The same holds for bars, which share the hatch.
  assert.doesNotThrow(() => plot({ type: 'bar', data: [{ c: 'a', v: 1 }, { c: 'b', v: 2 }], x: 'c', y: 'v', dashed: ['b'], skins: skins.map(({ colors, ...s }) => s) }));
});

test('spans: "growth" writes the compound annual rate between exact dates', () => {
  const data = [{ d: '1895-11-28', p: 2695625 }, { d: '1907-11-28', p: 3231022 }, { d: '1920-12-15', p: 3731573 }];
  const svg = plot({ type: 'line', data, x: 'd', y: 'p', mark: 'column', spans: 'growth', xFormat: 'year', xTicks: 'data', locale: 'es', width: 720 });
  // (3231022 / 2695625)^(1 / 12.0) − 1 = 1.52 %
  const years = (Date.UTC(1907, 10, 28) - Date.UTC(1895, 10, 28)) / 31557600000;
  const r = (Math.pow(3231022 / 2695625, 1 / years) - 1) * 100;
  assert.equal(r.toFixed(1), '1.5');
  assert.match(svg, /data-tip="1895–1907\n\+1,5 % al año"/);
  assert.match(svg, />1895</);
  const en = plot({ type: 'line', data, x: 'd', y: 'p', connect: false, spans: 'growth', locale: 'en' });
  assert.match(en, /\+1\.5% a year/);
});

test('spans on a phone: at most two rows; a label that fits nowhere keeps bracket and tooltip', () => {
  const data = Array.from({ length: 16 }, (_, i) => ({ y: 1865 + i * 10, p: 1e6 * (1 + i * 0.3) }));
  const svg = plot({ type: 'line', data, x: 'y', y: 'p', mark: 'column', spans: 'growth', width: 358 });
  const spans = [...svg.matchAll(/<g class="pa-span"[^>]*>([\s\S]*?)<\/g>/g)].map((m) => m[1]);
  assert.equal(spans.length, 15);
  const rowsY = new Set(spans.flatMap((s) => [...s.matchAll(/<text x="[\d.]+" y="([\d.]+)"/g)].map((m) => +m[1])));
  // Two rows of (up to) two lines each: at most four distinct baselines.
  assert.ok(rowsY.size <= 4, `${rowsY.size} baselines`);
  // Every span keeps its bracket.
  for (const s of spans) assert.match(s, /<path d="M/);
});
