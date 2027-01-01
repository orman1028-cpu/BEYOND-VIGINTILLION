export const TXT_COMPANY = {
  name: 'TWENTY 8',
  abbreviation: 'TXT',
  descriptor: 'Global Corporate Group',
  headquarters: 'TXT Global Headquarters',
  department: 'Human Resources',
  division: 'TXT Global Operations Division',
} as const;

export const TXT_CAREER_LEVELS = [
  { level: 1, id: 'junior_employee', title: 'Junior Employee', department: 'Operations', requiredCompletedShifts: 0 },
  { level: 2, id: 'employee', title: 'Employee', department: 'Operations', requiredCompletedShifts: 2 },
  { level: 3, id: 'senior_associate', title: 'Senior Associate', department: 'Operations', requiredCompletedShifts: 4 },
  { level: 4, id: 'team_leader', title: 'Team Leader', department: 'Operations', requiredCompletedShifts: 6 },
  { level: 5, id: 'supervisor', title: 'Supervisor', department: 'Operations', requiredCompletedShifts: 8 },
  { level: 6, id: 'assistant_manager', title: 'Assistant Manager', department: 'Operations', requiredCompletedShifts: 10 },
  { level: 7, id: 'manager', title: 'Manager', department: 'Operations', requiredCompletedShifts: 12 },
  { level: 8, id: 'senior_manager', title: 'Senior Manager', department: 'Operations', requiredCompletedShifts: 16 },
  { level: 9, id: 'general_manager', title: 'General Manager', department: 'Operations', requiredCompletedShifts: 22 },
] as const;

/**
 * Contracted shift windows let players match TXT attendance checks to their real schedule
 * instead of being permanently penalized outside 07:00–09:00 local device time.
 */
export const TXT_SHIFT_SLOTS = {
  morning: {
    id: 'morning',
    label: 'Morning Shift',
    scheduledMinute: 8 * 60,
    startMinute: 7 * 60,
    endMinute: 9 * 60,
    windowLabel: '07:00–09:00',
    scheduledLabel: '08:00',
    note: 'Default opening operations roster.',
  },
  midday: {
    id: 'midday',
    label: 'Midday Shift',
    scheduledMinute: 13 * 60,
    startMinute: 12 * 60,
    endMinute: 14 * 60,
    windowLabel: '12:00–14:00',
    scheduledLabel: '13:00',
    note: 'Peak lunch and fulfillment coverage.',
  },
  evening: {
    id: 'evening',
    label: 'Evening Shift',
    scheduledMinute: 19 * 60,
    startMinute: 18 * 60,
    endMinute: 20 * 60,
    windowLabel: '18:00–20:00',
    scheduledLabel: '19:00',
    note: 'After-hours operations & handover.',
  },
  night: {
    id: 'night',
    label: 'Night Shift',
    scheduledMinute: 22 * 60,
    startMinute: 21 * 60,
    endMinute: 23 * 60,
    windowLabel: '21:00–23:00',
    scheduledLabel: '22:00',
    note: 'Overnight prep & inventory audit.',
  },
  flexible: {
    id: 'flexible',
    label: 'Flexible Schedule',
    scheduledMinute: 0,
    startMinute: 0,
    endMinute: 24 * 60,
    windowLabel: '00:00–24:00',
    scheduledLabel: 'Flexible',
    note: 'Any-hour clock-in qualifies for punctuality bonus.',
  },
} as const;

export type TxtShiftSlotKey = keyof typeof TXT_SHIFT_SLOTS;

/**
 * Performance rating tiers convert recorded Performance Points (average per completed shift)
 * into a transparent Merit Bonus applied on future shifts.
 */
export const TXT_PERFORMANCE_TIERS = [
  { id: 'standard', label: 'Standard', minAvgPoints: 0, meritBonusRate: 0 },
  { id: 'reliable', label: 'Reliable', minAvgPoints: 50, meritBonusRate: 0.03 },
  { id: 'high_performer', label: 'High Performer', minAvgPoints: 65, meritBonusRate: 0.06 },
  { id: 'top_talent', label: 'Top Talent', minAvgPoints: 80, meritBonusRate: 0.1 },
] as const;

export type TxtPerformanceTierId = (typeof TXT_PERFORMANCE_TIERS)[number]['id'];

/**
 * Payroll jurisdiction presets are explicit GAME BALANCING assumptions.
 * They are not statutory tax or social-insurance calculations.
 * The regulatory rulebook covers corporate taxes and must not be reused for wages.
 * Amounts are denominated in the game's USD reference currency.
 */
