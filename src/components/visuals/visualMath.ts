export interface Point2D {
  x: number;
  y: number;
}

export interface PolarAxisPoint extends Point2D {
  angleRad: number;
  labelX: number;
  labelY: number;
  textAnchor: 'start' | 'middle' | 'end';
}

export interface ShareSegment {
  id: string;
  label: string;
  value: number;
  ratio: number;
  pct: number;
  startAngleDeg: number;
  endAngleDeg: number;
}

export interface WaterfallStep {
  id: string;
  label: string;
  delta: number;
  start: number;
  end: number;
  kind: 'base' | 'expense' | 'income' | 'total';
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Projects normalized [0..1] radial values onto a regular N-sided polygon centered at (cx, cy).
 */
export function buildRadarPolygonPoints(
  values: readonly number[],
  cx: number,
  cy: number,
  radius: number,
  maxValue = 1000
): Point2D[] {
  const count = values.length;
  if (count === 0) return [];
  const safeMax = maxValue > 0 ? maxValue : 1;
  return values.map((raw, index) => {
    const angle = (-Math.PI / 2) + (index * 2 * Math.PI) / count;
    const ratio = clampUnit(raw / safeMax);
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  });
}

export function buildRadarAxisGuides(
  count: number,
  cx: number,
  cy: number,
  radius: number,
  labelOffset = 26
): PolarAxisPoint[] {
  if (count <= 0) return [];
  return Array.from({ length: count }, (_, index) => {
    const angleRad = (-Math.PI / 2) + (index * 2 * Math.PI) / count;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const textAnchor: PolarAxisPoint['textAnchor'] =
      Math.abs(cos) < 0.22 ? 'middle' : cos > 0 ? 'start' : 'end';
    return {
      x: cx + cos * radius,
      y: cy + sin * radius,
      angleRad,
      labelX: cx + cos * (radius + labelOffset),
      labelY: cy + sin * (radius + labelOffset),
      textAnchor,
    };
  });
}

export function pointsToSvgString(points: readonly Point2D[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

/**
 * Converts a non-negative list of items into angular donut chart segments covering 360 degrees.
 */
export function buildShareSegments(
  items: ReadonlyArray<{ id: string; label: string; value: number }>
): ShareSegment[] {
  const sanitized = items.map((item) => ({
    ...item,
    value: Number.isFinite(item.value) && item.value > 0 ? item.value : 0,
  }));
  const total = sanitized.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return [];

  let cursor = 0;
  return sanitized
    .filter((item) => item.value > 0)
    .map((item) => {
      const ratio = item.value / total;
      const sweep = ratio * 360;
      const startAngleDeg = cursor;
      const endAngleDeg = cursor + sweep;
      cursor = endAngleDeg;
      return {
        id: item.id,
        label: item.label,
        value: item.value,
        ratio,
        pct: ratio * 100,
        startAngleDeg,
        endAngleDeg,
      };
    });
}

/**
 * Creates an SVG path arc for a donut ring slice using clockwise angles starting at 12 o'clock.
 */
export function describeDonutArc(
  cx: number,
  cy: number,
  outerRadius: number,
  innerRadius: number,
  startAngleDeg: number,
  endAngleDeg: number
): string {
  const sweep = Math.min(359.99, Math.max(0, endAngleDeg - startAngleDeg));
  if (sweep <= 0.01) return '';
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const startRad = toRad(startAngleDeg);
  const endRad = toRad(startAngleDeg + sweep);

  const x1 = cx + outerRadius * Math.cos(startRad);
  const y1 = cy + outerRadius * Math.sin(startRad);
  const x2 = cx + outerRadius * Math.cos(endRad);
  const y2 = cy + outerRadius * Math.sin(endRad);
  const x3 = cx + innerRadius * Math.cos(endRad);
  const y3 = cy + innerRadius * Math.sin(endRad);
  const x4 = cx + innerRadius * Math.cos(startRad);
  const y4 = cy + innerRadius * Math.sin(startRad);

  const largeArc = sweep > 180 ? 1 : 0;

  return [
    `M ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `L ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${x4.toFixed(2)} ${y4.toFixed(2)}`,
    'Z',
  ].join(' ');
}

/**
 * Builds an income-statement waterfall sequence from gross revenue down to net income.
 */
export function buildWaterfallSteps(
  baseRevenue: number,
  adjustments: ReadonlyArray<{ id: string; label: string; delta: number; kind: 'expense' | 'income' }>
): { steps: WaterfallStep[]; maxMagnitude: number; minMagnitude: number } {
  const safeBase = Number.isFinite(baseRevenue) ? Math.max(0, baseRevenue) : 0;
  const steps: WaterfallStep[] = [
    {
      id: 'gross',
      label: 'Revenue',
      delta: safeBase,
      start: 0,
      end: safeBase,
      kind: 'base',
    },
  ];

  let running = safeBase;
  let maxMagnitude = safeBase;
  let minMagnitude = 0;

  for (const adj of adjustments) {
    const safeDelta = Number.isFinite(adj.delta) ? adj.delta : 0;
    const start = running;
    const end = running + safeDelta;
    running = end;
    maxMagnitude = Math.max(maxMagnitude, start, end);
    minMagnitude = Math.min(minMagnitude, start, end);
    steps.push({
      id: adj.id,
      label: adj.label,
      delta: safeDelta,
      start,
      end,
      kind: adj.kind,
    });
  }

  maxMagnitude = Math.max(maxMagnitude, running, 1);
  minMagnitude = Math.min(minMagnitude, running, 0);

  steps.push({
    id: 'net',
    label: 'Net / s',
    delta: running,
    start: 0,
    end: running,
    kind: 'total',
  });

  return { steps, maxMagnitude, minMagnitude };
}

/**
 * Maps a base-10 exponent into a clamped [0..1] horizontal timeline fraction.
 */
export function mapExponentToRatio(exponent: number, minExp = 0, maxExp = 200): number {
  if (!Number.isFinite(exponent) || maxExp <= minExp) return 0;
  return clampUnit((exponent - minExp) / (maxExp - minExp));
}

/**
 * Extends the wealth chart one dynamic Omega tier beyond the current frontier.
 * The base ladder remains capped at 10^200 until that horizon is reached.
 */
export function getWealthChartHorizon(currentExponent: number): number {
  if (!Number.isFinite(currentExponent) || currentExponent < 200) return 200;
  const reachedDynamicIndex = Math.floor((currentExponent - 200) / 30);
  return 200 + (reachedDynamicIndex + 1) * 30;
}

/** Returns recent dynamic milestones plus the next frontier as chart markers. */
export function getDynamicWealthChartMarkers(currentExponent: number, horizon = getWealthChartHorizon(currentExponent)): Array<{ label: string; exp: number }> {
  if (!Number.isFinite(currentExponent) || currentExponent < 200) return [];
  const reachedDynamicIndex = Math.max(0, Math.floor((currentExponent - 200) / 30));
  const firstIndex = Math.max(1, reachedDynamicIndex - 3);
  const markers: Array<{ label: string; exp: number }> = [];
  for (let offset = 0; offset <= 4; offset += 1) {
    const index = firstIndex + offset;
    if (index > reachedDynamicIndex + 1) break;
    const exponent = 200 + index * 30;
    if (exponent <= horizon) markers.push({ label: `1e${exponent}`, exp: exponent });
  }
  return markers;
}

/**
 * Maps a debt-to-asset ratio percentage [0..100+] onto a semicircular gauge angle (-90deg to +90deg).
 */
export function mapLeverageToGaugeAngle(debtToAssetPct: number, maxPct = 100): number {
  const ratio = clampUnit(debtToAssetPct / Math.max(1, maxPct));
  return -90 + ratio * 180;
}

/**
 * Computes normalized BigNum log10 approximation safely without floating-point overflow.
 */
export function safeBigNumLog10(m: number, e: number): number {
  if (!Number.isFinite(m) || m <= 0 || !Number.isFinite(e)) return 0;
  return Math.max(0, e + Math.log10(m));
}
