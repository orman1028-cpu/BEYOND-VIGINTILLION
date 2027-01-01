# Sector & Business Architecture Specification v1.1

Status: **Approved design baseline; implementation not started.**  
Scope: 15 strategic sectors, 92 stable Business IDs, business-level economic models, supply-flow contracts, progression and save compatibility.

## 1. Design decisions

- The game has 15 strategic sectors. Sector ID is a game progression grouping, not an industry-code substitute.
- Preserve all 92 current Business IDs. Names, sector assignment, business archetype and metadata may change, but save keys must not be renamed.
- Five sector assignments change: `food_manufacturing` moves Food → Manufacturing; `global_marketplace` moves Retail → Tech; `subscription_media` moves Tech → Edu & Media; `biotechnology` and `advanced_research_center` move Healthcare → Frontier Biotechnology & Space Medicine.
- Three semantic corrections: `freight_forwarder` means freight forwarder (not terminal); `global_financial_corp` means investment bank (not CCP/holding); food factory vs food manufacturing are separate production stages.
- Do not create new business units in the first implementation. Future candidates require a separately approved catalog expansion.

## 2. Canonical sector order and business catalog

The following order is the display/catalog order. It must not be used as a substitute for the dependency DAG or unlock evaluation order.

| Order | Sector ID | Display name | Tier | Business IDs |
|---:|---|---|---|---|
| 1 | `food` | Food & Beverage | terrestrial | `restaurant`, `coffee_shop`, `fast_food_chain`, `bakery`, `hotel_restaurant`, `agri_plantation`, `cloud_kitchen` |
| 2 | `retail` | Retail & Commerce | terrestrial | `convenience_store`, `supermarket`, `department_store`, `ecommerce`, `auto_dealership`, `franchise_network` |
| 3 | `services` | Admin, BPO & Services | terrestrial | `personal_care_services`, `travel_agency_ota`, `staffing_outsourcing`, `bpo_call_center`, `executive_search` |
| 4 | `professional` | Professional & Advisory | global | `management_consulting`, `accounting_cas`, `digital_agency`, `engineering_services`, `scientific_rd_lab` |
| 5 | `manufacturing` | Manufacturing & Industrial | terrestrial | `food_factory`, `food_manufacturing`, `textile_factory`, `electronics_factory`, `automotive_manufacturing`, `heavy_industry`, `industrial_automation`, `pharma_plant`, `shipyard_maritime` |
| 6 | `education_media` | Education, Media & Culture | global | `creator_studio`, `live_events_mice`, `vocational_academy`, `university_research`, `subscription_media` |
| 7 | `realestate` | Real Estate & Construction | global | `residential_property`, `apartment_complex`, `commercial_building`, `shopping_mall`, `industrial_estate`, `mega_infrastructure`, `construction_contractor`, `property_brokerage` |
| 8 | `logistics` | Logistics & Transportation | global | `delivery_company`, `warehouse`, `trucking_company`, `shipping_company`, `airline`, `global_logistics_network`, `freight_forwarder`, `cruise_line` |
| 9 | `finance` | Finance & Investment | global | `banking`, `insurance`, `investment_management`, `asset_management`, `global_financial_corp`, `insurance_agent`, `insurance_broker`, `pension_fund` |
| 10 | `energy` | Energy & Resources | global | `power_plant`, `solar_energy`, `wind_energy`, `energy_distribution`, `mining`, `advanced_energy_infra` |
| 11 | `utilities` | Water, Waste & Circularity | global | `clean_water_utility`, `wastewater_ipal`, `waste_recycling`, `land_remediation` |
| 12 | `tech` | Technology & AI | global | `software_company`, `saas_platform`, `cloud_computing`, `data_center`, `artificial_intelligence`, `quantum_computing`, `custom_dev_studio`, `vertical_marketplace`, `global_marketplace` |
| 13 | `healthcare` | Healthcare & Medical Services | global | `clinic`, `hospital`, `pharmaceutical_company`, `medical_laboratory` |
| 14 | `aerospace` | Aerospace & Space | orbital | `aerospace_manufacturing`, `satellite_company`, `space_launch_company`, `orbital_infrastructure`, `space_logistics`, `interplanetary_infrastructure` |
| 15 | `frontier_biotech` | Frontier Biotechnology & Space Medicine | orbital | `biotechnology`, `advanced_research_center` |

