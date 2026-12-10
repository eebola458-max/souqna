begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('profile-avatars','profile-avatars',true,1048576,array['image/webp'])
on conflict (id) do nothing;
create policy avatar_insert_self on storage.objects for insert to authenticated with check
 (bucket_id='profile-avatars' and not public.is_banned() and name=(select auth.uid())::text||'/avatar.webp');
create policy avatar_read_self on storage.objects for select to authenticated using
 (bucket_id='profile-avatars' and name=(select auth.uid())::text||'/avatar.webp');
create policy avatar_update_self on storage.objects for update to authenticated using
 (bucket_id='profile-avatars' and not public.is_banned() and name=(select auth.uid())::text||'/avatar.webp') with check
 (bucket_id='profile-avatars' and not public.is_banned() and name=(select auth.uid())::text||'/avatar.webp');
create policy avatar_delete_self on storage.objects for delete to authenticated using
 (bucket_id='profile-avatars' and name=(select auth.uid())::text||'/avatar.webp');

create or replace view public.sellers_public as
select p.id,p.full_name,p.governorate,p.city,p.created_at,p.is_banned,p.banned_until,
 p.is_merchant,p.shop_name,p.merchant_since,
 (select count(*) from public.listings l where l.user_id=p.id and l.status in ('active','sold')) as listings_count,
 case when p.is_merchant then p.merchant_activity end as merchant_activity,
 case when p.avatar_url ~ ('^'||p.id::text||'/avatar[.]webp[?]v=[0-9]{10,17}$') then p.avatar_url end as avatar_url
from public.profiles p where p.is_banned=false and (p.banned_until is null or p.banned_until<now());
grant select on public.sellers_public to anon,authenticated;

create table public.listing_reviews (
 listing_id bigint not null references public.listings(id) on delete cascade,
 reviewer_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
 rating smallint check(rating between 1 and 5),
 comment text not null default '' check(length(comment)<=600),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(listing_id,reviewer_id),
 check(rating is not null or length(btrim(comment))>=2),
 check(comment='' or length(btrim(comment))>=2)
);
create index listing_reviews_recent on public.listing_reviews(listing_id,updated_at desc,reviewer_id);
alter table public.listing_reviews enable row level security;
revoke all on public.listing_reviews from anon,authenticated;
grant select on public.listing_reviews to anon,authenticated;
grant insert(listing_id,rating,comment), update(rating,comment), delete on public.listing_reviews to authenticated;
create function public.listing_review_allowed(p_id bigint) returns boolean language sql stable set search_path='' as $$
 select auth.uid() is not null and not public.is_banned() and exists(
 select 1 from public.listings l where l.id=p_id and l.status in ('active','sold') and l.user_id<>auth.uid())
$$;
revoke all on function public.listing_review_allowed(bigint) from public;
grant execute on function public.listing_review_allowed(bigint) to authenticated;
create policy listing_review_read on public.listing_reviews for select using (
 exists(select 1 from public.listings l where l.id=listing_id and l.status in ('active','sold'))
 and exists(select 1 from public.sellers_public s where s.id=reviewer_id));
create policy listing_review_add on public.listing_reviews for insert to authenticated with check
 (reviewer_id=(select auth.uid()) and public.listing_review_allowed(listing_id));
create policy listing_review_edit on public.listing_reviews for update to authenticated
 using (reviewer_id=(select auth.uid()) and public.listing_review_allowed(listing_id))
 with check (reviewer_id=(select auth.uid()) and public.listing_review_allowed(listing_id));
create policy listing_review_remove on public.listing_reviews for delete to authenticated
 using (reviewer_id=(select auth.uid()) or (select public.is_admin()));
create function public.listing_review_timestamp() returns trigger language plpgsql set search_path='' as $$
 begin new.updated_at:=now(); return new; end
$$;
create trigger listing_review_timestamp before update on public.listing_reviews for each row execute function public.listing_review_timestamp();
create function public.listing_review_summary(p_id bigint) returns table (rating_count bigint,average_rating numeric,entry_count bigint)
 language sql stable set search_path='' as $$
 select count(rating),round(avg(rating),1),count(*) from public.listing_reviews where listing_id=p_id
$$;
revoke all on function public.listing_review_summary(bigint) from public;
grant execute on function public.listing_review_summary(bigint) to anon,authenticated;
commit;
