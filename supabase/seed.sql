-- ============================================================
-- Souqna seed data: categories, settings, sample listings
-- Run after the schema and after the seed users exist.
-- ============================================================

insert into public.settings (key, value) values
  ('site_name', 'سوقنا'),
  ('site_description', 'سوقنا — أكبر سوق إعلانات مبوبة في مصر. بيع واشتري سيارات، موبايلات، عقارات وأكتر.'),
  ('contact_email', 'support@souqna.app'),
  ('contact_phone', '01000000000'),
  ('footer_text', 'سوقنا هو مكانك الأول للبيع والشراء في مصر. اعرض حاجتك مجاناً ووصل لملايين المشترين في كل المحافظات.')
on conflict (key) do update set value = excluded.value;

insert into public.categories (name, slug, icon, sort_order, fields) values
 ('سيارات ومركبات','cars','🚗',10,'[{"label":"الماركة","type":"text"},{"label":"الموديل","type":"text"},{"label":"سنة الصنع","type":"text"},{"label":"عدد الكيلومترات","type":"text"},{"label":"ناقل الحركة","type":"select","options":["أوتوماتيك","مانيوال"]},{"label":"نوع الوقود","type":"select","options":["بنزين","ديزل","غاز طبيعي","كهرباء"]}]'),
 ('عقارات','real-estate','🏠',20,'[{"label":"نوع العقار","type":"select","options":["شقة","فيلا","محل","أرض","مكتب"]},{"label":"المساحة (م²)","type":"text"},{"label":"عدد الغرف","type":"text"},{"label":"الطابق","type":"text"}]'),
 ('موبايلات وتابلت','mobiles','📱',30,'[{"label":"الماركة","type":"text"},{"label":"السعة","type":"select","options":["32 جيجا","64 جيجا","128 جيجا","256 جيجا","512 جيجا"]},{"label":"حالة البطارية","type":"text"}]'),
 ('إلكترونيات وأجهزة','electronics','💻',40,'[{"label":"النوع","type":"text"},{"label":"الماركة","type":"text"},{"label":"الضمان","type":"select","options":["ضمان ساري","بدون ضمان"]}]'),
 ('أثاث ومستلزمات المنزل','furniture','🛋️',50,'[{"label":"النوع","type":"text"},{"label":"الخامة","type":"text"}]'),
 ('أزياء وموضة','fashion','👕',60,'[{"label":"المقاس","type":"text"},{"label":"النوع","type":"select","options":["رجالي","حريمي","أطفالي"]}]'),
 ('حيوانات أليفة','pets','🐾',70,'[{"label":"النوع","type":"text"},{"label":"العمر","type":"text"}]'),
 ('وظائف','jobs','💼',80,'[{"label":"نوع الوظيفة","type":"text"},{"label":"الخبرة المطلوبة","type":"text"}]'),
 ('خدمات','services','🛠️',90,'[{"label":"نوع الخدمة","type":"text"},{"label":"منطقة الخدمة","type":"text"}]'),
 ('رياضة ولياقة','sports','🏋️',100,'[{"label":"النوع","type":"text"}]'),
 ('مستلزمات أطفال','kids','🧸',110,'[{"label":"النوع","type":"text"},{"label":"العمر المناسب","type":"text"}]'),
 ('ألعاب فيديو','gaming','🎮',120,'[{"label":"المنصة","type":"select","options":["PlayStation","Xbox","Nintendo","PC"]},{"label":"نوع الجهاز/اللعبة","type":"text"}]'),
 ('كتب وأدوات دراسية','books','📚',130,'[{"label":"النوع","type":"text"},{"label":"الصف/المستوى","type":"text"}]'),
 ('أدوات ومعدات','tools','🔧',140,'[{"label":"النوع","type":"text"}]')
on conflict (slug) do nothing;

-- ---------- sample listings ----------
with owner as (select id from public.profiles where email = 'mariam@souqna.app' limit 1),
     owner2 as (select id from public.profiles where email = 'ahmed@souqna.app' limit 1),
     owner3 as (select id from public.profiles where email = 'nour@souqna.app' limit 1)
