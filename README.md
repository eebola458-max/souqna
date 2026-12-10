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
supabase/seed.sql     الأقسام + الإعدادات + إعلانات تجريبية
vercel.json           headers أمنية + CSP
```

## Setup
1. شغّل `supabase/schema.sql` في SQL editor.
2. شغّل `supabase/seed.sql` (بعد إنشاء مستخدمي العرض).
3. حدّث `assets/js/config.js` بـ URL و anon key.
4. Deploy على Vercel.

## الأدمن
الحساب المسجّل بـ `ymhmad834@gmail.com` بياخد `is_admin = true` تلقائياً من trigger على `auth.users`.
لوحة التحكم على `/admin.html`.

## الأمان (ملخص)
- RLS مفعّل على كل الجداول؛ المستخدم بيعدّل صفوفه بس، والأدمن بس بيعمل moderation.
- حماية من التصعيد: trigger `profiles_guard` بيمنع أي مستخدم يغيّر `is_admin` أو `is_banned`.
- `listings_guard` بيمنع المستخدم من نشر إعلان مباشرة (`pending` فقط) أو تغيير `is_featured`/`views`.
- Storage: bucket عام للقراءة، والكتابة جوه فولدر `auth.uid()` بس.
- مفاتيح: anon key فقط في الكلاينت، مفيش service_role ولا أسرار في الريبو.
- XSS: كل النصوص بتتهرّب (`esc()`) قبل الحقن في HTML.
- Rate limiting: دوال `can_post()` / `can_report()` بتحدّ عدد النشر والبلاغات لكل مستخدم.
