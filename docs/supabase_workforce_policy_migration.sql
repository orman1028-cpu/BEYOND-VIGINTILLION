-- ============================================================================
-- BEYOND VIGINTILLION — TWENTY 8 CORPORATE WORKFORCE & MULTIPLE INCOME POLICY
-- Additive Supabase Migration Specification (Blueprint v1.0)
-- Aligned to existing command/event sync RPCs:
--   bv_register_device, bv_enqueue_command, bv_pull_sync_events, bv_ack_sync_events
--
-- NOTE: This file is a reviewable SQL specification for the authoritative
-- Supabase backend. It does NOT create Neon/parallel databases and does NOT
-- alter BMA genesis or monetary issuance tables.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Employment Contracts (Effective-dated, PKWTT/PKWT/Vendor/Agency/Contractor)
create table if not exists public.txt_employment_contracts (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  employee_code text not null,
  contract_code text not null,
  employer_of_record text not null default 'TWENTY 8 Global Holdings (TXT)',
  worker_class text not null check (worker_class in ('DIRECT_EMPLOYEE', 'EXTENDED_WORKFORCE')),
  contract_type text not null check (contract_type in ('PKWTT', 'PKWT', 'VENDOR', 'AGENCY', 'CONTRACTOR')),
  lifecycle_state text not null check (
    lifecycle_state in (
      'CANDIDATE', 'OFFERED', 'ACCEPTED', 'PREHIRE', 'ACTIVE',
      'NOTICE_PERIOD', 'OFFBOARDING', 'RESIGNED', 'TERMINATED',
      'CONTRACT_ENDED', 'WITHDRAWN'
    )
  ),
  jurisdiction_id text not null check (jurisdiction_id in ('GLOBAL-REF', 'ID-JKT', 'US')),
  career_level integer not null check (career_level >= 1 and career_level <= 9),
  position_title text not null,
  department_id text not null,
  weekly_hours integer not null check (weekly_hours > 0 and weekly_hours <= 40),
  probation_months integer not null default 0 check (probation_months >= 0 and probation_months <= 3),
  base_salary_monthly_usd bigint not null check (base_salary_monthly_usd >= 0),
  fixed_allowance_monthly_usd bigint not null default 0 check (fixed_allowance_monthly_usd >= 0),
  notice_days integer not null default 30 check (notice_days >= 0),
  service_bond_active boolean not null default false,
  effective_from timestamptz not null,
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  constraint txt_pkwt_no_probation check (contract_type <> 'PKWT' or probation_months = 0),
  constraint txt_pkwt_end_date check (contract_type <> 'PKWT' or (effective_to is not null and effective_to > effective_from)),
  constraint txt_base_share_75pct check (
    (base_salary_monthly_usd + fixed_allowance_monthly_usd) = 0
    or (base_salary_monthly_usd * 100) >= ((base_salary_monthly_usd + fixed_allowance_monthly_usd) * 75)
  ),
  unique (player_id, contract_code)
);

-- 2. Leave Requests & Audit Ledger (balance deducted ONLY on approval)
create table if not exists public.txt_leave_requests (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  contract_id uuid not null references public.txt_employment_contracts(id),
  idempotency_key text not null unique,
  leave_type text not null check (
    leave_type in ('annual', 'sick', 'emergency', 'personal', 'maternity', 'paternity', 'bereavement', 'unpaid', 'long_rest')
  ),
  start_date date not null,
  end_date date not null,
  days integer not null check (days > 0),
  status text not null check (status in ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'TAKEN', 'CANCELLED')),
  reason text not null,
  approver_role text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

-- 3. Digital Overtime Orders (written order + employee consent + manager approval)
create table if not exists public.txt_overtime_orders (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  contract_id uuid not null references public.txt_employment_contracts(id),
  idempotency_key text not null unique,
  work_date date not null,
  hours_requested numeric(4,2) not null check (hours_requested > 0 and hours_requested <= 4),
  issued_by_manager boolean not null default true,
  employee_consented boolean not null default false,
  manager_approved boolean not null default false,
  calculated_overtime_pay_usd bigint not null check (calculated_overtime_pay_usd >= 0),
  status text not null check (status in ('DRAFT', 'PENDING_CONSENT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PAID')),
  rule_citation text not null,
  created_at timestamptz not null default now(),
  constraint txt_overtime_requires_consent check (not manager_approved or employee_consented)
);

