-- ============================================================
-- Souqna initial categories and settings
-- Run after the schema.
-- ============================================================

insert into public.settings (key, value) values
  ('site_name', 'سوقنا'),
  ('site_description', 'سوقنا — سوق إعلانات مبوبة للبيع والشراء في مصر.'),
  ('footer_text', 'اعرض حاجتك للبيع أو دور على اللي تحتاجه في سوقنا.')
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
