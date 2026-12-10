// Souqna — runtime configuration.
// Only the public anon key belongs here. Never put a service_role key in client code.
export const SUPABASE_URL = "https://kpmdztfyfpvjjnpfgrbn.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtwbWR6dGZ5ZnB2ampucGZncmJuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MTE4MDksImV4cCI6MjExMjQ4NzgwOX0.wmxmZxXfTDniF-YxrvuEtH9EMA-7Wffy2ZBeOx5kKOg";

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
