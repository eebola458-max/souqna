-- Run once after schema.sql. Reapplying schema.sql later can replace the Round 2 functions.

alter table public.categories add column if not exists image_url text;

alter table public.profiles add column if not exists is_merchant boolean not null default false;

alter table public.profiles add column if not exists shop_name text;

alter table public.profiles add column if not exists merchant_since timestamptz;

alter table public.profiles add column if not exists merchant_category_id bigint references public.categories(id) on delete set null;

alter table public.profiles add column if not exists banned_until timestamptz;

create or replace function public.is_banned()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select (is_banned or (banned_until is not null and banned_until > now()))
                     from public.profiles where id = auth.uid()), false)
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
  new.banned_until := old.banned_until;
  new.is_merchant := old.is_merchant;
  new.shop_name := old.shop_name;
  new.merchant_since := old.merchant_since;
  new.merchant_category_id := old.merchant_category_id;
  new.email := old.email;
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.can_post()
returns boolean language sql stable security definer set search_path = public as $$
  select (not public.is_banned()) and (
    select count(*) from public.listings
     where user_id = auth.uid() and created_at > now() - interval '10 minutes'
  ) < (case when coalesce((select is_merchant from public.profiles where id = auth.uid()), false) then 20 else 5 end)
$$;

create table if not exists public.merchant_requests (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  shop_name text not null,
  phone text not null,
  category_id bigint references public.categories(id) on delete set null,
  message text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null
);

create unique index if not exists merchant_requests_one_pending on public.merchant_requests (user_id) where status = 'pending';

alter table public.merchant_requests enable row level security;

create table if not exists public.tickets (
  id bigserial primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  category text not null default 'other' check (category in ('account','listing','payment','merchant','bug','other')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','answered','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz
);

create table if not exists public.ticket_messages (
  id bigserial primary key,
  ticket_id bigint not null references public.tickets(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  is_admin boolean not null default false,
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists tickets_status_idx on public.tickets (status, updated_at desc);

create index if not exists ticket_messages_ticket_idx on public.ticket_messages (ticket_id, created_at);

alter table public.tickets enable row level security;

alter table public.ticket_messages enable row level security;

revoke all on public.ticket_messages from anon, authenticated;

grant select on public.ticket_messages to authenticated;

drop policy if exists tickets_select on public.tickets;

create policy tickets_select on public.tickets for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists tickets_update_admin on public.tickets;

create policy tickets_update_admin on public.tickets for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists ticket_messages_select on public.ticket_messages;

create policy ticket_messages_select on public.ticket_messages for select using (
  public.is_admin() or exists (select 1 from public.tickets t where t.id = ticket_id and t.user_id = auth.uid())
);

drop policy if exists merchant_requests_select on public.merchant_requests;

create policy merchant_requests_select on public.merchant_requests for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists merchant_requests_admin_update on public.merchant_requests;

create policy merchant_requests_admin_update on public.merchant_requests for update using (public.is_admin()) with check (public.is_admin());

create or replace function public.request_merchant(p_shop_name text, p_phone text, p_category_id bigint, p_message text default '')
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id bigint;
begin
  if v_uid is null then raise exception 'لازم تسجل دخول الأول' using errcode='28000'; end if;
  if public.is_banned() then raise exception 'حسابك موقوف' using errcode='42501'; end if;
  if coalesce((select is_merchant from public.profiles where id = v_uid), false) then
    raise exception 'حسابك متجر معتمد بالفعل' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_shop_name,''))) < 3 then raise exception 'اكتب اسم المتجر (3 حروف على الأقل)' using errcode='22023'; end if;
  if p_phone !~ '^01[0-9]{9}$' then raise exception 'رقم مصري غير صحيح' using errcode='22023'; end if;
  if exists (select 1 from public.merchant_requests where user_id = v_uid and status = 'pending') then
    raise exception 'عندك طلب متجر تحت المراجعة' using errcode='23505';
  end if;
  insert into public.merchant_requests (user_id, shop_name, phone, category_id, message)
  values (v_uid, left(btrim(p_shop_name), 60), p_phone, p_category_id, left(coalesce(p_message,''), 600))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.request_merchant(text, text, bigint, text) from public, anon;

grant execute on function public.request_merchant(text, text, bigint, text) to authenticated;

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
       set is_merchant = true, shop_name = r.shop_name, merchant_since = now(),
           merchant_category_id = r.category_id, phone = coalesce(nullif(phone,''), r.phone), updated_at = now()
     where id = r.user_id;
  end if;
  return true;
end $$;

revoke all on function public.review_merchant_request(bigint, boolean, text) from public, anon;

grant execute on function public.review_merchant_request(bigint, boolean, text) to authenticated;

