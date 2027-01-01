import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  FileText,
  Scale,
  ShieldCheck,
  Timer,
  Wallet,
} from 'lucide-react';
import type { TxtEmploymentOfferSummary } from '../engine/career';
import { LuxuryButton } from './ui/LuxuryButton';
import { LuxuryGlassCard } from './ui/LuxuryGlassCard';
import { OverlayPortal } from './ui/OverlayPortal';
import { useOverlayFocus } from './ui/useOverlayFocus';

export interface EmploymentLetterAcceptPayload {
  termsAccepted: boolean;
  expectedOfferRef: string;
}

export interface EmploymentLetterModalProps {
  playerName: string;
  offer: TxtEmploymentOfferSummary;
  onAccept: (payload: EmploymentLetterAcceptPayload) => void | { ok: boolean; message?: string };
  isProcessing?: boolean;
  errorMessage?: string | null;
  onClearError?: () => void;
}

export interface AppointmentConfirmationDetails {
  employeeId: string;
  offerReferenceNumber: string;
  effectiveDate: number;
  positionTitle: string;
  gradeLabel: string;
  department: string;
  reportingManagerName: string;
}

export interface AppointmentConfirmationModalProps {
  details: AppointmentConfirmationDetails;
  onContinue: () => void;
}

const APP_LOGO_PATH = `${import.meta.env.BASE_URL}assets/aistudio/Gemini_Generated_Image_2f67c4c1.png`;

type AccordionKey = 'overtime' | 'leave' | 'performance' | 'terms';

function formatDocumentDate(timestampMs: number | null): string {
  if (!timestampMs || !Number.isFinite(timestampMs)) return 'Effective upon acceptance';
  return new Date(timestampMs).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'UTC',
  });
}

function formatWholeUsd(value: number): string {
  if (!Number.isFinite(value)) return 'USD 0';
  return `USD ${Math.floor(Math.max(0, value)).toLocaleString('en-US')}`;
}

interface DataRowProps {
  label: string;
  value: string;
  mono?: boolean;
  accent?: boolean;
  sublabel?: string;
}

function DataRow({ label, value, mono = false, accent = false, sublabel }: DataRowProps) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
        {label}
      </div>
      <div
        className={`mt-0.5 text-[13px] leading-snug break-words ${
          mono ? 'font-mono tabular-nums' : ''
        } ${
          accent
            ? 'font-semibold text-[var(--accent-champagne)]'
            : 'font-medium text-[var(--text-primary)]'
        }`}
      >
        {value}
      </div>
      {sublabel ? (
        <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
          {sublabel}
        </div>
      ) : null}
    </div>
  );
}

interface AccordionSectionProps {
  id: string;
  icon: typeof Clock3;
  title: string;
  subtitle: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

function AccordionSection({
  id,
  icon: Icon,
  title,
  subtitle,
  expanded,
  onToggle,
  children,
}: AccordionSectionProps) {
  return (
    <section className="border border-[var(--border-subtle)] bg-[var(--bg-inset)]">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[var(--bg-elevated)]/60 sm:px-4 cursor-pointer min-h-11"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-champagne)]">
              {title}
            </div>
            <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
              {subtitle}
            </div>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--accent-gold)] transition-transform duration-200 ${
            expanded ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>
      {expanded ? (
        <div id={id} className="border-t border-[var(--border-subtle)] px-3.5 py-3.5 sm:px-4 sm:py-4">
          {children}
        </div>
      ) : null}
    </section>
  );
}

