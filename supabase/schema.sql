-- ============================================================
-- Souqna (سوقنا) marketplace schema
-- ============================================================
create extension if not exists pgcrypto;

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text default '',
  phone text default '',
  governorate text default '',
  city text default '',
  avatar_url text,
  is_admin boolean not null default false,
  is_banned boolean not null default false,
  ban_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', ''),
          coalesce(new.raw_user_meta_data->>'phone', ''))
  on conflict (id) do nothing;
  -- is_admin is never derived from the email. It is set only by an existing
  -- admin through public.set_admin(), and it can be revoked the same way.
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_banned()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_banned from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    new.updated_at := now();
    return new;
  end if;
  new.is_admin := old.is_admin;
  new.is_banned := old.is_banned;
  new.ban_reason := old.ban_reason;
  new.email := old.email;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_guard_trg on public.profiles;
create trigger profiles_guard_trg before update on public.profiles
for each row execute function public.profiles_guard();

-- ---------- categories ----------
create table if not exists public.categories (
  id bigserial primary key,
  name text not null,
  slug text not null unique,
  icon text not null default '📦',
  sort_order int not null default 100,
  is_active boolean not null default true,
  fields jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------- listings ----------
create table if not exists public.listings (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  category_id bigint not null references public.categories(id),
  title text not null,
  description text not null default '',
  price numeric(12,2) not null default 0,
  is_negotiable boolean not null default false,
  condition text not null default 'used' check (condition in ('new','like_new','used')),
  governorate text not null default '',
  city text not null default '',
  images text[] not null default '{}',
  attributes jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','active','rejected','sold','deleted')),
  is_featured boolean not null default false,
  views int not null default 0,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  approved_at timestamptz
);
create index if not exists listings_status_created_idx on public.listings (status, created_at desc);
create index if not exists listings_category_idx on public.listings (category_id);
create index if not exists listings_user_idx on public.listings (user_id);

create or replace function public.listings_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  if new.user_id <> old.user_id then raise exception 'غير مسموح بتغيير المالك'; end if;
  new.is_featured := old.is_featured;
  new.views := old.views;
  new.rejection_reason := old.rejection_reason;
  new.created_at := old.created_at;
  if new.status not in ('pending','sold','deleted') then
    new.status := old.status;
  end if;
  if new.status = 'sold' and old.status not in ('active','sold') then
    new.status := old.status;
  end if;
  return new;
end $$;

drop trigger if exists listings_guard_trg on public.listings;
create trigger listings_guard_trg before update on public.listings
for each row execute function public.listings_guard();

-- ---------- favourites ----------
create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  listing_id bigint not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);

-- ---------- reports ----------
create table if not exists public.reports (
  id bigserial primary key,
  listing_id bigint not null references public.listings(id) on delete cascade,
  reporter_id uuid references public.profiles(id) on delete set null,
  reason text not null,
  details text default '',
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  admin_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles(id) on delete set null
);
create index if not exists reports_status_idx on public.reports (status, created_at desc);