-- 4. Payroll Runs (Whole USD, idempotent, funding failure retains liability)
create table if not exists public.txt_payroll_runs (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  contract_id uuid not null references public.txt_employment_contracts(id),
  period_key text not null,
  idempotency_key text not null unique,
  status text not null check (status in ('OPEN', 'CALCULATED', 'REVIEWED', 'APPROVED', 'PAID', 'FUNDING_FAILED', 'RECONCILED', 'REVERSED')),
  base_salary_usd bigint not null check (base_salary_usd >= 0),
  fixed_allowance_usd bigint not null default 0 check (fixed_allowance_usd >= 0),
  variable_allowance_usd bigint not null default 0 check (variable_allowance_usd >= 0),
  overtime_pay_usd bigint not null default 0 check (overtime_pay_usd >= 0),
  bonus_usd bigint not null default 0 check (bonus_usd >= 0),
  gross_cash_usd bigint not null check (gross_cash_usd >= 0),
  statutory_deductions_usd bigint not null default 0 check (statutory_deductions_usd >= 0),
  authorized_deductions_usd bigint not null default 0 check (authorized_deductions_usd >= 0),
  net_pay_usd bigint not null check (net_pay_usd >= 0),
  non_cash_equity_units bigint not null default 0 check (non_cash_equity_units >= 0),
  unpaid_liability_usd bigint not null default 0 check (unpaid_liability_usd >= 0),
  payment_reference text,
  journal_transaction_id text,
  created_at timestamptz not null default now(),
  unique (player_id, period_key)
);

-- 5. Outside Business Disclosures & Conflict-of-Interest Cases (Green/Amber/Red)
create table if not exists public.txt_outside_business_disclosures (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  idempotency_key text not null unique,
  entity_id text not null,
  entity_name text not null,
  industry text not null,
  ownership_pct numeric(5,2) not null check (ownership_pct >= 0 and ownership_pct <= 100),
  role text not null check (role in ('PASSIVE_INVESTOR', 'ACTIVE_OWNER', 'DIRECTOR', 'ADVISER', 'OPERATOR')),
  weekly_hours integer not null default 0 check (weekly_hours >= 0),
  employer_relation text not null check (employer_relation in ('NONE', 'VENDOR', 'CUSTOMER', 'PARTNER', 'COMPETITOR', 'GRANT_RECIPIENT')),
  has_procurement_influence boolean not null default false,
  uses_employer_assets boolean not null default false,
  competes_with_employer boolean not null default false,
  risk_tier text not null check (risk_tier in ('GREEN', 'AMBER', 'RED')),
  status text not null check (status in ('SUBMITTED', 'TRIAGE', 'ASSESSMENT', 'CLEARED', 'CLEARED_WITH_CONTROLS', 'RECUSAL', 'PROHIBITED', 'CLOSED')),
  recusal_required boolean not null default false,
  mitigation_notes text not null default '',
  next_review_date date,
  created_at timestamptz not null default now()
);

-- 6. Resignation & Offboarding Cases (Preserves private assets & businesses)
create table if not exists public.txt_resignation_cases (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null,
  contract_id uuid not null references public.txt_employment_contracts(id),
  idempotency_key text not null unique,
  kind text not null check (kind in ('PRE_START_WITHDRAWAL', 'PKWTT_RESIGNATION', 'PKWT_EARLY_TERMINATION', 'MUTUAL_SEPARATION')),
  reason text not null,
  notice_days_required integer not null default 30,
  legal_review_required boolean not null default false,
  early_release_status text not null check (early_release_status in ('NOT_REQUESTED', 'PENDING', 'APPROVED', 'REJECTED')),
  final_settlement_usd bigint not null default 0 check (final_settlement_usd >= 0),
  preserves_private_assets boolean not null default true check (preserves_private_assets = true),
  status text not null check (status in ('SUBMITTED', 'NOTICE_PERIOD', 'LEGAL_REVIEW', 'OFFBOARDING', 'COMPLETED', 'WITHDRAWN')),
  submitted_at timestamptz not null default now(),
  effective_exit_at timestamptz not null
);

-- Indexes
create index if not exists idx_txt_contracts_player on public.txt_employment_contracts(player_id, lifecycle_state);
create index if not exists idx_txt_leave_player on public.txt_leave_requests(player_id, status);
create index if not exists idx_txt_overtime_player on public.txt_overtime_orders(player_id, status);
create index if not exists idx_txt_payroll_player on public.txt_payroll_runs(player_id, period_key);
create index if not exists idx_txt_disclosures_player on public.txt_outside_business_disclosures(player_id, risk_tier);
create index if not exists idx_txt_resign_player on public.txt_resignation_cases(player_id, status);

-- Row Level Security (player owns reads; sensitive approvals executed server-side)
alter table public.txt_employment_contracts enable row level security;
alter table public.txt_leave_requests enable row level security;
alter table public.txt_overtime_orders enable row level security;
alter table public.txt_payroll_runs enable row level security;
alter table public.txt_outside_business_disclosures enable row level security;
alter table public.txt_resignation_cases enable row level security;

create policy txt_contracts_select_own on public.txt_employment_contracts for select using (auth.uid() = player_id);
create policy txt_leave_select_own on public.txt_leave_requests for select using (auth.uid() = player_id);
create policy txt_overtime_select_own on public.txt_overtime_orders for select using (auth.uid() = player_id);
create policy txt_payroll_select_own on public.txt_payroll_runs for select using (auth.uid() = player_id);
create policy txt_disclosures_select_own on public.txt_outside_business_disclosures for select using (auth.uid() = player_id);
create policy txt_resign_select_own on public.txt_resignation_cases for select using (auth.uid() = player_id);
