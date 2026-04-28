-- ============================================================
-- OPTIMAT — Schema v2
-- Phase 3 / Migration 0002 — Auth, profiles, material images, RLS
-- ============================================================
-- Apply via Supabase Dashboard → SQL Editor → New query → paste → Run.
-- Idempotent.
-- ============================================================


-- ------------------------------------------------------------
-- profiles — 1:1 with auth.users, holds role
-- ------------------------------------------------------------
create table if not exists public.profiles (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  display_name text,
  role        text not null default 'viewer'
              check (role in ('admin','editor','viewer')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

-- Auto-create profile when a new auth.user is inserted.
-- New users default to 'viewer'; admin must promote them.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (user_id, email)
  values (new.id, new.email)
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists trg_auth_user_created on auth.users;
create trigger trg_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Helper: caller's role (security definer to read profiles inside RLS).
create or replace function public.current_role()
returns text language sql security definer stable set search_path = public as $$
  select role from public.profiles where user_id = auth.uid();
$$;

create or replace function public.is_editor()
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce(public.current_role() in ('admin','editor'), false);
$$;

create or replace function public.is_admin()
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce(public.current_role() = 'admin', false);
$$;


-- ------------------------------------------------------------
-- material_images — N images per material, sorted
-- ------------------------------------------------------------
create table if not exists public.material_images (
  id            uuid primary key default gen_random_uuid(),
  material_id   uuid not null references public.materials(id) on delete cascade,
  storage_path  text not null,                          -- bucket key, e.g. "uuid/uuid.webp"
  alt_text      text,
  sort_order    int  not null default 0,
  created_at    timestamptz not null default now()
);

create index if not exists idx_material_images_material on public.material_images(material_id);
create index if not exists idx_material_images_sort on public.material_images(material_id, sort_order);


-- ------------------------------------------------------------
-- materials.main_image_id — points at one of the rows above
-- ------------------------------------------------------------
alter table public.materials
  add column if not exists main_image_id uuid
    references public.material_images(id) on delete set null;


-- ============================================================
-- Views (rebuild to surface main image path)
-- ============================================================
drop view if exists public.materials_with_uid cascade;

create view public.materials_with_uid as
select
  m.*,
  concat(m.category_code, '-', m.serial)  as catalog_uid,
  c.name_en                               as category_name_en,
  c.name_ko                               as category_name_ko,
  b.name                                  as brand_name,
  u.display                               as default_unit_display,
  mi.storage_path                         as main_image_path
from public.materials m
join public.categories c on c.code = m.category_code
left join public.brands b on b.id = m.brand_id
left join public.units  u on u.code = m.default_unit_code
left join public.material_images mi on mi.id = m.main_image_id;

-- recreate the BOQ view (cascade dropped it via materials_with_uid? no — independent;
--   recreate just in case clients depend on it being current)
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
-- RLS — tighten Phase 1 policies. Read remains public.
--   write requires editor+ (admin or editor).
-- ============================================================

-- profiles
alter table public.profiles enable row level security;
drop policy if exists "profiles_self_read"   on public.profiles;
drop policy if exists "profiles_admin_read"  on public.profiles;
drop policy if exists "profiles_admin_write" on public.profiles;

-- Each authenticated user can read their own row.
create policy "profiles_self_read" on public.profiles
  for select to authenticated using (user_id = auth.uid());

-- Admins can read all profiles.
create policy "profiles_admin_read" on public.profiles
  for select to authenticated using (public.is_admin());

-- Admins can update/insert/delete profiles.
create policy "profiles_admin_write" on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());


-- Catalog tables: SELECT for everyone, write for editor+.
do $$
declare t text;
begin
  for t in select unnest(array[
    'categories','brands','suppliers','projects','units',
    'materials','boq_items','material_images'
  ])
  loop
    -- already SELECT policy from migration 0001, but recreate for material_images
    execute format(
      'alter table public.%I enable row level security; '
      'drop policy if exists "anon_select"  on public.%I; '
      'drop policy if exists "editor_write" on public.%I; '
      'create policy "anon_select"  on public.%I for select to anon, authenticated using (true); '
      'create policy "editor_write" on public.%I for all   to authenticated using (public.is_editor()) with check (public.is_editor());',
      t, t, t, t, t
    );
  end loop;
end $$;


-- ============================================================
-- Storage bucket: material-images (public read, editor write)
-- ============================================================

-- Create bucket if it doesn't exist. public=true → SELECT works without auth.
insert into storage.buckets (id, name, public)
values ('material-images', 'material-images', true)
on conflict (id) do update set public = excluded.public;

-- Policies on storage.objects must be scoped to bucket_id.
drop policy if exists "material_images_anon_read"   on storage.objects;
drop policy if exists "material_images_editor_write" on storage.objects;
drop policy if exists "material_images_editor_update" on storage.objects;
drop policy if exists "material_images_editor_delete" on storage.objects;

create policy "material_images_anon_read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'material-images');

create policy "material_images_editor_write"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'material-images' and public.is_editor());

create policy "material_images_editor_update"
  on storage.objects for update to authenticated
  using (bucket_id = 'material-images' and public.is_editor())
  with check (bucket_id = 'material-images' and public.is_editor());

create policy "material_images_editor_delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'material-images' and public.is_editor());


-- ============================================================
-- Promote first user to admin (run manually after first login):
--   update public.profiles set role = 'admin' where email = 'arch.hjhan@gmail.com';
-- ============================================================
