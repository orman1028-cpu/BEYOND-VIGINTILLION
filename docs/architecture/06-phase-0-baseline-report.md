# Phase 0 Baseline Report — Beyond Vigintillion (v29)

**Status:** Phase 0 baseline frozen (read-only audit; zero engine formulas or player saves modified).  
**Date:** 2026-12-29  
**Save Schema Version:** `v29`  
**Pinned Fixture Timestamp:** `1735430400000` (`2024-12-29T00:00:00.000Z`)  
**Source Snapshot:** No `.git` metadata present in this container; pinned via SHA-256 checksums below.

---

## 1. Reconciliation vs Implementation Roadmap v1.0

| Dimension | Roadmap v1.0 text assumption | Observed local workspace state |
|---|---|---|
| Save schema | `v29` | `v29` (match) |
| Sectors | 14 sectors (target 15) | **Already 15 sectors** (`frontier_biotech` included, display order matches v1.1) |
| Business IDs | 92 unique IDs | **92 unique IDs** (match) |
| 5 sector movements | Pending Phase 1 | **Already applied** (`food_manufacturing` -> `manufacturing`, `global_marketplace` -> `tech`, `subscription_media` -> `education_media`, `biotechnology` & `advanced_research_center` -> `frontier_biotech`) |
| 3 ADR identity corrections | Pending Phase 1 | **Already applied** (`freight_forwarder`, `global_financial_corp`, `food_factory`) |
| Typed business archetype registry | Pending Phase 2 | Not yet implemented (valuation profiles cover 92/92; workforce overrides cover only 9/92) |
| Save migration `v29 -> v30` | Pending Phase 3 | Not yet implemented |
| Multi-stage supply chain | Pending Phase 4 | Not yet implemented (still 8 legacy chains: `food_staples`, `healthcare_pharma`, etc.) |
| Legacy Healthcare synergy (`lifeSciencesCombinedLevel`) | Pending Phase 8 | Not yet implemented |

---

## 2. Pinned Engine File Checksums (SHA-256 prefix)

| File | SHA-256 (16 hex) |
|---|---|
| `src/engine/data/industries.ts` | `e185ac43192b5acf` |
| `src/engine/data/supplyChain.ts` | `978dc7d6dbf96587` |
| `src/engine/economy.ts` | `f695c37c8f60dedf` |
| `src/engine/workforce.ts` | `4fcfa46fdf41e921` |
| `src/engine/businessReality.ts` | `929d110c585f5343` |
| `src/engine/globalBusinessValuation.ts` | `81c5287324b23d50` |
| `src/engine/saveManager.ts` | `fb8781db42b6fbea` |
| `src/engine/supplyChain.ts` | `feeb7cd2b9016fc6` |
| `src/engine/globalCorporateUniverse.ts` | `f3e70fe544296fb7` |

---

## 3. Sector Taxonomy Inventory (15 Sectors)

