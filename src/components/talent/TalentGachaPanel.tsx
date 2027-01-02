import { useMemo, useState } from 'react';
import { History, Sparkles } from 'lucide-react';
import { NpcPortrait } from '../npc/NpcPortrait';
import { getNpcProfileById } from '../../engine/npc/population';
import {
  CANONICAL_TIER_MAP,
  TALENT_BANNERS,
  TALENT_GACHA_SINGLE_FEE_USD,
  TALENT_GACHA_TEN_FEE_USD,
  TALENT_HARD_PITY_DRAW,
  TALENT_SOFT_PITY_START_DRAW,
  getTalentById,
} from '../../engine/talent/talentCatalog';
import { computeBannerOdds } from '../../engine/talent/talentEngine';
import type {
  TalentAcquisitionState,
  TalentBannerId,
  TalentDrawRecord,
} from '../../engine/talent/talentTypes';
import type { GameSettings } from '../../engine/types';
import { fromNumber } from '../../engine/bigNum';
import { formatMoney } from '../../utils/format';

interface Props {
  talentState: TalentAcquisitionState;
  availableCashUsd: number;
  lastDraw: TalentDrawRecord | null;
  settings?: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'>;
  onExecuteDraw: (bannerId: TalentBannerId, count: 1 | 10) => void;
  onInspectTalent: (talentId: string) => void;
}

const DEFAULT_CURRENCY_SETTINGS: Pick<GameSettings, 'numberFormat' | 'compactNumbers' | 'currencyDisplay'> = {
  numberFormat: 'standard',
  compactNumbers: false,
  currencyDisplay: 'USD',
};

