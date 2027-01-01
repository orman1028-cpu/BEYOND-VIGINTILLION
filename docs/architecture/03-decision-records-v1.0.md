# Architecture Decision Records — Logistics, Finance and Food

**Record status:** ACCEPTED design decisions for v1.1.  
**Implementation status:** NOT IMPLEMENTED.

## ADR-001 — Define `freight_forwarder` as Freight Forwarding & Multimodal Logistics

**Decision**
- Preserve Business ID `freight_forwarder`.
- Display name: **Freight Forwarding & Multimodal Logistics**.
- Sector: Logistics.
- Archetype: `freight_forwarding`.
- Primary Indonesian activity mapping: KBLI 2025 52311 — Jasa Pengurusan Transportasi (JPT).

**Context**
Repository source currently labels the business “Port & Freight Terminal”, describes port/rail terminal tolls, and its metadata describes a terminal. The stable ID is freight_forwarder and it is included in logistics roles. These currently represent two different economic activities under one ID.

**Rationale**
A freight forwarder arranges and coordinates the shipment, documents, consolidation and multimodal transport. It does not automatically own the truck, vessel, aircraft or terminal. The OSS KBLI entry for JPT identifies freight-forwarding/logistics arrangement as a dedicated activity. Port terminal operation and cargo handling are separate activities and need distinct Business IDs if added later.

**Operating contract**
- Revenue: forwarding / arrangement fee, documentation fee, consolidation fee, multimodal coordination fee, and contract service fee.
- Expenses: purchased carrier capacity, agency fee, documentation, compliance, claims, insurance and working capital.
- Workforce: forwarding manager, multimodal planner, freight documentation specialist, customs compliance officer, account manager, claims officer and logistics data specialist.
- Supply-flow role: FORWARDER / COORDINATOR.
- Capacity: coordination throughput plus explicitly contracted carrier capacity.
- It must not add owned physical carrier capacity simply because units are owned.
- Do not represent a port terminal as a synonym or hidden feature of this business.

**Consequences**
Metadata must be updated to KBLI 52311. Existing `H-522` / Port Terminal identity is historical incorrect metadata. If a terminal business is introduced, it requires its own stable ID, concession/asset model and capacity throughput.