insert into public.listings (user_id, category_id, title, description, price, is_negotiable, condition, governorate, city, phone, images, attributes, status, is_featured, views, created_at, approved_at)
select o.id, c.id, v.title, v.descr, v.price::numeric, v.neg::boolean, v.cond, v.gov, v.city, v.phone, v.imgs, v.attrs::jsonb, v.status, v.feat::boolean, v.views::int, now() - (v.days::int || ' days')::interval, now()
from (values
 ('mobiles','آيفون 13 برو 128 جيجا — حالة ممتازة','الجهاز بحالة الزيرو، استخدام حماية من أول يوم، البطارية 91%. معاه الكرتونة والشاحن الأصلي. مفيش أي خدش أو صيانة.','18500',true,'like_new','القاهرة','مدينة نصر','01012345678',array['https://picsum.photos/seed/iphone13/900/700','https://picsum.photos/seed/iphone13b/900/700'],'{"الماركة":"Apple","السعة":"128 جيجا","حالة البطارية":"91%"}','active',true,342,3),
 ('cars','تويوتا كورولا 2019 أوتوماتيك — فابريكة بالكامل','عربية حالتها ممتازة، فابريكة بالكامل، صيانة دورية في التوكيل، كاوتش جديد، رخصة سنة. جاهزة للنقل فوراً.','745000',true,'used','الجيزة','6 أكتوبر','01098765432',array['https://picsum.photos/seed/corolla/900/700','https://picsum.photos/seed/corolla2/900/700'],'{"الماركة":"تويوتا","الموديل":"كورولا","سنة الصنع":"2019","عدد الكيلومترات":"98,000 كم","ناقل الحركة":"أوتوماتيك","نوع الوقود":"بنزين"}','active',true,1204,5),
 ('real-estate','شقة 120 متر تشطيب سوبر لوكس — بيلا','شقة دور ثاني، 3 غرف وصالة وحمامين، مطبخ أمريكي، أسانسير، عداد كهرباء ومياه خاص. قريبة من الخدمات والمواصلات.','1200000',true,'used','كفر الشيخ','بيلا','01011112222',array['https://picsum.photos/seed/apartment/900/700'],'{"نوع العقار":"شقة","المساحة (م²)":"120","عدد الغرف":"3","الطابق":"الثاني"}','active',false,876,7),
 ('electronics','لابتوب ديل Inspiron i5 الجيل العاشر','لابتوب بحالة ممتازة، 8 جيجا رام، 512 SSD، شاشة 15.6. مناسب للشغل والدراسة. البطارية بتقعد حوالي 4 ساعات.','9800',true,'used','الإسكندرية','سموحة','01033334444',array['https://picsum.photos/seed/delllaptop/900/700'],'{"النوع":"لابتوب","الماركة":"Dell","الضمان":"بدون ضمان"}','active',false,455,9),
 ('furniture','غرفة نوم خشب زان كاملة — استعمال خفيف','غرفة نوم تشمل سرير 180، دولاب 6 ضلفة، تسريحة، كومودينو. خشب زان أصلي، حالة ممتازة، سبب البيع النقل.','14000',true,'like_new','الدقهلية','المنصورة','01055556666',array['https://picsum.photos/seed/bedroom/900/700'],'{"النوع":"غرفة نوم","الخامة":"خشب زان"}','active',false,289,11),
 ('gaming','بلايستيشن 5 سليم مع دراعين و3 ألعاب','الجهاز جديد متفتحش غير مرتين، معاه دراعين DualSense و3 ألعاب (FIFA, Spider-Man, GT7). كل الحاجات بالكراتين.','24000',false,'like_new','القاهرة','المعادي','01077778888',array['https://picsum.photos/seed/ps5/900/700'],'{"المنصة":"PlayStation","نوع الجهاز/اللعبة":"PS5 Slim"}','active',true,671,2),
 ('sports','دراجة جبلية 26 بوصة — 21 سرعة','الدراجة مستعملة استعمال خفيف، الفرامل شغالة تمام، الكاوتش جديد. مناسبة للمشاوير اليومية والرياضة.','3500',true,'used','كفر الشيخ','كفر الشيخ','01099990000',array['https://picsum.photos/seed/bike26/900/700'],'{"النوع":"دراجة جبلية"}','active',false,198,13),
 ('books','مجموعة كتب ثانوية عامة — علمي علوم','كل كتب تالتة ثانوي علمي علوم مع مذكرات وملخصات، حالة ممتازة، مفيش كتاب مكتوب فيه.','400',true,'used','كفر الشيخ','بيلا','01066667777',array['https://picsum.photos/seed/books/900/700'],'{"النوع":"كتب دراسية","الصف/المستوى":"ثالثة ثانوي"}','active',false,142,15),
 ('electronics','تكييف كاريير 1.5 حصان — بارد وساخن','تكييف مستعمل موسم واحد بس، شغال بكفاءة عالية، معاه الريموت والضمان ساري لسه 3 سنين.','12500',true,'like_new','الجيزة','فيصل','01022223333',array['https://picsum.photos/seed/ac15/900/700'],'{"النوع":"تكييف","الماركة":"Carrier","الضمان":"ضمان ساري"}','active',false,321,6),
 ('kids','عربة أطفال + كرسي سيارة + سرير بيبي','كل مستلزمات البيبي من عمر 0 لـ 2 سنة. حالة ممتازة، سبب البيع الطفل كبر. البيع للمجموعة كاملة.','2200',true,'used','القاهرة','شبرا','01044445555',array['https://picsum.photos/seed/babyset/900/700'],'{"النوع":"مستلزمات أطفال","العمر المناسب":"0 - 2 سنة"}','active',false,167,8),
 ('pets','قطة شيرازي عمرها 4 شهور — مع كل مستلزماتها','قطة شيرازي لطيفة جداً وأليفة، متطعمه، معاها الرملة والأكل ولعبتها. للجدية بس.','1500',true,'new','الإسكندرية','العجمي','01088889999',array['https://picsum.photos/seed/persiancat/900/700'],'{"النوع":"قطة شيرازي","العمر":"4 شهور"}','active',false,412,4),
 ('jobs','مطلوب كاشير لسوبر ماركت — دوام كامل','مطلوب كاشير خبرة أو بدون، السن من 20 لـ 30 سنة، دوام 8 ساعات، الراتب 7000 + تأمينات. المكان: بيلا.','7000',false,'new','كفر الشيخ','بيلا','01012312312',array['https://picsum.photos/seed/cashier/900/700'],'{"نوع الوظيفة":"كاشير","الخبرة المطلوبة":"بدون خبرة"}','active',false,534,1),
 ('services','سباك وكهربائي — خدمة منزلية 24 ساعة','خدمة تصليح سباكة وكهرباء في نفس اليوم، أسعار مناسبة، شغل مضمون. متاحين 24 ساعة في بيلا والمناطق المجاورة.','0',false,'new','كفر الشيخ','بيلا','01050505050',array['https://picsum.photos/seed/plumber/900/700'],'{"نوع الخدمة":"سباكة وكهرباء","منطقة الخدمة":"بيلا والمناطق المجاورة"}','active',false,233,10),
 ('fashion','بدلة رجالي كحلي — مقاس L جديدة','بدلة كحلي قماش صوف، مقاس L، ملبوسة مرة واحدة بس في فرح. معاها القميص والكرافتة.','1800',true,'like_new','القاهرة','المهندسين','01070707070',array['https://picsum.photos/seed/suit/900/700'],'{"المقاس":"L","النوع":"رجالي"}','active',false,98,12),
 ('tools','طقم عدة 108 قطعة — جديد بالكرتونة','طقم عدة متكامل 108 قطعة، استخدام منزلي، لسه بالكرتونة متفتحش. مناسب لأي شغل صيانة.','950',true,'new','الشرقية','الزقازيق','01030303030',array['https://picsum.photos/seed/toolset/900/700'],'{"النوع":"طقم عدة"}','active',false,76,14)
) as v(slug,title,descr,price,neg,cond,gov,city,phone,imgs,attrs,status,feat,views,days)
join public.categories c on c.slug = v.slug
cross join lateral (select id from public.profiles where email in ('mariam@souqna.app','ahmed@souqna.app','nour@souqna.app') order by random() limit 1) o
where not exists (select 1 from public.listings l where l.title = v.title);

-- one pending listing for the moderation queue
insert into public.listings (user_id, category_id, title, description, price, condition, governorate, city, phone, images, status, created_at)
select p.id, c.id, 'شاشة سامسونج 43 بوصة سمارت', 'شاشة سامسونج سمارت 43 بوصة، مستعملة سنة، الصورة ممتازة والريموت موجود. البيع لظروف النقل.', 6500, 'used', 'القاهرة', 'حلوان', '01010101010', array['https://picsum.photos/seed/tv43/900/700'], 'pending', now() - interval '6 hours'
from public.profiles p, public.categories c
where p.email = 'ahmed@souqna.app' and c.slug = 'electronics'
  and not exists (select 1 from public.listings l where l.title = 'شاشة سامسونج 43 بوصة سمارت');