-- ---------- private seller contact (never on the public listing row) ----------
create table if not exists public.listing_phones (
  listing_id bigint primary key references public.listings(id) on delete cascade,
  phone text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.listing_phones enable row level security;
revoke all on public.listing_phones from anon, authenticated;

-- ---------- contact reveal log ----------
create table if not exists public.phone_reveals (
  id bigserial primary key,
  listing_id bigint not null references public.listings(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists phone_reveals_user_time_idx on public.phone_reveals (user_id, created_at desc);
alter table public.phone_reveals enable row level security;
revoke all on public.phone_reveals from anon, authenticated;

-- ---------- settings ----------
create table if not exists public.settings (
  key text primary key,
  value text not null default ''
);


-- ---------- abuse resistance (rate limits) ----------
create or replace function public.can_post()
returns boolean language sql stable security definer set search_path = public as $$
  select (not public.is_banned()) and (
    select count(*) from public.listings
     where user_id = auth.uid() and created_at > now() - interval '10 minutes'
  ) < 5
$$;

create or replace function public.can_report()
returns boolean language sql stable security definer set search_path = public as $$
  select (select count(*) from public.reports
           where reporter_id = auth.uid() and created_at > now() - interval '1 hour') < 10
$$;

grant execute on function public.can_post() to authenticated;
grant execute on function public.can_report() to authenticated;

-- ---------- rpc: views ----------
create or replace function public.increment_listing_views(p_id bigint)
returns void language sql security definer set search_path = public as $$
  update public.listings set views = views + 1 where id = p_id and status in ('active','sold');
$$;

-- ---------- rpc: seller keeps and edits their own number ----------
create or replace function public.set_listing_phone(p_listing_id bigint, p_phone text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_owner uuid;
begin
  if v_uid is null then raise exception 'لازم تسجل دخول الأول' using errcode='28000'; end if;
  select user_id into v_owner from public.listings where id = p_listing_id;
  if v_owner is null then raise exception 'الإعلان مش موجود' using errcode='P0002'; end if;
  if v_owner <> v_uid and not public.is_admin() then
    raise exception 'مش مسموح تعدّل رقم الإعلان ده' using errcode='42501';
  end if;
  if p_phone !~ '^01[0-9]{9}$' then raise exception 'رقم مصري غير صحيح' using errcode='22023'; end if;
  insert into public.listing_phones (listing_id, phone, updated_at)
  values (p_listing_id, p_phone, now())
  on conflict (listing_id) do update set phone = excluded.phone, updated_at = now();
end $$;
revoke all on function public.set_listing_phone(bigint, text) from public, anon;
grant execute on function public.set_listing_phone(bigint, text) to authenticated;

-- owner or admin reads the number for editing/moderation; nobody else gets it here
create or replace function public.listing_phone(p_listing_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_owner uuid; v_phone text;
begin
  if v_uid is null then return null; end if;
  select user_id into v_owner from public.listings where id = p_listing_id;
  if v_owner is null then return null; end if;
  if v_owner <> v_uid and not public.is_admin() then return null; end if;
  select phone into v_phone from public.listing_phones where listing_id = p_listing_id;
  return v_phone;
end $$;
revoke all on function public.listing_phone(bigint) from public, anon;
grant execute on function public.listing_phone(bigint) to authenticated;

-- ---------- rpc: reveal phone (signed-in only, rate limited, logged) ----------
create or replace function public.reveal_phone(p_listing_id bigint)
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_phone text; v_recent int;
begin
  if v_uid is null then
    raise exception 'لازم تسجل دخول عشان تشوف رقم البائع' using errcode='28000';
  end if;
  if public.is_banned() then
    raise exception 'حسابك موقوف' using errcode='42501';
  end if;
  if not public.is_admin() then
    select count(*) into v_recent from public.phone_reveals
     where user_id = v_uid and created_at > now() - interval '1 hour';
    if v_recent >= 10 then
      raise exception 'وصلت الحد الأقصى لإظهار الأرقام (10 في الساعة)' using errcode='53400';
    end if;
  end if;
  select lp.phone into v_phone
    from public.listing_phones lp join public.listings l on l.id = lp.listing_id
   where lp.listing_id = p_listing_id and l.status in ('active','sold');
  if coalesce(v_phone,'') = '' then return null; end if;
  insert into public.phone_reveals (listing_id, user_id) values (p_listing_id, v_uid);
  return v_phone;
end $$;
revoke all on function public.reveal_phone(bigint) from public, anon;
grant execute on function public.reveal_phone(bigint) to authenticated;

-- ---------- admin flag: explicit, admin-set, revocable ----------
create or replace function public.set_admin(p_user_id uuid, p_is_admin boolean)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'الإجراء ده للمسؤولين بس' using errcode='42501';
  end if;
  if p_user_id = auth.uid() and p_is_admin is false then
    raise exception 'مش مسموح تشيل صلاحية الأدمن من حسابك انت' using errcode='42501';
  end if;
  update public.profiles set is_admin = p_is_admin, updated_at = now() where id = p_user_id;
  return found;
end $$;
revoke all on function public.set_admin(uuid, boolean) from public, anon;
grant execute on function public.set_admin(uuid, boolean) to authenticated;

-- ---------- moderation fields are owned by the server on insert ----------
create or replace function public.listings_insert_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_admin() then
    new.updated_at := now();
    return new;
  end if;
  new.user_id := auth.uid();
  new.status := 'pending';
  new.is_featured := false;
  new.views := 0;
  new.rejection_reason := null;
  new.approved_at := null;
  new.created_at := now();
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists listings_insert_guard_trg on public.listings;
create trigger listings_insert_guard_trg before insert on public.listings
for each row execute function public.listings_insert_guard();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.favorites enable row level security;
alter table public.reports enable row level security;
alter table public.settings enable row level security;
alter table public.phone_reveals enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_admin());

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories for select using (true);
drop policy if exists categories_admin_all on public.categories;
create policy categories_admin_all on public.categories for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists listings_select on public.listings;
create policy listings_select on public.listings for select
  using (status in ('active','sold') or user_id = auth.uid() or public.is_admin());

drop policy if exists listings_insert on public.listings;
create policy listings_insert on public.listings for insert
  with check (user_id = auth.uid() and status = 'pending' and public.can_post());

drop policy if exists listings_update on public.listings;
create policy listings_update on public.listings for update
  using ((user_id = auth.uid() and not public.is_banned()) or public.is_admin())
  with check ((user_id = auth.uid() and not public.is_banned()) or public.is_admin());

drop policy if exists listings_delete on public.listings;
create policy listings_delete on public.listings for delete
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists favorites_all on public.favorites;
create policy favorites_all on public.favorites for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert
  with check (auth.uid() is not null and reporter_id = auth.uid() and public.can_report());
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select
  using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists reports_update_admin on public.reports;
create policy reports_update_admin on public.reports for update
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists settings_select on public.settings;
create policy settings_select on public.settings for select using (true);
drop policy if exists settings_admin on public.settings;
create policy settings_admin on public.settings for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists phone_reveals_admin on public.phone_reveals;
create policy phone_reveals_admin on public.phone_reveals for select using (public.is_admin());

-- ============================================================
-- Public seller view (safe columns, bypasses profiles RLS)
-- ============================================================
drop view if exists public.sellers_public;
create view public.sellers_public as
  select id, full_name, governorate, city, avatar_url, is_banned, created_at,
         (select count(*) from public.listings l where l.user_id = p.id and l.status in ('active','sold')) as listings_count
  from public.profiles p;
grant select on public.sellers_public to anon, authenticated;

-- ============================================================
-- Storage bucket
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images','listing-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true;

drop policy if exists "listing images public read" on storage.objects;
create policy "listing images public read" on storage.objects for select
  using (bucket_id = 'listing-images');

drop policy if exists "listing images auth upload" on storage.objects;
create policy "listing images auth upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "listing images owner delete" on storage.objects;
create policy "listing images owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);
