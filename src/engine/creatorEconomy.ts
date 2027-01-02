import {fromNumber,toNumberClamped} from './bigNum';
import {getWorldTimeSnapshot} from './worldTime';
import {getPersonalFundsBalance,postPersonalCredit} from './finance/core';
import {resolvePrimaryReceivingAccountCode} from './finance/banking';
import type {CreatorActivityId,CreatorActivityRecord,CreatorEconomyState,CreatorPayoutRecord,CreatorPlatformAccountState,CreatorPlatformId,GameState} from './types';
type RevenueModel='views'|'gifts'|'subscriptions'|'brand';
export interface CreatorRevenueTrack{id:string;label:string;description:string;minimumFollowers:number;minimumViews:number;minimumActivities:number;model:RevenueModel;rate:number;baseReward:number;}
export interface CreatorActivityDefinition{id:CreatorActivityId;label:string;description:string;baseReach:number;followerConversion:number;viewRate:number;trackId:string;}
export interface CreatorPlatformConfig{id:CreatorPlatformId;name:string;mark:string;accent:string;tagline:string;overview:string;tracks:readonly CreatorRevenueTrack[];activities:readonly CreatorActivityDefinition[];}
export interface CreatorActionResult{state:GameState;ok:boolean;message:string;}
const track=(id:string,label:string,description:string,minimumFollowers:number,minimumViews:number,minimumActivities:number,model:RevenueModel,rate:number,baseReward=0):CreatorRevenueTrack=>({id,label,description,minimumFollowers,minimumViews,minimumActivities,model,rate,baseReward});
const act=(id:CreatorActivityId,label:string,description:string,baseReach:number,followerConversion:number,viewRate:number,trackId:string):CreatorActivityDefinition=>({id,label,description,baseReach,followerConversion,viewRate,trackId});
/** Thresholds and payouts are game-balancing values, not real-platform rules or guaranteed earnings. */
export const CREATOR_PLATFORM_CONFIGS:Record<CreatorPlatformId,CreatorPlatformConfig>={
tiktok:{id:'tiktok',name:'TikTok',mark:'TK',accent:'#E8C875',tagline:'Short-form reach and simulated LIVE activity',overview:'Grow discovery through short videos, simulated LIVE moments and creator campaigns.',tracks:[track('tt-rewards','Creator Rewards','Earnings based on short-form video views.',150,10000,3,'views',0.55),track('tt-gifts','LIVE Gifts','Audience support from simulated LIVE sessions.',80,4000,2,'gifts',4.5,0),track('tt-brand','Brand Partnerships','Campaign contracts unlocked as the audience grows.',250,12000,4,'brand',8,0)],activities:[act('tiktok-short','Publish Short Video','Simulate publishing a short video.',3200,.012,.82,'tt-rewards'),act('tiktok-live','Run LIVE Session','Simulated LIVE session; no camera or microphone required.',1900,.007,.45,'tt-gifts'),act('tiktok-brand','Complete Brand Brief','Complete a simulated brand campaign.',2300,.008,.52,'tt-brand')]},
facebook:{id:'facebook',name:'Facebook',mark:'f',accent:'#A1A1AA',tagline:'Video, Stars and community monetization',overview:'Build a community through Reels, Stars, paid groups, and brand partnerships.',tracks:[track('fb-content','Content Monetization','Earnings based on video and Reels performance.',250,15000,3,'views',0.45),track('fb-stars','Stars','Audience support through Stars.',80,4000,2,'gifts',3.5,0),track('fb-subs','Subscriptions','Earnings from simulated paid communities.',450,25000,5,'subscriptions',.75,2.99),track('fb-brand','Brand Partnerships','Commercial collaboration campaigns.',180,10000,3,'brand',7,0)],activities:[act('facebook-reel','Publish Reel','Distribute short videos through feeds and recommendations.',2700,.010,.78,'fb-content'),act('facebook-stars','Host Stars Event','Simulated community event to earn Stars.',1900,.007,.48,'fb-stars'),act('facebook-community','Grow Subscriber Community','Build an exclusive paid community.',1500,.006,.4,'fb-subs'),act('facebook-brand','Deliver Brand Campaign','Complete a simulated brand campaign.',2400,.008,.55,'fb-brand')]},
youtube:{id:'youtube',name:'YouTube',mark:'YT',accent:'#D4AF37',tagline:'Shorts, long-form video and fan funding',overview:'Build a channel with Shorts, regular videos, fan funding, and memberships.',tracks:[track('yt-shorts','Shorts Feed Ads','Advertising revenue from Shorts.',300,25000,4,'views',0.06),track('yt-watch','Watch Page Ads','Earnings based on long-form video performance.',500,40000,5,'views',2.7),track('yt-fan','Fan Funding','Simulated Super Chat and Super Thanks support.',120,8000,2,'gifts',5,0),track('yt-members','Channel Memberships','Earnings from simulated channel memberships.',650,55000,6,'subscriptions',1,3.99),track('yt-brand','Brand Sponsorships','Sponsored integrations in content.',220,12000,3,'brand',12,0)],activities:[act('youtube-short','Publish YouTube Short','Increase channel reach with vertical videos.',3600,.011,.8,'yt-shorts'),act('youtube-video','Publish Long-form Video','Publish a main episode for watch-page ads.',4800,.009,.88,'yt-watch'),act('youtube-fan-session','Run Fan Session','Simulate a fan-support session.',2000,.007,.5,'yt-fan'),act('youtube-membership','Launch Membership Perk','Activate simulated channel memberships.',1600,.006,.42,'yt-members'),act('youtube-sponsor','Publish Sponsor Integration','Complete a sponsored integration.',2700,.008,.56,'yt-brand')]},
instagram:{id:'instagram',name:'Instagram',mark:'IG',accent:'#A88932',tagline:'Visual discovery, Gifts and brand collaborations',overview:'Grow a visual profile through Reels, Gifts, subscriber stories, and collaborations.',tracks:[track('ig-gifts','Gifts','Audience support through Gifts.',80,4000,2,'gifts',3.5,0),track('ig-subs','Subscriptions','Subscriber revenue.',350,20000,4,'subscriptions',.8,2.99),track('ig-brand','Brand Collaborations','Paid collaborations with simulated brands.',180,10000,3,'brand',8,0)],activities:[act('instagram-visual','Publish Reel / Visual','Publish visual content to expand reach.',2300,.010,.7,'ig-gifts'),act('instagram-gifts','Activate Gifts Moment','Run a simulated Gifts appreciation moment.',1700,.007,.42,'ig-gifts'),act('instagram-membership','Publish Subscriber Story','Publish exclusive subscriber content.',1400,.006,.38,'ig-subs'),act('instagram-brand','Complete Brand Collaboration','Complete a brand collaboration brief.',2500,.009,.54,'ig-brand')]},
x:{id:'x',name:'X',mark:'X',accent:'#FFFFFF',tagline:'Original content, subscriptions and sponsorships',overview:'Build distribution through original posts, paid communities, and sponsorships.',tracks:[track('x-original','Original Content Rewards','Original content performance rewards; replaces the former Creator Revenue Sharing program.',200,18000,3,'views',0.35),track('x-subs','Subscriptions','Earnings from simulated paid subscribers.',350,20000,4,'subscriptions',1,3.99),track('x-brand','Sponsored Content','Sponsorships and brand briefs.',140,8000,2,'brand',8,0)],activities:[act('x-original','Publish Original Thread','Publish an original thread to increase impressions.',2600,.009,.72,'x-original'),act('x-community','Run Community Space','Host a community space and convert subscribers.',1500,.006,.4,'x-subs'),act('x-sponsor','Deliver Sponsored Thread','Complete a sponsor brief and publish the content.',2300,.008,.5,'x-brand')]}};
export const CREATOR_PLATFORM_LIST=Object.values(CREATOR_PLATFORM_CONFIGS);
const IDS: readonly CreatorPlatformId[] = ['tiktok', 'facebook', 'youtube', 'instagram', 'x'];
const AUDIENCE_WEIGHTS: Record<CreatorPlatformId, number> = { tiktok: 0.28, facebook: 0.16, youtube: 0.28, instagram: 0.18, x: 0.10 };
const QUALIFIED_RATE: Record<CreatorPlatformId, number> = { tiktok: 0.58, facebook: 0.62, youtube: 0.72, instagram: 0.58, x: 0.55 };
const POSTS_PER_DAY: Record<CreatorPlatformId, number> = { tiktok: 1.15, facebook: 0.9, youtube: 0.65, instagram: 1, x: 1.3 };
const POPULATION_PENETRATION = 0.65;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(v) ? v : min));
const count = (v: unknown, fallback = 0) => Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : fallback;
const money = (v: unknown) => clamp(Number(v), 0, Number.MAX_SAFE_INTEGER);
const populationOf = (s: GameState) => Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(toNumberClamped(s.essentialServices.population))));
const dayOf = (s: GameState) => Math.max(1, getWorldTimeSnapshot(s.worldTime).dayNumber);
function emptyAccount(day = 1): CreatorPlatformAccountState {
  return {
    created: false, handle: '', followers: 0, totalViews: 0, totalQualifiedViews: 0,
    qualifiedViewsToday: 0, qualifiedViewsHistory: Array(30).fill(0), totalImpressions: 0,
    totalEngagement: 0, activityCount: 0, reputation: 0, paidSupporters: 0,
    pendingPayoutUsd: 0, lifetimeRevenueUsd: 0, lifetimePaidUsd: 0, dailyActionCount: 0,
    lastActivityDay: day, lastMetricsDay: day, createdAtDay: null, autoPublisherEnabled: true,
    followerRemainder: 0, impressionRemainder: 0, viewRemainder: 0, qualifiedViewRemainder: 0,
    engagementRemainder: 0, postRemainder: 0, earningsRateUsdPerSec: 0, viewsPerSec: 0,
    impressionsPerSec: 0, followersPerDay: 0,
  };
}
export function createInitialCreatorEconomyState(_day = 1): CreatorEconomyState {
  return { version: 1, accounts: { tiktok: emptyAccount(), facebook: emptyAccount(), youtube: emptyAccount(), instagram: emptyAccount(), x: emptyAccount() }, activityHistory: [], payoutHistory: [], lifetimeRevenueUsd: 0, totalPaidOutUsd: 0 };
}
function normalizeAccount(raw: unknown, day: number): CreatorPlatformAccountState {
  if (!raw || typeof raw !== 'object') return emptyAccount(day);
  const v = raw as Record<string, unknown>;
  const history = Array.isArray(v.qualifiedViewsHistory) ? v.qualifiedViewsHistory.slice(-30).map(x => count(x)) : [];
  while (history.length < 30) history.unshift(0);
  return {
    ...emptyAccount(day), created: v.created === true,
    handle: v.created === true && typeof v.handle === 'string' ? v.handle.slice(0, 32) : '',
    followers: count(v.followers), totalViews: count(v.totalViews),
    // Historical views are not retroactively assumed to be platform-qualified.
    totalQualifiedViews: count(v.totalQualifiedViews),
    qualifiedViewsToday: count(v.qualifiedViewsToday), qualifiedViewsHistory: history,
    totalImpressions: count(v.totalImpressions), totalEngagement: count(v.totalEngagement),
    activityCount: count(v.activityCount), reputation: Math.min(100, count(v.reputation)),
    paidSupporters: count(v.paidSupporters), pendingPayoutUsd: money(v.pendingPayoutUsd),
    lifetimeRevenueUsd: money(v.lifetimeRevenueUsd), lifetimePaidUsd: money(v.lifetimePaidUsd),
    dailyActionCount: v.lastActivityDay === day ? count(v.dailyActionCount) : 0,
    lastActivityDay: Math.max(1, count(v.lastActivityDay, day)),
    lastMetricsDay: Math.max(1, count(v.lastMetricsDay, day)),
    createdAtDay: v.createdAtDay == null ? null : Math.max(1, count(v.createdAtDay, day)),
    autoPublisherEnabled: v.created === true && v.autoPublisherEnabled !== false,
    followerRemainder: clamp(Number(v.followerRemainder), 0, 0.999999999),
    impressionRemainder: clamp(Number(v.impressionRemainder), 0, 0.999999999),
    viewRemainder: clamp(Number(v.viewRemainder), 0, 0.999999999),
    qualifiedViewRemainder: clamp(Number(v.qualifiedViewRemainder), 0, 0.999999999),
    engagementRemainder: clamp(Number(v.engagementRemainder), 0, 0.999999999),
    postRemainder: clamp(Number(v.postRemainder), 0, 0.999999999),
    earningsRateUsdPerSec: money(v.earningsRateUsdPerSec), viewsPerSec: money(v.viewsPerSec),
    impressionsPerSec: money(v.impressionsPerSec), followersPerDay: money(v.followersPerDay),
  };
}
function capFollowers(accounts: Record<CreatorPlatformId, CreatorPlatformAccountState>, population: number) {
  const cap = Math.min(population, Math.floor(population * POPULATION_PENETRATION));
  const total = IDS.reduce((sum, id) => sum + accounts[id].followers, 0);
  if (total <= cap || total <= 0) return accounts;
  const next = { ...accounts };
  let assigned = 0;
  for (const id of IDS) {
    const n = Math.floor(accounts[id].followers * cap / total);
    next[id] = { ...accounts[id], followers: n };
    assigned += n;
  }
  for (const id of IDS) {
    if (assigned >= cap) break;
    if (accounts[id].followers > next[id].followers) {
      next[id] = { ...next[id], followers: next[id].followers + 1 };
      assigned++;
    }
  }
  return next;
}
export function normalizeCreatorEconomyState(raw: unknown, currentDay = 1, population = 10_000): CreatorEconomyState {
  const day = Math.max(1, count(currentDay, 1));
  if (!raw || typeof raw !== 'object') return createInitialCreatorEconomyState(day);
  const v = raw as Record<string, unknown>;
  const source = v.accounts && typeof v.accounts === 'object' ? v.accounts as Record<string, unknown> : {};
  const accounts = {} as Record<CreatorPlatformId, CreatorPlatformAccountState>;
  for (const id of IDS) accounts[id] = normalizeAccount(source[id], day);
  const history: CreatorActivityRecord[] = Array.isArray(v.activityHistory)
    ? v.activityHistory.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').slice(-40).map(x => ({
      id: typeof x.id === 'string' ? x.id.slice(0, 100) : '',
      platformId: IDS.includes(x.platformId as CreatorPlatformId) ? x.platformId as CreatorPlatformId : 'tiktok',
      activityId: typeof x.activityId === 'string' ? x.activityId as CreatorActivityId : 'tiktok-short',
      dayNumber: Math.max(1, count(x.dayNumber, day)), reach: count(x.reach),
      followersGained: count(x.followersGained), revenueUsd: money(x.revenueUsd),
      qualifiedViews: count(x.qualifiedViews), source: x.source === 'automatic' ? 'automatic' : 'manual',
    }))
    : [];
  const payouts: CreatorPayoutRecord[] = Array.isArray(v.payoutHistory)
    ? v.payoutHistory.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object').slice(-30).map(x => ({
      id: typeof x.id === 'string' ? x.id.slice(0, 100) : '',
      dayNumber: Math.max(1, count(x.dayNumber, day)), amountUsd: money(x.amountUsd), platformCount: count(x.platformCount),
      ...(typeof x.financialTransactionId === 'string' ? { financialTransactionId: x.financialTransactionId } : {}),
    }))
    : [];
  return {
    version: 1, accounts: capFollowers(accounts, Math.max(0, count(population))),
    activityHistory: history, payoutHistory: payouts,
    lifetimeRevenueUsd: money(v.lifetimeRevenueUsd) || Object.values(accounts).reduce((s, a) => s + a.lifetimeRevenueUsd, 0),
    totalPaidOutUsd: money(v.totalPaidOutUsd) || Object.values(accounts).reduce((s, a) => s + a.lifetimePaidUsd, 0),
  };
}
const normalized = (s: GameState, day = dayOf(s)) => normalizeCreatorEconomyState(s.creatorEconomy, day, populationOf(s));
export function getCreatorAudienceMetrics(state: GameState) {
  const population = populationOf(state);
  const capacity = Math.min(population, Math.floor(population * POPULATION_PENETRATION));
  const ec = normalized(state);
  const followers = IDS.reduce((sum, id) => sum + ec.accounts[id].followers, 0);
  return { population, capacity, followers, available: Math.max(0, capacity - followers), penetrationPct: population > 0 ? followers / population * 100 : 0 };
}
export function isCreatorTrackUnlocked(a: CreatorPlatformAccountState, t: CreatorRevenueTrack) {
  return a.created && a.followers >= t.minimumFollowers && a.totalQualifiedViews >= t.minimumViews && a.activityCount >= t.minimumActivities;
}
export function getCreatorTrackProgress(a: CreatorPlatformAccountState, t: CreatorRevenueTrack) {
  const f = t.minimumFollowers ? clamp(a.followers / t.minimumFollowers, 0, 1) : 1;
  const v = t.minimumViews ? clamp(a.totalQualifiedViews / t.minimumViews, 0, 1) : 1;
  const n = t.minimumActivities ? clamp(a.activityCount / t.minimumActivities, 0, 1) : 1;
  return { unlocked: isCreatorTrackUnlocked(a, t), progress: Math.round(Math.min(f, v, n) * 100), followerProgress: f, viewProgress: v, activityProgress: n };
}
function createActiveCreatorAccount(id: CreatorPlatformId, day: number): CreatorPlatformAccountState {
  return {
    ...emptyAccount(day),
    created: true,
    handle: '@beyond_' + id,
    createdAtDay: day,
    lastActivityDay: day,
    lastMetricsDay: day,
    autoPublisherEnabled: true,
  };
}

