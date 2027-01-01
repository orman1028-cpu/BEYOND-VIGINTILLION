/**
 * Versioned 3-layer rule packs for TWENTY 8 (Blueprint v1.0).
 * Keeps statutory citations, transitional implementing regulations, TWENTY 8
 * blueprint defaults, and configurable economic parameters strictly separated.
 * Never applies Indonesian labor rules blindly to US or GLOBAL-REF workplaces.
 */

import type { JurisdictionRulePack, SupportedJurisdictionId } from './policyTypes';

export const WORKFORCE_POLICY_RULE_PACK_VERSION = 'WORKFORCE-POLICY-V1' as const;

export const JURISDICTION_RULE_PACKS: Readonly<Record<SupportedJurisdictionId, JurisdictionRulePack>> = {
  'GLOBAL-REF': {
    id: 'GLOBAL-REF',
    label: 'Global Reference (TWENTY 8 Baseline)',
    effectiveDate: '2027-01-01',
    legalBasis: 'TWENTY 8 Corporate Workforce Blueprint v1.0 (simulation baseline)',
    workingHours: {
      maxWeeklyHours: 40,
      fiveDayDailyHours: 8,
      fiveDayWeeklyRestDays: 2,
      sixDayDailyHours: 7,
      sixDayWeeklyRestDays: 1,
      breakMinutesAfter4Hours: 30,
      nightShiftWindowStartHour: 23,
      nightShiftWindowEndHour: 7,
      citation: {
        layer: 'BLUEPRINT_POLICY',
        sourceRef: 'Blueprint v1.0 Ch. 4.1',
        effectiveDate: '2027-01-01',
        note: 'Default 40h/week simulation policy; not statutory global law.',
      },
    },
    overtime: {
      maxDailyHours: 4,
      maxWeeklyHours: 18,
      firstHourMultiplier: 1.5,
      subsequentHourMultiplier: 2,
      hourlyDivisor: 173,
      requiresWrittenOrder: true,
      requiresEmployeeConsent: true,
      citation: {
        layer: 'CONFIGURABLE_PARAM',
        sourceRef: 'Blueprint v1.0 Ch. 4.5 (parameterized)',
        effectiveDate: '2027-01-01',
        note: 'Configurable game balancing overtime policy for GLOBAL-REF.',
      },
    },
    contracts: {
      maxPkwttProbationMonths: 3,
      allowPkwtProbation: false,
      defaultNoticeDays: 30,
      pkwtEarlyExitLegalReviewRequired: true,
      citation: {
        layer: 'BLUEPRINT_POLICY',
        sourceRef: 'Blueprint v1.0 Ch. 3 & Ch. 10',
        effectiveDate: '2027-01-01',
        note: 'Default notice and fixed-term review workflow.',
      },
    },
    wages: {
      minBaseShareOfBasePlusFixedPct: 75,
      defaultPayrollFrequency: 'MONTHLY',
      incomeTaxRate: 0,
      socialContributionRate: 0,
      citation: {
        layer: 'CONFIGURABLE_PARAM',
        sourceRef: 'TXT_CAREER_JURISDICTIONS.GLOBAL-REF',
        effectiveDate: '2027-01-01',
        note: 'Zero local withholding configured in GLOBAL-REF preset.',
      },
    },
    leave: {
      annualLeaveDaysAfter12Months: 12,
      longRestDaysAfter5Years: 30,
      longRestOffsetsCurrentYearAnnualLeave: true,
      allowNegativeBalance: false,
      citation: {
        layer: 'BLUEPRINT_POLICY',
        sourceRef: 'Blueprint v1.0 Ch. 6.1',
        effectiveDate: '2027-01-01',
        note: 'Standard leave accrual model for GLOBAL-REF simulation.',
      },
    },
  },
  'ID-JKT': {
    id: 'ID-JKT',
    label: 'Indonesia · Jakarta (UU 27/2026 baseline)',
    effectiveDate: '2026-10-28',
    legalBasis: 'UU No. 27 Tahun 2026 tentang Pelindungan Ketenagakerjaan + transitional PP No. 35 Tahun 2021 (Pasal 310)',
    workingHours: {
      maxWeeklyHours: 40,
      fiveDayDailyHours: 8,
      fiveDayWeeklyRestDays: 2,
      sixDayDailyHours: 7,
      sixDayWeeklyRestDays: 1,
      breakMinutesAfter4Hours: 30,
      nightShiftWindowStartHour: 23,
      nightShiftWindowEndHour: 7,
      citation: {
        layer: 'BLUEPRINT_POLICY',
        sourceRef: 'UU 27/2026 Pasal 115 (40h/wk; 6-day capped at 40h)',
        effectiveDate: '2026-10-28',
        note: 'Mandatory 30m rest after 4 continuous hours; night-shift protection 23:00–07:00.',
      },
    },
    overtime: {
      maxDailyHours: 4,
      maxWeeklyHours: 18,
      firstHourMultiplier: 1.5,
      subsequentHourMultiplier: 2,
      hourlyDivisor: 173,
      requiresWrittenOrder: true,
      requiresEmployeeConsent: true,
      citation: {
        layer: 'TRANSITIONAL_IMPLEMENTING_REG',
        sourceRef: 'UU 27/2026 Pasal 116 (multipliers/consent) + transitional PP 35/2021 via Pasal 310 (divisor 173)',
        effectiveDate: '2026-10-28',
        note: 'Multipliers & consent cite UU 27/2026; hourly divisor 173 is transitional implementing config, not claimed verbatim in UU 27/2026 text.',
      },
    },
    contracts: {
      maxPkwttProbationMonths: 3,
      allowPkwtProbation: false,
      defaultNoticeDays: 30,
      pkwtEarlyExitLegalReviewRequired: true,
      citation: {
        layer: 'BLUEPRINT_POLICY',
        sourceRef: 'UU 27/2026 Pasal 86–92, 90, 231(i), 233, 242',
        effectiveDate: '2026-10-28',
        note: 'PKWT forbids probation; Pasal 90 triggers legal review (no auto-penalty); PKWTT notice 30 days.',
      },
    },
    wages: {
      minBaseShareOfBasePlusFixedPct: 75,
      defaultPayrollFrequency: 'MONTHLY',
      incomeTaxRate: 0.05,
      socialContributionRate: 0.03,
      citation: {
        layer: 'CONFIGURABLE_PARAM',
        sourceRef: 'UU 27/2026 Pasal 146 & 150 + illustrative game tax/social model',
        effectiveDate: '2026-10-28',
        note: '75% base-pay rule cites Pasal 150; 5%/3% withholdings are illustrative game balancing only (not PPh 21/BPJS).',
      },
    },
    leave: {
      annualLeaveDaysAfter12Months: 12,
      longRestDaysAfter5Years: 30,
      longRestOffsetsCurrentYearAnnualLeave: true,
      allowNegativeBalance: false,
      citation: {
        layer: 'BLUEPRINT_POLICY',
        sourceRef: 'UU 27/2026 Pasal 117–118',
        effectiveDate: '2026-10-28',
        note: 'Taking 30-day 5-year long rest offsets current-year annual leave entitlement per rule configuration.',
      },
    },
  },
  US: {
    id: 'US',
    label: 'United States (game model)',
    effectiveDate: '2027-01-01',
    legalBasis: 'Configurable US game-balancing preset (not federal/state legal advice)',
    workingHours: {
      maxWeeklyHours: 40,
      fiveDayDailyHours: 8,
      fiveDayWeeklyRestDays: 2,
      sixDayDailyHours: 7,
      sixDayWeeklyRestDays: 1,
      breakMinutesAfter4Hours: 30,
      nightShiftWindowStartHour: 23,
      nightShiftWindowEndHour: 7,
      citation: {
        layer: 'CONFIGURABLE_PARAM',
        sourceRef: 'TXT_CAREER_JURISDICTIONS.US',
        effectiveDate: '2027-01-01',
        note: 'Jurisdiction-specific parameters; Indonesian UU 27/2026 rules do not apply here.',
      },
    },
    overtime: {
      maxDailyHours: 4,
      maxWeeklyHours: 20,
      firstHourMultiplier: 1.5,
      subsequentHourMultiplier: 1.5,
      hourlyDivisor: 173,
      requiresWrittenOrder: true,
      requiresEmployeeConsent: true,
      citation: {
        layer: 'CONFIGURABLE_PARAM',
        sourceRef: 'US preset (illustrative 1.5x overtime)',
        effectiveDate: '2027-01-01',
        note: 'Non-statutory game simulation default; configurable per role/state.',
      },
    },
    contracts: {
      maxPkwttProbationMonths: 3,
      allowPkwtProbation: false,
      defaultNoticeDays: 14,
      pkwtEarlyExitLegalReviewRequired: true,
      citation: {
        layer: 'CONFIGURABLE_PARAM',
        sourceRef: 'US preset (default 2-week customary notice)',
        effectiveDate: '2027-01-01',
        note: 'Illustrative customary notice; governed by offer/contract terms.',
      },
    },
    wages: {
      minBaseShareOfBasePlusFixedPct: 75,
      defaultPayrollFrequency: 'MONTHLY',
      incomeTaxRate: 0.12,
      socialContributionRate: 0.062,
      citation: {
        layer: 'CONFIGURABLE_PARAM',
        sourceRef: 'TXT_CAREER_JURISDICTIONS.US',
        effectiveDate: '2027-01-01',
        note: 'Illustrative game balancing assumptions only; not federal/state/FICA advice.',
      },
    },
    leave: {
      annualLeaveDaysAfter12Months: 15,
      longRestDaysAfter5Years: 0,
      longRestOffsetsCurrentYearAnnualLeave: false,
      allowNegativeBalance: false,
      citation: {
        layer: 'CONFIGURABLE_PARAM',
        sourceRef: 'US preset (15-day PTO baseline)',
        effectiveDate: '2027-01-01',
        note: 'Configurable employer PTO policy for US game preset.',
      },
    },
  },
};

