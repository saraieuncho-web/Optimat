-- ============================================================
-- OPTIMAT — Schema v3
-- Phase 4 / Migration 0003 — status, price split, candidate flow
-- ============================================================
-- Apply via Supabase Dashboard → SQL Editor → New query → paste → Run.
-- Idempotent: safe to re-run.
-- ============================================================


-- ------------------------------------------------------------
-- materials.status — draft / catalog / archived
--   draft    : 후보 자재 (검토용 임시 등록)
--   catalog  : 정식 카탈로그 (browse에 노출)
--   archived : 사용 중단 (감춰짐)
-- ------------------------------------------------------------
alter table public.materials
  add column if not exists status text not null default 'catalog';

-- check constraint은 멱등 처리 위해 conditional add
do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'materials_status_check'
  ) then
    alter table public.materials
      add constraint materials_status_check
      check (status in ('draft','catalog','archived'));
  end if;
end $$;

create index if not exists idx_materials_status on public.materials(status);


-- ------------------------------------------------------------
-- price split:
--   default_unit_price_vnd → internal_price_vnd (rename)
--   markup_percent (신규, default 0)
--   public_price_vnd (view 계산값)
-- ------------------------------------------------------------
do $$ begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='materials'
      and column_name='default_unit_price_vnd'
  ) then
    alter table public.materials
      rename column default_unit_price_vnd to internal_price_vnd;
  end if;
end $$;

alter table public.materials
  add column if not exists markup_percent numeric(5,2) not null default 0;

do $$ begin
  if not exists (
    select 1 from pg_constraint where conname = 'materials_markup_check'
  ) then
    alter table public.materials
      add constraint materials_markup_check
      check (markup_percent >= -100 and markup_percent <= 999);
  end if;
end $$;


-- ------------------------------------------------------------
-- materials_with_uid view — 재구성
--   * status, internal_price_vnd, markup_percent, public_price_vnd
--   * main_image_path 유지 (0002)
-- ------------------------------------------------------------
drop view if exists public.materials_with_uid cascade;

create view public.materials_with_uid as
select
  m.id,
  m.category_code,
  m.serial,
  m.brand_id,
  m.code,
  m.description,
  m.default_unit_code,
  m.internal_price_vnd,
  m.markup_percent,
  case
    when m.internal_price_vnd is null then null
    else round(m.internal_price_vnd * (1 + m.markup_percent/100.0), 0)
  end                                            as public_price_vnd,
  m.default_grade,
  m.version,
  m.properties,
  m.is_negotiable,
  m.status,
  m.main_image_id,
  m.created_at,
  m.updated_at,
  concat(m.category_code, '-', m.serial)         as catalog_uid,
  c.name_en                                      as category_name_en,
  c.name_ko                                      as category_name_ko,
  b.name                                         as brand_name,
  u.display                                      as default_unit_display,
  mi.storage_path                                as main_image_path
from public.materials m
join public.categories c on c.code = m.category_code
left join public.brands b on b.id = m.brand_id
left join public.units  u on u.code = m.default_unit_code
left join public.material_images mi on mi.id = m.main_image_id;


-- ------------------------------------------------------------
-- boq_items_with_uid — recreate to keep clients consistent
-- ------------------------------------------------------------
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
-- RLS — 기존 정책이 materials 테이블 단위라 새 컬럼은 자동 포함.
-- 추가 작업 없음.
-- ============================================================
