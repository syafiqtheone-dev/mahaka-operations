-- ============================================================================
-- BBM OPERATIONS PRO — Supabase schema
-- ----------------------------------------------------------------------------
-- PRIMARY MODEL (used by the app today):
--   The full operational dataset is stored as a single JSONB document in
--   `public.datasets` (id = 'primary'). This keeps the client-side calculation
--   engines (deposit ledger, PUD, containers, reference codes) unchanged while
--   giving the app a cloud source of truth with per-user audit columns.
--
-- OPTIONAL NORMALIZED MODEL (section below, commented reference):
--   A fully relational schema is provided for teams that outgrow the single
--   document. The app does not require it; enabling it is a migration step.
--
-- Run in the Supabase SQL Editor (Dashboard → SQL Editor → New query).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Dataset document table (primary)
-- ---------------------------------------------------------------------------
create table if not exists public.datasets (
  id          text primary key,
  name        text not null default 'BBM Operations Pro',
  data        jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);

comment on table public.datasets is
  'Full BBM Operations dataset (JSON document per workspace). Source of truth for the SPA.';

-- Keep updated_at / updated_by fresh on every write.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  new.updated_by = auth.uid();
  return new;
end;
$$;

drop trigger if exists datasets_set_updated_at on public.datasets;
create trigger datasets_set_updated_at
  before update on public.datasets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Row Level Security — authenticated users only
-- ---------------------------------------------------------------------------
alter table public.datasets enable row level security;

drop policy if exists "datasets read (authenticated)" on public.datasets;
create policy "datasets read (authenticated)"
  on public.datasets for select
  to authenticated
  using (true);

drop policy if exists "datasets insert (authenticated)" on public.datasets;
create policy "datasets insert (authenticated)"
  on public.datasets for insert
  to authenticated
  with check (true);

drop policy if exists "datasets update (authenticated)" on public.datasets;
create policy "datasets update (authenticated)"
  on public.datasets for update
  to authenticated
  using (true)
  with check (true);

-- The single workspace row the app reads/writes.
insert into public.datasets (id, name, data)
values ('primary', 'BBM Operations Pro', '{}'::jsonb)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 3. OPTIONAL normalized relational schema (reference / future migration)
-- ----------------------------------------------------------------------------
-- Uncomment to enable. The SPA keeps using the JSON document; these tables
-- exist for reporting, BI tools, or a future server-side migration.
--
-- create table public.factories (
--   id text primary key, name text not null, code text, status text default 'active'
-- );
-- create table public.buyers (
--   id text primary key, name text not null, code text, company_name text, status text default 'active'
-- );
-- create table public.deliveries (
--   id text primary key,
--   reference_no text unique not null,
--   delivery_code text,
--   sequence_number bigint,
--   date date not null,
--   factory_id text references public.factories(id),
--   buyer_id text references public.buyers(id),
--   truck_plate text,
--   quantity_mt numeric(14,3) not null default 0,
--   status text default 'delivered',
--   created_at timestamptz default now()
-- );
-- create index deliveries_date_idx on public.deliveries (date);
-- create index deliveries_factory_idx on public.deliveries (factory_id);
-- create table public.factory_transactions (
--   id text primary key,
--   reference_no text unique not null,
--   date date not null,
--   factory_id text references public.factories(id),
--   type text not null,           -- deposit | delivery_deduction | adjustment
--   quantity_mt numeric(14,3) not null default 0,
--   unit_price_idr_per_kg numeric(14,2),
--   delivery_id text references public.deliveries(id)
-- );
-- create table public.containers (
--   id text primary key,
--   full_container_number text unique not null,
--   expedition text, origin text, destination text,
--   travel_status text, quarantine_status text, condition text,
--   operational_month text not null,          -- YYYY-MM, never changes
--   completion_date timestamptz
-- );
-- create table public.pud_transactions (
--   id text primary key,
--   reference_no text unique not null,
--   date date not null,
--   factory_id text references public.factories(id),
--   supplier text, quantity_kg numeric(14,2), price_idr_per_kg numeric(14,2),
--   total_value_idr numeric(16,2), payment_status text default 'pending'
-- );
-- alter table public.deliveries enable row level security;
-- alter table public.factory_transactions enable row level security;
-- alter table public.containers enable row level security;
-- alter table public.pud_transactions enable row level security;