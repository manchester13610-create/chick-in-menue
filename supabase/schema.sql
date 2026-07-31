-- Check-In production database schema
-- Run this file in Supabase SQL Editor first.

create extension if not exists pgcrypto;

create table if not exists public.settings (
  id text primary key default 'main',
  name text not null default 'Check-In Restaurant',
  brand_ar text not null default 'تشيك إن',
  whatsapp_phone text not null default '',
  currency text not null default 'جنيه',
  unknown_delivery_text text not null default 'يحددها العامل حسب المنطقة',
  final_total_text text not null default 'يتم تأكيده من المطعم',
  payment_note text not null default 'الدفع عند الاستلام',
  address_hint text,
  updated_at timestamptz not null default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  description text,
  image_url text,
  old_price numeric(10,2),
  badge text,
  spice_required boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products(id) on delete cascade,
  name text not null,
  price numeric(10,2) not null check (price >= 0),
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.delivery_areas (
  id text primary key,
  name text not null,
  fee numeric(10,2),
  is_pickup boolean not null default false,
  is_other boolean not null default false,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists set_settings_updated_at on public.settings;
create trigger set_settings_updated_at before update on public.settings
for each row execute function public.set_updated_at();

drop trigger if exists set_categories_updated_at on public.categories;
create trigger set_categories_updated_at before update on public.categories
for each row execute function public.set_updated_at();

drop trigger if exists set_products_updated_at on public.products;
create trigger set_products_updated_at before update on public.products
for each row execute function public.set_updated_at();

drop trigger if exists set_product_variants_updated_at on public.product_variants;
create trigger set_product_variants_updated_at before update on public.product_variants
for each row execute function public.set_updated_at();

drop trigger if exists set_delivery_areas_updated_at on public.delivery_areas;
create trigger set_delivery_areas_updated_at before update on public.delivery_areas
for each row execute function public.set_updated_at();

alter table public.settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.delivery_areas enable row level security;

-- Public site can read active menu data.
drop policy if exists "public read settings" on public.settings;
create policy "public read settings" on public.settings for select using (true);

drop policy if exists "public read active categories" on public.categories;
create policy "public read active categories" on public.categories for select using (is_active = true or auth.role() = 'authenticated');

drop policy if exists "public read active products" on public.products;
create policy "public read active products" on public.products for select using (is_active = true or auth.role() = 'authenticated');

drop policy if exists "public read active variants" on public.product_variants;
create policy "public read active variants" on public.product_variants for select using (is_active = true or auth.role() = 'authenticated');

drop policy if exists "public read active areas" on public.delivery_areas;
create policy "public read active areas" on public.delivery_areas for select using (is_active = true or auth.role() = 'authenticated');

-- Admin dashboard: any authenticated Supabase user can manage data.
-- Important: create only restaurant admin users and disable public signups.
drop policy if exists "authenticated manage settings" on public.settings;
create policy "authenticated manage settings" on public.settings for all to authenticated using (true) with check (true);

drop policy if exists "authenticated manage categories" on public.categories;
create policy "authenticated manage categories" on public.categories for all to authenticated using (true) with check (true);

drop policy if exists "authenticated manage products" on public.products;
create policy "authenticated manage products" on public.products for all to authenticated using (true) with check (true);

drop policy if exists "authenticated manage variants" on public.product_variants;
create policy "authenticated manage variants" on public.product_variants for all to authenticated using (true) with check (true);

drop policy if exists "authenticated manage areas" on public.delivery_areas;
create policy "authenticated manage areas" on public.delivery_areas for all to authenticated using (true) with check (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menu-images', 'menu-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Public can view uploaded menu images.
drop policy if exists "public read menu images" on storage.objects;
create policy "public read menu images" on storage.objects
for select using (bucket_id = 'menu-images');

-- Logged-in dashboard users can upload/update/delete images.
drop policy if exists "authenticated upload menu images" on storage.objects;
create policy "authenticated upload menu images" on storage.objects
for insert to authenticated with check (bucket_id = 'menu-images');

drop policy if exists "authenticated update menu images" on storage.objects;
create policy "authenticated update menu images" on storage.objects
for update to authenticated using (bucket_id = 'menu-images') with check (bucket_id = 'menu-images');

drop policy if exists "authenticated delete menu images" on storage.objects;
create policy "authenticated delete menu images" on storage.objects
for delete to authenticated using (bucket_id = 'menu-images');
