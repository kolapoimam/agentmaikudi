-- Mai Kudi database. Paste this whole file into the Supabase SQL editor and run it once.

create table if not exists settings (
  id int primary key default 1 check (id = 1),
  mode text not null default 'sandbox' check (mode in ('sandbox', 'live')),
  paused boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into settings (id) values (1) on conflict (id) do nothing;

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  mode text not null check (mode in ('sandbox', 'live')),
  name text not null,
  email text not null,
  amount numeric(14, 2) not null,
  currency text not null default 'NGN',
  status text not null default 'pending',
  checkout_id text unique,
  charge_id text,
  receipt_sent boolean not null default false,
  refund_id text,
  refund_ref text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index if not exists payments_created_idx on payments (created_at desc);
create index if not exists payments_refund_idx on payments (refund_id);

create table if not exists cases (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  payment_ref text not null,
  mode text not null check (mode in ('sandbox', 'live')),
  email text not null,
  reason text not null,
  status text not null default 'received',
  decision text,
  explanation text,
  amount numeric(14, 2),
  otp_hash text,
  otp_expires_at timestamptz,
  otp_attempts int not null default 0,
  otp_sent_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists cases_created_idx on cases (created_at desc);
create index if not exists cases_payment_idx on cases (payment_ref);

create table if not exists case_steps (
  id bigserial primary key,
  case_id uuid not null references cases (id) on delete cascade,
  kind text not null,
  title text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists case_steps_case_idx on case_steps (case_id, id);

create table if not exists webhook_events (
  id text primary key,
  received_at timestamptz not null default now()
);

-- Only the server (service role key) reads and writes. No public access.
alter table settings enable row level security;
alter table payments enable row level security;
alter table cases enable row level security;
alter table case_steps enable row level security;
alter table webhook_events enable row level security;
