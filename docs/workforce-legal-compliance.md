# Workforce Legal Compliance & Full Payroll

## Scope and operating model

This module is a deterministic workforce and payroll simulation. It is not a payroll filing service, legal opinion, statutory reporting integration, or substitute for verified employment documents and advice from Indonesian employment counsel. Regulatory parameters that can change by year or worksite are explicit inputs with source references; the application does not silently assume a province's minimum wage, a current JP ceiling, an FX rate, or an employer's JKK risk class.

Workforce accounting has two compatible layers:
- The legacy revenue-derived payroll pool remains for businesses that have not enabled full payroll.
- Businesses enabled for full payroll are excluded proportionally from that legacy pool and accrue named/bulk monthly payroll instead. This prevents the same workforce from being charged in both systems.

## Regulatory references

- [UU Nomor 27 Tahun 2026 tentang Pelindungan Ketenagakerjaan — JDIH Kemnaker](https://jdih.kemnaker.go.id/peraturan/baca_digital/3126), effective 28 October 2026.
  - Articles 82–83: PKWT initial term is at most two years and may be extended twice, each extension at most one year; written notice of extension is due at least seven days before expiry; PKWT must be in writing in Indonesian/Latin script.
  - Articles 87–89: PKWT is limited to work of a temporary/defined nature and the employer must register the agreement within three working days; expiry requires contract compensation.
  - Article 90: early ending of a PKWT before its agreed term can create wage-equivalent indemnity up to the end of the contract.
  - Article 92: PKWTT may provide a probation period of at most three months and minimum wage/social-security protections still apply.
  - Articles 115–118: normal time, overtime consent/order/limits, wage and break/leave controls.
- [PP Nomor 35 Tahun 2021 — JDIH Kemnaker](https://jdih.kemnaker.go.id/asset/data_puu/PP352021.pdf), used only where it remains consistent with UU 27/2026. Articles 15–16 describe PKWT compensation at expiry and the pro-rata base-wage/fixed-allowance calculation.
- [PP Nomor 49 Tahun 2025 — JDIH Kemnaker](https://jdih.kemnaker.go.id/peraturan/detail/2802/peraturan-pemerintah-nomor-49-tahun-2025/) for the minimum-wage framework. The actual UMP/UMK is not hardcoded: each worksite must carry the applicable year and amount.
- [PP Nomor 58 Tahun 2023 — JDIH Kementerian Keuangan](https://jdih.kemenkeu.go.id/dok/pp-58-tahun-2023) and [PMK Nomor 168 Tahun 2023](https://jdih.kemenkeu.go.id/dok/pmk-168-tahun-2023) for PPh 21 TER and annual final-period calculation.
- [Perpres Nomor 117 Tahun 2026 — JDIH Sekretariat Negara](https://jdih.setneg.go.id/detailperaturan?jns=PERPRES&no=117&thn=2026) for the current JKN rulebook; the policy stores a dated JKN and JP wage ceiling/source. The JP cap is deliberately not prefilled with an old-year ceiling.
- BPJS Ketenagakerjaan program contribution rates are recorded by risk category. Annual JP wage ceilings must be updated from the official annual notice before the policy is enabled.

## Implemented controls

### Worksite payroll policy

Every full-payroll business requires:
- worksite/region code and minimum-wage year/value;
- BPJS Kesehatan and JP contribution wage ceilings with a current source reference;
- classification for the micro/small-business JKN minimum-wage treatment;
- JKK risk class;
- functional-currency IDR conversion rate, effective time, and source reference.

Changing the statutory basis while payroll is active is blocked. The policy does not guess the local wage floor or the annual JP ceiling.

### Individual employee and contract records

Employee number and name are unique in the directory. A contract captures employment type, role, workplace, start/end simulation day, wage components, written reference and employer/employee signature references. PKWT is constrained to the initial statutory maximum and cannot include probation; PKWTT probation is limited to three months. BPJS enrollment is mandatory before the employee is accepted into full-payroll setup.

Named employees must fit within already assigned role headcount. When full payroll is active, aggregate staffing reductions cannot take headcount below the number of active named employees; users must use the employee lifecycle action to close that record.

The employee exit action stores the decision reference and reduces role headcount. PKWT expiry compensation, PKWT extension/registration workflow and early termination indemnity are not yet automated. Do not use the employee termination action to bypass those statutory processes; PKWT close-out must be handled under verified contract terms. PKWTT severance/reason-specific PHK benefits are also outside this payroll slice.

### Individual timekeeping and attendance

Clock-in and clock-out use the simulation clock, not device wall time. A worker can have only one daily entry; open entries cannot be duplicated. Clock-out stores elapsed work minutes and break minutes. At monthly close, each scheduled workday in the active contract period must have exactly one completed work or absence entry:
- completed work is paid by actual scheduled-minute ratio;
- approved paid absence preserves scheduled pay;
- unpaid absence is unpaid;
- missing/duplicate records or an open clock-in block payroll close.

The 5-day/6-day schedule decides which weekdays count as scheduled. The configured six-day short day is respected. This is an in-game timekeeping ledger, not a biometric or real-world punch-clock integration.

### Monthly payroll

Payroll can be run only for a closed calendar month and once per business/period. Each named employee must have exactly one contract covering the period. Remaining unregistered headcount uses a role wage template, stored separately from named contracts.

Monthly run includes:
- regular base wage, fixed and variable allowances prorated by validated attendance;
- individually identified overtime entries in the same period;
- PPh 21 monthly TER A/B/C and December annual reconciliation with explicit annual PTKP;
- employee/employer JKN, JHT, JP, JKK and JKM components;
- aggregate deduction ceiling;
- gross wages, employee deductions, net wages, employer social contributions and total employer cost.

JKN uses base wage plus fixed allowances, an explicit configured ceiling and the non-micro/small minimum-wage basis. JP uses its separately configured annual ceiling. JKK is selected by risk class. Employee and employer amounts are stored independently. The payroll engine uses exact BigNum headcount arithmetic so aggregate cohorts remain viable at large game scales.

PPh 21 is currently modelled for one Indonesian employer, resident employees and ordinary monthly TER/annual final-period handling. Prior-employer year-to-date data, multiple employers, nonresident tax/treaty cases, natura/benefits-in-kind tax, special-sector rules and tax-document/e-filing submission are not implemented. Confirm PTKP and tax category against employee evidence.

### Overtime

- In the legacy cohort path, overtime is accrued and settled as a separate payroll payable.
- Under full payroll, overtime must identify one named employee, follow completed clocked hours beyond the ordinary schedule, require written/digital employer order and worker consent, and respect the per-employee daily/weekly limits. It is included in that employee's monthly payroll and is not separately paid through the legacy overtime settlement.
- Ordinary-day rates follow the configured divisor/multipliers. Rest-day/public-holiday overtime and special-sector tables are not yet implemented; such records are blocked rather than assigned an ordinary-day rate.
- Legacy cohort overtime remains conservatively capped at cohort level.

### Journals and settlement

Monthly accrual posts a balanced journal in the legal entity functional currency. IDR values are converted using the worksite's dated FX reference. Net wages, PPh 21 and combined BPJS liabilities remain separate. Each settlement is cash-checked and idempotent:
- net pay to employees;
- PPh 21 remittance;
- BPJS remittance.

Accrued payroll reduces recognized profit once; subsequent settlement reduces cash and the liability, not profit a second time. Unpaid payroll runs are retained during save normalization so a history cap cannot discard a live liability.

### Online/offline consistency

The same persisted employee, contract, time-sheet, overtime, payroll-run and liability state is used for online and offline progression. CI includes tests comparing serialized workforce payroll state after equal online and offline time advancement.

## Save migration and release controls

Save schema advances from v18 to v19. New nested employee/payroll records are optional on read and are normalized for legacy saves; historical business, workforce assignment, finance, inventory, career and organization data remain intact. Legacy workers are not fabricated into named people or granted verified tenure. They remain on the legacy payroll pool until the business is explicitly enabled for full payroll with required role templates and named contracts.

CI validates TypeScript, the full unit suite, production bundle, PWA/offline shell, and subpath assets. Vercel deployment is verified separately against the exact merged commit; a preview built from an intermediate commit is not evidence of the current production release.