| # | Sector ID | Name | Tier | Businesses | Dependencies | Unlock Requirements | Synergies |
|---|---|---|---|---:|---|---|---|
| 1 | `food` | Food & Beverage | terrestrial | 7 | — | unlocked | undefined (undefined) |
| 2 | `retail` | Retail & Commerce | terrestrial | 6 | food | sector_owned_count:food>=2, industry_level:food>=4, lifetime_earned>=[object Object] | undefined (undefined); undefined (undefined) |
| 3 | `services` | Admin, BPO & Services | terrestrial | 5 | food | sector_owned_count:food>=2, lifetime_earned>=[object Object] | undefined (undefined); undefined (undefined) |
| 4 | `professional` | Professional & Advisory | global | 5 | retail | sector_owned_count:retail>=1, lifetime_earned>=[object Object] | undefined (undefined); undefined (undefined) |
| 5 | `manufacturing` | Manufacturing & Industrial | terrestrial | 9 | retail | sector_owned_count:retail>=2, industry_level:retail>=4, total_assets>=[object Object] | undefined (undefined); undefined (undefined) |
| 6 | `education_media` | Education, Media & Culture | global | 5 | services, professional | sector_owned_count:services>=1, sector_owned_count:professional>=1, lifetime_earned>=[object Object] | undefined (undefined); undefined (undefined) |
| 7 | `realestate` | Real Estate & Construction | global | 8 | retail | sector_owned_count:retail>=2, total_assets>=[object Object] | undefined (undefined); undefined (undefined) |
| 8 | `logistics` | Logistics & Transportation | global | 8 | manufacturing | sector_owned_count:manufacturing>=2, net_income>=[object Object] | undefined (undefined); undefined (undefined); undefined (undefined) |
| 9 | `finance` | Finance & Investment | global | 8 | realestate, logistics | sector_owned_count:realestate>=1, sector_owned_count:logistics>=1, total_assets>=[object Object] | undefined (undefined); undefined (undefined) |
| 10 | `energy` | Energy & Resources | global | 6 | manufacturing | sector_owned_count:manufacturing>=2, net_income>=[object Object] | undefined (undefined); undefined (undefined) |
| 11 | `utilities` | Water, Waste & Circularity | global | 4 | energy, manufacturing | sector_owned_count:energy>=1, sector_owned_count:manufacturing>=2, total_assets>=[object Object] | undefined (undefined); undefined (undefined); undefined (undefined) |
| 12 | `tech` | Technology & AI | global | 9 | finance, energy | sector_owned_count:finance>=2, sector_owned_count:energy>=2, net_income>=[object Object] | undefined (undefined) |
| 13 | `healthcare` | Healthcare & Medical Services | global | 4 | tech, energy | sector_owned_count:tech>=2, sector_owned_count:energy>=2, total_assets>=[object Object] | undefined (undefined); undefined (undefined) |
| 14 | `aerospace` | Aerospace & Space | orbital | 6 | tech, logistics, finance | sector_owned_count:tech>=2, sector_owned_count:logistics>=2, sector_owned_count:finance>=2, total_assets>=[object Object] | undefined (undefined); undefined (undefined) |
| 15 | `frontier_biotech` | Frontier Biotechnology & Space Medicine | orbital | 2 | healthcare, aerospace | sector_owned_count:healthcare>=1, sector_owned_count:aerospace>=1, sector_owned_count:tech>=2, sector_owned_count:energy>=2, total_assets>=[object Object] | — |

---

## 4. Complete Business Registry Inventory (92 Unique IDs)

Note: Only **9 / 92** businesses currently define `BUSINESS_WORKFORCE_OVERRIDES` in `src/engine/workforce.ts`; the remaining 83 fall back to `SECTOR_WORKFORCE_PROFILES[sectorId]`. All **92 / 92** businesses have entries in `GLOBAL_BUSINESS_VALUATION_REGISTRY.profiles`.

