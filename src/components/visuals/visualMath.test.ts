import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRadarAxisGuides,
  buildRadarPolygonPoints,
  buildShareSegments,
  buildWaterfallSteps,
  clampUnit,
  describeDonutArc,
  getDynamicWealthChartMarkers,
  getWealthChartHorizon,
  mapExponentToRatio,
  mapLeverageToGaugeAngle,
  safeBigNumLog10,
} from './visualMath';

test('clampUnit clamps finite and non-finite inputs to [0, 1]', () => {
  assert.equal(clampUnit(-0.5), 0);
  assert.equal(clampUnit(0.42), 0.42);
  assert.equal(clampUnit(1.9), 1);
  assert.equal(clampUnit(Number.NaN), 0);
  assert.equal(clampUnit(Number.POSITIVE_INFINITY), 0);
});

test('buildRadarPolygonPoints projects exact N-sided radial coordinates', () => {
  const pts = buildRadarPolygonPoints([1000, 500, 0, 1000], 100, 100, 50, 1000);
  assert.equal(pts.length, 4);
  assert.ok(Math.abs(pts[0].x - 100) < 0.01 && Math.abs(pts[0].y - 50) < 0.01);
  assert.ok(Math.abs(pts[1].x - 125) < 0.01 && Math.abs(pts[1].y - 100) < 0.01);
  assert.ok(Math.abs(pts[2].x - 100) < 0.01 && Math.abs(pts[2].y - 100) < 0.01);
  assert.ok(Math.abs(pts[3].x - 50) < 0.01 && Math.abs(pts[3].y - 100) < 0.01);

  const guides = buildRadarAxisGuides(7, 150, 150, 80, 20);
  assert.equal(guides.length, 7);
  assert.equal(guides[0].textAnchor, 'middle');
});

test('buildShareSegments normalizes positive shares across 360 degrees and describeDonutArc returns valid path', () => {
  const segs = buildShareSegments([
    { id: 'a', label: 'Food', value: 75 },
    { id: 'b', label: 'Retail', value: 25 },
    { id: 'c', label: 'Empty', value: 0 },
  ]);
  assert.equal(segs.length, 2);
  assert.equal(segs[0].pct, 75);
  assert.equal(segs[0].startAngleDeg, 0);
  assert.equal(segs[0].endAngleDeg, 270);
  assert.equal(segs[1].startAngleDeg, 270);
  assert.equal(segs[1].endAngleDeg, 360);

  const path = describeDonutArc(90, 90, 70, 50, 0, 270);
  assert.ok(path.startsWith('M ') && path.endsWith('Z'));
  assert.equal(describeDonutArc(90, 90, 70, 50, 10, 10), '');
  assert.deepEqual(buildShareSegments([{ id: 'x', label: 'None', value: 0 }]), []);
});

test('buildWaterfallSteps computes accurate cumulative bridge ending at net income', () => {
  const res = buildWaterfallSteps(100, [
    { id: 'cogs', label: 'COGS', delta: -30, kind: 'expense' },
    { id: 'payroll', label: 'Payroll', delta: -20, kind: 'expense' },
    { id: 'yield', label: 'Yield', delta: 10, kind: 'income' },
  ]);
  assert.equal(res.steps.length, 5);
  assert.equal(res.steps[0].end, 100);
  assert.equal(res.steps[1].start, 100);
  assert.equal(res.steps[1].end, 70);
  assert.equal(res.steps[2].end, 50);
  assert.equal(res.steps[3].end, 60);
  assert.equal(res.steps[4].kind, 'total');
  assert.equal(res.steps[4].end, 60);
});

test('mapExponentToRatio, mapLeverageToGaugeAngle, and safeBigNumLog10 behave safely at extremes', () => {
  assert.equal(mapExponentToRatio(0, 0, 200), 0);
  assert.equal(mapExponentToRatio(100, 0, 200), 0.5);
  assert.equal(mapExponentToRatio(250, 0, 200), 1);

  assert.equal(mapLeverageToGaugeAngle(0, 100), -90);
  assert.equal(mapLeverageToGaugeAngle(50, 100), 0);
  assert.equal(mapLeverageToGaugeAngle(120, 100), 90);

  assert.equal(safeBigNumLog10(0, 5), 0);
  assert.ok(Math.abs(safeBigNumLog10(1, 63) - 63) < 0.001);
  assert.ok(Math.abs(safeBigNumLog10(3.162, 12) - 12.5) < 0.01);
});

test('wealth chart horizon and markers continue through dynamic Omega tiers', () => {
  assert.equal(getWealthChartHorizon(199.9), 200);
  assert.equal(getWealthChartHorizon(200), 230);
  assert.equal(getWealthChartHorizon(229.9), 230);
  assert.equal(getWealthChartHorizon(230), 260);
  assert.equal(getWealthChartHorizon(260), 290);
  assert.deepEqual(getDynamicWealthChartMarkers(200), [{ label: '1e230', exp: 230 }]);
  assert.deepEqual(getDynamicWealthChartMarkers(230), [{ label: '1e230', exp: 230 }, { label: '1e260', exp: 260 }]);
});