Catalog invariant: exactly 15 unique Sector IDs, 92 unique Business IDs, every business maps to exactly one primary sector and one business archetype. The 15th tier label is a game progression tier, not a formal ISIC/KBLI class.

## 3. Final business identity decisions

### 3.1 Freight forwarding

- Stable ID: `freight_forwarder`
- Canonical display name: **Freight Forwarding & Multimodal Logistics**
- Sector: Logistics; archetype: `freight_forwarding`; activity mapping: KBLI 52311 (Jasa Pengurusan Transportasi).
- Revenue: forwarding fee, documentation/coordination fee, consolidation margin, multimodal arrangement fee and contract service fees.
- Cost: carrier capacity pass-through, agency fees, documentation, compliance, claims, insurance and working capital.
- Workforce: forwarding manager, multimodal planner, freight documentation specialist, customs compliance officer, account manager, claims officer and logistics data specialist.
- It adds coordination or contracted capacity only. It does **not** directly add owned truck/ship/aircraft physical capacity. A port/terminal operator is a different business and must not be hidden inside this ID.

### 3.2 Global financial corporation

- Stable ID: `global_financial_corp`
- Canonical display name: **Global Investment Bank & Capital Advisory**
- Sector: Finance; archetype: `investment_bank`; activity mapping includes KBLI 66196 (Penjaminan Emisi Efek).
- Services: equity/debt underwriting, issuance arrangement, M&A advisory, debt syndication, private placement and corporate restructuring.
- Revenue: engagement/retainer fee, underwriting fee, arrangement fee and success fee, each tied to a recorded mandate.
- Costs/risks: investment banking professionals, legal/due diligence, regulatory compliance, distribution, syndication exposure and underwriting risk capital.
- It is neither a second Financial Holding Company nor a CCP. Corporate holding and subsidiary ownership already exist elsewhere. The central Capital Markets Engine owns listings, exchange mechanics and trading. No duplicate IPO, exchange or ledger posting is allowed. A true CCP requires separate margin, collateral, default fund, liquidity and default-waterfall systems before such an identity can be considered.

### 3.3 Distinct food production stages

- `food_factory`: **Bulk Food Processing & Ingredients**, Manufacturing, archetype `bulk_food_processing`, output product `food_ingredients`. B2B intermediate products priced per kg/ton; economics depend on input commodity quality, yield, utilization, energy, water and process losses.
- `food_manufacturing`: **Packaged & Value-Added Food Manufacturing**, Manufacturing, archetype `packaged_food_manufacturing`, output product `packaged_food`. Finished branded/packaged goods; economics include ingredient conversion, packaging, product mix, expiry, cold-chain and trade channel.
- `agri_plantation` produces raw agricultural commodities. `bakery` produces bakery-specific outputs and must not be counted as bulk ingredients by default.
- A unit cannot be counted as the same `packaged_food` output at the raw, intermediate and finished stages.

## 4. Sector archetypes and operating model