| Business ID | Sector ID | Name | Base Cost | Base Rev/s | Base Exp/s | Base Cap | Valuation Archetype | Method | Confidence | Workforce Source | Supply Chain Roles |
|---|---|---|---:|---:|---:|---:|---|---|---|---|---|
| `restaurant` | `food` | Restaurant | 1.50e+1 | 3.00e+0 | 9.00e-1 | 15 | `HOSPITALITY` | `SDE_MULTIPLE` | `USER_PROVIDED_UNVERIFIED` | override | food_staples:retail |
| `coffee_shop` | `food` | Coffee Shop | 1.20e+2 | 1.80e+1 | 5.04e+0 | 15 | `HOSPITALITY` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | override | — |
| `fast_food_chain` | `food` | Fast Food Chain | 9.00e+2 | 1.20e+2 | 3.60e+1 | 20 | `HOSPITALITY` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | override | food_staples:retail |
| `bakery` | `food` | Bakery | 6.00e+3 | 7.50e+2 | 2.03e+2 | 20 | `HOSPITALITY` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | override | food_staples:producer |
| `food_manufacturing` | `manufacturing` | Packaged & Value-Added Food Manufacturing | 4.50e+4 | 4.80e+3 | 1.25e+3 | 25 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | override | food_staples:producer, circular_water_waste:retail |
| `hotel_restaurant` | `food` | Hotel Restaurant | 3.50e+5 | 3.20e+4 | 7.68e+3 | 25 | `HOSPITALITY` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | override | food_staples:retail |
| `convenience_store` | `retail` | Convenience Store | 2.50e+3 | 3.50e+2 | 1.05e+2 | 20 | `RETAIL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | override | food_staples:retail |
| `supermarket` | `retail` | Supermarket | 3.00e+4 | 4.50e+3 | 1.35e+3 | 20 | `RETAIL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | override | food_staples:retail |
| `department_store` | `retail` | Department Store | 4.00e+5 | 5.50e+4 | 1.54e+4 | 20 | `RETAIL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:retail |
| `ecommerce` | `retail` | E-Commerce | 5.00e+6 | 6.80e+5 | 1.70e+5 | 25 | `RETAIL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | override | hardware_retail:retail |
| `global_marketplace` | `tech` | Global Marketplace | 7.50e+7 | 9.00e+6 | 1.98e+6 | 25 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:retail |
| `food_factory` | `manufacturing` | Bulk Food Processing & Ingredients | 3.20e+4 | 1.80e+3 | 4.50e+2 | 20 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:producer |
| `textile_factory` | `manufacturing` | Textile Factory | 4.50e+5 | 6.00e+4 | 1.62e+4 | 20 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:producer |
| `electronics_factory` | `manufacturing` | Electronics Factory | 7.00e+6 | 8.50e+5 | 2.21e+5 | 20 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:producer |
| `automotive_manufacturing` | `manufacturing` | Automotive Manufacturing | 1.10e+8 | 1.40e+7 | 3.64e+6 | 20 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:producer |
| `heavy_industry` | `manufacturing` | Heavy Industry | 2.20e+9 | 2.80e+8 | 7.00e+7 | 20 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:producer |
| `industrial_automation` | `manufacturing` | Industrial Automation | 5.00e+10 | 6.40e+9 | 1.34e+9 | 25 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:producer |
| `delivery_company` | `logistics` | Delivery Company | 6.00e+5 | 1.20e+5 | 3.36e+4 | 20 | `LOGISTICS` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:logistics |
| `warehouse` | `logistics` | Warehouse | 8.00e+6 | 1.30e+6 | 3.38e+5 | 20 | `LOGISTICS` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:storage, hardware_retail:storage, healthcare_pharma:storage |
| `trucking_company` | `logistics` | Trucking Company | 1.60e+8 | 2.40e+7 | 6.48e+6 | 20 | `LOGISTICS` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:logistics, hardware_retail:logistics, circular_water_waste:logistics |
| `shipping_company` | `logistics` | Shipping Company | 3.50e+9 | 5.20e+8 | 1.30e+8 | 20 | `LOGISTICS` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:logistics, hardware_retail:logistics |
| `airline` | `logistics` | Airline | 8.00e+10 | 1.20e+10 | 3.00e+9 | 20 | `LOGISTICS` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:logistics, healthcare_pharma:logistics |
| `global_logistics_network` | `logistics` | Global Logistics Network | 2.00e+12 | 3.00e+11 | 6.00e+10 | 25 | `LOGISTICS` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:logistics, hardware_retail:logistics, healthcare_pharma:logistics, orbital_aerospace:logistics |
| `residential_property` | `realestate` | Residential Property | 1.40e+5 | 2.60e+4 | 6.24e+3 | 20 | `REAL_ESTATE` | `NOI_CAP_RATE` | `SIMULATED_BASELINE` | sector_fallback | — |
| `apartment_complex` | `realestate` | Apartment Complex | 2.80e+6 | 4.80e+5 | 1.10e+5 | 20 | `REAL_ESTATE` | `NOI_CAP_RATE` | `SIMULATED_BASELINE` | sector_fallback | circular_water_waste:retail |
| `commercial_building` | `realestate` | Commercial Building | 6.00e+7 | 9.50e+6 | 2.09e+6 | 20 | `REAL_ESTATE` | `NOI_CAP_RATE` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:storage, advisory_talent:storage |
| `shopping_mall` | `realestate` | Shopping Mall | 1.50e+9 | 2.20e+8 | 4.84e+7 | 20 | `REAL_ESTATE` | `NOI_CAP_RATE` | `SIMULATED_BASELINE` | sector_fallback | circular_water_waste:retail |
| `industrial_estate` | `realestate` | Industrial Estate | 4.00e+10 | 5.80e+9 | 1.22e+9 | 20 | `REAL_ESTATE` | `NOI_CAP_RATE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:storage, hardware_retail:storage, circular_water_waste:storage |
| `mega_infrastructure` | `realestate` | Mega Infrastructure | 1.20e+12 | 1.80e+11 | 3.42e+10 | 25 | `REAL_ESTATE` | `NOI_CAP_RATE` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:logistics, orbital_aerospace:storage, circular_water_waste:storage |
| `power_plant` | `energy` | Power Plant | 4.00e+6 | 7.50e+5 | 1.95e+5 | 20 | `ENERGY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:producer |
| `solar_energy` | `energy` | Solar Energy | 9.00e+7 | 1.60e+7 | 3.20e+6 | 20 | `ENERGY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:producer |
| `wind_energy` | `energy` | Wind Energy | 2.50e+9 | 4.20e+8 | 7.98e+7 | 20 | `ENERGY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:producer |
| `energy_distribution` | `energy` | Energy Distribution | 7.50e+10 | 1.20e+10 | 2.52e+9 | 20 | `ENERGY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:storage, energy_compute:logistics, circular_water_waste:storage |
| `mining` | `energy` | Mining | 2.20e+12 | 3.60e+11 | 8.28e+10 | 20 | `ENERGY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:producer |
| `advanced_energy_infra` | `energy` | Advanced Energy Infrastructure | 8.00e+13 | 1.40e+13 | 2.10e+12 | 25 | `ENERGY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:producer |
| `banking` | `finance` | Banking | 5.00e+7 | 9.00e+6 | 1.80e+6 | 20 | `FINANCIAL` | `NET_ASSET_VALUE` | `SIMULATED_BASELINE` | sector_fallback | — |
| `insurance` | `finance` | Insurance | 2.00e+9 | 3.40e+8 | 6.46e+7 | 20 | `FINANCIAL` | `NET_ASSET_VALUE` | `SIMULATED_BASELINE` | sector_fallback | — |
| `investment_management` | `finance` | Investment Management | 8.00e+10 | 1.30e+10 | 2.34e+9 | 20 | `FINANCIAL` | `NET_ASSET_VALUE` | `SIMULATED_BASELINE` | sector_fallback | — |
| `asset_management` | `finance` | Asset Management | 3.20e+12 | 5.50e+11 | 9.35e+10 | 25 | `FINANCIAL` | `NET_ASSET_VALUE` | `SIMULATED_BASELINE` | sector_fallback | healthcare_pharma:storage |
| `global_financial_corp` | `finance` | Global Investment Bank & Capital Advisory | 1.40e+14 | 2.50e+13 | 3.75e+12 | 25 | `FINANCIAL` | `NET_ASSET_VALUE` | `SIMULATED_BASELINE` | sector_fallback | — |
| `software_company` | `tech` | Software Company | 2.50e+10 | 4.50e+9 | 8.10e+8 | 20 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:retail |
| `saas_platform` | `tech` | SaaS Platform | 1.10e+12 | 2.00e+11 | 3.20e+10 | 20 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:retail, knowledge_media:retail |
| `cloud_computing` | `tech` | Cloud Computing | 4.80e+13 | 8.80e+12 | 1.41e+12 | 20 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:retail, knowledge_media:storage |
| `data_center` | `tech` | Data Center | 2.20e+15 | 4.00e+14 | 6.80e+13 | 25 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:retail, knowledge_media:storage |
| `artificial_intelligence` | `tech` | Artificial Intelligence | 1.00e+17 | 2.00e+16 | 2.80e+15 | 25 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:retail |
| `quantum_computing` | `tech` | Quantum Computing | 5.00e+18 | 1.10e+18 | 1.32e+17 | 25 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | energy_compute:retail |
| `clinic` | `healthcare` | Clinic | 1.20e+13 | 2.40e+12 | 5.28e+11 | 20 | `HEALTHCARE` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | healthcare_pharma:retail |
| `hospital` | `healthcare` | Hospital | 6.00e+14 | 1.20e+14 | 2.52e+13 | 20 | `HEALTHCARE` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | healthcare_pharma:retail, circular_water_waste:retail |
| `pharmaceutical_company` | `healthcare` | Pharmaceutical Company | 3.20e+16 | 6.40e+15 | 1.15e+15 | 20 | `HEALTHCARE` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | healthcare_pharma:producer |
| `medical_laboratory` | `healthcare` | Medical Laboratory | 1.80e+18 | 3.60e+17 | 6.12e+16 | 25 | `HEALTHCARE` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | healthcare_pharma:producer |
| `biotechnology` | `frontier_biotech` | Biotechnology | 9.00e+19 | 1.90e+19 | 2.85e+18 | 25 | `HEALTHCARE` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | healthcare_pharma:producer |
| `advanced_research_center` | `frontier_biotech` | Advanced Research Center | 5.00e+21 | 1.20e+21 | 1.56e+20 | 25 | `HEALTHCARE` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | healthcare_pharma:producer |
| `aerospace_manufacturing` | `aerospace` | Aerospace Manufacturing | 2.50e+16 | 6.00e+15 | 1.14e+15 | 20 | `AEROSPACE` | `REPLACEMENT_COST` | `SIMULATED_BASELINE` | sector_fallback | orbital_aerospace:producer |
| `satellite_company` | `aerospace` | Satellite Company | 1.50e+18 | 3.80e+17 | 6.08e+16 | 20 | `AEROSPACE` | `REPLACEMENT_COST` | `SIMULATED_BASELINE` | sector_fallback | orbital_aerospace:retail |
| `space_launch_company` | `aerospace` | Space Launch Company | 9.00e+19 | 2.50e+19 | 4.00e+18 | 20 | `AEROSPACE` | `REPLACEMENT_COST` | `SIMULATED_BASELINE` | sector_fallback | orbital_aerospace:producer |
| `orbital_infrastructure` | `aerospace` | Orbital Infrastructure | 6.00e+21 | 1.80e+21 | 2.52e+20 | 25 | `AEROSPACE` | `REPLACEMENT_COST` | `SIMULATED_BASELINE` | sector_fallback | orbital_aerospace:storage, orbital_aerospace:retail |
| `space_logistics` | `aerospace` | Space Logistics | 4.50e+23 | 1.60e+23 | 1.92e+22 | 25 | `AEROSPACE` | `REPLACEMENT_COST` | `SIMULATED_BASELINE` | sector_fallback | orbital_aerospace:logistics |
| `interplanetary_infrastructure` | `aerospace` | Interplanetary Infrastructure | 4.00e+25 | 2.00e+25 | 2.00e+24 | 30 | `AEROSPACE` | `REPLACEMENT_COST` | `SIMULATED_BASELINE` | sector_fallback | orbital_aerospace:retail |
| `agri_plantation` | `food` | Agri-Food Plantation (A-01) | 2.20e+3 | 3.10e+2 | 1.61e+2 | 25 | `HOSPITALITY` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:producer, circular_water_waste:retail |
| `cloud_kitchen` | `food` | Cloud Kitchen Network (I-56) | 5.50e+3 | 6.80e+2 | 2.18e+2 | 25 | `HOSPITALITY` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:retail |
| `auto_dealership` | `retail` | Automotive Dealership (G-45) | 3.50e+5 | 4.90e+4 | 2.16e+4 | 20 | `RETAIL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:retail |
| `franchise_network` | `retail` | Franchise System (USD 3.39T) | 4.20e+6 | 6.20e+5 | 1.74e+5 | 25 | `RETAIL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:retail |
| `pharma_plant` | `manufacturing` | Pharmaceutical Plant (C-21) | 3.80e+7 | 5.40e+6 | 1.73e+6 | 20 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | healthcare_pharma:producer, circular_water_waste:retail |
| `shipyard_maritime` | `manufacturing` | Shipyard & Marine Mfg (C-301) | 4.00e+9 | 5.60e+8 | 1.62e+8 | 20 | `INDUSTRIAL` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:producer |
| `freight_forwarder` | `logistics` | Freight Forwarding & Multimodal Logistics | 2.80e+8 | 4.40e+7 | 1.14e+7 | 25 | `LOGISTICS` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | food_staples:logistics, hardware_retail:logistics, healthcare_pharma:logistics, circular_water_waste:logistics |
| `cruise_line` | `logistics` | Cruise Line Fleet (H-5011) | 5.40e+9 | 7.20e+8 | 2.16e+8 | 20 | `LOGISTICS` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | knowledge_media:retail |
| `construction_contractor` | `realestate` | Civil Construction (F-41–43) | 2.00e+5 | 3.10e+4 | 1.30e+4 | 25 | `REAL_ESTATE` | `NOI_CAP_RATE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:storage, circular_water_waste:logistics |
| `property_brokerage` | `realestate` | Property Mgmt SPV (L-68) | 3.40e+7 | 6.20e+6 | 1.30e+6 | 25 | `REAL_ESTATE` | `NOI_CAP_RATE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:storage |
| `insurance_agent` | `finance` | Insurance Agent (K-66221) | 1.80e+6 | 3.00e+5 | 7.20e+4 | 25 | `FINANCIAL` | `NET_ASSET_VALUE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:retail |
| `insurance_broker` | `finance` | Insurance Broker / PAJK (K-66222) | 3.60e+8 | 6.50e+7 | 1.30e+7 | 25 | `FINANCIAL` | `NET_ASSET_VALUE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:retail |
| `pension_fund` | `finance` | Pension Fund Trust (K-65) | 4.50e+11 | 8.60e+10 | 1.38e+10 | 25 | `FINANCIAL` | `NET_ASSET_VALUE` | `SIMULATED_BASELINE` | sector_fallback | — |
| `custom_dev_studio` | `tech` | Custom Dev Studio (K-62019) | 1.80e+9 | 2.80e+8 | 1.06e+8 | 25 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:logistics |
| `vertical_marketplace` | `tech` | Vertical Marketplace (K-63122) | 3.20e+12 | 6.80e+11 | 1.09e+11 | 25 | `DIGITAL` | `REVENUE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | hardware_retail:retail, knowledge_media:logistics |
| `subscription_media` | `education_media` | Digital Streaming & IP (J-59) | 4.20e+14 | 8.10e+13 | 1.54e+13 | 25 | `EDUCATION_MEDIA` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | knowledge_media:logistics |
| `management_consulting` | `professional` | Boutique Consulting (M-70209) | 2.40e+3 | 4.20e+2 | 1.43e+2 | 25 | `PROFESSIONAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:retail |
| `accounting_cas` | `professional` | Accounting & CAS (M-69201) | 4.80e+3 | 8.40e+2 | 2.35e+2 | 25 | `PROFESSIONAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:retail |
| `digital_agency` | `professional` | Digital Retainer Agency (M-73100) | 1.60e+4 | 2.90e+3 | 1.04e+3 | 25 | `PROFESSIONAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:logistics, knowledge_media:logistics |
| `engineering_services` | `professional` | Engineering & Arch (M-71) | 4.20e+5 | 7.40e+4 | 2.15e+4 | 25 | `PROFESSIONAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:retail |
| `scientific_rd_lab` | `professional` | Deep Science Advisory (M-72) | 8.50e+6 | 1.60e+6 | 3.52e+5 | 25 | `PROFESSIONAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:retail |
| `personal_care_services` | `services` | Wellness & Local Craft (S-96) | 1.20e+2 | 2.20e+1 | 9.24e+0 | 25 | `LOCAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:retail |
| `travel_agency_ota` | `services` | Travel Agency & OTA (N-79) | 3.50e+3 | 5.80e+2 | 2.20e+2 | 25 | `LOCAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:logistics, knowledge_media:retail |
| `staffing_outsourcing` | `services` | Staffing & Payroll (N-78200) | 8.00e+3 | 1.20e+3 | 6.24e+2 | 30 | `LOCAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:producer |
| `bpo_call_center` | `services` | BPO & Contact Center (N-82200) | 2.40e+4 | 3.80e+3 | 1.67e+3 | 25 | `LOCAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:producer |
| `executive_search` | `services` | Executive Search (N-78101) | 5.50e+5 | 9.80e+4 | 2.74e+4 | 25 | `LOCAL_SERVICE` | `SDE_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:producer |
| `clean_water_utility` | `utilities` | Clean Water Utility (E-36) | 3.60e+6 | 6.40e+5 | 1.79e+5 | 25 | `UTILITY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | circular_water_waste:producer |
| `wastewater_ipal` | `utilities` | Wastewater & IPAL (E-37) | 8.20e+7 | 1.50e+7 | 3.75e+6 | 25 | `UTILITY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | circular_water_waste:producer |
| `waste_recycling` | `utilities` | Circular Recycling Hub (E-38) | 2.60e+9 | 4.80e+8 | 1.01e+8 | 25 | `UTILITY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | circular_water_waste:producer |
| `land_remediation` | `utilities` | Land & Air Remediation (E-39) | 7.40e+10 | 1.40e+10 | 2.52e+9 | 25 | `UTILITY` | `DISCOUNTED_CASH_FLOW` | `SIMULATED_BASELINE` | sector_fallback | circular_water_waste:producer |
| `creator_studio` | `education_media` | Creator Media Studio (R/J) | 1.80e+3 | 3.10e+2 | 1.09e+2 | 25 | `EDUCATION_MEDIA` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | knowledge_media:producer |
| `live_events_mice` | `education_media` | Live Events & MICE (R-90/N-82) | 4.50e+4 | 7.60e+3 | 2.28e+3 | 25 | `EDUCATION_MEDIA` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | knowledge_media:retail |
| `vocational_academy` | `education_media` | Vocational Cohort Academy (P-85) | 2.20e+5 | 4.10e+4 | 1.15e+4 | 25 | `EDUCATION_MEDIA` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | advisory_talent:producer, knowledge_media:producer |
| `university_research` | `education_media` | Research University (P-854) | 6.00e+6 | 1.20e+6 | 2.76e+5 | 25 | `EDUCATION_MEDIA` | `EBITDA_MULTIPLE` | `SIMULATED_BASELINE` | sector_fallback | knowledge_media:producer |

---

## 5. Legacy Supply Chain Inventory (8 Chains)

| Chain ID | Product ID | Producers | Storage | Logistics | Retail | Unit Prod Cost | Unit Log Cost | Unit Price |
|---|---|---|---|---|---|---:|---:|---:|
| `food_staples` | `packaged_food` | agri_plantation, food_manufacturing, food_factory, bakery | warehouse, industrial_estate | delivery_company, trucking_company, shipping_company, freight_forwarder, global_logistics_network | convenience_store, supermarket, restaurant, cloud_kitchen, fast_food_chain, hotel_restaurant | [object Object] | [object Object] | [object Object] |
| `hardware_retail` | `consumer_electronics` | textile_factory, electronics_factory, automotive_manufacturing, heavy_industry, shipyard_maritime, industrial_automation | warehouse, industrial_estate, construction_contractor | trucking_company, shipping_company, freight_forwarder, airline, global_logistics_network | department_store, auto_dealership, franchise_network, ecommerce, global_marketplace, vertical_marketplace | [object Object] | [object Object] | [object Object] |
| `energy_compute` | `grid_power_mwh` | power_plant, solar_energy, wind_energy, mining, advanced_energy_infra | energy_distribution, commercial_building | energy_distribution, mega_infrastructure | software_company, saas_platform, cloud_computing, data_center, artificial_intelligence, quantum_computing | [object Object] | [object Object] | [object Object] |
| `healthcare_pharma` | `medical_supplies` | pharma_plant, pharmaceutical_company, medical_laboratory, biotechnology, advanced_research_center | warehouse, asset_management | airline, freight_forwarder, global_logistics_network | clinic, hospital | [object Object] | [object Object] | [object Object] |
| `orbital_aerospace` | `orbital_modules` | aerospace_manufacturing, space_launch_company | orbital_infrastructure, mega_infrastructure | space_logistics, global_logistics_network | satellite_company, orbital_infrastructure, interplanetary_infrastructure | [object Object] | [object Object] | [object Object] |
| `advisory_talent` | `advisory_retainers` | staffing_outsourcing, executive_search, bpo_call_center, vocational_academy | property_brokerage, commercial_building | travel_agency_ota, digital_agency, custom_dev_studio | management_consulting, accounting_cas, engineering_services, scientific_rd_lab, insurance_agent, insurance_broker, personal_care_services | [object Object] | [object Object] | [object Object] |
| `circular_water_waste` | `reclaimed_water_tons` | clean_water_utility, wastewater_ipal, waste_recycling, land_remediation | industrial_estate, energy_distribution, mega_infrastructure | trucking_company, freight_forwarder, construction_contractor | agri_plantation, food_manufacturing, pharma_plant, hospital, apartment_complex, shopping_mall | [object Object] | [object Object] | [object Object] |
| `knowledge_media` | `media_licenses` | creator_studio, vocational_academy, university_research | data_center, cloud_computing | digital_agency, subscription_media, vertical_marketplace | live_events_mice, cruise_line, travel_agency_ota, saas_platform | [object Object] | [object Object] | [object Object] |

**Phase 4 Risk Findings (documented without modification):**
- `freight_forwarder` currently sits inside `logisticsBusinessIds` for 4 physical chains (`food_staples`, `hardware_retail`, `healthcare_pharma`, `circular_water_waste`).
- `food_staples` groups `agri_plantation`, `food_factory`, `food_manufacturing`, and `bakery` together under one `producerBusinessIds` array.
- `healthcare_pharma` currently mixes `healthcare` and `frontier_biotech` producers (`biotechnology`, `advanced_research_center`).
- `orbital_infrastructure` appears in both `storageBusinessIds` and `retailBusinessIds` of `orbital_aerospace`.
- `energy_distribution` appears in both `storageBusinessIds` and `logisticsBusinessIds` of `energy_compute`.

---

## 6. Hard-Coded Legacy Sector-Count References Audit

- `src/engine/globalCorporateUniverse.ts:211` — comment mentions retaining old 14-sector deterministic seed cycle.
- `src/engine/AchievementIntelligence.test.ts:72` — test passes `{ sectors: 14, researchCompleted: 99, prestigeCount: 20 }`.
- Pre-existing `npm test` failures from `SAVE_SCHEMA_VERSION = 29` (asserting `27`): `digitalBanking.test.ts:96,471`, `walletPayments.test.ts:409`, `freelanceMarketplace.test.ts:155`, `research.test.ts:114`, `workforceLegal.test.ts:374`.

---

## 7. Golden Economic Snapshots (8 Representative Portfolios)

Golden JSON fixture: `src/engine/fixtures/phase0GoldenSnapshots.json`  
Builder & legacy `v29` save fixture: `src/engine/fixtures/phase0Baseline.ts`

| Portfolio | Active Sectors | Owned Biz | Total Units | Revenue/s | Expenses/s | Net Income/s | Payroll/s | COGS/s | SC Rev/s | Total Assets | Total Valuation | WF Req / Assigned |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `single_business` | 1 | 1 | 1 | 0 | 0.997849462366 | -0.997849462366 | 0.0978494623656 | 0 | 0 | 17.25 | 17.25 | 13 / 5 |
| `multi_sector` | 6 | 6 | 10 | 302400013601 | 65642405676.8 | 236757607925 | 21168000883.8 | 305.92 | 1039.36 | 5665000252800 | 10307661202900 | 132 / 3 |
| `food_chain` | 4 | 9 | 18 | 168603605.839 | 46675280.3052 | 121928325.534 | 11802621.669 | 123.035724225 | 655.188 | 2530133296.9 | 4937329559.89 | 264 / 12 |
| `finance` | 1 | 8 | 8 | 34626709305000 | 7946077323800 | 26680631981200 | 2423869651350 | 0 | 0 | 740221960770000 | 2.88215472642e15 | 112 / 0 |
| `healthcare` | 2 | 6 | 12 | 0 | 5.13709396207e20 | -5.13709396207e20 | 8.46459763418e19 | 0 | 0 | 3.30568865812e22 | 3.30568865812e22 | 162 / 2 |
| `aerospace` | 1 | 6 | 6 | 6.64130528215e25 | 8.17213601498e24 | 5.82409168065e25 | 4.64891369750e24 | 5981.27544154 | 102973 | 2.08348871354e26 | 3.75302429719e27 | 96 / 0 |
| `corporate_holding` | 5 | 7 | 16 | 91280222493900 | 15449154419700 | 75831068074200 | 6389615574560 | 0 | 0 | 1.00001032883e20 | 1.00004611152e20 | 233 / 0 |
| `full_portfolio` | 15 | 92 | 184 | 39159.8768859 | 9.91442171202e25 | -9.91442171202e25 | 9.58130610728e25 | 7943.58931121 | 38409.8768859 | 8.93079682415e26 | 2.06152672174e28 | 2416 / 0 |

---

## 8. Legacy `v29` Migration Fixture Coverage

`buildLegacyV29SaveFixture()` includes non-zero data for every state category protected by the `v29 -> v30` migration plan:
- `food_staples` & `healthcare_pharma` non-zero `warehouseInventory`, `retailInventory`, `warehousePaidUnits`, `retailPaidUnits`, `warehousePrepaidCostBasis`, `warehouseUnpaidCostBasis`, `retailPrepaidCostBasis`, `retailUnpaidCostBasis`, `cumulativeProduced`, `cumulativeSold`, and `storageTier`.
- All 92 business records with `owned`, `level`, and `branches`.
- Explicit `workforce.assignments` across split/ADR businesses (`restaurant`, `food_factory`, `food_manufacturing`, `freight_forwarder`, `global_financial_corp`, `biotechnology`, `advanced_research_center`).
- `upgrades includes "corp_health_genomics"`.
- `corporate.acquisitions` (6), `corporate.mergers` (2), `corporate.investments`, and `corporate.debt`.
- `research.points`, `research.lifetimePoints`, and `capitalMarkets` counters.
- `essentialServices.enabled = true` with legacy `healthcare` public infrastructure.

---

## 9. Phase 0 Acceptance Gate

- [x] Base save schema pinned at `v29` and core engine files checksummed.
- [x] Baseline report lists 15 sectors and exactly 92 unique Business IDs.
- [x] 8 representative portfolio golden snapshots captured deterministically.
- [x] Legacy `v29` save fixture covers all protected migration fields and round-trips losslessly.
- [x] Hard-coded 14-sector references and Phase 4 supply-chain role overlaps documented.
- [x] Zero production engine formulas, inventory rules, or save schemas modified.