create or replace function public.set_merchant(p_user_id uuid, p_is_merchant boolean, p_shop_name text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'الإجراء ده للمسؤولين بس' using errcode='42501';
  end if;
  update public.profiles
     set is_merchant = p_is_merchant,
         shop_name = case when p_is_merchant then coalesce(nullif(btrim(p_shop_name),''), shop_name) else shop_name end,
         merchant_since = case when p_is_merchant then coalesce(merchant_since, now()) else null end,
         updated_at = now()
   where id = p_user_id;
  return found;
end $$;

revoke all on function public.set_merchant(uuid, boolean, text) from public, anon;

grant execute on function public.set_merchant(uuid, boolean, text) to authenticated;

create or replace function public.set_ban(p_user_id uuid, p_permanent boolean, p_days int default null, p_reason text default '')
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'الإجراء ده للمسؤولين بس' using errcode='42501';
  end if;
  if p_user_id = auth.uid() then raise exception 'مش مسموح تحظر حسابك انت' using errcode='42501'; end if;
  if not p_permanent and (p_days is null or p_days < 1 or p_days > 3650) then
    raise exception 'مدة الحظر لازم تكون من 1 لـ 3650 يوم' using errcode='22023';
  end if;
  update public.profiles
     set is_banned = p_permanent,
         banned_until = case when p_permanent then null else now() + make_interval(days => p_days) end,
         ban_reason = left(coalesce(p_reason,''), 200),
         updated_at = now()
   where id = p_user_id;
  return found;
end $$;

revoke all on function public.set_ban(uuid, boolean, integer, text) from public, anon;

grant execute on function public.set_ban(uuid, boolean, integer, text) to authenticated;

create or replace function public.clear_ban(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'الإجراء ده للمسؤولين بس' using errcode='42501';
  end if;
  update public.profiles set is_banned = false, banned_until = null, ban_reason = null, updated_at = now()
   where id = p_user_id;
  return found;
end $$;

revoke all on function public.clear_ban(uuid) from public, anon;

grant execute on function public.clear_ban(uuid) to authenticated;

create or replace function public.create_ticket(p_subject text, p_category text, p_body text, p_priority text default 'normal')
returns bigint language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id bigint; v_recent int;
begin
  if v_uid is null then raise exception 'لازم تسجل دخول الأول' using errcode='28000'; end if;
  if length(btrim(coalesce(p_subject,''))) < 4 then raise exception 'اكتب موضوع واضح (4 حروف على الأقل)' using errcode='22023'; end if;
  if length(btrim(coalesce(p_body,''))) < 10 then raise exception 'اكتب تفاصيل المشكلة (10 حروف على الأقل)' using errcode='22023'; end if;
  select count(*) into v_recent from public.tickets where user_id = v_uid and created_at > now() - interval '1 hour';
  if v_recent >= 5 then raise exception 'فتحت تذاكر كتير في وقت قصير، استنى شوية' using errcode='53400'; end if;
  insert into public.tickets (user_id, subject, category, priority)
  values (v_uid, left(btrim(p_subject), 120), coalesce(p_category,'other'), coalesce(p_priority,'normal'))
  returning id into v_id;
  insert into public.ticket_messages (ticket_id, author_id, is_admin, body)
  values (v_id, v_uid, false, left(btrim(p_body), 4000));
  return v_id;
end $$;

revoke all on function public.create_ticket(text, text, text, text) from public, anon;

grant execute on function public.create_ticket(text, text, text, text) to authenticated;

create or replace function public.reply_ticket(p_ticket_id bigint, p_body text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); t public.tickets; v_admin boolean;
begin
  if v_uid is null then raise exception 'لازم تسجل دخول الأول' using errcode='28000'; end if;
  select * into t from public.tickets where id = p_ticket_id;
  if t.id is null then raise exception 'التذكرة مش موجودة' using errcode='P0002'; end if;
  v_admin := public.is_admin();
  if not v_admin and t.user_id <> v_uid then raise exception 'مش مسموح' using errcode='42501'; end if;
  if length(btrim(coalesce(p_body,''))) < 2 then raise exception 'اكتب رد' using errcode='22023'; end if;
  if t.status = 'closed' and not v_admin then raise exception 'التذكرة مقفولة' using errcode='42501'; end if;
  insert into public.ticket_messages (ticket_id, author_id, is_admin, body)
  values (p_ticket_id, v_uid, v_admin, left(btrim(p_body), 4000));
  update public.tickets
     set status = case when v_admin then 'answered' else 'open' end,
         updated_at = now(), closed_at = null
   where id = p_ticket_id;
  return true;
end $$;

revoke all on function public.reply_ticket(bigint, text) from public, anon;

grant execute on function public.reply_ticket(bigint, text) to authenticated;

create or replace function public.set_ticket_status(p_ticket_id bigint, p_status text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); t public.tickets;
begin
  if v_uid is null then raise exception 'لازم تسجل دخول الأول' using errcode='28000'; end if;
  if p_status not in ('open','answered','closed') then raise exception 'حالة غير معروفة' using errcode='22023'; end if;
  select * into t from public.tickets where id = p_ticket_id;
  if t.id is null then raise exception 'التذكرة مش موجودة' using errcode='P0002'; end if;
  if not public.is_admin() then
    if t.user_id <> v_uid then raise exception 'مش مسموح' using errcode='42501'; end if;
    if p_status <> 'closed' then raise exception 'المستخدم يقدر يقفل التذكرة بس' using errcode='42501'; end if;
  end if;
  update public.tickets
     set status = p_status, updated_at = now(),
         closed_at = case when p_status = 'closed' then now() else null end
   where id = p_ticket_id;
  return true;
end $$;

revoke all on function public.set_ticket_status(bigint, text) from public, anon;

grant execute on function public.set_ticket_status(bigint, text) to authenticated;

create or replace view public.sellers_public as
select p.id, p.full_name, p.governorate, p.city, p.created_at,
       p.is_banned, p.banned_until, p.is_merchant, p.shop_name, p.merchant_since,
       (select count(*) from public.listings l where l.user_id = p.id and l.status in ('active','sold')) as listings_count
  from public.profiles p
 where p.is_banned = false and (p.banned_until is null or p.banned_until < now());

grant select on public.sellers_public to anon, authenticated;