/**
 * First personal bank-account activation is the causal trigger for Creator Economy
 * onboarding. Every simulated platform is initialized once, with no manual tap loop.
 * Existing platform history and account state are preserved on subsequent calls.
 */
export function activateCreatorEconomyForBankAccount(state: GameState): GameState {
  if (!resolvePrimaryReceivingAccountCode(state.banking)) return state;

  const day = dayOf(state);
  const ec = normalized(state, day);
  let changed = false;
  const accounts = { ...ec.accounts };

  for (const id of IDS) {
    if (accounts[id].created) continue;
    accounts[id] = createActiveCreatorAccount(id, day);
    changed = true;
  }

  return changed
    ? { ...state, creatorEconomy: { ...ec, accounts } }
    : state;
}

export function createCreatorAccount(state: GameState, id: CreatorPlatformId): CreatorActionResult {
  const p = CREATOR_PLATFORM_CONFIGS[id];
  if (!p) return { state, ok: false, message: 'Unknown creator platform.' };
  if (!resolvePrimaryReceivingAccountCode(state.banking)) {
    return { state, ok: false, message: 'Open an active personal bank account before activating Creator Economy.' };
  }
  const day = dayOf(state);
  const ec = normalized(state, day);
  if (ec.accounts[id].created) return { state, ok: false, message: 'The ' + p.name + ' account has already been created.' };
  const account = createActiveCreatorAccount(id, day);
  return { state: { ...state, creatorEconomy: { ...ec, accounts: { ...ec.accounts, [id]: account } } }, ok: true, message: 'The simulated ' + p.name + ' account was created. Automatic publishing and monetization simulation are now active.' };
}
function whole(value: number, remainder: number) {
  const sum = Math.max(0, Number.isFinite(value) ? value : 0) + remainder;
  const n = Math.floor(sum);
  return { value: n, remainder: sum - n };
}
function dailyRevenue(id: CreatorPlatformId, a: CreatorPlatformAccountState, qv: number, engagement: number) {
  let total = 0;
  for (const track of CREATOR_PLATFORM_CONFIGS[id].tracks) {
    if (!isCreatorTrackUnlocked(a, track)) continue;
    if (track.model === 'views') total += qv / 1000 * track.rate;
    else if (track.model === 'gifts') total += engagement / 1000 * track.rate;
    else if (track.model === 'subscriptions') total += a.paidSupporters * track.baseReward / 30;
    else if (track.model === 'brand') total += a.followers / 1000 * track.rate / 30;
  }
  return Math.max(0, Math.min(1_000_000, Number.isFinite(total) ? total : 0));
}
/** Automatic deterministic creator simulation. Aggregate followers never exceed 65% of world population. */
export function advanceCreatorEconomy(state: GameState, dtSeconds: number): GameState {
  if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) return state;
  // Creator activity remains dormant until a real personal bank account is active.
  // This prevents monetization from starting before the player's financial onboarding.
  if (!resolvePrimaryReceivingAccountCode(state.banking)) return state;

  const activatedState = activateCreatorEconomyForBankAccount(state);
  const day = dayOf(activatedState);
  const population = populationOf(activatedState);
  const ec = normalized(activatedState, day);
  const active = IDS.filter(id => ec.accounts[id].created && ec.accounts[id].autoPublisherEnabled);
  if (!active.length) return { ...activatedState, creatorEconomy: ec };
  const weightTotal = active.reduce((sum, id) => sum + AUDIENCE_WEIGHTS[id], 0);
  const capacity = Math.min(population, Math.floor(population * POPULATION_PENETRATION));
  const currentFollowers = IDS.reduce((sum, id) => sum + ec.accounts[id].followers, 0);
  const headroom = Math.max(0, capacity - currentFollowers);
  const planned = {} as Record<CreatorPlatformId, { imp: number; views: number; qv: number; engagement: number; followers: number; posts: number; revenue: number }>;
  let plannedGrowth = 0;
  for (const id of active) {
    const a = ec.accounts[id];
    const share = AUDIENCE_WEIGHTS[id] / (weightTotal || 1);
    const imp = Math.min(population * 0.18 * share, (population * 0.08 * share + a.followers * POSTS_PER_DAY[id] * 0.65) * (1 + a.reputation * 0.003));
    const views = imp * QUALIFIED_RATE[id] * 1.18;
    const qv = views * QUALIFIED_RATE[id];
    const engagement = views * (0.045 + a.reputation * 0.0003);
    const target = Math.floor(capacity * share);
    const followers = Math.min(Math.max(0, target - a.followers), qv * 0.018);
    const posts = POSTS_PER_DAY[id];
    const revenue = dailyRevenue(id, { ...a, activityCount: a.activityCount + Math.floor(a.postRemainder + posts * dtSeconds / 86400) }, qv, engagement);
    planned[id] = { imp, views, qv, engagement, followers, posts, revenue };
    plannedGrowth += followers;
  }
  const scale = plannedGrowth > 0 ? Math.min(1, headroom / (plannedGrowth * dtSeconds / 86400)) : 1;
  const accounts = { ...ec.accounts };
  const records = [...ec.activityHistory];
  let totalAccrued = 0;
  for (const id of active) {
    const old = ec.accounts[id], p = planned[id], fraction = dtSeconds / 86400;
    const dayChanged = old.lastMetricsDay !== day;
    const history = [...old.qualifiedViewsHistory];
    if (dayChanged) {
      const days = Math.max(1, Math.min(30, day - old.lastMetricsDay));
      history.push(old.qualifiedViewsToday);
      for (let i = 1; i < days; i++) history.push(0);
      while (history.length > 30) history.shift();
    }
    const i = whole(p.imp * fraction, old.impressionRemainder);
    const v = whole(p.views * fraction, old.viewRemainder);
    const q = whole(p.qv * fraction, old.qualifiedViewRemainder);
    const e = whole(p.engagement * fraction, old.engagementRemainder);
    const f = whole(p.followers * fraction * scale, old.followerRemainder);
    const post = whole(p.posts * fraction, old.postRemainder);
    const nextActivityCount = old.activityCount + post.value;
    const projected: CreatorPlatformAccountState = {
      ...old,
      followers: old.followers + f.value, totalViews: old.totalViews + v.value,
      totalQualifiedViews: old.totalQualifiedViews + q.value,
      qualifiedViewsToday: (dayChanged ? 0 : old.qualifiedViewsToday) + q.value,
      qualifiedViewsHistory: history, totalImpressions: old.totalImpressions + i.value,
      totalEngagement: old.totalEngagement + e.value, activityCount: nextActivityCount,
      paidSupporters: Math.floor((old.followers + f.value) * 0.004),
      dailyActionCount: dayChanged ? 0 : old.dailyActionCount,
      lastActivityDay: day, lastMetricsDay: day, followerRemainder: f.remainder,
      impressionRemainder: i.remainder, viewRemainder: v.remainder,
      qualifiedViewRemainder: q.remainder, engagementRemainder: e.remainder,
      postRemainder: post.remainder, earningsRateUsdPerSec: p.revenue / 86400,
      viewsPerSec: p.views / 86400, impressionsPerSec: p.imp / 86400,
      followersPerDay: p.followers * scale,
      reputation: Math.min(100, old.reputation + (post.value > 0 && e.value > 20 ? 1 : 0)),
    };
    const earned = p.revenue * fraction;
    projected.pendingPayoutUsd = old.pendingPayoutUsd + earned;
    projected.lifetimeRevenueUsd = old.lifetimeRevenueUsd + earned;
    totalAccrued += earned;
    accounts[id] = projected;
    if (post.value > 0) {
      for (let n = 0; n < Math.min(post.value, 4); n++) {
        records.push({
          id: id + '-' + day + '-auto-' + (nextActivityCount - post.value + n + 1),
          platformId: id, activityId: CREATOR_PLATFORM_CONFIGS[id].activities[0].id,
          dayNumber: day, reach: Math.floor(p.imp / Math.max(1, p.posts)),
          followersGained: Math.floor(p.followers * scale / Math.max(1, p.posts)),
          revenueUsd: earned / Math.max(1, post.value), qualifiedViews: Math.floor(p.qv / Math.max(1, p.posts)),
          source: 'automatic',
        });
      }
    }
  }
  const nextEconomy = {
    ...ec, accounts: capFollowers(accounts, population), activityHistory: records.slice(-40),
    lifetimeRevenueUsd: ec.lifetimeRevenueUsd + totalAccrued,
  };
  return { ...activatedState, creatorEconomy: nextEconomy };
}
function activityReward(track: CreatorRevenueTrack, qualifiedViews: number, engagement: number) {
  if (track.model === 'views') return qualifiedViews / 1000 * track.rate;
  if (track.model === 'gifts') return engagement / 1000 * track.rate;
  return 0;
}
export function runCreatorActivity(state: GameState, id: CreatorPlatformId, activityId: CreatorActivityId): CreatorActionResult {
  const platform = CREATOR_PLATFORM_CONFIGS[id];
  const activity = platform?.activities.find(item => item.id === activityId);
  if (!platform || !activity) return { state, ok: false, message: 'This activity is not available on this platform.' };
  if (!resolvePrimaryReceivingAccountCode(state.banking)) {
    return { state, ok: false, message: 'Open an active personal bank account before running Creator Economy activity.' };
  }
  const day = dayOf(state), ec = normalized(state, day), old = ec.accounts[id];
  if (!old.created) return { state, ok: false, message: 'Create a ' + platform.name + ' account first.' };
  const population = populationOf(state);
  const currentFollowers = IDS.reduce((sum, key) => sum + ec.accounts[key].followers, 0);
  const cap = Math.min(population, Math.floor(population * POPULATION_PENETRATION));
  const today = old.lastActivityDay === day ? old.dailyActionCount : 0;
  const factor = Math.max(0.52, 1 - today * 0.055);
  const quality = 1 + old.reputation * 0.006;
  const reach = Math.min(population, Math.max(1, Math.floor(activity.baseReach * (1 + Math.log10(old.followers + 1) * 0.16) * quality * factor)));
  const views = Math.floor(reach * activity.viewRate);
  const qualifiedViews = Math.floor(views * QUALIFIED_RATE[id]);
  const engagement = Math.floor(views * (0.045 + old.reputation * 0.00025));
  const gained = Math.min(Math.max(0, cap - currentFollowers), Math.floor(qualifiedViews * activity.followerConversion));
  const nextAccount: CreatorPlatformAccountState = {
    ...old, followers: old.followers + gained, totalViews: old.totalViews + views,
    totalQualifiedViews: old.totalQualifiedViews + qualifiedViews,
    qualifiedViewsToday: old.qualifiedViewsToday + qualifiedViews,
    totalImpressions: old.totalImpressions + reach, totalEngagement: old.totalEngagement + engagement,
    activityCount: old.activityCount + 1, reputation: Math.min(100, old.reputation + (engagement >= 45 ? 1 : 0)),
    lastActivityDay: day, lastMetricsDay: day, dailyActionCount: today + 1,
    paidSupporters: Math.floor((old.followers + gained) * 0.004),
  };
  const trackDef = platform.tracks.find(track => track.id === activity.trackId);
  const revenue = trackDef && isCreatorTrackUnlocked(nextAccount, trackDef)
    ? activityReward(trackDef, qualifiedViews, engagement) : 0;
  const next: CreatorPlatformAccountState = {
    ...nextAccount, pendingPayoutUsd: old.pendingPayoutUsd + revenue,
    lifetimeRevenueUsd: old.lifetimeRevenueUsd + revenue,
  };
  const record: CreatorActivityRecord = {
    id: id + '-' + day + '-' + next.activityCount, platformId: id, activityId,
    dayNumber: day, reach, followersGained: gained, revenueUsd: revenue,
    qualifiedViews, source: 'manual',
  };
  const nextEc = {
    ...ec, accounts: capFollowers({ ...ec.accounts, [id]: next }, population),
    activityHistory: [...ec.activityHistory, record].slice(-40),
    lifetimeRevenueUsd: ec.lifetimeRevenueUsd + revenue,
  };
  return {
    state: { ...state, creatorEconomy: nextEc }, ok: true,
    message: platform.name + ': +' + gained.toLocaleString('en-US') + ' followers, ' + reach.toLocaleString('en-US') + ' reach. ' +
      (revenue > 0 ? 'Qualified-view revenue accrued.' : 'Audience growth recorded; monetization unlocks as qualified reach accumulates.'),
  };
}