export function TalentGachaPanel({
  talentState,
  availableCashUsd,
  lastDraw,
  settings = DEFAULT_CURRENCY_SETTINGS,
  onExecuteDraw,
  onInspectTalent,
}: Props) {
  const fmtMoney = (n: number) => formatMoney(fromNumber(Math.round(n)), settings, 0);
  const [bannerId, setBannerId] = useState<TalentBannerId>('standard');
  const pityState = talentState.pityByBanner[bannerId];
  const oddsReport = useMemo(
    () => computeBannerOdds(talentState, bannerId),
    [talentState, bannerId]
  );

  const wholeCash = Math.floor(Math.max(0, availableCashUsd));
  const canSingle = wholeCash >= TALENT_GACHA_SINGLE_FEE_USD && oddsReport.totalRemaining > 0;
  const canTen = wholeCash >= TALENT_GACHA_TEN_FEE_USD && oddsReport.totalRemaining > 0;
  const activeBanner = TALENT_BANNERS.find((b) => b.id === bannerId) ?? TALENT_BANNERS[0];

  const pityPct = Math.min(100, Math.round((pityState.pullsSinceLuminary / TALENT_HARD_PITY_DRAW) * 100));

  return (
    <div className="space-y-4">
      {/* Banner selector */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        {TALENT_BANNERS.map((banner) => {
          const active = banner.id === bannerId;
          const bPity = talentState.pityByBanner[banner.id];
          return (
            <button
              key={banner.id}
              type="button"
              onClick={() => setBannerId(banner.id)}
              className={`rounded-lg border p-3 text-left transition cursor-pointer ${
                active
                  ? 'border-[#D4AF37] bg-[#D4AF37]/[0.08]'
                  : 'border-white/10 bg-[#101114] hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{banner.name}</span>
                <span className="font-mono text-[10px] text-[#E8C875]">
                  {bPity.pullsSinceLuminary}/{TALENT_HARD_PITY_DRAW}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#A1A1AA]">{banner.description}</p>
            </button>
          );
        })}
      </div>

      {/* Active banner controls & transparent rates */}
      <div className="grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-lg border border-white/10 bg-[#101114] p-4 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <Sparkles className="h-4 w-4 text-[#D4AF37]" /> {activeBanner.name}
              </h3>
              <p className="text-[11px] text-[#A1A1AA]">
                Search fee only — Recruitment signing fee applies separately upon hiring. Whole USD from corporate cash.
              </p>
            </div>
            <div className="text-right font-mono text-[11px]">
              <div className="text-[#71717A]">Corporate Cash</div>
              <div className="text-sm font-semibold text-[#E8C875]">{fmtMoney(wholeCash)}</div>
            </div>
          </div>

          {/* Pity tracker */}
          <div className="rounded-md border border-white/10 bg-[#09090B] p-3 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-[var(--text-secondary)]">
                Luminary Pity Counter: <strong className="font-mono text-[#E8C875]">{pityState.pullsSinceLuminary} / {TALENT_HARD_PITY_DRAW}</strong>
              </span>
              <span className="text-[10px] text-[#A1A1AA]">
                {oddsReport.hardPityActive
                  ? 'HARD PITY ACTIVE (Next draw guaranteed)'
                  : oddsReport.softPityActive
                  ? `SOFT PITY ACTIVE (Draw ${oddsReport.drawNumber})`
                  : `Soft pity starts draw ${TALENT_SOFT_PITY_START_DRAW} (+1pp/miss)`}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-sm bg-white/10">
              <div
                className="h-full bg-[#D4AF37]"
                style={{ width: `${pityPct}%` }}
              />
            </div>
            <div className="flex flex-wrap justify-between text-[10px] text-[#71717A]">
              <span>Remaining eligible pool: {oddsReport.totalRemaining}</span>
              <span>Luminaries available: {oddsReport.luminaryRemaining}</span>
              <span>Banner pulls: {pityState.totalPulls}</span>
            </div>
          </div>

          {oddsReport.luminaryRemaining === 0 && (
            <p className="rounded-md border border-[#D4AF37]/30 bg-[#D4AF37]/[0.05] px-3 py-2 text-[11px] text-[#E8C875]">
              All Luminary talents are currently under contract. Hard pity awards the highest remaining eligible tier instead.
            </p>
          )}

          {/* Pull buttons */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canSingle}
              onClick={() => onExecuteDraw(bannerId, 1)}
              className="rounded-md border border-white/25 bg-[var(--bg-inset)] px-4 py-3 text-left transition hover:border-[#D4AF37]/60 disabled:opacity-40 cursor-pointer"
            >
              <div className="text-xs font-semibold text-white">Single Search (1×)</div>
              <div className="mt-0.5 font-mono text-sm text-[#E8C875]">{fmtMoney(TALENT_GACHA_SINGLE_FEE_USD)}</div>
              <div className="text-[10px] text-[#A1A1AA]">1 candidate · Corporate cash</div>
            </button>

            <button
              type="button"
              disabled={!canTen}
              onClick={() => onExecuteDraw(bannerId, 10)}
              className="rounded-md border border-[#D4AF37] bg-[#D4AF37]/15 px-4 py-3 text-left transition hover:bg-[#D4AF37]/25 disabled:opacity-40 cursor-pointer"
            >
              <div className="text-xs font-semibold text-[var(--accent-champagne)]">Executive Batch (10×)</div>
              <div className="mt-0.5 font-mono text-sm text-[var(--accent-champagne)]">{fmtMoney(TALENT_GACHA_TEN_FEE_USD)}</div>
              <div className="text-[10px] text-[var(--text-secondary)]">10 unique NPCs · Save {fmtMoney(TALENT_GACHA_SINGLE_FEE_USD * 10 - TALENT_GACHA_TEN_FEE_USD)}</div>
            </button>
          </div>
        </section>

        {/* Transparent rates table */}
        <section className="rounded-lg border border-white/10 bg-[#101114] p-4">
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
            Transparent Probability Disclosure
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="border-b border-white/10 text-[9.5px] uppercase tracking-[0.1em] text-[#71717A]">
                <tr>
                  <th className="py-1.5 pr-2">Talent Tier</th>
                  <th className="py-1.5 pr-2 text-right">Base</th>
                  <th className="py-1.5 pr-2 text-right">Live Odds</th>
                  <th className="py-1.5 text-right">Remaining</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                {oddsReport.odds.map((row) => (
                  <tr key={row.tierId} className="border-b border-white/[0.06]">
                    <td className="py-1.5 pr-2 font-sans font-medium" style={{ color: row.color }}>
                      {row.numeral} · {row.name}
                    </td>
                    <td className="py-1.5 pr-2 text-right text-[#A1A1AA]">{row.basePct}%</td>
                    <td className="py-1.5 pr-2 text-right text-white">{row.effectivePct.toFixed(2)}%</td>
                    <td className="py-1.5 text-right text-[var(--text-secondary)]">{row.remainingCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Latest draw results */}
      {lastDraw && (
        <section className="rounded-lg border border-[#D4AF37]/30 bg-[#101114] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#E8C875]">
                Latest Search Results ({lastDraw.drawId})
              </h3>
              <p className="text-[10.5px] font-mono text-[#A1A1AA]">
                Fee {fmtMoney(lastDraw.searchFeeUsd)} · RNG {lastDraw.rngVersion} ({lastDraw.seedHex}) · Pity {lastDraw.pityBefore} → {lastDraw.pityAfter}
              </p>
            </div>
            {lastDraw.fallbackNote && (
              <span className="text-[11px] text-[#E8C875]">{lastDraw.fallbackNote}</span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
            {lastDraw.results.map((res) => {
              const t = getTalentById(res.talentId);
              if (!t) return null;
              const tier = CANONICAL_TIER_MAP.get(res.tierId)!;
              return (
                <button
                  key={res.talentId}
                  type="button"
                  onClick={() => onInspectTalent(t.talentId)}
                  className="flex flex-col overflow-hidden rounded-md border border-white/10 bg-[#09090B] text-left hover:border-[#D4AF37]/60 cursor-pointer"
                >
                  <div className="aspect-square w-full overflow-hidden bg-[#18181B]">
                    {(() => {
                      const npc = getNpcProfileById(t.npcId);
                      return npc ? <NpcPortrait profile={npc} className="h-full w-full" /> : null;
                    })()}
                  </div>
                  <div className="p-2 space-y-0.5">
                    <div className="truncate text-[10px] font-mono" style={{ color: tier.color }}>
                      Tier {tier.numeral} {tier.name}
                    </div>
                    <div className="truncate text-xs font-semibold text-white">{t.fullName}</div>
                    <div className="truncate text-[10px] text-[#A1A1AA]">{t.occupation}</div>
                    <div className="font-mono text-[10px] text-[#E8C875]">{fmtMoney(t.recruitmentFeeUsd)} fee</div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Draw audit history */}
      <section className="rounded-lg border border-white/10 bg-[#101114] p-4 space-y-2">
        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37]">
          <History className="h-3.5 w-3.5" /> Auditable Search Ledger ({talentState.drawHistory.length})
        </h3>
        {talentState.drawHistory.length === 0 ? (
          <p className="text-xs text-[#71717A]">No talent searches executed yet.</p>
        ) : (
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
            {talentState.drawHistory.slice().reverse().slice(0, 20).map((d) => (
              <div key={d.drawId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-white/[0.07] bg-[#09090B] px-3 py-2 text-[11px]">
                <div>
                  <span className="font-mono font-semibold text-white">{d.drawId}</span>
                  <span className="ml-2 text-[#A1A1AA]">{d.bannerId} · {d.count}× · seed {d.seedHex}</span>
                </div>
                <div className="font-mono text-[#E8C875]">
                  {fmtMoney(d.searchFeeUsd)} · pity {d.pityBefore}→{d.pityAfter}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