const EMPLOYMENT_POLICIES: ReadonlyArray<{ number: string; title: string; body: string }> = [
  {
    number: '01',
    title: 'Employment Duties & Conduct',
    body: 'Employees must execute assigned Operations shifts, handovers, and workplace duties with integrity, safety compliance, and adherence to TWENTY 8 operating standards.',
  },
  {
    number: '02',
    title: 'Attendance & Punctuality',
    body: 'All arrivals and departures are logged against your assigned shift window. Arriving within the clock-in window qualifies as on-time; arrivals at or after the window end are marked late.',
  },
  {
    number: '03',
    title: 'Payroll Administration',
    body: 'Base pay, approved overtime, and applicable incentives are processed through TWENTY 8 payroll using whole-USD ledger accounting (USD 1.00 = 1 ledger unit) with strict treasury authorization.',
  },
  {
    number: '04',
    title: 'Overtime Approval Policy',
    body: 'Overtime is optional and requires employee consent and written/digital authorization. No unauthorized overtime may be auto-billed or silently imposed.',
  },
  {
    number: '05',
    title: 'Leave & Absence Administration',
    body: 'Leave requests must be submitted through HR and are deducted only upon approval. Negative leave balances are strictly prohibited.',
  },
  {
    number: '06',
    title: 'Performance Evaluation & Career Progression',
    body: 'Attendance, completed duties, and checkpoint assessments contribute to non-monetary Performance Points and XP used solely for merit ratings and promotion eligibility.',
  },
  {
    number: '07',
    title: 'Confidentiality & Corporate Property',
    body: 'Employees must safeguard TWENTY 8 operational records, internal financial ledgers, customer data, and assigned equipment during and after employment.',
  },
  {
    number: '08',
    title: 'Conflict of Interest & Outside Business Ownership',
    body: 'Employees may independently accumulate Personal Savings and disclose outside business ownership (such as launching a Restaurant). Direct competition or self-dealing requires HR conflict review.',
  },
  {
    number: '09',
    title: 'Personal Savings & Financial Separation',
    body: 'Employee compensation is credited exclusively to your Personal Savings account. Personal Savings are never corporate operating revenue, and company opening cash and revenue remain strictly separated.',
  },
  {
    number: '10',
    title: 'Resignation & Offboarding',
    body: 'Employees may resign in accordance with contract notice terms once active shifts are closed. Resignation preserves Personal Savings, owned businesses, investments, and historical payroll ledgers.',
  },
];

