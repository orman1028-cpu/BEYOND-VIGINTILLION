import { BASELINE_CORRIDOR_DEFS, GEO_COUNTRY_MAP } from './atlas';
import type {
  ExtendedCountryCode,
  GeoCountryNode,
  MapLens,
  MapRealm,
  RealmStatus,
  SolarPoint,
  TradeCorridor,
} from './types';

const EARTH_RADIUS_KM = 6371;

/**
 * Great-circle spherical distance between two [lon, lat] WGS84 coordinates in km.
 */
export function haversineDistanceKm(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  const clamped = Math.min(1, Math.max(0, h));
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(clamped)));
}

/**
 * Estimates realistic freight transit time in days from distance and hub infrastructure score.
 */
export function computeTransitDays(distanceKm: number, infraScoreA: number, infraScoreB: number): number {
  const avgInfra = Math.max(20, (infraScoreA + infraScoreB) / 2);
  const speedKmPerDay = 420 + (avgInfra / 100) * 440; // efficient ports clear more maritime/air miles/day
  const customsDays = Math.max(0.5, (100 - avgInfra) / 18);
  return Math.max(1, Math.round((distanceKm / speedKmPerDay + customsDays) * 10) / 10);
}

/**
 * Computes approximate WGS84 subsolar coordinate [lon, lat] for real-time day/night terminator rendering.
 */
export function computeSubsolarPoint(timestampMs: number): SolarPoint {
  const date = new Date(Number.isFinite(timestampMs) ? timestampMs : Date.now());
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const dayOfYear = (date.getTime() - startOfYear) / 86_400_000;
  const utcHours =
    date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  // Subsolar longitude moves 15° westward per UTC hour from 0° at solar noon (12:00 UTC)
  let lon = (12 - utcHours) * 15;
  while (lon > 180) lon -= 360;
  while (lon < -180) lon += 360;
  // Approximate solar declination (-23.44°..+23.44°)
  const lat = Math.round(23.44 * Math.sin(((2 * Math.PI) / 365.2422) * (dayOfYear - 81)) * 100) / 100;
  return { lon: Math.round(lon * 100) / 100, lat };
}

/**
 * Produces normalized 0..100 score and color fill for each tactical map lens.
 */
export function getCountryLensStyle(
  node: GeoCountryNode,
  lens: MapLens,
  options: {
    hasEntity: boolean;
    hasActiveSite: boolean;
    hasPendingEntity: boolean;
    hasRival: boolean;
  }
): { fill: string; stroke: string; score: number; metricLabel: string } {
  if (lens === 'presence') {
    if (options.hasActiveSite || (options.hasEntity && !options.hasPendingEntity)) {
      return {
        fill: 'rgba(212,175,55,0.42)',
        stroke: '#E8C875',
        score: 100,
        metricLabel: 'Active',
      };
    }
    if (options.hasPendingEntity) {
      return {
        fill: 'rgba(232,200,117,0.28)',
        stroke: '#E8C875',
        score: 55,
        metricLabel: 'Pending',
      };
    }
    if (node.inRulebook) {
      return {
        fill: 'rgba(212,175,55,0.12)',
        stroke: 'rgba(212,175,55,0.42)',
        score: 25,
        metricLabel: 'Ready',
      };
    }
    return {
      fill: 'rgba(255,255,255,0.06)',
      stroke: 'rgba(255,255,255,0.18)',
      score: 10,
      metricLabel: 'Preview',
    };
  }

  if (lens === 'tax') {
    const score = Math.max(0, Math.min(100, Math.round(100 - node.corporateTaxPct * 2.5)));
    const fill =
      node.corporateTaxPct <= 13
        ? 'rgba(232,200,117,0.38)'
        : node.corporateTaxPct <= 18
          ? 'rgba(212,175,55,0.30)'
          : node.corporateTaxPct <= 25
            ? 'rgba(168,137,50,0.20)'
            : 'rgba(161,161,170,0.22)';
    const stroke =
      node.corporateTaxPct <= 13 ? '#E8C875' : node.corporateTaxPct <= 25 ? '#D4AF37' : '#A1A1AA';
    return { fill, stroke, score, metricLabel: `${node.corporateTaxPct}% CIT` };
  }

  if (lens === 'logistics') {
    const score = node.infrastructureScore;
    const fill =
      score >= 90
        ? 'rgba(232,200,117,0.40)'
        : score >= 75
          ? 'rgba(212,175,55,0.24)'
          : 'rgba(161,161,170,0.18)';
    return {
      fill,
      stroke: score >= 90 ? '#E8C875' : score >= 75 ? '#D4AF37' : '#A1A1AA',
      score,
      metricLabel: `${score}/100 Infra`,
    };
  }

  if (lens === 'risk') {
    const score = node.complianceDifficulty;
    const fill =
      node.sanctionsRisk === 'elevated' || score >= 70
        ? 'rgba(255,255,255,0.22)'
        : node.sanctionsRisk === 'moderate' || score >= 50
          ? 'rgba(232,200,117,0.26)'
          : 'rgba(212,175,55,0.22)';
    const stroke =
      node.sanctionsRisk === 'elevated' || score >= 70
        ? '#FFFFFF'
        : node.sanctionsRisk === 'moderate' || score >= 50
          ? '#E8C875'
          : '#A88932';
    return { fill, stroke, score, metricLabel: `Friction ${score}` };
  }

  // rivals lens
  if (options.hasRival) {
    return {
      fill: 'rgba(232,200,117,0.32)',
      stroke: '#E8C875',
      score: 85,
      metricLabel: 'AI HQ',
    };
  }
  return {
    fill: 'rgba(255,255,255,0.06)',
    stroke: 'rgba(255,255,255,0.16)',
    score: 15,
    metricLabel: 'Open',
  };
}

