-- Adds the six digit email code check to refund requests. Run once in the Supabase SQL editor.
alter table cases add column if not exists otp_hash text;
alter table cases add column if not exists otp_expires_at timestamptz;
alter table cases add column if not exists otp_attempts int not null default 0;
alter table cases add column if not exists otp_sent_at timestamptz;
alter table cases add column if not exists verified_at timestamptz;
