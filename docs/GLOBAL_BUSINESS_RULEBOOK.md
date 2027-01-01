# Global Business Rulebook — Implementation Baseline

Last researched: 2026-12-25. This is a simulation reference, not legal or tax advice.

## Architecture

The regulatory layer is separated into a corporate registry, a versioned jurisdiction rulebook, deterministic evaluators and a concise player-facing standing summary. Rule tables, formulas and engine names are not exposed as navigation.

## Jurisdiction baselines

The current rulebook contains initial reference profiles for Indonesia, Singapore, United States, Ireland, United Arab Emirates and China. Only specifically sourced headline values are populated. The United States has no federal VAT; sales/use tax requires state/local nexus. China uses multiple VAT categories. UAE corporate tax uses an AED threshold and separate qualifying-free-zone income treatment. Ireland has separate trading and non-trading corporate tax categories.

Rates are not universally applied to all business activity. Deductions, incentives, exemptions, registration thresholds, activity classifications, state/province variation, tax treaties and transaction characteristics require additional rules.

## Deliberate missing-rule behavior

The implementation never maps missing customs rates, local payroll burdens, sanctions screening, export-control classification, foreign-investment caps, tax treaties or permanent-establishment rules to zero. Affected evaluations return REVIEW. A REVIEW result is not a determination of breach or non-compliance.

Sanctions lists are not live-synchronised. The OFAC 50 Percent Rule ownership check aggregates indirect beneficial ownership. Voting control below the ownership threshold creates a review signal, not an automatic 50% ownership block.

## Transaction pipeline

1. Resolve parties, transaction date and effective jurisdiction rule versions.
2. Evaluate sanctions and ownership graph.
3. Evaluate foreign investment and local licensing.
4. Evaluate customs requirements for cross-border goods.
5. Evaluate transfer-pricing documentation for related-party flows.
6. Calculate indirect tax only where supply category and rate are available.
7. Evaluate treaty withholding obligations.
8. Flag export-control or dual-use classifications for review.
9. Produce a decision and explicit warnings. Posting is separate and must be idempotent.

## Accounting

The balanced journal accepts only balanced single-functional-currency entries, rejects duplicate transaction IDs, and records business acquisitions as a debit to business asset cost and a credit to cash. This audit journal is not yet the source of truth for all operating balances; those remain in the existing deterministic simulation engine.

## Limitations intentionally retained

- Payroll loaded-cost schedules are not populated for the six jurisdictions until current primary-source contribution rules, wage levels, ceilings and local variation are modelled.
- Customs tariff and rules-of-origin schedules are not loaded. HS 2022/2028 is version-sensitive; HS 2028 takes effect on 1 January 2028.
- Sanctions lists are not live-synchronised.
- Export-control lists, end-user controls and U.S. EAR extraterritorial rules require controlled-item and destination-specific evaluation.
- FDI ownership caps and statutory capital floors require activity-code (ISIC Rev. 5 / KBLI 2025) mapping and local legal schedules.
- Transfer-pricing ranges require comparable data; out-of-range results trigger review, not automatic median adjustments.
- Pillar Two scope can be screened from four-year revenue history, but a full GloBE ETR, SBIE, QDMTT/IIR/UTPR and 2026 safe-harbour computation is not implemented.
- The generic infrastructure tax remains separate from corporate income tax and VAT.

## Primary source references

- Indonesia corporate tax: https://pajak.go.id/id/peraturan/MdMzuqBYlx
- Indonesia VAT: https://pajak.go.id/id/siaran-pers/ppn-2025-kebijakan-baru-beban-pajak-tetap-ringan-untuk-masyarakat
- Indonesia KBLI 2025: https://jdih.bps.go.id/
- Singapore CIT and YA 2026 rebate: https://www.iras.gov.sg/taxes/corporate-income-tax/basics-of-corporate-income-tax/corporate-income-tax-rate-rebates-and-tax-exemption-schemes
- U.S. federal corporate tax: https://www.irs.gov/irm/part21/irm_21-007-004r
- Ireland corporate tax: https://www.revenue.ie/en/companies-and-charities/corporation-tax-for-companies/corporation-tax/basis-of-charge.aspx
- Ireland 2026 VAT: https://www.revenue.ie/en/vat/vat-rates/search-vat-rates/current-VAT-rates.aspx
- UAE corporate tax: https://tax.gov.ae/en/faq.aspx?keyword=What+are+the+UAE+CT+rates
- China enterprise income tax: https://www.chinatax.gov.cn/eng/c102962/c102967/c102997/c103003/c5245840/content.html
- China VAT statutory rate categories: https://nmg.mof.gov.cn/xxgk/tongzhitonggao/202412/t20241226_3950562.htm
- OFAC 50 Percent Rule: https://ofac.treasury.gov/faqs/399
- BIS EAR 15 CFR 734.4: https://media.bis.gov/regulations/ear/734
- OECD Pillar Two: https://www.oecd.org/en/topics/sub-issues/global-minimum-tax/global-anti-base-erosion-model-rules-pillar-two.html
- WCO HS 2028: https://www.wcoomd.org/en/topics/nomenclature/instrument-and-tools/hs-nomenclature-2028-edition/amendments-effective-from-1-january-2028.aspx
- EU CBAM definitive regime: https://taxation-customs.ec.europa.eu/carbon-border-adjustment-mechanism/cbam-definitive-regime_en
- ICC Incoterms: https://iccwbo.org/business-solutions/incoterms-rules/

 
## Player workflow

