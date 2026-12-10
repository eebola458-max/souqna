// Souqna — runtime configuration.
// Only the public anon key belongs here. Never put a service_role key in client code.
export const SUPABASE_URL = "%%SUPABASE_URL%%";
export const SUPABASE_ANON_KEY = "%%SUPABASE_ANON_KEY%%";

export const SITE = {
  name: "سوقنا",
  nameEn: "Souqna",
  tagline: "بيع واشتري في مصر",
  adminEmail: "ymhmad834@gmail.com",
  maxImages: 6,
  maxImageMB: 5
};

export const GOVERNORATES = [
  "القاهرة","الجيزة","الإسكندرية","القليوبية","الشرقية","الدقهلية","كفر الشيخ","الغربية",
  "المنوفية","البحيرة","دمياط","بورسعيد","الإسماعيلية","السويس","شمال سيناء","جنوب سيناء",
  "بني سويف","الفيوم","المنيا","أسيوط","سوهاج","قنا","الأقصر","أسوان","البحر الأحمر",
  "الوادي الجديد","مطروح"
];
