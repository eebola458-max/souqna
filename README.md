# سوقنا · Souqna

سوق إعلانات مبوبة (OLX-style marketplace) لمصر — عربي بالكامل و RTL، مبني على Supabase وبيتنشر على Vercel.

## Stack
- **Frontend:** HTML + CSS + ES modules (بدون build step) — `index.html`, `admin.html`, `assets/js/app.js`, `assets/js/admin.js`
- **Backend:** Supabase (Postgres + Auth + Storage) مع Row Level Security
- **Hosting:** Vercel (static)

## Structure
```
index.html            الموقع العام
admin.html            لوحة التحكم
assets/css/style.css  نظام التصميم (design tokens + responsive)
assets/js/config.js   إعدادات التشغيل (Supabase URL + anon key + اسم الموقع)
assets/js/app.js      منطق الموقع العام
assets/js/admin.js    منطق لوحة التحكم
supabase/schema.sql   الجداول + RLS + الفيوهات + Storage policies
supabase/round2.sql   صلاحيات التجار والحظر وتذاكر الدعم
supabase/seed.sql     الأقسام + الإعدادات + إعلانات تجريبية
vercel.json           headers أمنية + CSP
```

## Setup
1. شغّل `supabase/schema.sql` في SQL editor.
2. شغّل `supabase/round2.sql` بعده.
3. شغّل `supabase/merchant_activity.sql`.
4. شغّل `supabase/seed.sql` (بعد إنشاء مستخدمي العرض).
3. حدّث `assets/js/config.js` بـ URL و anon key.
4. Deploy على Vercel.

## الأدمن
الأدمن بيتحدد بشكل صريح بس: أدمن حالي بينادي `public.set_admin(p_user_id, p_is_admin)` من صفحة المستخدم في اللوحة (زرار ترقية / إلغاء صلاحية).
مفيش أي ترقية تلقائية بالبريد — الـ trigger على `auth.users` بيعمل صف البروفايل بس.
لوحة التحكم على `/admin` (و `/admin.html` بتحوّل ليه).

## الأمان (ملخص)
- RLS مفعّل على كل الجداول؛ المستخدم بيعدّل صفوفه بس، والأدمن بس بيعمل moderation.
- حماية من التصعيد: trigger `profiles_guard` بيمنع أي مستخدم يغيّر `is_admin` أو `is_banned`.
- `listings_guard` بيمنع المستخدم من نشر إعلان مباشرة (`pending` فقط) أو تغيير `is_featured`/`views`.
- Storage: bucket عام للقراءة، والكتابة جوه فولدر `auth.uid()` بس.
- مفاتيح: anon key فقط في الكلاينت، مفيش service_role ولا أسرار في الريبو.
- XSS: كل النصوص بتتهرّب (`esc()`) قبل الحقن في HTML.
- Rate limiting: دوال `can_post()` / `can_report()` بتحدّ عدد النشر والبلاغات لكل مستخدم، و`reveal_phone()` بتحدّ إظهار الأرقام (10 في الساعة لكل مستخدم).
- رقم البائع مش موجود على صف الإعلان: بيتحفظ في `listing_phones` (RLS مفعّل، مفيش أي policy للقراءة، وممنوع `anon`/`authenticated` من الجدول).
  القراءة بتحصل بس عبر `reveal_phone()` (لازم session + rate limit + تسجيل في `phone_reveals`) أو `listing_phone()` (المالك أو الأدمن فقط).
- `listings_insert_guard` بيثبّت حقول الإشراف على السيرفر وقت الإنشاء: `status='pending'`, `is_featured=false`, `views=0`, والتواريخ من السيرفر.
