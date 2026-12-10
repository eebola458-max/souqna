-- Photo replacements for the original Souqna demo listings only.
-- Original imagery and image licences are listed in PHOTO_CREDITS.md.
update public.listings l set images = array[v.image], attributes = l.attributes || '{"صور العرض":"صورة توضيحية لإعلان تجريبي"}'::jsonb
from (values
('تويوتا كورولا 2019 أوتوماتيك — فابريكة بالكامل','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/1-v1.jpg'),
('شقة 120 متر تشطيب سوبر لوكس — بيلا','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/2-v1.jpg'),
('تكييف كاريير 1.5 حصان — بارد وساخن','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/3-v1.jpg'),
('مجموعة كتب ثانوية عامة — علمي علوم','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/4-v1.jpg'),
('سباك وكهربائي — خدمة منزلية 24 ساعة','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/5-v1.jpg'),
('دراجة جبلية 26 بوصة — 21 سرعة','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/6-v1.jpg'),
('غرفة نوم خشب زان كاملة — استعمال خفيف','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/7-v1.jpg'),
('لابتوب ديل Inspiron i5 الجيل العاشر','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/8-v1.jpg'),
('بدلة رجالي كحلي — مقاس L جديدة','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/9-v1.jpg'),
('آيفون 13 برو 128 جيجا — حالة ممتازة','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/10-v1.jpg'),
('قطة شيرازي عمرها 4 شهور — مع كل مستلزماتها','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/11-v1.jpg'),
('طقم عدة 108 قطعة — جديد بالكرتونة','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/12-v1.jpg'),
('مطلوب كاشير لسوبر ماركت — دوام كامل','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/13-v1.jpg'),
('بلايستيشن 5 سليم مع دراعين و3 ألعاب','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/14-v1.jpg'),
('عربة أطفال + كرسي سيارة + سرير بيبي','nour@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/15-v1.jpg'),
('شاشة سامسونج 43 بوصة سمارت','ahmed@souqna.app','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/16-v1.jpg'),
('فيات 128 موديل 2005 حالة ممتازة','sara.test.souqna@gmail.com','https://kpmdztfyfpvjjnpfgrbn.supabase.co/storage/v1/object/public/site-images/demo/17-v1.jpg')
) as v(title,email,image), public.profiles p
where l.title = v.title and p.email = v.email and l.user_id = p.id;
