-- ============================================================
-- OPTIMAT — Schema v1
-- Phase 1 / Migration 0001
-- ============================================================
-- Apply via Supabase Dashboard → SQL Editor → New query → paste → Run.
-- Idempotent: safe to re-run (uses IF NOT EXISTS / DROP IF EXISTS).
-- ============================================================

-- Helper: updated_at auto-touch
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;


-- ------------------------------------------------------------
-- categories — fixed 14 entries (UID prefix)
-- ------------------------------------------------------------
create table if not exists public.categories (
  code           text primary key,
  name_en        text not null,
  name_vi        text,
  name_ko        text,
  display_order  int  not null default 0,
  created_at     timestamptz not null default now()
);

insert into public.categories (code, name_en, name_vi, name_ko, display_order) values
  ('TL', 'Tile',         'Gạch lát',          '타일',        10),
  ('ST', 'Stone',        'Đá',                '석재',        20),
  ('ED', 'Entrance Door','Cửa chính',         '현관문',      30),
  ('WD', 'Window',       'Cửa sổ',            '창호',        40),
  ('ID', 'Interior Door','Cửa nội thất',      '내부문',      50),
  ('FN', 'Furniture',    'Nội thất',          '가구',        60),
  ('WF', 'Flooring',     'Sàn gỗ',            '바닥재',      70),
  ('AL', 'Smart Lock',   'Khóa thông minh',   '스마트락',    80),
  ('PT', 'Paint',        'Sơn',               '도장',        90),
  ('SS', 'Switch/Socket','Công tắc/Ổ cắm',    '스위치/콘센트', 100),
  ('LT', 'Lighting',     'Đèn',               '조명',        110),
  ('SN', 'Sanitary',     'Thiết bị vệ sinh',  '위생기구',    120),
  ('FC', 'Faucet',       'Vòi nước',          '수전',        130),
  ('HR', 'Handrail',     'Tay vịn',           '난간',        140)
on conflict (code) do update
  set name_en = excluded.name_en,
      name_vi = excluded.name_vi,
      name_ko = excluded.name_ko,
      display_order = excluded.display_order;


