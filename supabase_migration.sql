-- ═══════════════════════════════════════════════════════════════════════════
-- Maritime CRM — WhatsApp Integration Tables
-- Run this in your Supabase SQL editor
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. whatsapp_interactions (audit log of every processed message) ────────
create table if not exists public.whatsapp_interactions (
    id            uuid primary key default gen_random_uuid(),
    sender_name   text,
    sender_phone  text,
    group_name    text,
    message_type  text,          -- cargo_enquiry | vessel_position | rate_indication | general | etc
    summary       text,
    raw_text      text,
    message_time  timestamptz,
    created_at    timestamptz default now()
);

-- ── 2. contacts ────────────────────────────────────────────────────────────
create table if not exists public.contacts (
    id         uuid primary key default gen_random_uuid(),
    phone      text unique,
    name       text,
    company    text,
    role       text,             -- Broker | Charterer | Owner | Operator | Trader
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);

-- ── 3. cargo_enquiries ─────────────────────────────────────────────────────
create table if not exists public.cargo_enquiries (
    id                uuid primary key default gen_random_uuid(),
    vessel_class      text,
    cargo_type        text,
    load_region       text,
    load_port         text,
    discharge_region  text,
    discharge_port    text,
    quantity_mt       numeric,
    laycan_start      date,
    laycan_end        date,
    laycan_raw        text,
    rate_ws           numeric,
    rate_lumpsum      numeric,
    charterer         text,
    broker            text,
    last_cargo        text,
    coating_required  boolean,
    heating_required  boolean,
    status            text default 'Enquiry',  -- Enquiry | On Subjects | Fixed | Failed
    notes             text,
    interaction_id    uuid references public.whatsapp_interactions(id) on delete set null,
    contact_id        uuid references public.contacts(id) on delete set null,
    source_group      text,
    received_at       timestamptz,
    created_at        timestamptz default now()
);

-- ── 4. vessel_positions ────────────────────────────────────────────────────
create table if not exists public.vessel_positions (
    id              uuid primary key default gen_random_uuid(),
    vessel_name     text,
    vessel_class    text,
    open_port       text,
    open_region     text,
    open_date       date,
    open_date_raw   text,
    last_cargo      text,
    owner           text,
    operator        text,
    coated          boolean,
    heated          boolean,
    notes           text,
    interaction_id  uuid references public.whatsapp_interactions(id) on delete set null,
    contact_id      uuid references public.contacts(id) on delete set null,
    source_group    text,
    received_at     timestamptz,
    created_at      timestamptz default now()
);

-- ── 5. rate_indications ────────────────────────────────────────────────────
create table if not exists public.rate_indications (
    id                uuid primary key default gen_random_uuid(),
    vessel_class      text,
    route             text,
    load_region       text,
    discharge_region  text,
    rate_ws           numeric,
    rate_lumpsum      numeric,
    tce_usd_day       numeric,
    notes             text,
    interaction_id    uuid references public.whatsapp_interactions(id) on delete set null,
    source_group      text,
    received_at       timestamptz,
    created_at        timestamptz default now()
);

-- ── Indexes for common lookups ─────────────────────────────────────────────
create index if not exists idx_interactions_message_type on public.whatsapp_interactions(message_type);
create index if not exists idx_interactions_sender       on public.whatsapp_interactions(sender_phone);
create index if not exists idx_cargo_status             on public.cargo_enquiries(status);
create index if not exists idx_cargo_vessel_class       on public.cargo_enquiries(vessel_class);
create index if not exists idx_positions_open_date      on public.vessel_positions(open_date);
create index if not exists idx_contacts_phone           on public.contacts(phone);

-- ── RLS: enable but allow service role full access ─────────────────────────
alter table public.whatsapp_interactions enable row level security;
alter table public.contacts              enable row level security;
alter table public.cargo_enquiries       enable row level security;
alter table public.vessel_positions      enable row level security;
alter table public.rate_indications      enable row level security;

-- Allow anon/authenticated to insert and select (adjust as needed for your RLS setup)
create policy "allow_all_interactions" on public.whatsapp_interactions for all using (true) with check (true);
create policy "allow_all_contacts"     on public.contacts              for all using (true) with check (true);
create policy "allow_all_enquiries"    on public.cargo_enquiries       for all using (true) with check (true);
create policy "allow_all_positions"    on public.vessel_positions      for all using (true) with check (true);
create policy "allow_all_rates"        on public.rate_indications      for all using (true) with check (true);