export const TXT_CAREER_JURISDICTIONS = {
  'GLOBAL-REF': {
    label: 'Global Reference',
    incomeTaxRate: 0,
    socialContributionRate: 0,
    dailyLivingCostUsd: 0,
    modeled: false,
    note: 'No local payroll deductions configured. Gross rewards are deposited in full.',
  },
  'ID-JKT': {
    label: 'Indonesia · Jakarta (game model)',
    incomeTaxRate: 0.05,
    socialContributionRate: 0.03,
    dailyLivingCostUsd: 150,
    modeled: true,
    note: 'Illustrative game assumptions only; not Indonesian PPh 21 or BPJS rates.',
  },
  US: {
    label: 'United States (game model)',
    incomeTaxRate: 0.12,
    socialContributionRate: 0.062,
    dailyLivingCostUsd: 300,
    modeled: true,
    note: 'Illustrative game assumptions only; not federal, state or FICA tax advice.',
  },
} as const;

export type TxtCareerJurisdictionId = keyof typeof TXT_CAREER_JURISDICTIONS;

export interface TxtCareerAssignmentDefinition {
  id: string;
  missionId: 'daily-report' | 'skills-checkpoint';
  title: string;
  description: string;
  question: string;
  options: ReadonlyArray<{ id: string; label: string }>;
  correctAnswer: string;
  explanation: string;
  rewardShare: 'dailyReportRewardShare' | 'skillsCheckpointRewardShare';
  experiencePoints: number;
  performancePoints: number;
}

/**
 * Single source of truth for daily missions. Index 0 matches Day 1 and preserves
 * original assignment IDs/answers for backward compatibility.
 */
export const TXT_CAREER_MISSION_BANK: Record<'daily-report' | 'skills-checkpoint', ReadonlyArray<TxtCareerAssignmentDefinition>> = {
  'daily-report': [
    {
      id: 'dr-stock-alert',
      missionId: 'daily-report',
      title: 'Daily Operations Report',
      description: 'Review and submit the day’s operations summary.',
      question: 'A critical input inventory is running low. What should Operations prioritize?',
      options: [
        { id: 'restore-critical-stock', label: 'Restore critical stock before demand is lost.' },
        { id: 'pause-maintenance', label: 'Pause all maintenance to reduce short-term cost.' },
        { id: 'ignore-alert', label: 'Ignore the alert until the next world day.' },
      ],
      correctAnswer: 'restore-critical-stock',
      explanation: 'Stockouts stop revenue immediately and damage customer retention; replenishing critical inputs protects continuity.',
      rewardShare: 'dailyReportRewardShare',
      experiencePoints: 15,
      performancePoints: 5,
    },
    {
      id: 'dr-queue-spike',
      missionId: 'daily-report',
      title: 'Daily Operations Report',
      description: 'Peak-hour throughput variance reported on the floor.',
      question: 'Order wait times doubled during peak demand while kitchen staff are idle at prep stations. Best immediate response?',
      options: [
        { id: 'rebalance-station-staff', label: 'Rebalance idle prep staff to the bottleneck station.' },
        { id: 'raise-menu-prices', label: 'Raise prices mid-shift to slow down orders.' },
        { id: 'disable-ticket-alerts', label: 'Turn off SLA timers so wait times stop flagging.' },
      ],
      correctAnswer: 'rebalance-station-staff',
      explanation: 'Expanding capacity at the active bottleneck lifts throughput without hurting customer trust or masking SLA data.',
      rewardShare: 'dailyReportRewardShare',
      experiencePoints: 15,
      performancePoints: 5,
    },
    {
      id: 'dr-waste-variance',
      missionId: 'daily-report',
      title: 'Daily Operations Report',
      description: 'End-of-day spoilage exceeded target variance.',
      question: 'Perishable spoilage rose 4% above baseline this week. What should the shift report recommend first?',
      options: [
        { id: 'audit-par-levels-fifo', label: 'Audit par levels and enforce FIFO stock rotation.' },
        { id: 'stop-tracking-spoilage', label: 'Remove waste logs to simplify closing paperwork.' },
        { id: 'cut-portion-quality', label: 'Serve expired stock to protect short-term margin.' },
      ],
      correctAnswer: 'audit-par-levels-fifo',
      explanation: 'Tighter par levels and FIFO rotation cut avoidable waste while preserving food safety and quality standards.',
      rewardShare: 'dailyReportRewardShare',
      experiencePoints: 15,
      performancePoints: 5,
    },
    {
      id: 'dr-equipment-fault',
      missionId: 'daily-report',
      title: 'Daily Operations Report',
      description: 'Preventive maintenance flagged early compressor wear.',
      question: 'A primary chiller shows rising temperatures outside safe range. What is the correct operational call?',
      options: [
        { id: 'schedule-urgent-service', label: 'Log a critical repair and move stock to backup cooling.' },
        { id: 'run-until-failure', label: 'Wait until the compressor shuts down completely.' },
        { id: 'unplug-sensor', label: 'Disconnect the temperature probe to clear the alarm.' },
      ],
      correctAnswer: 'schedule-urgent-service',
      explanation: 'Moving inventory to backup cooling and dispatching urgent maintenance prevents total loss and compliance violations.',
      rewardShare: 'dailyReportRewardShare',
      experiencePoints: 15,
      performancePoints: 5,
    },
  ],
  'skills-checkpoint': [
    {
      id: 'sc-net-operating',
      missionId: 'skills-checkpoint',
      title: 'Skills Checkpoint',
      description: 'Complete a short employee development checkpoint.',
      question: 'Which measure shows whether operations generated a profit after expenses?',
      options: [
        { id: 'gross-revenue', label: 'Gross revenue.' },
        { id: 'net-operating-income', label: 'Net operating income.' },
        { id: 'cash-balance', label: 'Cash balance.' },
      ],
      correctAnswer: 'net-operating-income',
      explanation: 'Gross revenue ignores costs and cash balance includes financing/timing; net operating income isolates true operating profit.',
      rewardShare: 'skillsCheckpointRewardShare',
      experiencePoints: 25,
      performancePoints: 10,
    },
    {
      id: 'sc-payback-basis',
      missionId: 'skills-checkpoint',
      title: 'Skills Checkpoint',
      description: 'Unit economics readiness check for future owners.',
      question: 'When evaluating a turnkey leasehold unit, which figure gives the most realistic payback period?',
      options: [
        { id: 'price-div-net-surplus', label: 'Acquisition price divided by net profit after payroll, rent, and overhead.' },
        { id: 'price-div-revenue', label: 'Acquisition price divided by gross revenue.' },
        { id: 'price-minus-cash', label: 'Acquisition price minus starting cash balance.' },
      ],
      correctAnswer: 'price-div-net-surplus',
      explanation: 'Payback must reflect net free cash surplus after payroll, rent, and overhead — not top-line revenue.',
      rewardShare: 'skillsCheckpointRewardShare',
      experiencePoints: 25,
      performancePoints: 10,
    },
    {
      id: 'sc-working-capital',
      missionId: 'skills-checkpoint',
      title: 'Skills Checkpoint',
      description: 'Cash-flow discipline checkpoint.',
      question: 'Why must Personal Savings stay separated from Corporate Cash when starting a business?',
      options: [
        { id: 'clean-equity-audit', label: 'To preserve accurate founder equity records and personal solvency.' },
        { id: 'avoid-payroll-logs', label: 'To hide staff salaries from operating expenses.' },
        { id: 'inflate-revenue', label: 'So personal transfers can be booked as sales revenue.' },
      ],
      correctAnswer: 'clean-equity-audit',
      explanation: 'Owner transfers are equity contributions, not sales. Separating ledgers protects auditability and personal risk.',
      rewardShare: 'skillsCheckpointRewardShare',
      experiencePoints: 25,
      performancePoints: 10,
    },
    {
      id: 'sc-operating-leverage',
      missionId: 'skills-checkpoint',
      title: 'Skills Checkpoint',
      description: 'Margin & cost structure check.',
      question: 'A business has high fixed rent and payroll. What happens to profit margin when sales volume rises modestly?',
      options: [
        { id: 'margin-expands', label: 'Operating margin expands because fixed costs are spread over more units.' },
        { id: 'margin-always-drops', label: 'Margin always falls whenever revenue increases.' },
        { id: 'fixed-costs-vanish', label: 'Fixed costs automatically reset to zero.' },
      ],
      correctAnswer: 'margin-expands',
      explanation: 'Positive operating leverage boosts margin as fixed overhead is absorbed across a larger revenue base.',
      rewardShare: 'skillsCheckpointRewardShare',
      experiencePoints: 25,
      performancePoints: 10,
    },
  ],
};

