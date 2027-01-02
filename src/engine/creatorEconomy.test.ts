import test from 'node:test';import assert from 'node:assert/strict';import {toNumberClamped} from './bigNum';import {advanceTick,claimOfflineProgress,createInitialState} from './gameEngine';import {calculateOfflineProgress} from './idle';import {activateCreatorEconomyForBankAccount,advanceCreatorEconomy,claimCreatorPayout,createCreatorAccount,CREATOR_PLATFORM_CONFIGS,getCreatorAudienceMetrics,getCreatorTrackProgress,normalizeCreatorEconomyState,runCreatorActivity} from './creatorEconomy';import {deserializeAndMigrateState,serializeState} from './saveManager';
import {openBankAccount,getBankAccountBalance,reconcileBanking} from './finance/banking';import type {CreatorPlatformId,GameState} from './types';
function nextDay(s:GameState):GameState{return{...s,worldTime:{...s.worldTime,elapsedSeconds:s.worldTime.elapsedSeconds+86400}};}
function withBank(s:GameState):GameState{
 if(s.banking?.accounts.some(a=>a.status==='ACTIVE')) return s;
 const r=openBankAccount(s.personalFinance,s.banking!,{idempotencyKey:'creator-test-first-bank',institutionId:'bca',productId:'bca.basic-savings',postedAt:s.createdAt+1000,consentAccepted:true});
 assert.equal(r.ok,true,r.message);
 return {...s,personalFinance:r.personalFinance,banking:r.banking};
}
function account(s:GameState,id:CreatorPlatformId){
 s=withBank(s);
 if(s.creatorEconomy!.accounts[id].created) return s;
 const r=createCreatorAccount(s,id);assert.equal(r.ok,true);return r.state;
}
test('new game initializes five independent unopened creator accounts',()=>{const s=createInitialState(Date.UTC(2026,0,1,8));assert.deepEqual(Object.keys(s.creatorEconomy!.accounts).sort(),['facebook','instagram','tiktok','x','youtube']);assert.equal(Object.values(s.creatorEconomy!.accounts).filter(a=>a.created).length,0);});
test('Creator Economy stays dormant before bank setup and initializes every platform after first account creation',()=>{
 const unbanked=createInitialState(Date.UTC(2026,0,1,8));
 const dormant=advanceCreatorEconomy(unbanked,86400);
 assert.equal(dormant,unbanked);
 const active=advanceCreatorEconomy(withBank(unbanked),2);
 assert.equal(Object.values(active.creatorEconomy!.accounts).length,5);
 assert.equal(Object.values(active.creatorEconomy!.accounts).every(a=>a.created&&a.autoPublisherEnabled),true);
});
test('manual creator activation, activity and payout claim are blocked before bank onboarding',()=>{
 const s=createInitialState(Date.UTC(2026,0,1,8));
 const create=createCreatorAccount(s,'tiktok');
 assert.equal(create.ok,false);
 assert.equal(create.state,s);
 const seeded={...s,creatorEconomy:{...s.creatorEconomy!,accounts:{...s.creatorEconomy!.accounts,tiktok:{...s.creatorEconomy!.accounts.tiktok,created:true,pendingPayoutUsd:25}}}};
 const activity=runCreatorActivity(seeded,'tiktok','tiktok-short');
 assert.equal(activity.ok,false);
 assert.equal(activity.state,seeded);
 const payout=claimCreatorPayout(seeded);
 assert.equal(payout.ok,false);
 assert.equal(payout.state.creatorEconomy!.accounts.tiktok.pendingPayoutUsd,25);
});
test('accounts can be created once without changing business cash',()=>{const s=withBank(createInitialState(Date.UTC(2026,0,1,8))),r=createCreatorAccount(s,'tiktok');assert.equal(r.ok,true);assert.equal(createCreatorAccount(r.state,'tiktok').ok,false);assert.deepEqual(r.state.cash,s.cash);});
test('platforms expose differentiated activities and monetization streams',()=>{for(const p of Object.values(CREATOR_PLATFORM_CONFIGS)){assert.ok(p.activities.length>=3);assert.ok(p.tracks.length>=2);assert.ok(p.activities.every(a=>p.tracks.some(t=>t.id===a.trackId)));}assert.equal(CREATOR_PLATFORM_CONFIGS.x.tracks.find(t=>t.id==='x-original')?.label,'Original Content Rewards');});
test('no fixed daily activity cap and audience grows',()=>{let s=account(createInitialState(Date.UTC(2026,0,1,8)),'tiktok');for(let i=0;i<18;i++){const r=runCreatorActivity(s,'tiktok','tiktok-short');assert.equal(r.ok,true);s=nextDay(r.state);}assert.ok(s.creatorEconomy!.accounts.tiktok.followers>0);assert.equal(s.creatorEconomy!.accounts.tiktok.activityCount,18);assert.equal(s.creatorEconomy!.activityHistory.length,18);});
test('monetization unlocks from simulation progress and accrues pending revenue',()=>{let s=account(createInitialState(Date.UTC(2026,0,1,8)),'tiktok');for(let i=0;i<16;i++)s=nextDay(runCreatorActivity(s,'tiktok','tiktok-short').state);const a=s.creatorEconomy!.accounts.tiktok,t=CREATOR_PLATFORM_CONFIGS.tiktok.tracks.find(x=>x.id==='tt-rewards')!;assert.equal(getCreatorTrackProgress(a,t).unlocked,true);assert.ok(a.pendingPayoutUsd>0);});
test('created accounts automatically grow a shared population-bounded audience and accrue realistic RPM revenue',()=>{
 let s=withBank(createInitialState(Date.UTC(2026,0,1,8)));
 s=advanceCreatorEconomy(s,86400);
 assert.equal(Object.values(s.creatorEconomy!.accounts).every(a=>a.created),true);
 for(let day=0;day<139;day++) s=advanceCreatorEconomy(s,86400);
 const audience=getCreatorAudienceMetrics(s);
 assert.equal(audience.population,10000);
 assert.ok(audience.followers<=audience.population);
 assert.ok(audience.followers<=audience.capacity);
 assert.ok(audience.followers>0);
 assert.ok(Object.values(s.creatorEconomy!.accounts).some(a=>a.totalQualifiedViews>0));
 assert.ok(Object.values(s.creatorEconomy!.accounts).some(a=>a.activityCount>0));
 assert.ok(Object.values(s.creatorEconomy!.accounts).every(a=>Number.isFinite(a.earningsRateUsdPerSec)&&a.earningsRateUsdPerSec>=0));
 assert.ok(s.creatorEconomy!.lifetimeRevenueUsd>0);
 assert.ok(Object.values(s.creatorEconomy!.accounts).reduce((n,a)=>n+a.followers,0)<=10000);
});
test('legacy creator audiences are reconciled down when saved population is smaller',()=>{
 const normalized=normalizeCreatorEconomyState({accounts:{tiktok:{created:true,followers:9000},youtube:{created:true,followers:8000}}},3,10000);
 const total=Object.values(normalized.accounts).reduce((n,a)=>n+a.followers,0);
 assert.ok(total<=6500);
});
test('automatic creator progression is included in online and offline simulation paths',()=>{
 const now=Date.UTC(2026,0,1,8);
 let s=withBank(createInitialState(now));
 const online=advanceTick(s,2);
 assert.equal(Object.values(online.creatorEconomy!.accounts).every(a=>a.created),true);
 assert.ok(online.creatorEconomy!.accounts.tiktok.impressionRemainder>0);
 s={...s,lastSavedTimestamp:now,highestTimestampSeen:now};
 const report=calculateOfflineProgress(s,now+30_000);
 assert.ok(report);
 assert.ok(report!.nextCreatorEconomy);
 const resumed=claimOfflineProgress(s,report!,now+30_000);
 assert.ok(resumed.creatorEconomy!.accounts.tiktok.impressionRemainder>0);
});
test('withdrawal credits Personal Savings and leaves company cash untouched',()=>{let s=account(withBank(createInitialState(Date.UTC(2026,0,1,8))),'tiktok');for(let i=0;i<16;i++)s=nextDay(runCreatorActivity(s,'tiktok','tiktok-short').state);const cash=s.cash,before=toNumberClamped(s.career!.personalSavings),r=claimCreatorPayout(s);assert.equal(r.ok,true);assert.deepEqual(r.state.cash,cash);assert.ok(toNumberClamped(r.state.career!.personalSavings)>before);assert.equal(r.state.creatorEconomy!.accounts.tiktok.pendingPayoutUsd,0);assert.equal(r.state.creatorEconomy!.payoutHistory.length,1);});
test('creator economy persists and legacy saves migrate to empty accounts',()=>{let s=account(createInitialState(Date.UTC(2026,0,1,8)),'youtube');s=runCreatorActivity(s,'youtube','youtube-short').state;const saved=serializeState(s),restored=deserializeAndMigrateState(saved);assert.ok(restored);assert.equal(restored.creatorEconomy!.accounts.youtube.activityCount,1);const old={...saved} as Record<string,unknown>;delete old.creatorEconomy;const migrated=deserializeAndMigrateState(old);assert.ok(migrated);assert.equal(Object.values(migrated.creatorEconomy!.accounts).filter(x=>x.created).length,0);});
test('malformed creator data is sanitized',()=>{const s=normalizeCreatorEconomyState({accounts:{tiktok:{created:true,followers:-2,pendingPayoutUsd:-1,reputation:999}},activityHistory:[{id:'a',reach:-1,revenueUsd:-2}],lifetimeRevenueUsd:-5},4);assert.equal(s.accounts.tiktok.followers,0);assert.equal(s.accounts.tiktok.pendingPayoutUsd,0);assert.equal(s.accounts.tiktok.reputation,100);assert.equal(s.lifetimeRevenueUsd,0);assert.equal(s.activityHistory[0].revenueUsd,0);});

test('Creator Economy payout is routed to the selected bank account ledger',()=>{let s=createInitialState(Date.UTC(2026,0,1,8));const opened=openBankAccount(s.personalFinance,s.banking!,{idempotencyKey:'creator-route-open-bank',institutionId:'bca',productId:'bca.basic-savings',postedAt:Date.UTC(2026,0,1,8,1),consentAccepted:true});assert.equal(opened.ok,true,opened.message);s={...s,personalFinance:opened.personalFinance,banking:opened.banking};s=account(s,'tiktok');for(let i=0;i<16;i++)s=nextDay(runCreatorActivity(s,'tiktok','tiktok-short').state);const settled=claimCreatorPayout(s);assert.equal(settled.ok,true,settled.message);const payout=settled.state.creatorEconomy!.payoutHistory[0],transaction=settled.state.personalFinance.transactions.find(x=>x.transactionId===payout.financialTransactionId);assert.ok(transaction);assert.equal(transaction!.accountCode,opened.account!.ledgerAccountCode);assert.equal(getBankAccountBalance(settled.state.personalFinance,opened.account!).m>0,true);assert.equal(reconcileBanking(settled.state.banking!,settled.state.personalFinance).ok,true);});