export function EmploymentLetterModal({
  playerName,
  offer,
  onAccept,
  isProcessing = false,
  errorMessage = null,
  onClearError,
}: EmploymentLetterModalProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const declarationRef = useRef<HTMLElement | null>(null);
  const checkboxRef = useRef<HTMLInputElement | null>(null);
  const acceptLockRef = useRef(false);
  const [logoError, setLogoError] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [expandedSections, setExpandedSections] = useState<Record<AccordionKey, boolean>>({
    overtime: false,
    leave: false,
    performance: false,
    terms: false,
  });

  useOverlayFocus({
    open: true,
    containerRef: dialogRef,
    trapFocus: true,
    restoreFocus: false,
  });

  const displayName = playerName.trim() || 'Candidate';
  const activeError = localError || errorMessage;
  const isBusy = isProcessing;

  const toggleSection = (key: AccordionKey) => {
    setExpandedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleToggleDeclaration = (checked: boolean) => {
    setTermsAccepted(checked);
    if (localError) setLocalError(null);
    if (onClearError) onClearError();
  };

  const handleAcceptClick = () => {
    if (acceptLockRef.current || isBusy) return;
    if (!termsAccepted) {
      setLocalError(
        'Please acknowledge the Acceptance Declaration before accepting this appointment.'
      );
      declarationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => {
        checkboxRef.current?.focus({ preventScroll: true });
      }, 150);
      return;
    }
    setLocalError(null);
    if (onClearError) onClearError();
    acceptLockRef.current = true;
    try {
      const result = onAccept({
        termsAccepted: true,
        expectedOfferRef: offer.offerReferenceNumber,
      });
      if (result && result.ok === false) {
        setLocalError(result.message || 'Unable to complete appointment acceptance. Please retry.');
      }
    } finally {
      acceptLockRef.current = false;
    }
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/88 p-2.5 sm:p-5 lg:p-6 safe-pt safe-pb">
        <LuxuryGlassCard
          as="section"
          ref={dialogRef}
          variant="gold"
          role="dialog"
          aria-modal="true"
          aria-labelledby="txt-employment-letter-title"
          tabIndex={-1}
          className="w-full max-w-3xl text-[var(--text-primary)] shadow-[0_30px_100px_rgba(0,0,0,0.72)]"
          contentClassName="relative flex max-h-[min(92dvh,860px)] flex-col overflow-hidden"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 bg-gradient-to-r from-transparent via-[var(--accent-gold)] to-transparent" />

          {/* Section 1: Corporate Header and Logo */}
          <header className="shrink-0 flex items-center justify-between gap-3 sm:gap-5 border-b border-[var(--border-gold)] px-4 pt-4 pb-3.5 sm:px-7 sm:pt-5 sm:pb-4 bg-[var(--bg-surface)]">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.24em] text-[var(--accent-gold)]">
                {offer.companyDescriptor.toUpperCase()}
              </div>
              <h2
                className="mt-0.5 text-xl sm:text-2xl lg:text-[28px] font-semibold tracking-[0.12em] text-[var(--accent-champagne)] leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {offer.companyName}
              </h2>
              <div className="mt-0.5 text-[10px] tracking-[0.2em] text-[var(--text-muted)]">
                {offer.companyAbbreviation} · {offer.companyDepartment.toUpperCase()}
              </div>
            </div>

            {!logoError ? (
              <img
                src={APP_LOGO_PATH}
                alt="Beyond Vigintillion"
                width={72}
                height={72}
                decoding="async"
                onError={() => setLogoError(true)}
                className="h-12 w-12 sm:h-16 sm:w-16 lg:h-[72px] lg:w-[72px] aspect-square shrink-0 object-contain select-none"
              />
            ) : (
              <span
                aria-hidden="true"
                className="text-gold-metallic shrink-0 text-xl font-semibold tracking-[0.14em]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                BV
              </span>
            )}
          </header>

          {/* Scrollable Document Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-7 sm:py-5 space-y-5">
            {/* Section 2: Official Employment Offer Header */}
            <div className="border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.2em] text-[var(--accent-gold)]">
                <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>OFFICIAL EMPLOYMENT OFFER</span>
              </div>
              <h3
                id="txt-employment-letter-title"
                className="mt-1.5 text-xl sm:text-2xl font-semibold tracking-wide text-[var(--accent-champagne)] leading-snug"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Offer of Appointment
              </h3>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
                <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                  Ref: {offer.offerReferenceNumber}
                </span>
                <span>Status: <strong className="font-semibold text-[var(--accent-gold-soft)]">{offer.employmentStatusLabel}</strong></span>
              </div>
            </div>

            {/* Section 3: Opening Appointment Letter */}
            <section aria-label="Opening appointment letter" className="text-[13px] sm:text-sm leading-relaxed text-[var(--text-primary)] space-y-3">
              <p>
                Dear{' '}
                <span className="font-semibold text-[var(--accent-champagne)]">
                  {displayName}
                </span>
                ,
              </p>
              <p>
                We are pleased to offer you an employment position with{' '}
                <strong className="font-semibold text-[var(--accent-champagne)]">
                  TWENTY 8 (TXT)
                </strong>
                , within the Operations Department.
              </p>
              <p>
                Your initial appointment will be Junior Employee, Level 1, effective upon your
                acceptance of this offer.
              </p>
              <p>
                During your employment, you will undertake assigned shifts and responsibilities in
                accordance with company policies. Your attendance, completed duties, and performance
                evaluations will form part of your official employment record and contribute to your
                career progression and eligibility for promotion.
              </p>
              <p>
                Your base salary, approved overtime compensation, and other applicable employment
                benefits will be administered through the company&rsquo;s payroll system in
                accordance with the terms outlined in this document.
              </p>
              <p>
                All compensation paid to you will be recorded in your Personal Savings balance,
                maintained separately from TWENTY 8&rsquo;s corporate operating accounts.
              </p>
            </section>

            {/* Section 4: Appointment Details */}
            <section aria-labelledby="section-appointment-details" className="border border-[var(--border-gold)] bg-[var(--bg-inset)] p-3.5 sm:p-5">
              <h4
                id="section-appointment-details"
                className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-gold)] border-b border-[var(--border-subtle)] pb-2.5"
              >
                APPOINTMENT DETAILS
              </h4>
              <div className="mt-3.5 grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
                <DataRow label="Position" value={offer.positionTitle} accent />
                <DataRow label="Grade / Level" value={offer.gradeLabel} mono />
                <DataRow label="Department" value={offer.department} />
                <DataRow label="Employment Type" value={offer.employmentType} />
                <DataRow
                  label="Employment Status"
                  value={offer.employmentStatusLabel}
                  accent
                />
                <DataRow
                  label="Offer Reference Number"
                  value={offer.offerReferenceNumber}
                  mono
                  sublabel="Distinct from permanent Employee ID"
                />
                <DataRow
                  label="Issue Date"
                  value={formatDocumentDate(offer.offerIssuedAt)}
                  mono
                />
                <DataRow
                  label="Effective Date"
                  value={
                    offer.effectiveDate
                      ? formatDocumentDate(offer.effectiveDate)
                      : 'Upon acceptance transaction'
                  }
                  mono
                />
                <DataRow label="Reporting Manager" value={offer.reportingManagerName} />
                <DataRow
                  label="Work Location / Jurisdiction"
                  value={`${offer.workLocation} (${offer.jurisdictionId})`}
                />
              </div>
              <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
                Permanent Employee ID: Issued automatically upon successful acceptance of this
                offer. Acceptance alone does not credit any immediate salary payout.
              </div>
            </section>

            {/* Section 5: Compensation & Payroll */}
            <section aria-labelledby="section-compensation-payroll" className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 sm:p-5">
              <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <Wallet className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <h4
                  id="section-compensation-payroll"
                  className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-gold)]"
                >
                  COMPENSATION &amp; PAYROLL
                </h4>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
                <DataRow
                  label="Base Salary (Live Shift)"
                  value={`${formatWholeUsd(offer.compensation.shiftBaseUsd)} / shift`}
                  mono
                  accent
                  sublabel={`5% of ${formatWholeUsd(offer.compensation.restaurantReferencePriceUsd)} reference price`}
                />
                <DataRow
                  label="Base Salary (HR Contract Benchmark)"
                  value={`${formatWholeUsd(offer.compensation.monthlyBaseSalaryUsd)} / month`}
                  mono
                  sublabel={`+ ${formatWholeUsd(offer.compensation.monthlyFixedAllowanceUsd)} fixed allowance (${offer.compensation.baseSharePct}% base ≥ ${offer.compensation.minBaseSharePct}% rule)`}
                />
                <DataRow label="Salary Basis" value={offer.compensation.salaryBasis} />
                <DataRow label="Payroll Cycle" value={offer.compensation.payrollCycle} />
                <DataRow
                  label="Scheduled Payment Date"
                  value={
                    offer.compensation.scheduledPaymentDate ??
                    'Not configured in current rule pack (pending HR ratification)'
                  }
                />
                <DataRow
                  label="Payment Destination"
                  value={offer.compensation.paymentDestination}
                />
              </div>

              <div className="mt-4 space-y-2.5 border-t border-[var(--border-subtle)] pt-3.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                <p>
                  <span className="font-semibold text-[var(--text-primary)]">Overtime Compensation:</span>{' '}
                  {offer.compensation.overtimeCompensation}
                </p>
                <p>
                  <span className="font-semibold text-[var(--text-primary)]">Applicable Incentives:</span>{' '}
                  {offer.compensation.applicableIncentives}{' '}
                  <span className="font-mono tabular-nums text-[var(--text-muted)]">
                    (Max live shift gross: {formatWholeUsd(offer.compensation.shiftGrossMaxUsd)})
                  </span>
                </p>
                <p>
                  <span className="font-semibold text-[var(--text-primary)]">Applicable Deductions:</span>{' '}
                  {offer.compensation.applicableDeductions}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Ledger integrity: {offer.compensation.wholeUsdNotice} Personal Savings are strictly
                  separate from TWENTY 8 corporate cash and revenue; payroll requires valid funding
                  and never mints unauthorized money.
                </p>
              </div>
            </section>

            {/* Section 6: Working Schedule & Attendance */}
            <section aria-labelledby="section-working-schedule" className="border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3.5 sm:p-5">
              <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <Clock3 className="h-4 w-4 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
                <h4
                  id="section-working-schedule"
                  className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-gold)]"
                >
                  WORKING SCHEDULE &amp; ATTENDANCE
                </h4>
              </div>

              <div className="mt-3.5 grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
                <DataRow
                  label="Assigned Shift"
                  value={offer.schedule.slotLabel}
                  accent
                />
                <DataRow
                  label="Assigned Working Days"
                  value={offer.schedule.assignedWorkingDays}
                />
                <DataRow
                  label="Scheduled Start Time"
                  value={offer.schedule.scheduledStartLabel}
                  mono
                  sublabel="Not a 2-hour flexible start schedule"
                />
                <DataRow
                  label="Scheduled End Time"
                  value={offer.schedule.scheduledEndLabel}
                  mono
                  sublabel="Includes mandatory 30m break after 4h"
                />
                <DataRow
                  label="Permitted Clock-In Window"
                  value={offer.schedule.clockInWindowLabel}
                  mono
                  sublabel="Early/late window around scheduled start"
                />
                <DataRow
                  label="Late Arrival Threshold"
                  value={offer.schedule.lateArrivalThresholdLabel}
                  mono
                />
                <DataRow
                  label="Grace Period"
                  value={
                    offer.schedule.gracePeriod ??
                    'Not separately configured in current rule pack'
                  }
                />
                <DataRow
                  label="Standard Working Hours"
                  value={`${offer.schedule.standardWorkHours} hours`}
                  mono
                  sublabel={`${offer.schedule.breakMinutes}m rest break after ${offer.schedule.breakAfterHours} continuous hrs is additional (${offer.schedule.totalShiftHours}h total shift duration)`}
                />
              </div>

              <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                <p>
                  <span className="font-semibold text-[var(--text-primary)]">Attendance &amp; Clock-Out:</span>{' '}
                  {offer.schedule.clockOutRuleLabel} Night-shift protection window:{' '}
                  <span className="font-mono tabular-nums">{offer.schedule.nightShiftWindowLabel}</span>.
                </p>
                <p>
                  <span className="font-semibold text-[var(--text-primary)]">Early Departure &amp; Schedule Modification:</span>{' '}
                  Clock-out before completing the standard shift is blocked until the full duration
                  elapses. Shift slots may only be modified between shifts when no shift is active.
                </p>
              </div>
            </section>

            {/* Expandable Policy Sections (Sections 7, 8, 9, 10) */}
            <div className="space-y-2.5">
              {/* Section 7: Overtime Policy */}
              <AccordionSection
                id="txt-policy-overtime"
                icon={Timer}
                title="OVERTIME POLICY"
                subtitle="Optional, consent-based · review daily cap reconciliation"
                expanded={expandedSections.overtime}
                onToggle={() => toggleSection('overtime')}
              >
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                  <DataRow
                    label="Live Shift Engine Limit"
                    value={`Up to ${offer.overtime.liveMaxHoursPerShift} hour / shift`}
                    mono
                  />
                  <DataRow
                    label="Formal HR Rule Pack Limit"
                    value={`Up to ${offer.overtime.rulePackMaxDailyHours} hrs/day (${offer.overtime.rulePackMaxWeeklyHours} hrs/week)`}
                    mono
                  />
                  <DataRow
                    label="Formal Multipliers & Divisor"
                    value={`${offer.overtime.firstHourMultiplier}× 1st hr · ${offer.overtime.subsequentHourMultiplier}× subsequent (÷ ${offer.overtime.hourlyDivisor})`}
                    mono
                  />
                  <DataRow
                    label="Authorization Controls"
                    value="Written/digital order + employee consent + manager approval"
                  />
                </div>
                <p className="mt-3 border-t border-[var(--border-subtle)] pt-3 text-[11px] leading-relaxed text-[var(--accent-gold-soft)]">
                  Policy Reconciliation Notice: {offer.overtime.discrepancyNotice}
                </p>
              </AccordionSection>

              {/* Section 8: Leave & Absence Policy */}
              <AccordionSection
                id="txt-policy-leave"
                icon={CalendarDays}
                title="LEAVE & ABSENCE POLICY"
                subtitle={`${offer.leave.items.length} leave categories configured · deducted on approval only`}
                expanded={expandedSections.leave}
                onToggle={() => toggleSection('leave')}
              >
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)]">
                  {offer.leave.items.map((item) => (
                    <div
                      key={item.leaveType}
                      className="flex flex-col gap-1 px-3 py-2.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                    >
                      <div className="min-w-0">
                        <span className="text-[12px] font-semibold text-[var(--text-primary)]">
                          {item.label}
                        </span>
                        <span className="ml-2 text-[11px] text-[var(--text-muted)]">
                          {item.paidLabel}
                        </span>
                        <div className="text-[11px] text-[var(--text-muted)] leading-snug">
                          {item.note}
                        </div>
                      </div>
                      <div className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-[var(--accent-champagne)]">
                        {item.entitledDays} days
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  <p>
                    <strong className="text-[var(--text-secondary)]">Balance Rule:</strong>{' '}
                    {offer.leave.deductionRule}
                  </p>
                  <p>
                    <strong className="text-[var(--text-secondary)]">Accrual Cadence:</strong>{' '}
                    {offer.leave.accrualSchedule ??
                      'Not configured in current rule pack (monthly vs. upfront pending HR ratification).'}
                  </p>
                  <p>
                    <strong className="text-[var(--text-secondary)]">Carry-Over / Expiration:</strong>{' '}
                    {offer.leave.carryOverExpiryRule ??
                      'Not configured in current rule pack (pending HR ratification).'}
                  </p>
                </div>
              </AccordionSection>

              {/* Section 9: Performance & Career Progression */}
              <AccordionSection
                id="txt-policy-performance"
                icon={Award}
                title="PERFORMANCE & CAREER PROGRESSION"
                subtitle="Non-monetary Performance Points · transparent merit tiers & promotion path"
                expanded={expandedSections.performance}
                onToggle={() => toggleSection('performance')}
              >
                <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                  <DataRow
                    label="Next Promotion Milestone"
                    value={
                      offer.performance.nextLevelTitle
                        ? `${offer.performance.nextLevelTitle} (${offer.performance.nextLevelRequiredShifts} completed shifts)`
                        : 'Maximum rank attained'
                    }
                  />
                  <DataRow
                    label="Formal Review Threshold"
                    value={`Weighted score ≥ ${offer.performance.formalReviewPassScore} / 100`}
                    mono
                  />
                  <DataRow
                    label="Shift Experience Grant"
                    value={`+${offer.performance.xpPerShift} XP / completed shift`}
                    mono
                  />
                  <DataRow
                    label="Monetary Rule"
                    value="Performance Points NEVER convert directly to USD"
                  />
                </div>
                <div className="mt-3.5 border-t border-[var(--border-subtle)] pt-3">
                  <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)] mb-2">
                    Merit Rating Tiers (applied to future shifts only)
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {offer.performance.meritTiers.map((tier) => (
                      <div
                        key={tier.label}
                        className="border border-[var(--border-subtle)] px-2.5 py-2"
                      >
                        <div className="text-[11px] font-semibold text-[var(--accent-champagne)]">
                          {tier.label}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                          ≥ {tier.minAvgPoints} pts · +{tier.bonusPct}%
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  Achievements and rank milestones record career progress only; they never mint or
                  disburse unauthorized currency.
                </p>
              </AccordionSection>

              {/* Section 10: Employment Terms & Conditions */}
              <AccordionSection
                id="txt-policy-terms"
                icon={Scale}
                title="EMPLOYMENT TERMS & CONDITIONS"
                subtitle="10 numbered corporate policies & simulation disclosure"
                expanded={expandedSections.terms}
                onToggle={() => toggleSection('terms')}
              >
                <ol className="space-y-3">
                  {EMPLOYMENT_POLICIES.map((policy) => (
                    <li
                      key={policy.number}
                      className="border-b border-[var(--border-subtle)] pb-2.5 last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--accent-gold)]">
                          {policy.number}.
                        </span>
                        <span className="text-[12px] font-semibold text-[var(--accent-champagne)]">
                          {policy.title}
                        </span>
                      </div>
                      <p className="mt-1 pl-6 text-[11px] sm:text-[12px] leading-relaxed text-[var(--text-secondary)]">
                        {policy.body}
                      </p>
                    </li>
                  ))}
                </ol>

                <div className="mt-4 border-t border-[var(--border-gold)]/50 pt-3 space-y-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
                  <p>
                    <strong className="text-[var(--text-secondary)]">Beyond Vigintillion Simulation Disclosure:</strong>{' '}
                    TWENTY 8 (TXT) is a deterministic economic simulation entity within Beyond
                    Vigintillion. Payroll presets, tax/social withholdings, and work rules are
                    game-balancing parameters — not statutory wages, tax filings, or legal advice.
                  </p>
                  {offer.configurationNotices.length > 0 ? (
                    <div className="border-l-2 border-[var(--accent-gold)]/60 pl-3 pt-0.5 space-y-1">
                      <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--accent-gold-soft)]">
                        Pending Configuration &amp; Reconciliation Disclosures
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {offer.configurationNotices.map((notice) => (
                          <li key={notice}>{notice}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </AccordionSection>
            </div>

            {/* Signatory Line */}
            <div className="flex items-center justify-between gap-3 border-t border-[var(--border-gold)]/60 pt-3.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--accent-champagne)]">
                  Human Resources Department
                </div>
                <div className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  {offer.companyName} ({offer.companyAbbreviation}) · {offer.department} Division
                </div>
              </div>
              <ShieldCheck
                className="h-6 w-6 shrink-0 text-[var(--accent-gold)]"
                aria-hidden="true"
              />
            </div>

            {/* Section 11: Acceptance Declaration */}
            <section
              ref={declarationRef}
              aria-labelledby="section-acceptance-declaration"
              className={`border p-3.5 sm:p-4 transition-colors ${
                activeError
                  ? 'border-[var(--led-critical)]/80 bg-[var(--led-critical)]/5'
                  : termsAccepted
                    ? 'border-[var(--border-gold)] bg-[var(--accent-gold)]/5'
                    : 'border-[var(--border-gold)]/60 bg-[var(--bg-inset)]'
              }`}
            >
              <h4
                id="section-acceptance-declaration"
                className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--accent-gold)]"
              >
                ACCEPTANCE DECLARATION
              </h4>
              <label className="mt-2.5 flex items-start gap-3 cursor-pointer select-none">
                <input
                  ref={checkboxRef}
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => handleToggleDeclaration(e.target.checked)}
                  disabled={isBusy}
                  data-testid="txt-offer-declaration-checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[#D4AF37] cursor-pointer"
                />
                <span className="text-[12px] sm:text-[13px] leading-relaxed text-[var(--text-primary)]">
                  I, <strong className="text-[var(--accent-champagne)]">{displayName}</strong>, have
                  reviewed this Official Employment Offer (Ref:{' '}
                  <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-[var(--accent-gold-soft)]">
                    {offer.offerReferenceNumber}
                  </span>
                  ), including the Appointment Details, dual-track Compensation &amp; Payroll
                  disclosures, Working Schedule, and Employment Terms &amp; Conditions. I understand
                  that compensation is credited solely to my Personal Savings account and that
                  accepting this appointment does not disburse an immediate salary payout.
                </span>
              </label>

              {activeError ? (
                <div
                  role="alert"
                  data-testid="txt-offer-error"
                  className="mt-2.5 flex items-start gap-2 text-[12px] leading-snug text-[var(--led-critical)]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{activeError}</span>
                </div>
              ) : null}
            </section>
          </div>

          {/* Section 12: Persistent Accept Appointment Footer */}
          <footer className="shrink-0 border-t border-[var(--border-gold)] bg-[var(--bg-surface)] px-4 py-3 sm:px-7 sm:py-4">
            {activeError ? (
              <div
                aria-live="polite"
                data-testid="txt-offer-footer-error"
                className="mb-2 flex items-center gap-1.5 text-[11px] leading-snug text-[var(--led-critical)]"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{activeError}</span>
              </div>
            ) : null}
            <LuxuryButton
              type="button"
              variant="gold"
              size="lg"
              disabled={isBusy}
              onClick={handleAcceptClick}
              data-testid="txt-accept-appointment-btn"
              className="w-full min-h-11 sm:min-h-12"
            >
              {isBusy ? (
                <span>Processing Appointment…</span>
              ) : (
                <>
                  <span>Accept Appointment</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </LuxuryButton>
          </footer>
        </LuxuryGlassCard>
      </div>
    </OverlayPortal>
  );
}

export function AppointmentConfirmationModal({
  details,
  onContinue,
}: AppointmentConfirmationModalProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  const [logoError, setLogoError] = useState(false);

  useOverlayFocus({
    open: true,
    containerRef: dialogRef,
    trapFocus: true,
    restoreFocus: false,
  });

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[96] flex items-center justify-center bg-black/88 p-3 sm:p-5 safe-pt safe-pb">
        <LuxuryGlassCard
          as="section"
          ref={dialogRef}
          variant="gold"
          role="dialog"
          aria-modal="true"
          aria-labelledby="txt-appointment-confirmed-title"
          data-testid="txt-appointment-confirmation-modal"
          tabIndex={-1}
          className="w-full max-w-xl text-[var(--text-primary)] shadow-[0_30px_100px_rgba(0,0,0,0.72)]"
          contentClassName="relative flex max-h-[min(90dvh,680px)] flex-col overflow-hidden"
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 bg-gradient-to-r from-transparent via-[var(--accent-gold)] to-transparent" />

          <header className="shrink-0 flex items-center justify-between gap-3 border-b border-[var(--border-gold)] px-5 py-4 sm:px-7">
            <div className="min-w-0">
              <div className="text-[10px] uppercase tracking-[0.22em] text-[var(--accent-gold)]">
                TWENTY 8 · HUMAN RESOURCES
              </div>
              <h2
                id="txt-appointment-confirmed-title"
                className="mt-0.5 text-lg sm:text-xl font-semibold tracking-wide text-[var(--accent-champagne)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Appointment Confirmed
              </h2>
            </div>
            {!logoError ? (
              <img
                src={APP_LOGO_PATH}
                alt="Beyond Vigintillion"
                width={52}
                height={52}
                decoding="async"
                onError={() => setLogoError(true)}
                className="h-12 w-12 aspect-square shrink-0 object-contain select-none"
              />
            ) : (
              <span
                aria-hidden="true"
                className="text-gold-metallic shrink-0 text-lg font-semibold tracking-[0.14em]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                BV
              </span>
            )}
          </header>

          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 sm:px-7 space-y-4">
            <div className="flex items-start gap-3 border border-[var(--border-gold)]/70 bg-[var(--accent-gold)]/5 p-3.5">
              <Check className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-gold)]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent-champagne)]">
                  ACTIVE EMPLOYEE
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  Your official employment record has been activated and synchronized with HR
                  workforce policies and leave entitlements.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-3.5 border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-4 sm:grid-cols-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  Permanent Employee ID
                </div>
                <div className="mt-0.5 whitespace-nowrap font-mono text-[12px] font-semibold tabular-nums text-[var(--accent-champagne)]">
                  {details.employeeId}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                  Offer Reference
                </div>
                <div className="mt-0.5 whitespace-nowrap font-mono text-[12px] font-medium tabular-nums text-[var(--text-primary)]">
                  {details.offerReferenceNumber}
                </div>
              </div>
              <DataRow
                label="Effective Date"
                value={formatDocumentDate(details.effectiveDate)}
                mono
              />
              <DataRow
                label="Current Position"
                value={`${details.positionTitle} · ${details.gradeLabel}`}
              />
              <DataRow label="Department" value={details.department} />
              <DataRow label="Reporting Manager" value={details.reportingManagerName} />
            </div>

            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              Financial note: Acceptance produces zero immediate salary payout. Compensation will
              be earned through completed shifts and credited exclusively to your Personal Savings
              account.
            </p>
          </div>

          <footer className="shrink-0 border-t border-[var(--border-gold)] bg-[var(--bg-surface)] px-5 py-3.5 sm:px-7">
            <LuxuryButton
              type="button"
              variant="gold"
              size="lg"
              onClick={onContinue}
              data-testid="txt-confirmation-continue-btn"
              className="w-full min-h-11"
            >
              Continue to Operations <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </LuxuryButton>
          </footer>
        </LuxuryGlassCard>
      </div>
    </OverlayPortal>
  );
}