| Sector | Dominant models / drivers | Key cost & risk drivers |
|---|---|---|
| Food | farm yield; covers/transactions; average ticket; occupancy; kitchen throughput | raw materials, spoilage, labor, rent, utilities, delivery commissions, seasonality |
| Retail | retail sales, inventory turnover, GMV/take rate, dealer margin, franchise royalties | inventory capital, shrinkage, stock-outs, payment fees, returns, CAC and platform trust |
| Services | billable service-hours, OTA take rate, staffing placements, BPO seats, executive success fee | payroll float, DSO, SLA, utilization, labor scheduling, automation and cancellations |
| Professional | billable utilization, retainer renewal, project backlog, research contracts/IP | expert wages, liability, client concentration, project overruns and R&D cost |
| Manufacturing | good units × realized price; capacity utilization × yield | BOM/materials, energy, water, scrap/rework, QA, downtime, maintenance, depreciation |
| Edu & Media | enrollment/cohort fee, grants/endowment, audience/subscription, advertising, royalties, event tickets | faculty/creator cost, rights, production, venue, learner acquisition and hit risk |
| Real Estate | rent × occupied area, NOI, contract progress billing, brokerage commissions | capex, land, financing, vacancy, maintenance, material inflation, retention and WIP |
| Logistics | ton-km, parcel, TEU, passenger-km, shipment coordination and warehouse throughput | fuel, fleet capex, load factor, empty miles, carrier cost, delays, claims and route risk |
| Finance | NIM, premiums and claims, AUM fee, custody fee, underwriting and advisory mandates | funding cost, credit loss, reserves, solvency capital, compliance, market and counterparty risk |
| Energy | generation MWh, PPA/market price, grid throughput, mineral tonnage/reserve | fuel, capex, outages, curtailment, grid loss, depletion, reclamation and price cycle |
| Utilities | m³ potable water, treated effluent, recovered materials, remediation contract milestones | energy, NRW, maintenance, quality, compliance, contamination and environmental liability |
| Tech | ARR/MRR, usage/inference, compute capacity, platform GMV/take rate, IP | electricity, cooling, chips, cloud capex, CAC/churn, inference cost, cyber risk and R&D |
| Healthcare | patient episodes, bed occupancy/case mix, tests, product licensing | clinical labor, reimbursement, quality, regulatory compliance, equipment, reagents and liability |
| Aerospace | payload contracts, launch cadence/reliability, satellite bandwidth/service, orbital occupancy | launch risk, mission insurance, reliability, capex, debris, supply-chain concentration |
| Frontier Biotech | research milestones, licensing, biologic batches, mission health contracts | R&D failure, validation/comparability, capital intensity, sample-return, mission risk and regulation |

These are business mechanisms, not a claim that every business has identical observed margins. Empirical margin, gross margin, EBITDA, NOI, NIM, claims ratio and net income must remain separately typed. Existing catalogue `margin` is an internal simulation input for base expenses and must not be relabelled as an empirical gross margin.

## 5. Valuation policy

Choose valuation method by business archetype, not by sector alone:
- SDE/EBITDA multiple for transferable operating businesses with normalized earnings.
- Revenue/ARR multiple for recurring digital platforms only when retention, churn and growth data exist.
- NOI/cap rate for income-producing property only.
- DCF for contracted utilities, energy and mature infrastructure with supportable cash flows.
- NAV / regulatory capital approaches for banks, insurers, funds and financial balance sheets.
- Replacement cost for specialized physical assets when market comps and cash-flow evidence are insufficient.
- Risk-adjusted pipeline / milestone / licensing scenario for biotech R&D, with explicit failure probability and time-to-commercialization.
- Project/backlog-based methods for construction, shipyards and launch contracts.

Every valuation profile must carry method, currency, geography, effective date, confidence, source, assumptions, and caveats. Unverified simulation calibration must never be described as observed transaction data.

## 6. Workforce policy

Keep roles and wages at business-archetype level. Sector profiles are fallback defaults only. Each archetype declares roles, education band, wage weight, employees per operating unit/capacity, per-branch need, productivity, critical-role coverage and specialist scarcity. Business-level assignment records remain keyed by stable Business ID. Sector remapping must not silently reassign staff or cause sudden payroll changes; legacy assignment compatibility is a migration invariant.

New role families needed before the corresponding business mechanics ship include freight forwarding/customs, investment banking/underwriting, food process and packaging QA, clinical specialist, molecular biology, bioprocess engineering, bioinformatics, orbital laboratory operations and space medicine. Role demand numbers require calibrated facility/capacity baselines before coding.

## 7. Product and supply-flow architecture

Use one shared Supply Chain Engine, not one engine/ledger per sector. Physical product flows use explicit Product IDs and recipes; service, financial and digital flows use contract/usage/fee records rather than fictitious inventory.

Canonical food stages:
`raw_agri_commodities` → `food_ingredients` → `packaged_food` → retail/food-service customer demand.
Bakery products remain a distinct output. Existing `food_staples` inventory is a legacy final-food pool and is not split retrospectively.

Target flow domains (single central flow ledger):
1. Food & Agriculture.
2. Consumer/Industrial Goods.
3. Energy & Compute.
4. Healthcare Pharmaceuticals.
5. Orbital Cargo & Modules.
6. Advisory & Talent.
7. Water, Waste & Circular Materials.
8. Knowledge, Education & Media.
9. Frontier Biomedical Products.
10. Financial / Capital-Market Services (contract/fee flow, not physical inventory).