-- ------------------------------------------------------------
-- brands
-- ------------------------------------------------------------
create table if not exists public.brands (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_brands_updated_at on public.brands;
create trigger trg_brands_updated_at
before update on public.brands
for each row execute function public.touch_updated_at();


-- ------------------------------------------------------------
-- suppliers
-- ------------------------------------------------------------
create table if not exists public.suppliers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  contact     text,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_suppliers_updated_at on public.suppliers;
create trigger trg_suppliers_updated_at
before update on public.suppliers
for each row execute function public.touch_updated_at();


-- ------------------------------------------------------------
-- projects — Vietnam projects (HN, HCM, HP) + named projects (Dragon Castle)
-- ------------------------------------------------------------
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  code        text unique,            -- HN, HCM, HP, DC ... (nullable while pending)
  name        text not null unique,   -- "Dragon Castle"
  location    text,                   -- "Hanoi", "Ho Chi Minh"
  status      text not null default 'active' check (status in ('active','archived')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
before update on public.projects
for each row execute function public.touch_updated_at();


-- ------------------------------------------------------------
-- units — measurement units (m², set, m, ea, ...)
-- ------------------------------------------------------------
create table if not exists public.units (
  code         text primary key,      -- m2, set, m, ea, lm, kg
  display      text not null,         -- "m²", "set", "m", "ea"
  description  text
);

insert into public.units (code, display, description) values
  ('m2',  'm²',  'Square meter'),
  ('m',   'm',   'Meter (linear)'),
  ('ea',  'ea',  'Each / unit'),
  ('set', 'set', 'Set / package'),
  ('lm',  'lm',  'Linear meter'),
  ('kg',  'kg',  'Kilogram'),
  ('l',   'L',   'Liter'),
  ('roll','roll','Roll'),
  ('box', 'box', 'Box / carton')
on conflict (code) do update
  set display = excluded.display,
      description = excluded.description;


-- ------------------------------------------------------------
-- materials — master catalog
--   Identity: (category_code, serial) — e.g. (TL, 001)
--   Properties JSONB holds category-specific fields.
-- ------------------------------------------------------------
create table if not exists public.materials (
  id                       uuid primary key default gen_random_uuid(),
  category_code            text not null references public.categories(code),
  serial                   text not null,
  brand_id                 uuid references public.brands(id),
  code                     text,                           -- vendor SKU
  description              text,
  default_unit_code        text references public.units(code),
  default_unit_price_vnd   numeric(14,2),
  default_grade            text check (default_grade in ('H','M','S','V')),
  version                  text not null default 'V1',
  properties               jsonb not null default '{}'::jsonb,
  is_negotiable            boolean not null default false,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  unique (category_code, serial)
);

create index if not exists idx_materials_category on public.materials(category_code);
create index if not exists idx_materials_brand    on public.materials(brand_id);
create index if not exists idx_materials_props    on public.materials using gin (properties);

drop trigger if exists trg_materials_updated_at on public.materials;
create trigger trg_materials_updated_at
before update on public.materials
for each row execute function public.touch_updated_at();


-- ------------------------------------------------------------
-- boq_items — project-bound usage (M:N projects ↔ materials)
-- ------------------------------------------------------------
create table if not exists public.boq_items (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects(id) on delete cascade,
  material_id     uuid not null references public.materials(id) on delete restrict,
  supplier_id     uuid references public.suppliers(id),
  quantity        numeric(14,2) not null,
  unit_code       text references public.units(code),
  unit_price_vnd  numeric(14,2),
  application     text,                                    -- "Toilet floor & wall"
  remarks         text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists idx_boq_project   on public.boq_items(project_id);
create index if not exists idx_boq_material  on public.boq_items(material_id);
create index if not exists idx_boq_supplier  on public.boq_items(supplier_id);

drop trigger if exists trg_boq_updated_at on public.boq_items;
create trigger trg_boq_updated_at
before update on public.boq_items
for each row execute function public.touch_updated_at();


-- ============================================================
-- Convenience view: catalog UID + full UID (per BOQ context)
-- ============================================================
create or replace view public.materials_with_uid as
select
  m.*,
  concat(m.category_code, '-', m.serial)            as catalog_uid,
  c.name_en                                         as category_name_en,
  c.name_ko                                         as category_name_ko,
  b.name                                            as brand_name,
  u.display                                         as default_unit_display
from public.materials m
join public.categories c on c.code = m.category_code
left join public.brands b on b.id = m.brand_id
left join public.units  u on u.code = m.default_unit_code;


create or replace view public.boq_items_with_uid as
select
  bi.*,
  concat(
    m.category_code, '-', m.serial, '-',
    coalesce(p.code, replace(p.name,' ','')), '-',
    coalesce(m.default_grade,'?'), '-',
    m.version
  )                                                  as full_uid,
  concat(m.category_code, '-', m.serial)             as catalog_uid,
  m.description                                       as material_description,
  m.brand_id,
  b.name                                              as brand_name,
  m.category_code,
  c.name_en                                           as category_name_en,
  p.name                                              as project_name,
  s.name                                              as supplier_name,
  u.display                                           as unit_display
from public.boq_items bi
join public.materials   m on m.id = bi.material_id
join public.categories  c on c.code = m.category_code
left join public.brands b on b.id = m.brand_id
join public.projects    p on p.id = bi.project_id
left join public.suppliers s on s.id = bi.supplier_id
left join public.units  u on u.code = bi.unit_code;


-- ============================================================
-- Row Level Security (RLS) — Phase 1: catalog publicly readable.
-- Phase 3 will tighten with auth roles.
-- ============================================================

alter table public.categories  enable row level security;
alter table public.brands      enable row level security;
alter table public.suppliers   enable row level security;
alter table public.projects    enable row level security;
alter table public.units       enable row level security;
alter table public.materials   enable row level security;
alter table public.boq_items   enable row level security;

-- Anonymous (browser without auth) → SELECT only.
do $$
declare t text;
begin
  for t in select unnest(array[
    'categories','brands','suppliers','projects','units','materials','boq_items'
  ])
  loop
    execute format(
      'drop policy if exists "anon_select" on public.%I; '
      'create policy "anon_select" on public.%I '
      'for select to anon, authenticated using (true);',
      t, t
    );
  end loop;
end $$;

-- service_role bypasses RLS automatically. No additional policies needed.
-- ============================================================