/**
 * Builds active trade corridors combining baseline maritime/air lanes,
 * player subsidiary HQ links, and live international trade invoices.
 */
export function buildTradeCorridors(params: {
  homeJurisdiction: ExtendedCountryCode;
  subsidiaryJurisdictions: readonly ExtendedCountryCode[];
  invoiceRoutes: ReadonlyArray<{
    from: ExtendedCountryCode;
    to: ExtendedCountryCode;
    label: string;
    volumeLabel?: string;
  }>;
}): TradeCorridor[] {
  const result: TradeCorridor[] = [];
  const seen = new Set<string>();

  const pushRoute = (
    fromId: ExtendedCountryCode,
    toId: ExtendedCountryCode,
    label: string,
    kind: TradeCorridor['kind'],
    riskLevel: TradeCorridor['riskLevel'],
    chokepoint?: string,
    volumeLabel?: string
  ) => {
    const a = GEO_COUNTRY_MAP[fromId];
    const b = GEO_COUNTRY_MAP[toId];
    if (!a || !b || fromId === toId) return;
    const key = [fromId, toId].sort().join('--') + ':' + kind;
    if (seen.has(key)) return;
    seen.add(key);

    const distanceKm = haversineDistanceKm(a.coords, b.coords);
    const transitDays = computeTransitDays(distanceKm, a.infrastructureScore, b.infrastructureScore);
    const freightMultiplier = Math.round((1 + distanceKm / 18_000) * 100) / 100;

    result.push({
      id: `${kind}-${fromId}-${toId}`,
      fromId,
      toId,
      label,
      distanceKm,
      transitDays,
      freightMultiplier,
      chokepoint,
      riskLevel,
      kind,
      volumeLabel,
    });
  };

  for (const inv of params.invoiceRoutes) {
    pushRoute(inv.from, inv.to, inv.label, 'invoice', 'low', undefined, inv.volumeLabel);
  }

  for (const subId of params.subsidiaryJurisdictions) {
    const target = GEO_COUNTRY_MAP[subId];
    if (!target) continue;
    pushRoute(
      params.homeJurisdiction,
      subId,
      `${params.homeJurisdiction} ↔ ${subId} Subsidiary Link`,
      'subsidiary',
      target.sanctionsRisk === 'elevated' ? 'moderate' : 'low',
      target.chokepointNote
    );
  }

  for (const def of BASELINE_CORRIDOR_DEFS) {
    pushRoute(def.from, def.to, def.label, 'baseline', def.riskLevel, def.chokepoint);
  }

  return result;
}

/**
 * Resolves which multi-realm map views are unlocked for the player's current expansion stage.
 */
export function getUnlockedRealms(completedExpansions: readonly string[]): RealmStatus[] {
  const has = (id: string) => completedExpansions.includes(id);
  return [
    {
      id: 'earth',
      label: 'Earth',
      subtitle: 'Global Sovereign Atlas',
      unlocked: true,
      scaleLabel: '10⁰ – 10²⁴',
    },
    {
      id: 'orbital',
      label: 'Orbital Ring',
      subtitle: 'Equatorial Tether & LEO Hubs',
      unlocked: has('exp_orbital_elevator'),
      requiredExpansionId: 'exp_orbital_elevator',
      requiredLabel: 'Equatorial Orbital Tether',
      scaleLabel: '10²⁵ – 10⁴¹',
    },
    {
      id: 'lunar',
      label: 'Lunar Ring',
      subtitle: 'Regolith Smelters & Vaults',
      unlocked: has('exp_lunar_industrial_ring'),
      requiredExpansionId: 'exp_lunar_industrial_ring',
      requiredLabel: 'Lunar Industrial Ring',
      scaleLabel: '10⁴² – 10⁶²',
    },
    {
      id: 'dyson',
      label: 'Dyson Swarm',
      subtitle: 'Stellar Energy Consortium',
      unlocked: has('exp_dyson_consortium'),
      requiredExpansionId: 'exp_dyson_consortium',
      requiredLabel: 'Dyson Energy Consortium',
      scaleLabel: '10⁶³+',
    },
  ];
}