/** Backwards-compatible Day 1 assignment export. */
export const TXT_CAREER_ASSIGNMENTS = {
  'daily-report': TXT_CAREER_MISSION_BANK['daily-report'][0],
  'skills-checkpoint': TXT_CAREER_MISSION_BANK['skills-checkpoint'][0],
} as const;

export const TXT_CAREER_POLICY = {
  scheduledClockInMinute: 8 * 60,
  punctualWindowStartMinute: 7 * 60,
  punctualWindowEndMinute: 9 * 60,
  standardWorkSeconds: 8 * 60 * 60,
  breakDurationSeconds: 30 * 60,
  breakAfterWorkSeconds: 4 * 60 * 60,
  shiftDurationSeconds: (8 * 60 * 60) + (30 * 60),
  overtimeDurationSeconds: 60 * 60,
  baseShiftSalaryShare: 0.05,
  punctualityBonusShare: 0.0075,
  shiftCompletionBonusShare: 0.0125,
  overtimeBonusShare: 0.0075,
  dailyReportRewardShare: 0.0065,
  skillsCheckpointRewardShare: 0.005,
  salaryGrowthPerLevel: 0.075,
  maximumSalaryMultiplier: 2,
  experiencePointsPerShift: 100,
  onTimePerformancePoints: 60,
  latePerformancePoints: 35,
  overtimePerformancePoints: 15,
  maximumPayrollHistory: 200,
} as const;
