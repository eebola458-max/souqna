-- Run after round2.sql. Activity choices are only applied by admin approval.
alter table public.profiles add column if not exists merchant_activity text check (merchant_activity in ('goods','services','both'));
alter table public.merchant_requests add column if not exists activity text not null default 'goods' check (activity in ('goods','services','both'));
update public.profiles set merchant_activity = 'goods' where is_merchant and merchant_activity is null;
alter table public.listings add column if not exists listing_kind text not null default 'goods' check (listing_kind in ('goods','service'));
alter table public.listings add column if not exists service_area text;
alter table public.listings add column if not exists service_price_type text;
alter table public.listings add column if not exists service_availability text;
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
  new.banned_until := old.banned_until;
  new.is_merchant := old.is_merchant;
  new.merchant_activity := old.merchant_activity;
  new.shop_name := old.shop_name;
  new.merchant_since := old.merchant_since;
  new.merchant_category_id := old.merchant_category_id;
  new.email := old.email;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;
create or replace function public.request_merchant_activity(p_shop_name text, p_phone text, p_category_id bigint, p_activity text, p_message text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id bigint;
begin
  if v_uid is null then raise exception 'لازم تسجل دخول الأول' using errcode='28000'; end if;
  if public.is_banned() then raise exception 'حسابك موقوف' using errcode='42501'; end if;
  if coalesce((select is_merchant from public.profiles where id = v_uid), false) then
    raise exception 'حسابك متجر معتمد بالفعل' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_shop_name,''))) < 3 then raise exception 'اكتب اسم المتجر (3 حروف على الأقل)' using errcode='22023'; end if;
  if p_activity is null or p_activity not in ('goods','services','both') then raise exception 'اختار نوع النشاط' using errcode='22023'; end if;
  if p_phone is null or p_phone !~ '^01[0-9]{9}$' then raise exception 'رقم مصري غير صحيح' using errcode='22023'; end if;
  if exists (select 1 from public.merchant_requests where user_id = v_uid and status = 'pending') then
    raise exception 'عندك طلب متجر تحت المراجعة' using errcode='23505';
  end if;
  insert into public.merchant_requests (user_id, shop_name, phone, category_id, message, activity)
  values (v_uid, left(btrim(p_shop_name), 60), p_phone, p_category_id, left(coalesce(p_message,''), 600), p_activity)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.request_merchant_activity(text,text,bigint,text,text) from public, anon;
grant execute on function public.request_merchant_activity(text,text,bigint,text,text) to authenticated;
create or replace function public.review_merchant_request(p_id bigint, p_approve boolean, p_note text default '')
returns boolean language plpgsql security definer set search_path = public as $$
declare r public.merchant_requests;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'الإجراء ده للمسؤولين بس' using errcode='42501';
  end if;
  select * into r from public.merchant_requests where id = p_id for update;
  if r.id is null then raise exception 'الطلب مش موجود' using errcode='P0002'; end if;
  if r.status <> 'pending' then raise exception 'الطلب ده اتراجع قبل كده' using errcode='23505'; end if;
  update public.merchant_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         admin_note = left(coalesce(p_note,''), 400),
         reviewed_at = now(), reviewed_by = auth.uid()
   where id = p_id;
  if p_approve then
    update public.profiles
       set is_merchant = true, merchant_activity = r.activity, shop_name = r.shop_name, merchant_since = now(),
           merchant_category_id = r.category_id, phone = coalesce(nullif(phone,''), r.phone), updated_at = now()
     where id = r.user_id;
  end if;
  return true;
end $$;
create or replace function public.set_merchant(p_user_id uuid, p_is_merchant boolean, p_shop_name text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'الإجراء ده للمسؤولين بس' using errcode='42501';
  end if;
  update public.profiles
     set is_merchant = p_is_merchant,
         merchant_activity = case when p_is_merchant then coalesce(merchant_activity, 'goods') else null end,
         shop_name = case when p_is_merchant then coalesce(nullif(btrim(p_shop_name),''), shop_name) else shop_name end,
         merchant_since = case when p_is_merchant then coalesce(merchant_since, now()) else null end,
         updated_at = now()
   where id = p_user_id;
  return found;
end $$;
create or replace function public.validate_listing_activity()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.listing_kind = 'service' then
    new.service_area := nullif(btrim(new.service_area),'');
    new.service_availability := nullif(btrim(new.service_availability),'');
    if coalesce(length(new.service_area),0) not between 2 and 100
      or coalesce(length(new.service_availability),0) not between 2 and 120
      or new.service_price_type is null or new.service_price_type not in ('fixed','hourly','quote')
      or (new.service_price_type = 'quote' and new.price <> 0)
      or (new.service_price_type <> 'quote' and new.price <= 0) then
      raise exception 'راجع منطقة الخدمة، السعر، والمواعيد' using errcode='22023';
    end if;
  else
    new.service_area := null; new.service_availability := null; new.service_price_type := null;
  end if;
  return new;
end $$;
drop trigger if exists validate_listing_activity_trg on public.listings;
create trigger validate_listing_activity_trg before insert or update of listing_kind,price,service_area,service_price_type,service_availability on public.listings
for each row execute function public.validate_listing_activity();
create or replace view public.sellers_public as
select p.id, p.full_name, p.governorate, p.city, p.created_at,
       p.is_banned, p.banned_until, p.is_merchant, p.shop_name, p.merchant_since,
       (select count(*) from public.listings l where l.user_id = p.id and l.status in ('active','sold')) as listings_count,
       case when p.is_merchant then p.merchant_activity end as merchant_activity
  from public.profiles p
 where p.is_banned = false and (p.banned_until is null or p.banned_until < now());

grant select on public.sellers_public to anon, authenticated;