**Sources**
- [OSS — KBLI 52311 Jasa Pengurusan Transportasi](https://oss.go.id/id/kbli/detail/652bc6f2-ee52-5ce5-87b6-a712dbb3608b)
- [UN Statistics Division — ISIC Rev. 5, Division 52 support activities for transportation](https://unstats.un.org/unsd/classifications/Econ/Structure/Detail/en/2095/52)

---

## ADR-002 — Define `global_financial_corp` as Global Investment Bank & Capital Advisory

**Decision**
- Preserve Business ID `global_financial_corp`.
- Display name: **Global Investment Bank & Capital Advisory**.
- Sector: Finance.
- Archetype: `investment_bank`.
- Primary Indonesia activity reference: KBLI 2025 66196 — Penjaminan Emisi Efek.

**Rejected alternatives**
1. **Financial Holding Company:** rejected because corporate parent, subsidiary ownership, holding merger and acquisition functions already exist in the game's corporate layer. A financial holding requires ownership/control and consolidated regulation, not simply fee income.
2. **CCP / Clearing Institution:** rejected for current v1.1 because the central Capital Markets Engine already owns market listing, trading and IPO mechanics, while a full CCP requires a distinct risk stack: novation, margin, collateral, default fund, liquidity and default waterfall. These are not evidenced as complete in current source.

**Operating contract**
- Services: equity/debt underwriting, issuance arrangement, M&A advice, debt syndication, private placement and restructuring mandates.
- Revenue: mandate fee, underwriting fee, arrangement fee, retainer and success fee.
- Costs: investment banking specialists, legal and due diligence, compliance, distribution and explicit underwriting exposure.
- Workforce: investment banking director, corporate finance advisor, underwriting specialist, debt capital markets specialist, equity capital markets specialist, M&A analyst, legal/compliance officer and risk manager.
- Valuation: fee income / normalized EBITDA / mandates pipeline with explicit risk adjustments; not generic clearing volume.

**Capital Markets integration**
- Capital Markets remains the canonical owner of listings, IPO state, exchange fees and trade settlement.
- Investment Bank may receive a distinct fee only when an underwriting/advisory mandate exists and its contract is recorded.
- It must not independently issue a second IPO, duplicate market fee, or record securities principal as fee revenue.
- If a player IPO uses the Investment Bank, it is an explicit advisory/underwriting transaction attached to the same IPO reference and canonical ledger. Otherwise no fee is inferred.

**Consequences**
The current description “Apex clearinghouse” and metadata `Global Clearing` are obsolete and must be replaced by investment banking terminology. A CCP may be a future infrastructure feature, not this business identity.

**Sources**
- [OSS — KBLI 66196 Penjaminan Emisi Efek](https://oss.go.id/id/kbli/detail/71b51cb6-f54a-586c-a0ee-d7270a6b81d4)
- [BIS / CPMI-IOSCO — Principles for Financial Market Infrastructures](https://www.bis.org/cpmi/publ/d101a.htm)

---

## ADR-003 — Separate Food Factory from Packaged Food Manufacturing

**Decision**
Both Business IDs belong to Manufacturing but represent consecutive product stages:
- `food_factory`: **Bulk Food Processing & Ingredients**, archetype `bulk_food_processing`, output `food_ingredients`.
- `food_manufacturing`: **Packaged & Value-Added Food Manufacturing**, archetype `packaged_food_manufacturing`, output `packaged_food`.

**Context**
Both are currently assigned activity metadata C-10. `food_factory` is already in Manufacturing. `food_manufacturing` is in Food despite its metadata C-10. Both are listed as producers of the same `packaged_food` output in `food_staples`; the latter has a cold-chain processing description and the former is a high-throughput factory.

**Rationale**
The economic stages are distinct:
- Bulk processing converts agricultural commodities into intermediate ingredients for B2B customers.
- Packaged/value-added manufacturing converts ingredients into finished consumer goods with packaging, brand/product mix, shelf-life, and distribution requirements.
- A single product ID and producer list currently permits upstream and downstream facilities to count simultaneously as producers of one identical finished product.

**Canonical food stages**
`agri_plantation` → `raw_agri_commodities` → `food_factory` → `food_ingredients` → `food_manufacturing` → `packaged_food` → external retail / food-service sale.

`bakery` has its own bakery/commissary product output. It must not default to a bulk ingredient output or be counted again as the same packaged-goods batch without a defined recipe.

**Accounting contract**
Internal purchase/sale between group-owned food businesses can exist for operational inventory/cost allocation, but consolidated reporting eliminates intercompany revenue/expense and unrealized profit until sale to an external customer. Physical production is still counted once per stage.

**Consequences**
- Move `food_manufacturing` from Food to Manufacturing without changing its Business ID.
- Replace the single mixed `food_staples` producer membership with product-stage recipes and flows.
- Existing v29 Food Staples stock remains a legacy final-food bucket; do not split historical stock by guessed source.
- New raw/intermediate/finished product buckets start at zero after migration.

**Sources**
- [UN Statistics Division — ISIC Rev. 5, Division 10 Manufacture of food products](https://unstats.un.org/unsd/classifications/Econ/Structure/Detail/en/2095/10)
- [IFRS — IFRS 10 Consolidated Financial Statements](https://www.ifrs.org/issued-standards/list-of-standards/ifrs-10-consolidated-financial-statements/)

---

## ADR-004 — Preserve internal transfers without inflating consolidated revenue

**Decision**
Every intercompany movement may be represented in subsidiary operational ledgers and inventory costing, but group-consolidated revenue/expenses, receivables/payables and unrealized internal inventory profit must be eliminated.

**Rationale**
The staged food chain introduces internal B2B sales. Without consolidation eliminations, adding a processing stage can increase reported revenue without increasing external customer demand. The group is a single economic entity for consolidated reporting.

**Source**
- [IFRS — IFRS 10 Consolidated Financial Statements](https://www.ifrs.org/issued-standards/list-of-standards/ifrs-10-consolidated-financial-statements/)

## Implementation boundary

These records define target semantics only. No source code, save migration or production data was changed when these decisions were accepted.
