-- ============================================================
-- OPTIMAT — Schema v3.1
-- Phase 4 / Migration 0004 — boq_items.contract_date
-- ============================================================
-- Apply via Supabase Dashboard → SQL Editor → New query → paste → Run.
-- Idempotent.
-- ============================================================

alter table public.boq_items
  add column if not exists contract_date date;

-- Recreate boq_items_with_uid so the new column flows into the API/UI.
-- DROP first because `bi.*` now expands to one more column, which shifts
-- existing view columns and PostgreSQL refuses that with "create or replace".
drop view if exists public.boq_items_with_uid cascade;

create view public.boq_items_with_uid as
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