export function getRulePackForJurisdiction(jurisdictionId?: string): JurisdictionRulePack {
  if (jurisdictionId === 'ID-JKT') return JURISDICTION_RULE_PACKS['ID-JKT'];
  if (jurisdictionId === 'US') return JURISDICTION_RULE_PACKS.US;
  return JURISDICTION_RULE_PACKS['GLOBAL-REF'];
}

export const PERFORMANCE_DIMENSION_WEIGHTS = {
  output_delivery: 0.25,
  quality: 0.2,
  reliability_safety: 0.15,
  collaboration: 0.15,
  competence: 0.15,
  values_conduct: 0.1,
} as const;

export const RESTAURANT_OPERATING_MODE_PRESETS = {
  OWNER_OPERATED: {
    label: 'Owner-Operated',
    managerMonthlyCostUsd: 0,
    ownerWeeklyHours: 28,
    staffingHeadcount: 4,
    marginEfficiencyMultiplier: 1.0,
    description: 'Lower management overhead, higher owner time commitment and operational dependency.',
  },
  MANAGER_OPERATED: {
    label: 'Manager-Operated',
    managerMonthlyCostUsd: 4500,
    ownerWeeklyHours: 6,
    staffingHeadcount: 6,
    marginEfficiencyMultiplier: 0.96,
    description: 'Dedicated general manager handles daily service; ideal while keeping a TWENTY 8 job.',
  },
  AUTONOMOUS: {
    label: 'Autonomous Business',
    managerMonthlyCostUsd: 9200,
    ownerWeeklyHours: 1,
    staffingHeadcount: 8,
    marginEfficiencyMultiplier: 0.92,
    description: 'Full management bench and automated controls; runs with minimal daily owner input.',
  },
} as const;

export const DEFAULT_MONTHLY_BASE_SALARY_BY_LEVEL: Readonly<Record<number, number>> = {
  1: 2400,
  2: 3000,
  3: 3900,
  4: 5000,
  5: 6200,
  6: 7800,
  7: 9800,
  8: 12500,
  9: 16000,
};