export function claimCreatorPayout(state: GameState): CreatorActionResult {
  const day = dayOf(state), ec = normalized(state, day);
  const pending = Object.values(ec.accounts).reduce((sum, account) => sum + account.pendingPayoutUsd, 0);
  if (pending <= 0) return { state, ok: false, message: 'There are no Creator Economy earnings available to withdraw.' };
  if (!state.career) return { state, ok: false, message: 'Personal Savings is not available on the player profile yet.' };
  const amount = Number(pending.toFixed(2));
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100))) {
    return { state, ok: false, message: 'The Creator Economy payout exceeds the settlement precision limit; pending earnings were not changed.' };
  }
  const receivingAccountCode = resolvePrimaryReceivingAccountCode(state.banking);
  if (!receivingAccountCode) return { state, ok: false, message: 'Primary receiving bank account is unavailable; pending Creator Economy income was preserved.' };
  const payoutId = 'creator-payout-' + day + '-' + (ec.payoutHistory.length + 1);
  const posting = postPersonalCredit(state.personalFinance, {
    personalAccountCode: receivingAccountCode, idempotencyKey: 'creator-payout:' + payoutId,
    sourceType: 'creator-payout', sourceReference: payoutId, amount: fromNumber(amount),
    postedAt: getWorldTimeSnapshot(state.worldTime).calendarTimestamp,
    description: 'Creator Economy consolidated payout',
  });
  if (!posting.ok || !posting.transaction) return { state, ok: false, message: posting.message || 'Creator payout could not be posted.' };
  const accounts = {} as Record<CreatorPlatformId, CreatorPlatformAccountState>;
  for (const id of IDS) {
    const account = ec.accounts[id];
    accounts[id] = { ...account, pendingPayoutUsd: 0, lifetimePaidUsd: account.lifetimePaidUsd + account.pendingPayoutUsd };
  }
  const payout: CreatorPayoutRecord = {
    id: payoutId, dayNumber: day, amountUsd: amount,
    platformCount: IDS.filter(id => ec.accounts[id].pendingPayoutUsd > 0).length,
    financialTransactionId: posting.transaction.transactionId,
  };
  const nextEc: CreatorEconomyState = {
    ...ec, accounts, payoutHistory: [...ec.payoutHistory, payout].slice(-30),
    totalPaidOutUsd: ec.totalPaidOutUsd + amount,
  };
  return {
    state: { ...state, personalFinance: posting.state,
      career: { ...state.career, personalSavings: getPersonalFundsBalance(posting.state) },
      creatorEconomy: nextEc },
    ok: true, message: amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' }) + ' was deposited into Personal Savings.',
  };
}
