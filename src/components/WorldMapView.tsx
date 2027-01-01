import { memo, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { geoCircle, geoContains, geoGraticule, geoNaturalEarth1, geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-110m.json';
import {
  ArrowUpRight,
  Compass,
  Globe,
  Layers,
  Lock,
  Minus,
  Navigation,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Sun,
} from 'lucide-react';
import { GEO_COUNTRIES, GEO_COUNTRY_MAP } from '../engine/geo/atlas';
import {
  buildTradeCorridors,
  computeSubsolarPoint,
  getCountryLensStyle,
  getUnlockedRealms,
} from '../engine/geo/calculations';
import type {
  ExtendedCountryCode,
  GeoCountryNode,
  MapLens,
  MapRealm,
  TradeCorridor,
} from '../engine/geo/types';
import type { JurisdictionId } from '../engine/regulatory/types';
import { RIVAL_PROFILES, type LocalRivalLeagueState } from '../engine/rivalLeague';
import type { EconomicSummary, GameState, NavTab } from '../engine/types';
import { fromNumber, mul } from '../engine/bigNum';
import { getWorldTimeSnapshot } from '../engine/worldTime';
import { formatMoney } from '../utils/format';
import { ModuleBanner } from './visuals/ModuleBanner';
import { VISUAL_ASSETS } from './visuals/visualAssets';

interface WorldMapViewProps {
  state: GameState;
  economy: EconomicSummary;
  rivalLeague: LocalRivalLeagueState;
  onCreateSubsidiary: (legalName: string, jurisdictionId: JurisdictionId) => void;
  onNavigate: (tab: NavTab) => void;
}

type ProjectionMode = 'flat' | 'globe';

const LENS_ITEMS: ReadonlyArray<{ id: MapLens; label: string; shortLabel: string }> = [
  { id: 'presence', label: 'Presence', shortLabel: 'Presence' },
  { id: 'tax', label: 'Tax & CIT', shortLabel: 'Tax' },
  { id: 'logistics', label: 'Logistics', shortLabel: 'Logistics' },
  { id: 'risk', label: 'Risk', shortLabel: 'Risk' },
  { id: 'rivals', label: 'AI Rivals', shortLabel: 'Rivals' },
];

const FLAT_W = 960;
const FLAT_H = 490;
const GLOBE_W = 660;
const GLOBE_H = 500;
const DEFAULT_ROTATION: [number, number, number] = [-65, -20, 0];
const GRATICULE_GEO = geoGraticule().step([30, 30])();
const SPHERE_GEO = { type: 'Sphere' } as const;

const LABEL_OFFSETS: Partial<Record<ExtendedCountryCode, { dx: number; dy: number; anchor?: 'start' | 'end' }>> = {
  IE: { dx: -8, dy: 2, anchor: 'end' },
  GB: { dx: -6, dy: -9, anchor: 'end' },
  DE: { dx: 8, dy: -7, anchor: 'start' },
  CH: { dx: 8, dy: 11, anchor: 'start' },
  SG: { dx: 8, dy: -7, anchor: 'start' },
  ID: { dx: 8, dy: 10, anchor: 'start' },
  CN: { dx: 8, dy: 3, anchor: 'start' },
  JP: { dx: 8, dy: 3, anchor: 'start' },
  IN: { dx: -8, dy: 4, anchor: 'end' },
  AE: { dx: -8, dy: 4, anchor: 'end' },
};

const LENS_LEGENDS: Record<MapLens, ReadonlyArray<{ color: string; label: string }>> = {
  presence: [
    { color: '#E8C875', label: 'Active HQ / Site' },
    { color: '#A88932', label: 'Pending Registration' },
    { color: 'rgba(212,175,55,0.45)', label: 'Rulebook Ready' },
    { color: 'rgba(255,255,255,0.28)', label: 'Preview Region' },
  ],
  tax: [
    { color: '#E8C875', label: 'Low CIT (≤13%)' },
    { color: '#D4AF37', label: 'Competitive (14–25%)' },
    { color: '#A1A1AA', label: 'High CIT (>25%)' },
  ],
  logistics: [
    { color: '#E8C875', label: 'Tier-1 Infra (90+)' },
    { color: '#D4AF37', label: 'Strong (75–89)' },
    { color: '#A1A1AA', label: 'Developing (<75)' },
  ],
  risk: [
    { color: '#A88932', label: 'Low Friction' },
    { color: '#E8C875', label: 'Moderate' },
    { color: '#FFFFFF', label: 'Elevated Risk' },
  ],
  rivals: [
    { color: '#E8C875', label: 'AI Rival HQ' },
    { color: 'rgba(255,255,255,0.28)', label: 'Open Market' },
  ],
};

function formatLocalHubTime(calendarTimestampMs: number, offsetHours: number): string {
  const shifted = new Date(calendarTimestampMs + offsetHours * 3_600_000);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  const sign = offsetHours >= 0 ? '+' : '';
  return `${hh}:${mm} (UTC${sign}${offsetHours})`;
}

interface SovereignMapCanvasProps {
  projectionMode: ProjectionMode;
  rotLon: number;
  rotLat: number;
  zoom: number;
  lens: MapLens;
  showTerminator: boolean;
  solarLon: number;
  solarLat: number;
  selectedId: ExtendedCountryCode;
  hoveredCorridorId: string | null;
  presenceSignature: string;
  corridors: TradeCorridor[];
  onSelectCountry: (node: GeoCountryNode) => void;
  onPointerDown: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: () => void;
}

// Compute Natural Earth TopoJSON features once at module load so mount is instant
const WORLD_TOPO_FEATURES: Feature<Geometry>[] = (() => {
  const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
  const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry>;
  return fc.features;
})();

const HUB_BY_ISO = new Map<string, GeoCountryNode>(
  GEO_COUNTRIES.map((node) => [node.isoNumeric, node])
);

const SovereignMapCanvas = memo(function SovereignMapCanvas({
  projectionMode,
  rotLon,
  rotLat,
  zoom,
  lens,
  showTerminator,
  solarLon,
  solarLat,
  selectedId,
  hoveredCorridorId,
  presenceSignature,
  corridors,
  onSelectCountry,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: SovereignMapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewW = projectionMode === 'globe' ? GLOBE_W : FLAT_W;
  const viewH = projectionMode === 'globe' ? GLOBE_H : FLAT_H;

  const projection = useMemo(() => {
    if (projectionMode === 'globe') {
      return geoOrthographic()
        .scale(226 * zoom)
        .translate([GLOBE_W / 2, GLOBE_H / 2])
        .rotate([rotLon, rotLat, 0])
        .clipAngle(90);
    }
    return geoNaturalEarth1()
      .scale(172 * zoom)
      .translate([FLAT_W / 2, FLAT_H / 2 + 12]);
  }, [projectionMode, rotLon, rotLat, zoom]);

  const presenceFlags = useMemo(() => {
    const map = new Map<ExtendedCountryCode, { hasEntity: boolean; hasActiveSite: boolean; hasPendingEntity: boolean }>();
    if (!presenceSignature) return map;
    for (const part of presenceSignature.split('|')) {
      const [id, flags] = part.split(':');
      if (!id || !flags) continue;
      map.set(id as ExtendedCountryCode, {
        hasEntity: flags.includes('e'),
        hasActiveSite: flags.includes('s'),
        hasPendingEntity: flags.includes('p'),
      });
    }
    return map;
  }, [presenceSignature]);

  const getPointCosDist = useCallback(
    (coords: [number, number]) => {
      if (projectionMode === 'flat') return 1;
      const [lon, lat] = coords;
      const rad = Math.PI / 180;
      const centerLon = -rotLon * rad;
      const centerLat = -rotLat * rad;
      const pLon = lon * rad;
      const pLat = lat * rad;
      return (
        Math.sin(centerLat) * Math.sin(pLat) +
        Math.cos(centerLat) * Math.cos(pLat) * Math.cos(pLon - centerLon)
      );
    },
    [projectionMode, rotLon, rotLat]
  );

  // Paint full globe/atlas frame in ~2-4ms using native HTML5 2D Canvas + d3-geo
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(viewW * dpr);
    const targetH = Math.round(viewH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    const path = geoPath(projection, ctx);

    // Subtle orbital compass frame ring for globe mode
    if (projectionMode === 'globe') {
      ctx.save();
      ctx.strokeStyle = 'rgba(212,175,55,0.18)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(GLOBE_W / 2, GLOBE_H / 2, 240, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(32, GLOBE_H / 2);
      ctx.lineTo(78, GLOBE_H / 2);
      ctx.moveTo(GLOBE_W - 78, GLOBE_H / 2);
      ctx.lineTo(GLOBE_W - 32, GLOBE_H / 2);
      ctx.stroke();
      ctx.restore();
    }

    // Ocean sphere gradient
    const oceanGrad = ctx.createRadialGradient(
      viewW * 0.42,
      viewH * 0.36,
      viewH * 0.06,
      viewW * 0.5,
      viewH * 0.5,
      projectionMode === 'globe' ? 245 * zoom : viewW * 0.52
    );
    oceanGrad.addColorStop(0, '#1C1C1E');
    oceanGrad.addColorStop(0.65, '#101114');
    oceanGrad.addColorStop(1, '#000000');

    ctx.beginPath();
    path(SPHERE_GEO);
    ctx.fillStyle = oceanGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(212,175,55,0.38)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Clip inside sphere/atlas outline for crisp landmasses, graticule, terminator & arcs
    ctx.save();
    ctx.beginPath();
    path(SPHERE_GEO);
    ctx.clip();

    // Graticule lines
    ctx.beginPath();
    path(GRATICULE_GEO);
    ctx.strokeStyle = 'rgba(212,175,55,0.09)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // Background non-playable countries
    ctx.beginPath();
    for (let idx = 0; idx < WORLD_TOPO_FEATURES.length; idx++) {
      const feat = WORLD_TOPO_FEATURES[idx];
      const iso = String(feat.id ?? idx).padStart(3, '0');
      if (HUB_BY_ISO.has(iso)) continue;
      path(feat);
    }
    ctx.fillStyle = '#1C1C1E';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Interactive sovereign hub country fills
    for (let idx = 0; idx < WORLD_TOPO_FEATURES.length; idx++) {
      const feat = WORLD_TOPO_FEATURES[idx];
      const iso = String(feat.id ?? idx).padStart(3, '0');
      const node = HUB_BY_ISO.get(iso);
      if (!node) continue;
      const flags = presenceFlags.get(node.id) ?? {
        hasEntity: false,
        hasActiveSite: false,
        hasPendingEntity: false,
      };
      const style = getCountryLensStyle(node, lens, {
        hasEntity: flags.hasEntity,
        hasActiveSite: flags.hasActiveSite,
        hasPendingEntity: flags.hasPendingEntity,
        hasRival: Boolean(node.aiRivalId),
      });
      const isSelected = node.id === selectedId;
      ctx.beginPath();
      path(feat);
      ctx.fillStyle = style.fill;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#E8C875' : style.stroke;
      ctx.lineWidth = isSelected ? 1.7 : 0.9;
      ctx.stroke();
    }

    // Real-time solar night hemisphere terminator
    if (showTerminator) {
      let antiLon = solarLon + 180;
      if (antiLon > 180) antiLon -= 360;
      const nightCircle = geoCircle().center([antiLon, -solarLat]).radius(90)();
      ctx.beginPath();
      path(nightCircle);
      ctx.fillStyle = 'rgba(0,0,0,0.46)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212,175,55,0.24)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Great-circle trade corridors differentiated by width and dash cadence
    for (const cor of corridors) {
      const a = GEO_COUNTRY_MAP[cor.fromId];
      const b = GEO_COUNTRY_MAP[cor.toId];
      if (!a || !b) continue;
      const highlighted =
        cor.fromId === selectedId || cor.toId === selectedId || hoveredCorridorId === cor.id;
      ctx.beginPath();
      path({
        type: 'LineString',
        coordinates: [a.coords, b.coords],
      });
      if (cor.kind === 'invoice') {
        ctx.strokeStyle = '#E8C875';
        ctx.lineWidth = 2.0;
        ctx.setLineDash([6, 3]);
      } else if (cor.kind === 'subsidiary') {
        ctx.strokeStyle = '#D4AF37';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([]);
      } else if (cor.riskLevel === 'high') {
        ctx.strokeStyle = highlighted ? 'rgba(255,255,255,0.9)' : 'rgba(161,161,170,0.55)';
        ctx.lineWidth = highlighted ? 1.5 : 1.0;
        ctx.setLineDash([2, 4]);
      } else {
        ctx.strokeStyle = highlighted ? 'rgba(232,200,117,0.82)' : 'rgba(212,175,55,0.32)';
        ctx.lineWidth = highlighted ? 1.4 : 0.9;
        ctx.setLineDash([4, 5]);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Hub dots and crisp mono labels
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    for (const node of GEO_COUNTRIES) {
      const cosDist = getPointCosDist(node.coords);
      if (cosDist < 0.02) continue;
      const projected = projection(node.coords);
      if (!projected) continue;
      const [cx, cy] = projected;
      const flags = presenceFlags.get(node.id) ?? {
        hasEntity: false,
        hasActiveSite: false,
        hasPendingEntity: false,
      };
      const isSelected = node.id === selectedId;
      const isActive = (flags.hasEntity && !flags.hasPendingEntity) || flags.hasActiveSite;
      const style = getCountryLensStyle(node, lens, {
        hasEntity: flags.hasEntity,
        hasActiveSite: flags.hasActiveSite,
        hasPendingEntity: flags.hasPendingEntity,
        hasRival: Boolean(node.aiRivalId),
      });

      if (isSelected || isActive) {
        ctx.beginPath();
        ctx.arc(cx, cy, isSelected ? 12 : 9, 0, Math.PI * 2);
        ctx.strokeStyle = isSelected ? '#E8C875' : style.stroke;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, isSelected ? 5 : 3.8, 0, Math.PI * 2);
      ctx.fillStyle = isActive ? '#E8C875' : style.stroke;
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      if (isSelected || cosDist >= 0.14) {
        const offset = LABEL_OFFSETS[node.id] ?? { dx: 8, dy: 0, anchor: 'start' };
        ctx.textAlign = offset.anchor ?? 'start';
        ctx.font = isSelected
          ? '700 11px ui-monospace, SFMono-Regular, Menlo, monospace'
          : '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 3.2;
        ctx.strokeText(node.id, cx + offset.dx, cy + offset.dy);
        ctx.fillStyle = isSelected ? '#E8C875' : 'rgba(245,230,196,0.92)';
        ctx.fillText(node.id, cx + offset.dx, cy + offset.dy);
      }
    }

    ctx.restore();

    // Subtle atmospheric gold rim sheen on globe
    if (projectionMode === 'globe') {
      const rimGrad = ctx.createRadialGradient(
        GLOBE_W / 2,
        GLOBE_H / 2,
        226 * zoom * 0.85,
        GLOBE_W / 2,
        GLOBE_H / 2,
        226 * zoom
      );
      rimGrad.addColorStop(0, 'rgba(212,175,55,0)');
      rimGrad.addColorStop(1, 'rgba(212,175,55,0.24)');
      ctx.beginPath();
      path(SPHERE_GEO);
      ctx.fillStyle = rimGrad;
      ctx.fill();
    }
  }, [
    viewW,
    viewH,
    projectionMode,
    projection,
    zoom,
    lens,
    showTerminator,
    solarLon,
    solarLat,
    selectedId,
    hoveredCorridorId,
    presenceFlags,
    corridors,
    getPointCosDist,
  ]);

  const handleCanvasClick = (e: ReactMouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * viewW;
    const y = ((e.clientY - rect.top) / rect.height) * viewH;

    // 1. Check nearby hub pin hit first (makes tiny city-states like Singapore effortless to click)
    let closest: { node: GeoCountryNode; dist: number } | null = null;
    for (const node of GEO_COUNTRIES) {
      if (getPointCosDist(node.coords) < 0.02) continue;
      const proj = projection(node.coords);
      if (!proj) continue;
      const dist = Math.hypot(proj[0] - x, proj[1] - y);
      if (dist <= 16 && (!closest || dist < closest.dist)) {
        closest = { node, dist };
      }
    }
    if (closest) {
      onSelectCountry(closest.node);
      return;
    }

    // 2. Otherwise hit-test the country polygon mathematically via projection.invert + geoContains
    const inv = projection.invert?.([x, y]);
    if (!inv) return;
    for (let idx = 0; idx < WORLD_TOPO_FEATURES.length; idx++) {
      const feat = WORLD_TOPO_FEATURES[idx];
      const iso = String(feat.id ?? idx).padStart(3, '0');
      const node = HUB_BY_ISO.get(iso);
      if (node && geoContains(feat, inv)) {
        onSelectCountry(node);
        return;
      }
    }
  };

  return (
    <div
      className="relative w-full max-w-full flex items-center justify-center max-h-[250px] sm:max-h-[340px] lg:max-h-[390px] xl:max-h-[415px]"
      style={{ aspectRatio: `${viewW} / ${viewH}` }}
    >
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        role="img"
        aria-label="Interactive vector world map with countries, trade arcs, solar terminator, and economic hub markers"
        className={`w-full h-full object-contain select-none ${
          projectionMode === 'globe' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        }`}
      />
    </div>
  );
});

export function WorldMapView({
  state,
  economy,
  rivalLeague,
  onCreateSubsidiary,
  onNavigate,
}: WorldMapViewProps) {
  const [projectionMode, setProjectionMode] = useState<ProjectionMode>('globe');
  const [lens, setLens] = useState<MapLens>('presence');
  const [realm, setRealm] = useState<MapRealm>('earth');
  const [selectedId, setSelectedId] = useState<ExtendedCountryCode>('ID');
  const [showTerminator, setShowTerminator] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState<[number, number, number]>(DEFAULT_ROTATION);
  const [subsidiaryName, setSubsidiaryName] = useState('');
  const [hoveredCorridor, setHoveredCorridor] = useState<TradeCorridor | null>(null);
  const dragRef = useRef<{ x: number; y: number; rot: [number, number, number] } | null>(null);

  const worldTime = useMemo(() => getWorldTimeSnapshot(state.worldTime), [state.worldTime]);
  const solarMinuteBucket = Math.floor(worldTime.calendarTimestamp / 60_000);
  const subsolar = useMemo(
    () => computeSubsolarPoint(solarMinuteBucket * 60_000),
    [solarMinuteBucket]
  );

  // Derive live corporate presence per country from state.corporateRegistry
  const presenceByCountry = useMemo(() => {
    const map = new Map<
      ExtendedCountryCode,
      { entities: number; activeEntities: number; pendingEntities: number; sites: number }
    >();
    for (const c of GEO_COUNTRIES) {
      map.set(c.id, { entities: 0, activeEntities: 0, pendingEntities: 0, sites: 0 });
    }
    for (const entity of state.corporateRegistry.entities) {
      const entry = map.get(entity.incorporationJurisdiction);
      if (!entry) continue;
      entry.entities += 1;
      if (entity.isActive && entity.status === 'active') entry.activeEntities += 1;
      else entry.pendingEntities += 1;
    }
    for (const site of state.corporateRegistry.sites) {
      const entry = map.get(site.jurisdictionId);
      if (entry) entry.sites += 1;
    }
    return map;
  }, [state.corporateRegistry]);

  const rivalProfileById = useMemo(() => {
    return new Map(RIVAL_PROFILES.map((p) => [p.id, p]));
  }, []);

  const rivalStateById = useMemo(() => {
    return new Map(rivalLeague.rivals.map((r) => [r.id, r]));
  }, [rivalLeague.rivals]);

  const corridors = useMemo(() => {
    const home = (state.corporateRegistry.entities[0]?.incorporationJurisdiction ?? 'ID') as ExtendedCountryCode;
    const subsidiaryJurisdictions = Array.from(
      new Set(
        state.corporateRegistry.entities
          .map((e) => e.incorporationJurisdiction as ExtendedCountryCode)
          .filter((id) => id !== home)
      )
    );
    const invoiceRoutes = state.corporateRegistry.tradeInvoices
      .filter((inv) => inv.status !== 'void')
      .slice(0, 12)
      .map((inv) => {
        const entity = state.corporateRegistry.entities.find((e) => e.id === inv.entityId);
        const from = (inv.direction === 'receivable'
          ? entity?.incorporationJurisdiction ?? home
          : inv.counterpartyJurisdiction) as ExtendedCountryCode;
        const to = (inv.direction === 'receivable'
          ? inv.counterpartyJurisdiction
          : entity?.incorporationJurisdiction ?? home) as ExtendedCountryCode;
        const usdGross = mul(inv.originalGrossAmount, fromNumber(inv.issueFxRateToUSD || 1));
        return {
          from,
          to,
          label: `${inv.invoiceNumber} · ${inv.counterpartyName}`,
          volumeLabel: formatMoney(usdGross, state.settings),
        };
      });
    return buildTradeCorridors({ homeJurisdiction: home, subsidiaryJurisdictions, invoiceRoutes });
  }, [state.corporateRegistry.entities, state.corporateRegistry.tradeInvoices, state.settings]);

  const realms = useMemo(() => getUnlockedRealms(state.expansions), [state.expansions]);
  const activeRealmObj = realms.find((r) => r.id === realm) ?? realms[0];

  const presenceSignature = useMemo(() => {
    const parts: string[] = [];
    for (const c of GEO_COUNTRIES) {
      const p = presenceByCountry.get(c.id);
      if (!p) continue;
      let flags = '';
      if (p.entities > 0) flags += 'e';
      if (p.sites > 0) flags += 's';
      if (p.pendingEntities > 0 && p.activeEntities === 0) flags += 'p';
      if (flags) parts.push(`${c.id}:${flags}`);
    }
    return parts.join('|');
  }, [presenceByCountry]);

  const [rotLon, rotLat] = rotation;

  const selected = GEO_COUNTRY_MAP[selectedId];
  const selectedPresence = presenceByCountry.get(selectedId) ?? {
    entities: 0,
    activeEntities: 0,
    pendingEntities: 0,
    sites: 0,
  };
  const selectedRivalProfile = selected.aiRivalId ? rivalProfileById.get(selected.aiRivalId) : undefined;
  const selectedRivalState = selected.aiRivalId ? rivalStateById.get(selected.aiRivalId) : undefined;
  const selectedCorridors = corridors.filter(
    (c) => c.fromId === selectedId || c.toId === selectedId
  );

  const handleSelectCountry = useCallback((node: GeoCountryNode) => {
    setSelectedId(node.id);
    setSubsidiaryName('');
    setProjectionMode((current) => {
      if (current === 'globe') {
        setRotation([-node.coords[0], Math.max(-60, Math.min(60, -node.coords[1])), 0]);
      }
      return current;
    });
  }, []);

  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (projectionMode !== 'globe') return;
    dragRef.current = { x: e.clientX, y: e.clientY, rot: rotation };
  }, [projectionMode, rotation]);

  const handlePointerMove = useCallback((e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || projectionMode !== 'globe') return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setRotation([
      dragRef.current.rot[0] + dx * 0.32,
      Math.max(-68, Math.min(68, dragRef.current.rot[1] - dy * 0.32)),
      0,
    ]);
  }, [projectionMode]);

  const handlePointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  const handleRegisterHere = () => {
    const trimmed = subsidiaryName.trim();
    if (!trimmed || !selected.inRulebook) return;
    onCreateSubsidiary(trimmed, selected.id as JurisdictionId);
    setSubsidiaryName('');
  };

  const activeJurisdictionsCount = GEO_COUNTRIES.filter((c) => {
    const p = presenceByCountry.get(c.id);
    return p && (p.activeEntities > 0 || p.sites > 0);
  }).length;

  return (
    <div className="space-y-2.5 max-w-[1440px] mx-auto pb-2">
      <ModuleBanner
        compact
        imageSrc={VISUAL_ASSETS.worldMapWarRoom}
        imageAlt="Sculptural matte-obsidian and antique-brass relief globe beneath a circular golden light ring"
        kicker={`Geopolitical Ops · ${activeJurisdictionsCount} Active · ${corridors.length} Corridors · Assets ${formatMoney(economy.totalAssets, state.settings)}`}
        title="Global Sovereign Map"
        description="Tax baselines, trade lanes, solar terminator & AI rival hubs."
        objectPosition="68% 50%"
        rightSlot={
          <div
            role="tablist"
            aria-label="Strategic map realm"
            className="grid grid-cols-4 sm:flex sm:flex-wrap items-center gap-1 rounded-lg border border-[rgba(212,175,55,0.28)] bg-[rgba(16,17,20,0.88)] p-1 shrink-0 backdrop-blur-sm"
          >
            {realms.map((r) => {
              const active = realm === r.id;
              const shortLabel = r.label.split(' ')[0];
              return (
                <button
                  key={r.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={r.label}
                  onClick={() => setRealm(r.id)}
                  className={`inline-flex min-w-0 items-center justify-center gap-1 rounded-md px-2 sm:px-2.5 py-1 text-[10.5px] sm:text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#D4AF37] text-[#000000] font-semibold'
                      : r.unlocked
                        ? 'text-[var(--text-secondary)] hover:text-[var(--accent-champagne)] hover:bg-white/[0.06]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                  }`}
                >
                  {!r.unlocked && <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
                  <span className="truncate sm:hidden">{shortLabel}</span>
                  <span className="hidden sm:inline">{r.label}</span>
                </button>
              );
            })}
          </div>
        }
      />

      {/* Controls Bar: Tactical Lens + Projection + Terminator + Zoom */}
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 sm:px-2.5">
        <div className="grid grid-cols-5 sm:flex sm:flex-wrap items-center gap-1" role="group" aria-label="Map data lens">
          {LENS_ITEMS.map((item) => {
            const active = lens === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setLens(item.id)}
                className={`min-w-0 truncate rounded-md px-1.5 sm:px-2.5 py-1 text-[10.5px] sm:text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#D4AF37]/18 text-[var(--accent-champagne)] border border-[#D4AF37]/45'
                    : 'text-[var(--text-secondary)] border border-transparent hover:text-[var(--text-primary)] hover:bg-white/[0.04]'
                }`}
              >
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between sm:justify-start gap-1.5">
          <div
            role="group"
            aria-label="Map projection"
            className="inline-flex overflow-hidden rounded-md border border-white/[0.12] bg-[#1C1C1E]"
          >
            <button
              type="button"
              onClick={() => setProjectionMode('globe')}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 text-[10.5px] sm:text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                projectionMode === 'globe'
                  ? 'bg-[#D4AF37] text-[#000000] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--accent-champagne)]'
              }`}
            >
              <Globe className="h-3 w-3" aria-hidden="true" />
              <span className="sm:hidden">Globe</span>
              <span className="hidden sm:inline">3D Globe</span>
            </button>
            <button
              type="button"
              onClick={() => setProjectionMode('flat')}
              className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 text-[10.5px] sm:text-[11px] transition-colors cursor-pointer whitespace-nowrap border-l border-[var(--border-subtle)] ${
                projectionMode === 'flat'
                  ? 'bg-[#D4AF37] text-[#000000] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--accent-champagne)]'
              }`}
            >
              <span className="sm:hidden">Atlas</span>
              <span className="hidden sm:inline">World Atlas</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowTerminator((v) => !v)}
            aria-label="Toggle Day/Night solar terminator"
            className={`inline-flex items-center gap-1 rounded-md border px-2 sm:px-2.5 py-1 text-[10.5px] sm:text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
              showTerminator
                ? 'border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[var(--accent-champagne)]'
                : 'border-white/[0.12] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sun className="h-3 w-3" aria-hidden="true" />
            <span className="hidden sm:inline">Day/Night</span>
          </button>

          <div className="inline-flex items-center rounded-md border border-white/[0.12]">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.85, Math.round((z - 0.25) * 100) / 100))}
              className="inline-flex h-7 w-7 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] cursor-pointer"
            >
              <Minus className="h-3 w-3" aria-hidden="true" />
            </button>
            <span className="px-1.5 font-mono tabular-nums text-[10px] text-[var(--text-secondary)]">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(3.5, Math.round((z + 0.25) * 100) / 100))}
              className="inline-flex h-7 w-7 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] cursor-pointer"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Reset map view"
              onClick={() => {
                setZoom(1);
                setRotation(DEFAULT_ROTATION);
              }}
              className="inline-flex h-7 w-7 items-center justify-center border-l border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--accent-gold-bright)] cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Interactive Map Canvas + Country Inspector */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 items-stretch">
        {/* Map Stage */}
        <section
          aria-label="Interactive global sovereign map"
          className="relative lg:col-span-7 xl:col-span-8 flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[#000000] overflow-hidden min-h-[280px] sm:min-h-[360px] lg:min-h-[415px]"
        >
          {realm !== 'earth' ? (
            /* Cosmic Realm Blueprint Stage (Orbital / Lunar / Dyson) */
            <div className="relative flex flex-1 flex-col items-center justify-center p-5 text-center">
              <svg
                viewBox="0 0 600 300"
                className="w-full max-w-xl h-auto mb-5"
                role="img"
                aria-label={`${activeRealmObj.label} strategic schematic`}
              >
                <defs>
                  <radialGradient id="realm-sun" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={realm === 'dyson' ? 'rgba(245,230,196,0.45)' : 'rgba(212,175,55,0.28)'} />
                    <stop offset="100%" stopColor="rgba(0,0,0,0)" />
                  </radialGradient>
                </defs>
                <circle cx="300" cy="150" r="130" fill="url(#realm-sun)" />
                <ellipse cx="300" cy="150" rx="220" ry="68" fill="none" stroke="rgba(212,175,55,0.28)" strokeDasharray="5 5" />
                <ellipse cx="300" cy="150" rx="155" ry="48" fill="none" stroke="rgba(229,193,88,0.45)" />
                <ellipse cx="300" cy="150" rx="95" ry="30" fill="none" stroke="rgba(245,230,196,0.35)" />
                <circle cx="300" cy="150" r={realm === 'dyson' ? 36 : realm === 'lunar' ? 24 : 42} fill="#101114" stroke="#D4AF37" strokeWidth="1.5" />
                {[0, 72, 144, 216, 288].map((deg) => {
                  const rad = (deg * Math.PI) / 180;
                  const x = 300 + Math.cos(rad) * 155;
                  const y = 150 + Math.sin(rad) * 48;
                  return (
                    <g key={deg}>
                      <circle cx={x} cy={y} r="5" fill={activeRealmObj.unlocked ? '#E8C875' : '#3F3F46'} />
                      <line x1="300" y1="150" x2={x} y2={y} stroke="rgba(212,175,55,0.16)" />
                    </g>
                  );
                })}
              </svg>

              <div className="text-[11px] uppercase tracking-[0.16em] text-[var(--accent-gold)]">
                Scale {activeRealmObj.scaleLabel}
              </div>
              <h2
                className="mt-1 text-2xl font-semibold text-[var(--accent-champagne)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {activeRealmObj.label}
              </h2>
              <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">
                {activeRealmObj.unlocked
                  ? `${activeRealmObj.subtitle} is operational across your sovereign network.`
                  : `Unlock ${activeRealmObj.requiredLabel} inside the Expansion Tree to activate off-world territory controls.`}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                {!activeRealmObj.unlocked && (
                  <button
                    type="button"
                    onClick={() => onNavigate('expansion')}
                    className="inline-flex items-center gap-2 bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#000000] hover:bg-[#E8C875] cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Expansion Tree</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setRealm('earth')}
                  className="border border-white/[0.16] px-4 py-2 text-xs text-[var(--text-primary)] hover:bg-white/[0.05] cursor-pointer"
                >
                  Return to Earth Atlas
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-1 items-center justify-center p-2 sm:p-3">
                <SovereignMapCanvas
                  projectionMode={projectionMode}
                  rotLon={rotLon}
                  rotLat={rotLat}
                  zoom={zoom}
                  lens={lens}
                  showTerminator={showTerminator}
                  solarLon={subsolar.lon}
                  solarLat={subsolar.lat}
                  selectedId={selectedId}
                  hoveredCorridorId={hoveredCorridor?.id ?? null}
                  presenceSignature={presenceSignature}
                  corridors={corridors}
                  onSelectCountry={handleSelectCountry}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                />
              </div>

              {/* Map Overlay Legend & Corridor Readout */}
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-white/[0.06] bg-[#1C1C1E]/95 px-3 py-1.5 text-[10px] text-[var(--text-secondary)]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                    <Compass className="h-3 w-3 text-[var(--accent-gold)]" aria-hidden="true" />
                    {projectionMode === 'globe' ? 'Drag to rotate' : 'Click any hub'}
                  </span>
                  {LENS_LEGENDS[lens].map((item) => (
                    <span key={item.label} className="inline-flex items-center gap-1">
                      <span
                        className="inline-block h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      {item.label}
                    </span>
                  ))}
                  {showTerminator && (
                    <span className="hidden sm:inline font-mono tabular-nums text-[var(--text-muted)]">
                      Solar noon {subsolar.lon >= 0 ? `${subsolar.lon.toFixed(0)}°E` : `${Math.abs(subsolar.lon).toFixed(0)}°W`}
                    </span>
                  )}
                </div>

                {hoveredCorridor && (
                  <div className="flex items-center gap-1.5 font-mono tabular-nums text-[var(--accent-gold-bright)]">
                    <Navigation className="h-2.5 w-2.5" aria-hidden="true" />
                    <span>{hoveredCorridor.label}</span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span>{hoveredCorridor.distanceKm.toLocaleString('en-US')} km</span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span>{hoveredCorridor.transitDays}d</span>
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        {/* Country Strategic Inspector */}
        <aside
          aria-label="Selected country strategic inspector"
          className="lg:col-span-5 xl:col-span-4 flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 sm:p-3.5 space-y-2.5 lg:max-h-[458px] xl:max-h-[472px] lg:overflow-y-auto"
        >
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2 border-b border-white/[0.06] pb-2">
              <div className="min-w-0">
                <div className="text-[9.5px] font-medium tracking-[0.12em] text-[var(--accent-gold)]">
                  {selected.region} · {selected.inRulebook ? 'Rulebook Active' : 'Expansion Preview'}
                </div>
                <h2
                  className="mt-0.5 text-lg font-semibold leading-tight text-[var(--accent-champagne)] truncate"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {selected.name}
                </h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[var(--text-secondary)]">
                  <span>{selected.hubCity}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                    {formatLocalHubTime(worldTime.calendarTimestamp, selected.timezoneOffsetHours)}
                  </span>
                </div>
              </div>
              <span className="rounded border border-[#D4AF37]/30 px-1.5 py-0.5 font-mono text-[11px] text-[var(--accent-gold-bright)] shrink-0">
                {selected.id}
              </span>
            </div>

            <p className="text-[11px] leading-snug text-[var(--text-secondary)] line-clamp-2">
              {selected.strategicSummary}
            </p>

            {/* 4-metric sovereign baseline */}
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[var(--border-subtle)] bg-white/[0.08]">
              <div className="bg-[#1C1C1E] px-2.5 py-1.5">
                <div className="text-[9px] text-[var(--text-muted)]">Corporate Tax</div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-champagne)]">{selected.corporateTaxPct}%</span>
                  <span className="text-[9px] text-[var(--text-secondary)]">{selected.indirectTaxLabel}</span>
                </div>
              </div>
              <div className="bg-[#1C1C1E] px-2.5 py-1.5">
                <div className="text-[9px] text-[var(--text-muted)]">Infrastructure</div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[var(--accent-gold-bright)]">{selected.infrastructureScore}/100</span>
                  <span className="text-[9px] text-[var(--text-secondary)]">{selected.currency}</span>
                </div>
              </div>
              <div className="bg-[#1C1C1E] px-2.5 py-1.5">
                <div className="text-[9px] text-[var(--text-muted)]">Wage Index</div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="font-mono tabular-nums text-xs font-semibold text-[var(--text-primary)]">{selected.wageIndex}</span>
                  <span className="text-[9px] text-[var(--text-secondary)]">Prod {selected.productivityIndex}</span>
                </div>
              </div>
              <div className="bg-[#1C1C1E] px-2.5 py-1.5">
                <div className="text-[9px] text-[var(--text-muted)]">Compliance</div>
                <div className="flex items-baseline justify-between gap-1">
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      selected.sanctionsRisk === 'elevated'
                        ? 'text-[#FFFFFF]'
                        : selected.sanctionsRisk === 'moderate'
                          ? 'text-[#E8C875]'
                          : 'text-[#D4AF37]'
                    }`}
                  >
                    {selected.complianceDifficulty}/100
                  </span>
                  <span className="text-[9px] capitalize text-[var(--text-secondary)]">{selected.sanctionsRisk}</span>
                </div>
              </div>
            </div>

            {/* Local footprint summary */}
            <div className="space-y-1 border-t border-white/[0.06] pt-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">Legal Entities / Sites</span>
                <span className="font-mono tabular-nums text-[var(--accent-champagne)]">
                  {selectedPresence.activeEntities} active
                  {selectedPresence.pendingEntities > 0 ? ` · ${selectedPresence.pendingEntities} pend` : ''}
                  {` · ${selectedPresence.sites} site`}
                </span>
              </div>
              {selectedRivalProfile && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">AI Rival</span>
                  <span className="font-medium text-[#E8C875] text-right truncate">
                    {selectedRivalProfile.name}
                    {selectedRivalState ? (
                      <span className="ml-1 font-mono text-[9.5px] text-[var(--text-secondary)]">
                        ({formatMoney(selectedRivalState.assets, state.settings)})
                      </span>
                    ) : null}
                  </span>
                </div>
              )}
              {selected.chokepointNote && (
                <div className="flex items-start gap-1.5 text-[10px] leading-snug text-[var(--text-secondary)]">
                  <ShieldAlert className="h-3 w-3 shrink-0 text-[var(--accent-gold)] mt-0.5" aria-hidden="true" />
                  <span className="line-clamp-2">{selected.chokepointNote}</span>
                </div>
              )}
            </div>

            {/* Register subsidiary inline action for full-rulebook countries */}
            {selected.inRulebook && (
              <div className="space-y-1 border-t border-white/[0.06] pt-2">
                <label
                  htmlFor="map-subsidiary-name"
                  className="block text-[10px] font-medium text-[var(--accent-gold)]"
                >
                  Establish Subsidiary in {selected.name}
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="map-subsidiary-name"
                    type="text"
                    value={subsidiaryName}
                    onChange={(e) => setSubsidiaryName(e.target.value)}
                    placeholder={`e.g. Beyond ${selected.id} Holdings`}
                    className="min-w-0 flex-1 rounded-md border border-white/[0.14] bg-[#1C1C1E] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
                  />
                  <button
                    type="button"
                    disabled={subsidiaryName.trim().length < 3}
                    onClick={handleRegisterHere}
                    className="rounded-md bg-[#D4AF37] px-3 py-1.5 text-[11px] font-semibold text-[#000000] hover:bg-[#E8C875] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Register
                  </button>
                </div>
              </div>
            )}

            {/* Connected corridors list */}
            {selectedCorridors.length > 0 && (
              <div className="space-y-1 border-t border-white/[0.06] pt-2">
                <div className="text-[10px] font-medium text-[var(--text-secondary)]">
                  Connected Trade Lanes ({selectedCorridors.length})
                </div>
                <div className="space-y-1 max-h-20 overflow-y-auto pr-1">
                  {selectedCorridors.slice(0, 4).map((cor) => (
                    <div
                      key={cor.id}
                      onMouseEnter={() => setHoveredCorridor(cor)}
                      onMouseLeave={() => setHoveredCorridor(null)}
                      className="flex items-center justify-between gap-2 rounded border border-white/[0.06] bg-[#1C1C1E] px-2 py-1 text-[10px]"
                    >
                      <span className="min-w-0 truncate text-[var(--text-secondary)]">
                        {cor.fromId} → {cor.toId} · {cor.label}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-[var(--accent-gold-bright)]">
                        {cor.transitDays}d
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Contextual module shortcuts */}
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('corporate')}
              className="inline-flex min-h-8 items-center justify-center gap-1 rounded-md border border-white/[0.14] px-2.5 text-[11px] text-[var(--text-primary)] hover:border-[#D4AF37]/45 hover:text-[var(--accent-champagne)] cursor-pointer whitespace-nowrap"
            >
              <span>Corporate</span>
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('expansion')}
              className="inline-flex min-h-8 items-center justify-center gap-1 rounded-md border border-white/[0.14] px-2.5 text-[11px] text-[var(--text-primary)] hover:border-[#D4AF37]/45 hover:text-[var(--accent-champagne)] cursor-pointer whitespace-nowrap"
            >
              <Layers className="h-3 w-3" aria-hidden="true" />
              <span>Expansion</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Quick Global Hub Strip */}
      <section aria-label="Sovereign hubs overview" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {GEO_COUNTRIES.map((node) => {
          const isSelected = node.id === selectedId;
          const pres = presenceByCountry.get(node.id)!;
          return (
            <button
              key={`strip-${node.id}`}
              type="button"
              onClick={() => handleSelectCountry(node)}
              className={`flex min-w-0 flex-col items-start rounded-md border px-2.5 py-1.5 text-left transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#D4AF37] bg-[#D4AF37]/10'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-white/[0.22]'
              }`}
            >
              <div className="flex w-full items-center justify-between text-[9.5px] font-mono">
                <span className={isSelected ? 'text-[var(--accent-gold-bright)] font-semibold' : 'text-[var(--text-muted)]'}>
                  {node.id} · {node.currency}
                </span>
                <span className="tabular-nums text-[var(--text-secondary)]">{node.corporateTaxPct}%</span>
              </div>
              <div className="mt-0.5 truncate w-full text-[11px] font-semibold text-[var(--accent-champagne)] leading-tight">
                {node.name}
              </div>
              <div className="truncate w-full text-[9px] text-[var(--text-muted)]">
                {pres.activeEntities > 0
                  ? `${pres.activeEntities} active`
                  : pres.pendingEntities > 0
                    ? `${pres.pendingEntities} pending`
                    : node.inRulebook
                      ? 'Ready'
                      : 'Preview'}
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
