import type { AnimationQuality, NavTab, SectorId, SupplyChainId, ThemeMode } from '../engine/types';
import type { StrategicRecommendation } from '../engine/strategicAdvisor';

export type IvxVisualLevel = 'V0' | 'V1' | 'V2' | 'V3' | 'V4';

export type IvxStatusTone = 'operational' | 'warning' | 'critical' | 'info' | 'neutral';

export type IvxProvenance =
  | 'engine-state'
  | 'derived-summary'
  | 'aggregate-simulation'
  | 'representative-asset'
  | 'reference-benchmark';

export type IvxConfidence = 'exact' | 'derived' | 'aggregate' | 'unavailable';

export type IvxPerformanceClass = 'light' | 'moderate' | 'rich';

export type IvxViewMode = 'interactive' | 'schematic';

export interface IvxMetricEvidence {
  id: string;
  label: string;
  value: string;
  unit?: string;
  tone: IvxStatusTone;
  provenance: IvxProvenance;
  confidence: IvxConfidence;
  sourcePath: string;
  note?: string;
}

export interface IvxEntityRef {
  kind: 'module' | 'sector' | 'chain' | 'stage' | 'service' | 'branch';
  id: string;
  label: string;
  subtitle?: string;
  tone?: IvxStatusTone;
  sectorId?: SectorId;
  chainId?: SupplyChainId;
}

export interface IvxStageNode {
  id: 'procurement' | 'production' | 'warehouse' | 'logistics' | 'retail' | 'revenue';
  index: string;
  title: string;
  subtitle: string;
  metric: string;
  utilizationRatio: number;
  tone: IvxStatusTone;
  sourcePath: string;
  note: string;
}

export interface IvxChainSnapshot {
  id: SupplyChainId;
  name: string;
  productName: string;
  unitLabel: string;
  active: boolean;
  bottleneck: string;
  bottleneckLabel: string;
  tone: IvxStatusTone;
  stockAvailabilityPct: number;
  warehouseRatio: number;
  retailRatio: number;
  storageTier: number;
  recommendedSectorId: SectorId | null;
  productionRate: string;
  warehouseStock: string;
  transportRate: string;
  retailStock: string;
  revenuePerSec: string;
  netProfitPerSec: string;
  grossMarginPct: number;
  canOrder: boolean;
  canExpandStorage: boolean;
  canLiquidate: boolean;
  procurementLabel: string;
  storageUpgradeLabel: string;
  liquidateLabel: string | null;
  evidence: IvxMetricEvidence[];
}

export interface IvxVisualSnapshot {
  moduleId: NavTab;
  title: string;
  worldTimeLabel: string;
  overallTone: IvxStatusTone;
  summaryText: string;
  selectedEntity: IvxEntityRef | null;
  metrics: IvxMetricEvidence[];
  missingData: string[];
  limitations: string[];
  stages?: IvxStageNode[];
  chains?: IvxChainSnapshot[];
  dataHonestyNotice: string;
}

export interface IvxModuleContract {
  moduleId: NavTab;
  title: string;
  defaultLevel: IvxVisualLevel;
  maxLevel: IvxVisualLevel;
  primaryVisual: string;
  fallbackVisual: string;
  assetKey: string | null;
  domainSources: readonly string[];
  supportedInteractions: readonly string[];
  dataGaps: readonly string[];
  pilot?: boolean;
}

export interface IvxAssetEntry {
  key: string;
  src: string;
  alt: string;
  usage: string;
  provenance: IvxProvenance;
  license: 'project-local-bundled';
  fallbackLabel: string;
  performanceClass: IvxPerformanceClass;
  honestyLabel: string;
}

export interface IvxCapabilityProfile {
  maxAllowedLevel: IvxVisualLevel;
  effectiveMode: IvxViewMode;
  allowAmbientMotion: boolean;
  allowRichImagery: boolean;
  themeMode: ThemeMode;
  reducedMotion: boolean;
  performanceMode: boolean;
  animationQuality: AnimationQuality;
  reason: string;
}

export type IvxAiMode = 'explain' | 'diagnose' | 'compare' | 'recommend';

export interface IvxAiContext {
  moduleId: NavTab;
  moduleTitle: string;
  worldTimeLabel: string;
  selectedEntity: IvxEntityRef | null;
  facts: IvxMetricEvidence[];
  calculations: string[];
  assumptions: string[];
  missingData: string[];
  recommendations: StrategicRecommendation[];
  primaryRecommendation: StrategicRecommendation | null;
  macroLabel: string;
  disclaimer: string;
}