Rules:
- A product batch has one source recipe, output Product ID, quantity, unit, quality/yield and cost basis.
- Supply-chain memberships must not double count producer, storage, logistics or customer power.
- Forwarder capacity is coordination/contracted capacity; carrier capacity stays with carriers.
- Internal transfers carry transfer price and entity counterparty but are eliminated from consolidated external revenue/COGS and unrealized stock profit.
- Marketplaces recognize platform take rate/fees as revenue; GMV is a volume metric, not platform revenue.
- AUM, deposits, premiums, client money and securities principal are not operating revenue.
- Service contracts and orbital medicine service are not inventory.

## 8. Synergy policy

Existing synergy effects must first be mapped to real operating mechanisms and retained at equivalent value during migration. New sector additions cannot unintentionally multiply a legacy global bonus.

Target relationship families:
- Food ↔ Retail: availability, demand access, distribution reach.
- Food ↔ Manufacturing: ingredient supply and processing throughput.
- Manufacturing ↔ Logistics: outbound freight volume and delivery cost.
- Logistics ↔ Retail: replenishment, inventory turns and stock-out reduction.
- Real Estate ↔ all: facility capacity and asset location; valuation bonus only for relevant real assets.
- Energy ↔ Manufacturing/Tech/Utilities: energy availability, unit costs and compute capacity.
- Finance ↔ all: funding access, risk allocation and transaction enablement, not free revenue on every business.
- Tech ↔ all: measured productivity/automation/data advantage, bounded by implementation and compute cost.
- Services ↔ Professional: staffing/talent supply; distinguish talent delivery from expert advisory.
- Utilities ↔ Food/Manufacturing/Healthcare/Energy: water quality, treatment continuity, circular inputs and compliance.
- Edu & Media ↔ Tech/Services: talent creation, content/IP and distribution.
- Healthcare ↔ Frontier: clinical demand, test/validation and downstream access; do not shift essential public healthcare.
- Aerospace ↔ Frontier: launch, orbital infrastructure, sample logistics and mission services.

Every synergy must declare source sector, target sector(s), effect type, cap/curve, per-level interpretation, actual mechanism, and stacking test. Effects should preferably be specific expense/capacity/availability/yield improvements rather than blanket global revenue increases. A global target is allowed only when the economic mechanism is truly economy-wide and stacking has been bounded.

## 9. Progression policy

- Preserve current prerequisite meaning unless a separately balanced unlock change is approved.
- Keep catalog display order separate from the topological unlock DAG.
- Every unlock should depend on explicit owned count, business/industry level, asset/net-income gate, research node, facility or service coverage as appropriate.
- Existing `research_completed` count-only checks cannot guarantee a named node. Add an exact `research_node_completed` requirement only with tests and a schema-safe evaluator.
- Frontier must be late-game/orbital; proposed gate requires Healthcare + Aerospace + Tech/Energy readiness and explicit frontier research / orbital capability. Do not pretend current generic completed-research count is a specific research gate.
- Business tiers must represent capability graduation and should not force meaningless repeated purchases.
- Existing `corp_health_genomics` and Healthcare synergies must be applied once across combined legacy Life Sciences levels after the split.
- UI sector order: Food, Retail, Services, Advisory, Industry, Edu & Media, Real Estate, Logistics, Finance, Energy, Water & Waste, Tech & AI, Healthcare, Aerospace, Frontier Biotech.

## 10. Non-negotiable compatibility invariants

- All 92 IDs remain valid; old player save references resolve.
- EssentialServiceId `healthcare` and public healthcare facilities remain unchanged.
- No internal sales double-counted in consolidated results.
- No legacy inventory apportionment by guessed proportions.
- Old paid/unpaid quantities, paid and unpaid cost basis, inventory, cumulative production/sales and storage tier stay unchanged.
- Legacy unlock access, merger benefits, `corp_health_genomics`, sector bonuses, workforce assignments and capital-market data remain valid.
- New product stages and new Frontier product chain start at zero.
- No source code implementation is authorized by this document alone.