Corporate Finance can create an international subsidiary record in a selected supported jurisdiction. It is created as pending and inactive. This action does not imply incorporation approval, tax registration, investment approval or permission to trade. Activation remains blocked until the required local rule schedules and approval evidence exist.

## Rulebook expansion — withholding, small-business regimes and transaction evidence

Rule versions include a 22 April 2026 Indonesia update for PP No. 20 Tahun 2026. The Indonesian 0.5% final-turnover regime is not treated as available to every company: eligible taxpayer kinds are modelled explicitly, the IDR 4.8 billion annual turnover ceiling is checked, and the first IDR 500 million allowance is applied only to the individual taxpayer category. Eligibility evidence, excluded-income checks and the legacy transition position must still be confirmed. Bribes, gratification and specified corrupt payments are listed as non-deductible add-backs. The engine does not infer an entity’s historical registration date or remaining transitional eligibility.

Withholding baselines are payment-type and payer-jurisdiction specific. They are not treaty rates:

- Indonesia: 20% domestic-law baseline for specified PPh 26 non-resident payments; treaty relief is not applied automatically.
- Singapore: 15% interest/loan payments, 10% most royalties, 15% movable-property rent and 17% for the relevant service fees only when the services are performed in Singapore. Dividend distributions use a 0% baseline.
- United States: 30% baseline for U.S.-source FDAP dividends, interest and royalties, subject to exemptions and treaties. Service fees do not receive a blanket 30% withholding rate.
- Ireland: 25% DWT headline rate on distributions. Non-resident exemptions require the prescribed declaration/evidence and are not automatic.
- United Arab Emirates: 0% may apply to certain UAE-source income paid to non-residents; this is not a universal conclusion for every payment type.
- China: a 10% domestic-law implementation baseline is used for specified passive income of non-resident enterprises. Services require source, establishment and place-of-performance analysis; no generic service rate is assumed.

A treaty rate can be supplied only with an explicit rate, residence evidence and beneficial-owner evidence. The supplied treaty rate remains a documented input and is flagged for review; the engine does not calculate limitation-on-benefits, PPT or every treaty article.

## Accounting and international trade subledger

The corporate registry now stores entity-scoped, single-functional-currency journal entries, trade invoices, settlement history and accounting-baseline metadata. Journal posting rejects duplicate transaction IDs, invalid one-sided lines and unbalanced entries. Recurring operating results are aggregated into one journal per entity and period rather than writing one entry per simulation tick. The same close data is posted after offline progression is claimed.

Integrated postings cover business acquisitions and upgrades, expansion, procurement/inventory, treasury investments, debt draws and principal repayment, holding mergers, international invoice issuance and invoice settlement. Invoice issuance records receivables or payables, revenue/purchase, output VAT/GST and the appropriate input-tax account: recoverable, non-recoverable or pending eligibility. Settlement supports partial or full foreign-currency balances, withholding, separate functional-currency and USD conversion rates, and realised FX gain/loss.

The ledger provides trial balance, income statement, balance sheet and journal-integrity views through the engine API. A migration marker distinguishes new ledgers from migrated saves. For saves predating the registry, the opening journal records legacy cash and opening equity only; it intentionally does not reconstruct historic property, inventory, debt, revenue, tax or retained earnings that were never stored by the prior game model.

## Accounting and compliance boundaries

This is an in-game accounting subledger, not a complete IFRS/US GAAP implementation or statutory accounting package. It does not yet provide depreciation schedules by asset class, deferred tax, full cash-flow statements, consolidation/eliminations, intercompany reconciliation, statutory tax returns, payment of tax liabilities, live foreign-exchange feeds or external ERP/bank connectivity. Existing business simulation cash and legacy management totals remain the operational source of truth; journal posting is atomic with the relevant player action where integrated. Legacy saves have a clearly marked migration baseline.

A REVIEW result is not a finding of breach. It means a rule schedule, classification, evidence item or external verification is missing. Acknowledging review allows the player to create a traceable invoice for simulation purposes, but does not convert the open item into a legal clearance. BLOCK and FREEZE_FUNDS remain hard stops.

## Additional primary sources added

- Indonesia PP 20/2026 and final-turnover regime: https://www.pajak.go.id/id/edukasi-pajak/sumber-belajar-pajak/682-materi-edukasi
- Indonesia DJP FAQ for PP 20/2026: https://www.pajak.go.id/sites/default/files/2026-10/FAQ%20PP%20NOMOR%2020%20TAHUN%202026%20Penyesuaian%20Pengaturan%20di%20Bidang%20Pajak%20Penghasilan.pdf
- Singapore withholding tax types and rates: https://www.iras.gov.sg/taxes/withholding-tax/basics-of-withholding-tax/types-of-payment-and-withholding-tax-rates
- U.S. FDAP tax: https://www.irs.gov/individuals/international-taxpayers/fixed-determinable-annual-or-periodical-fdap-income
- Ireland Dividend Withholding Tax: https://www.revenue.ie/en/companies-and-charities/dividend-withholding-tax/index.aspx
- Ireland non-resident DWT exemptions: https://www.revenue.ie/en/companies-and-charities/dividend-withholding-tax/exemptions-for-non-residents.aspx
- UAE withholding-tax FAQ: https://tax.gov.ae/en/faq.aspx?keyword=Does+the+UAE+CT+regime+have+withholding+tax
- China non-resident enterprise source and rates: https://www.chinatax.gov.cn/chinatax/c102449/c5237520/content.html
