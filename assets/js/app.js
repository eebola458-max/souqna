/* ============================================================
   Souqna — public app
   ============================================================ */
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY, SITE, GOVERNORATES } from "./config.js";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

/* ---------------- helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(Number(n) || 0);
const money = (n, neg) => (Number(n) > 0 ? `${num(n)} <small>ج.م</small>` : `<small>${neg ? "قابل للتفاوض" : "على السوم"}</small>`);
const ACTIVITY = {goods:"بيع منتجات", services:"تقديم خدمات", both:"منتجات وخدمات"};
const PRICE_TYPE = {fixed:"سعر ثابت", hourly:"بالساعة", quote:"حسب الاتفاق"};
const options = (items, val) => Object.entries(items).map(([k,v]) => `<option value="${k}" ${k===val ? "selected" : ""}>${v}</option>`).join("");
const servicePrice = (l) => l.listing_kind === "service" && l.service_price_type === "quote" ? `<small>${PRICE_TYPE.quote}</small>` : money(l.price,l.is_negotiable) + (l.listing_kind === "service" && l.service_price_type === "hourly" ? ` <small>/ ساعة</small>` : "");
const PLACEHOLDER = "/assets/img/placeholder.svg";

function timeAgo(ts) {
  const d = new Date(ts), diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return "الآن";
  if (diff < 3600) return `منذ ${num(Math.floor(diff / 60))} دقيقة`;
  if (diff < 86400) return `منذ ${num(Math.floor(diff / 3600))} ساعة`;
  if (diff < 604800) return `منذ ${num(Math.floor(diff / 86400))} يوم`;
  return d.toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
}
function toast(msg, kind = "") {
  const w = $("#toasts");
  const el = document.createElement("div");
  el.className = "toast " + (kind ? "toast--" + kind : "");
  el.textContent = msg;
  w.appendChild(el);
  setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .3s"; setTimeout(() => el.remove(), 320); }, 3200);
}
function modal(html) {
  const root = $("#modal-root");
  root.innerHTML = `<div class="modal-back"><div class="modal">${html}</div></div>`;
  root.querySelector(".modal-back").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) closeModal(); });
  return root.querySelector(".modal");
}
function closeModal() { $("#modal-root").innerHTML = ""; }

const state = { user: null, profile: null, cats: [], settings: {}, favs: new Set() };

/* ---------------- data ---------------- */
async function loadCategories() {
  const { data } = await sb.from("categories").select("id,name,slug,icon,image_url,fields,sort_order,is_active").eq("is_active", true).order("sort_order");
  state.cats = data || [];
}
async function loadSettings() {
  const { data } = await sb.from("settings").select("key,value");
  state.settings = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
}
async function loadFavs() {
  if (!state.user) { state.favs = new Set(); return; }
  const { data } = await sb.from("favorites").select("listing_id");
  state.favs = new Set((data || []).map((r) => Number(r.listing_id)));
}
async function loadProfile() {
  if (!state.user) { state.profile = null; return null; }
  const { data } = await sb.from("profiles").select("id,email,full_name,phone,governorate,city,is_admin,is_banned,banned_until,ban_reason,is_merchant,shop_name,merchant_since,merchant_activity,merchant_category_id,avatar_url,created_at").eq("id", state.user.id).maybeSingle();
  state.profile = data || null;
  return state.profile;
}

const LISTING_SELECT = "id,title,description,price,is_negotiable,condition,governorate,city,images,attributes,status,is_featured,views,created_at,user_id,category_id,listing_kind,service_area,service_price_type,service_availability,categories(id,name,slug,icon)";

async function queryListings(o = {}) {
  let q = sb.from("listings").select(LISTING_SELECT, { count: "exact" });
  const status = o.status || ["active"];
  q = Array.isArray(status) ? q.in("status", status) : q.eq("status", status);
  if (o.category) q = q.eq("category_id", o.category);
  if (o.userId) q = q.eq("user_id", o.userId);
  if (o.featured) q = q.eq("is_featured", true);
  if (o.gov) q = q.eq("governorate", o.gov);
  if (o.cond) q = q.eq("condition", o.cond);
  if (o.min != null && o.min !== "") q = q.gte("price", Number(o.min));
  if (o.max != null && o.max !== "") q = q.lte("price", Number(o.max));
  if (o.q) {
    const term = String(o.q).replace(/[%,()]/g, " ").trim().slice(0, 60);
    if (term) q = q.or(`title.ilike.%${term}%,description.ilike.%${term}%`);
  }
  const sort = o.sort || "new";
  if (sort === "cheap") q = q.order("price", { ascending: true });
  else if (sort === "expensive") q = q.order("price", { ascending: false });
  else if (sort === "views") q = q.order("views", { ascending: false });
  else q = q.order("created_at", { ascending: false });
  const from = o.from || 0, to = from + (o.limit || 24) - 1;
  q = q.range(from, to);
  const { data, error, count } = await q;
  if (error) { console.error(error); return { rows: [], count: 0 }; }
  const rows = data || [];
  if (rows.length) {
    const { data: merchants } = await sb.from("sellers_public").select("id,merchant_activity").eq("is_merchant",true).in("id",[...new Set(rows.map(x=>x.user_id))]);
    const index = new Map((merchants || []).map(x=>[x.id,x.merchant_activity || "goods"]));
    rows.forEach(x=>x.merchant_activity=index.get(x.user_id));
  }
  return { rows, count: count || 0 };
}

/* ---------------- cards ---------------- */
function cardHTML(l) {
  const img = (l.images && l.images[0]) || PLACEHOLDER;
  const fav = state.favs.has(Number(l.id));
  const badges = [];
  if (l.status === "sold") badges.push(`<span class="badge badge--sold">تم البيع</span>`);
  if (l.is_featured) badges.push(`<span class="badge badge--amber">مميز</span>`);
  if (l.listing_kind !== "service" && l.condition === "new") badges.push(`<span class="badge badge--mint">جديد</span>`);
  return `
  <article class="card" data-id="${l.id}">
    <a class="card__media" href="#/l/${l.id}" aria-label="${esc(l.title)}">
      <img src="${esc(img)}" alt="${esc(l.title)}" loading="lazy" onerror="this.src='${PLACEHOLDER}'">
      <div class="card__badges">${badges.join("")}</div>
    </a>
    <button class="fav-btn ${fav ? "is-on" : ""}" data-fav="${l.id}" aria-label="أضف للمفضلة" title="أضف للمفضلة">
      <svg viewBox="0 0 24 24" fill="${fav ? "currentColor" : "none"}"><path d="M12 20s-7.5-4.7-7.5-9.6A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.5 3.2C19.5 15.3 12 20 12 20Z" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>
    </button>
    <div class="card__body">
      <div class="card__price">${servicePrice(l)}</div>
      <a class="card__title" href="#/l/${l.id}">${esc(l.title)}</a>
      ${l.listing_kind === "service" ? `<span class="hint">خدمة · ${esc(l.service_area)} · ${esc(l.service_availability)}</span>` : ""}
      ${l.merchant_activity ? `<span class="tag tag--merchant">متجر موثّق · ${esc(ACTIVITY[l.merchant_activity])}</span>` : ""}
      ${l.attributes?.["صور العرض"] ? `<span class="hint">صورة توضيحية</span>` : ""}
      <div class="card__meta">
        <span class="loc"><svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10" r="2.4" stroke="currentColor" stroke-width="1.8"/></svg><span>${esc(l.city || l.governorate || "مصر")}</span></span>
        <span class="card__time">${esc(timeAgo(l.created_at))}</span>
      </div>
    </div>
  </article>`;
}

function catCardHTML(c) {
  return `<a class="cat-card" href="#/c/${esc(c.slug)}">
    <span class="cat-card__media">${c.image_url ? `<img src="${esc(c.image_url)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('is-empty');this.remove()">` : ``}<span class="cat-card__scrim"></span></span>
    <span class="cat-card__name">${esc(c.name)}</span>
  </a>`;
}

const SORTS = [["new", "الأحدث"], ["cheap", "الأرخص"], ["expensive", "الأغلى"], ["views", "الأكتر مشاهدة"]];
const COND_LABEL = { new: "جديد", like_new: "كسر زيرو", used: "مستعمل" };

function filterBarHTML(p) {
  const v = (k) => p.get(k) || "";
  const sort = v("sort") || "new";
  return `
  <div class="search-bar" id="search-bar">
    <form class="search-bar__form" id="filters">
      <div class="sb-field sb-field--grow">
        <input class="input" type="search" name="q" value="${esc(v("q"))}" placeholder="بتدور على إيه؟" aria-label="بحث">
      </div>
      <div class="sb-field"><select class="select" name="cat" aria-label="القسم"><option value="">كل الأقسام</option>${state.cats.map((c) => `<option value="${c.id}" ${String(c.id) === String(v("cat")) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
      <div class="sb-field"><select class="select" name="gov" aria-label="المحافظة"><option value="">كل المحافظات</option>${GOVERNORATES.map((g) => `<option ${g === v("gov") ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div>
      <div class="sb-field"><select class="select" name="cond" aria-label="الحالة"><option value="">الحالة</option><option value="new" ${v("cond") === "new" ? "selected" : ""}>جديد</option><option value="like_new" ${v("cond") === "like_new" ? "selected" : ""}>كسر زيرو</option><option value="used" ${v("cond") === "used" ? "selected" : ""}>مستعمل</option></select></div>
      <div class="sb-field sb-field--price"><input class="input" type="number" min="0" name="min" value="${esc(v("min"))}" placeholder="من" aria-label="أقل سعر"></div>
      <div class="sb-field sb-field--price"><input class="input" type="number" min="0" name="max" value="${esc(v("max"))}" placeholder="لـ" aria-label="أعلى سعر"></div>
      <button class="btn btn--primary sb-go" type="submit">ابحث</button>
    </form>
    <div class="sort-row">
      <div class="sort-chips">${SORTS.map(([k, label]) => `<button class="chip chip--sort ${sort === k ? "is-active" : ""}" data-sort="${k}">${label}</button>`).join("")}</div>
      <button class="chip chip--more" id="more-filters" type="button">فلاتر أكتر</button>
    </div>
    <div class="chips" id="active-chips"></div>
  </div>`;
}

function activeChips(p, onRemove) {
  const labels = {
    cat: () => (state.cats.find((c) => String(c.id) === String(p.get("cat"))) || {}).name,
    gov: () => p.get("gov"),
    cond: () => COND_LABEL[p.get("cond")],
    min: () => "من " + num(p.get("min")),
    max: () => "لـ " + num(p.get("max")),
    q: () => `"${p.get("q")}"`,
    featured: () => "مميزة"
  };
  const keys = ["q", "cat", "gov", "cond", "min", "max", "featured"].filter((k) => p.get(k));
  const el = $("#active-chips");
  if (!el) return;
  el.innerHTML = keys.length
    ? keys.map((k) => `<button class="chip chip--on" data-drop="${k}">${esc(labels[k]() || "")}<span aria-hidden="true">×</span></button>`).join("") + `<button class="chip chip--clear" data-drop="all">امسح الكل</button>`
    : "";
  $$("#active-chips [data-drop]").forEach((b) => b.onclick = () => {
    const k = b.dataset.drop;
    const np = new URLSearchParams(p.toString());
    if (k === "all") { ["q", "cat", "gov", "cond", "min", "max", "featured"].forEach((x) => np.delete(x)); }
    else np.delete(k);
    onRemove(np);
  });
}

function bindFilterBar(params, run) {
  const form = $("#filters");
  const push = (np) => {
    history.replaceState(null, "", `#/search?${np.toString()}`);
    run(np);
  };
  const current = () => new URLSearchParams(location.hash.split("?")[1] || params.toString());
  const formValues = () => {
    const np = current();
    for (const [k, val] of new FormData(form)) {
      if (String(val).trim()) np.set(k, String(val).trim());
      else np.delete(k);
    }
    return np;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    push(formValues());
  };
  form.onchange = () => form.requestSubmit();
  $$(".chip--sort").forEach((b) => b.onclick = () => {
    const np = formValues();
    if (b.dataset.sort === "new") np.delete("sort"); else np.set("sort", b.dataset.sort);
    push(np);
  });
  const more = $("#more-filters");
  if (more) more.onclick = () => $("#search-bar").classList.toggle("is-open");
}

function gridSkeleton(n = 8) {
  return `<div class="grid">${Array.from({ length: n }).map(() => `
    <div class="sk-card"><div class="sk sk-media"></div><div class="sk sk-line" style="width:50%"></div><div class="sk sk-line"></div><div class="sk sk-line" style="width:70%"></div></div>`).join("")}</div>`;
}

function emptyState(title, sub, cta) {
  return `<div class="empty">
    <svg viewBox="0 0 120 120" fill="none"><circle cx="60" cy="60" r="56" fill="#f3ecdf"/><path d="M36 78V54a24 24 0 0 1 48 0v24" stroke="#0d3b32" stroke-width="4" stroke-linecap="round"/><path d="M48 78V64a12 12 0 0 1 24 0v14" stroke="#0d3b32" stroke-width="4" stroke-linecap="round"/><circle cx="60" cy="36" r="4" fill="#ffb020"/><path d="M30 88h60" stroke="#0d3b32" stroke-width="4" stroke-linecap="round"/></svg>
    <h3>${esc(title)}</h3><p>${esc(sub)}</p>${cta || ""}</div>`;
}

async function submitSearch(input) {
  const q = input.value.trim();
  if (state.user && q.length >= 12 && q.length <= 128) {
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (session) {
        const r = await fetch("/api/query", { method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({q}) });
        if (r.status === 200) {
          const next = (await r.json()).go;
          if (typeof next === "string" && next.startsWith("/api/query?")) { input.value = ""; location.assign(next); return; }
        }
      }
    } catch { /* The normal search still works when this endpoint is unavailable. */ }
  }
  location.hash = `#/search?q=${encodeURIComponent(q)}`;
}

/* ---------------- header / footer ---------------- */
function paintChrome() {
  const strip = $("#cat-strip");
  const active = (location.hash.match(/^#\/c\/([^?]+)/) || [])[1];
  strip.innerHTML = `<a class="cat-chip ${!active && !location.hash.startsWith("#/search") ? "is-active" : ""}" href="#/">الرئيسية</a>` +
    state.cats.map((c) => `<a class="cat-chip ${active === c.slug ? "is-active" : ""}" href="#/c/${c.slug}">${esc(c.name)}</a>`).join("");
  const fc = $("#footer-cats");
  if (fc) fc.innerHTML = state.cats.slice(0, 6).map((c) => `<a href="#/c/${c.slug}">${esc(c.name)}</a>`).join("");
  const s = state.settings;
  if (s.site_name) {
    document.title = `${s.site_name} | بيع واشتري في مصر`;
    $$(".logo-word").forEach((el) => { const sm = el.querySelector("small"); el.innerHTML = `${esc(s.site_name)}${sm ? sm.outerHTML : ""}`; });
  }
  if (s.contact_email) { const a = $("#footer-contact"); if (a) { a.href = `mailto:${s.contact_email}`; a.textContent = s.contact_email; } }
  if (s.footer_text) { const fa = $("#footer-about"); if (fa) fa.textContent = s.footer_text; }
  const acct = $("#btn-account");
  if (state.user) {
    const nm = (state.profile && state.profile.full_name) || "حسابي";
    acct.querySelector(".label").textContent = nm.split(" ")[0];
    acct.setAttribute("aria-label", "حسابي");
    acct.onclick = () => (location.hash = "#/profile");
  } else {
    acct.querySelector(".label").textContent = "دخول";
    acct.setAttribute("aria-label", "تسجيل الدخول");
    acct.onclick = () => (location.hash = "#/login");
  }
  const ha = $(".header-actions");
  let adm = $("#btn-admin");
  if (state.profile && state.profile.is_admin) {
    if (!adm) {
      adm = document.createElement("a");
      adm.id = "btn-admin";
      adm.className = "hbtn";
      adm.href = "/admin";
      adm.title = "لوحة التحكم";
      adm.innerHTML = `<svg viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="2.6" stroke="currentColor" stroke-width="1.9"/><path d="M3 9.5h18M8 14.5h8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg><span class="label">لوحة التحكم</span>`;
      ha.insertBefore(adm, $("#btn-post"));
    }
  } else if (adm) adm.remove();
  $("#btn-fav").onclick = () => (location.hash = "#/favourites");
  $("#btn-post").onclick = () => (location.hash = state.user ? "#/post" : "#/login?next=post");
  $("#header-search").onsubmit = (e) => {
    e.preventDefault();
    submitSearch($("#header-q"));
  };
}

/* ---------------- pages ---------------- */
async function pageHome() {
  const app = $("#app");
  const [latest, featured, popular] = await Promise.all([
    queryListings({ limit: 16 }),
    queryListings({ limit: 4, featured: true }),
    queryListings({ limit: 10, sort: "views" })
  ]);
  const total = latest.count;
  const featRows = featured.rows;
  const heroCats = ["cars", "real-estate", "mobiles", "furniture"].map((sl) => state.cats.find((c) => c.slug === sl)).filter(Boolean);
  app.innerHTML = `
  <section class="hero">
    <div class="container hero__inner">
      <div class="hero__copy">
        <span class="hero__eyebrow">سوق للبيع والشراء في مصر</span>
        <h1>كل اللي تحتاجه، <em>على بعد خطوة</em></h1>
        <p class="sub">بيع واشتري في ${esc(state.settings.site_name || "سوقنا")} — سيارات، موبايلات، عقارات، أثاث وأكتر. اعرض إعلانك مجاناً أو دوّر على اللي تحتاجه في محافظتك.</p>
        <form class="hero-search" id="hero-form">
          <input id="hero-q" type="search" placeholder="اكتب اسم الحاجة اللي بتدور عليها..." aria-label="ابحث">
          <button class="btn btn--amber" type="submit">ابحث</button>
        </form>
        <div class="hero-stats">
          <div><b>${num(total)}</b><span>إعلان متاح</span></div>
          <div><b>${num(GOVERNORATES.length)}</b><span>محافظة</span></div>
          <div><b>${num(state.cats.length)}</b><span>قسم</span></div>
        </div>
      </div>
      <div class="hero-art">
        ${heroCats.map((c) => `<a class="tile" href="#/c/${esc(c.slug)}">${c.image_url ? `<img src="${esc(c.image_url)}" alt="${esc(c.name)}" loading="eager">` : ``}<span>${esc(c.name)}</span></a>`).join("")}
      </div>
    </div>
  </section>
  <div class="container">
    <section class="section section--cats">
      <div class="section__head"><div><h2>اتفرج على الأقسام</h2><p>اختار القسم اللي يهمك وابدأ</p></div><a class="link-more" href="#/search">كل الإعلانات ←</a></div>
      <div class="cat-grid">${state.cats.map(catCardHTML).join("")}</div>
    </section>
    ${popular.rows.length ? `
    <section class="section">
      <div class="section__head"><div><h2>الأكثر مشاهدة</h2><p>الإعلانات اللي الناس بتتفرج عليها أكتر</p></div><a class="link-more" href="#/search?sort=views">شوف الكل ←</a></div>
      <div class="rail">${popular.rows.map((l) => `<div class="rail__item">${cardHTML(l)}</div>`).join("")}</div>
    </section>` : ""}
    ${featRows.length ? `
    <section class="section">
      <div class="section__head"><div><h2>إعلانات مميزة</h2><p>أكتر الإعلانات اللي بتشد الانتباه</p></div><a class="link-more" href="#/search?featured=1">شوف الكل ←</a></div>
      <div class="grid">${featRows.map(cardHTML).join("")}</div>
    </section>` : ""}
    <section class="section">
      <div class="section__head"><div><h2>أحدث الإعلانات</h2><p>آخر اللي اتضاف على سوقنا</p></div><a class="link-more" href="#/search">شوف الكل ←</a></div>
      <div id="latest-grid">${latest.rows.length ? `<div class="grid">${latest.rows.map(cardHTML).join("")}</div>` : emptyState("لسه مفيش إعلانات", "كون أول واحد يعرض حاجة للبيع على سوقنا.", `<a class="btn btn--primary" href="#/post">أضف إعلانك الأول</a>`)}</div>
    </section>
  </div>`;
  $("#hero-form").onsubmit = (e) => { e.preventDefault(); submitSearch($("#hero-q")); };
  bindFavButtons();
}

function bindFavButtons() {
  $$("[data-fav]").forEach((b) => b.onclick = async (e) => {
    e.preventDefault();
    if (!state.user) { location.hash = "#/login"; return; }
    await toggleFav(b.dataset.fav);
    const on = state.favs.has(Number(b.dataset.fav));
    b.classList.toggle("is-on", on);
    b.querySelector("svg").setAttribute("fill", on ? "currentColor" : "none");
  });
}

async function pageCategory(slug) {
  const cat = state.cats.find((c) => c.slug === slug);
  if (!cat) { $("#app").innerHTML = `<div class="container">${emptyState("القسم مش موجود", "يمكن القسم اتشال أو الرابط غلط.")}</div>`; return; }
  const params = new URLSearchParams();
  params.set("cat", cat.id);
  await pageResults(params, cat);
}

async function pageSearch(params) {
  await pageResults(params, null);
}

async function pageResults(params, cat) {
  const app = $("#app");
  app.innerHTML = `<div class="container">
    ${cat ? `<div class="cat-hero">${cat.image_url ? `<img src="${esc(cat.image_url)}" alt="" class="cat-hero__img">` : ""}<div class="cat-hero__body"><div class="breadcrumb"><a href="#/">الرئيسية</a><span>/</span><span>${esc(cat.name)}</span></div><h1>${esc(cat.name)}</h1><p id="res-count">جاري التحميل...</p></div></div>`
      : `<div class="breadcrumb" style="padding-top:14px"><a href="#/">الرئيسية</a><span>/</span><span>${params.get("q") ? `بحث عن "${esc(params.get("q"))}"` : "كل الإعلانات"}</span></div>`}
    ${filterBarHTML(params)}
    <section class="section section--results"><div id="search-grid">${gridSkeleton(8)}</div></section>
  </div>`;

  const grid = $("#search-grid");
  let generation = 0;
  const run = async (p) => {
    const request = ++generation;
    const form = $("#filters");
    for (const key of ["q", "cat", "gov", "cond", "min", "max"]) form.elements.namedItem(key).value = p.get(key) || "";
    $$(".chip--sort").forEach((b) => b.classList.toggle("is-active", b.dataset.sort === (p.get("sort") || "new")));
    const g = (k) => p.get(k) || undefined;
    const { rows, count } = await queryListings({
      q: g("q"), category: g("cat"), gov: g("gov"), cond: g("cond"), min: g("min"), max: g("max"),
      sort: g("sort") || "new", featured: p.get("featured") === "1", limit: 48
    });
    if (request !== generation || !grid.isConnected) return;
    const resultCount = $("#res-count");
    if (resultCount) resultCount.textContent = `${num(count)} نتيجة`;
    grid.innerHTML = rows.length ? `<div class="grid">${rows.map(cardHTML).join("")}</div>`
      : emptyState("مفيش نتايج", "جرّب كلمة تانية أو وسّع نطاق البحث.", `<a class="btn btn--primary" href="#/search">امسح الفلاتر</a>`);
    bindFavButtons();
    activeChips(p, (np) => { history.replaceState(null, "", `#/search?${np.toString()}`); run(np); });
  };
  bindFilterBar(params, run);
  await run(params);
}

function banNotice(p) {
  if (!p) return "";
  const permanent = p.is_banned === true;
  const until = p.banned_until ? new Date(p.banned_until) : null;
  const active = permanent || (until && until.getTime() > Date.now());
  if (!active) return "";
  const left = until && !permanent ? humanLeft(until) : "دائم";
  return `<div class="notice notice--danger">
    <b>حسابك موقوف ${permanent ? "بشكل دائم" : "مؤقتاً"}</b>
    <p>${esc(p.ban_reason || "مخالفة سياسة الاستخدام")}</p>
    <span class="notice__meta">${permanent ? "الحظر دائم ومش هيتشال تلقائياً." : "هيتشال تلقائياً بعد " + esc(left) + "."}</span>
  </div>`;
}

function humanLeft(date) {
  const ms = date.getTime() - Date.now();
  if (ms <= 0) return "خلص";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  if (d > 0) return `${num(d)} يوم و${num(h)} ساعة`;
  if (h > 0) return `${num(h)} ساعة و${num(m)} دقيقة`;
  return `${num(m)} دقيقة`;
}

function reviewStars(value) {
  const count=Math.round(Number(value)||0);
  return `<span class="review-stars" aria-hidden="true">${"★".repeat(count)}${"☆".repeat(5-count)}</span>`;
}
async function renderListingReviews(listing, root, page=0) {
  if(!root?.isConnected) return;
  const per=8, start=page*per;
  const me=state.user?.id;
  const mine=me && me===listing.user_id;
  const [summary,entries,own]=await Promise.all([
    sb.rpc("listing_review_summary",{p_id:listing.id}).single(),
    sb.from("listing_reviews").select("reviewer_id,rating,comment,updated_at").eq("listing_id",listing.id).order("updated_at",{ascending:false}).order("reviewer_id").range(start,start+per-1),
    me&&!mine ? sb.from("listing_reviews").select("rating,comment").eq("listing_id",listing.id).eq("reviewer_id",me).maybeSingle() : Promise.resolve({data:null})
  ]);
  if(!root.isConnected)return;
  if(summary.error||entries.error||own.error){root.innerHTML='<div class="card-panel"><h2>التقييمات والتعليقات</h2><p>مش قادرين نحمّل التقييمات دلوقتي.</p><button type="button" class="btn" data-review-retry>جرّب تاني</button></div>';root.querySelector('[data-review-retry]').onclick=()=>renderListingReviews(listing,root,page);return;}
  const rows=entries.data||[], totals=summary.data||{}, existing=own.data;
  const identities=rows.length ? await sb.from("sellers_public").select("id,full_name,avatar_url").in("id",[...new Set(rows.map(x=>x.reviewer_id))]) : {data:[]};
  if(!root.isConnected)return;
  const people=Object.fromEntries((identities.data||[]).map(x=>[x.id,x]));
  root.innerHTML=`<div class="card-panel"><div class="review-head"><div><h2>التقييمات والتعليقات</h2><p>آراء أعضاء سوقنا عن الإعلان. الشراء مش متحقق منه.</p></div><div class="review-score">${totals.rating_count ? `<strong><bdi>${Number(totals.average_rating).toFixed(1)} / 5</bdi></strong>${reviewStars(totals.average_rating)}<small>${num(totals.rating_count)} تقييم</small>` : '<small>مفيش تقييمات لسه</small>'}</div></div>
  ${!me?`<p class="review-note"><a href="#/login?next=l/${Number(listing.id)}">سجّل دخولك</a> عشان تقيّم أو تكتب تعليق.</p>` : mine ? '<p class="review-note">صاحب الإعلان ما يقدرش يقيّم إعلانه.</p>' : `<form class="review-form"><fieldset><legend>${existing?"عدّل تقييمك أو تعليقك":"قيّم الإعلان أو اكتب تعليق"}</legend><div class="rating-options">${[1,2,3,4,5].map(n=>`<label><input name="rating" type="radio" value="${n}" ${existing?.rating===n?"checked":""}><span aria-hidden="true">★</span><span class="sr-only">${n} من 5</span></label>`).join("")}<button class="review-clear" type="button">بدون نجوم</button></div><label class="field">تعليقك<textarea class="textarea" name="comment" maxlength="600" rows="3" placeholder="احكي تجربتك من غير بيانات شخصية">${esc(existing?.comment||"")}</textarea></label></fieldset><div class="review-actions"><button class="btn btn--primary" type="submit">${existing?"حفظ التعديل":"انشر رأيك"}</button>${existing?'<button class="btn" type="button" data-own-review-delete>احذف رأيي</button>':''}</div><p class="hint" aria-live="polite"></p></form>`}
  <div class="review-list">${rows.length?rows.map(r=>{const person=people[r.reviewer_id];return `<article><div class="review-author">${avatarHTML(person)}<div>${person?`<a href="#/shop/${esc(r.reviewer_id)}">${esc(person.full_name||"عضو سوقنا")}</a>`:'<b>عضو سوقنا</b>'}<small>${esc(timeAgo(r.updated_at))}</small></div>${r.rating?`<b class="review-row-rating" aria-label="${r.rating} من 5">${reviewStars(r.rating)}</b>`:""}</div>${r.comment?`<p class="review-comment">${esc(r.comment)}</p>`:""}${state.profile?.is_admin&&r.reviewer_id!==me?`<button class="btn btn--sm" type="button" data-admin-review-delete="${esc(r.reviewer_id)}">احذف التعليق والتقييم</button>`:""}</article>`;}).join(""):'<p class="review-note">لسه مفيش تعليقات أو تقييمات على الإعلان.</p>'}</div>
  ${totals.entry_count>per?`<div class="review-actions">${page?'<button class="btn btn--sm" data-review-page="-1">السابق</button>':''}${start+per<totals.entry_count?'<button class="btn btn--sm" data-review-page="1">تعليقات أقدم</button>':''}</div>`:''}</div>`;
  root.querySelectorAll('[data-review-page]').forEach(b=>b.onclick=()=>renderListingReviews(listing,root,page+Number(b.dataset.reviewPage)));
  const form=root.querySelector('.review-form');
  if(form){
    form.querySelector('.review-clear').onclick=()=>form.querySelectorAll('input[name="rating"]').forEach(r=>r.checked=false);
    form.onsubmit=async event=>{
      event.preventDefault();const button=form.querySelector('[type="submit"]'), message=form.querySelector('[aria-live]');
      const comment=form.elements.comment.value.trim(), rating=Number(form.elements.rating.value)||null;
      if((!comment&&!rating)||(comment&&comment.length<2)){message.textContent='اختار عدد النجوم أو اكتب تعليق من حرفين على الأقل.';return;}
      button.disabled=true;message.textContent='جاري الحفظ…';
      const payload={rating,comment};
      const result=existing?await sb.from('listing_reviews').update(payload).eq('listing_id',listing.id).eq('reviewer_id',me).select('listing_id').single():await sb.from('listing_reviews').insert({...payload,listing_id:listing.id}).select('listing_id').single();
      if(result.error){message.textContent='رأيك ما اتحفظش. حدّث الصفحة وحاول تاني.';button.disabled=false;return;}
      toast('رأيك اتحفظ','ok');await renderListingReviews(listing,root);
    };
  }
  const remove=async (reviewer,b)=>{
    if(!window.confirm('تمسح التعليق والتقييم؟'))return;
    b.disabled=true;const {error}=await sb.from('listing_reviews').delete().eq('listing_id',listing.id).eq('reviewer_id',reviewer).select('listing_id').single();
    if(error){b.disabled=false;toast('مش قادرين نحذف الرأي','err');return;} await renderListingReviews(listing,root);
  };
  const ownDelete=root.querySelector('[data-own-review-delete]'); if(ownDelete) ownDelete.onclick=()=>remove(me,ownDelete);
  root.querySelectorAll('[data-admin-review-delete]').forEach(b=>b.onclick=()=>remove(b.dataset.adminReviewDelete,b));
}

async function pageListing(id) {
  const app = $("#app");
  app.innerHTML = `<div class="container"><section class="section">${gridSkeleton(1)}</section></div>`;
  const { data: l, error } = await sb.from("listings").select(LISTING_SELECT).eq("id", id).maybeSingle();
  if (error || !l) {
    app.innerHTML = `<div class="container"><section class="section">${emptyState("الإعلان مش موجود", "يمكن الإعلان اتشال أو الرابط مش صح.", `<a class="btn btn--primary" href="#/">الرئيسية</a>`)}</section></div>`;
    return;
  }
  const [{ data: seller }, more] = await Promise.all([
    sb.from("sellers_public").select("id,full_name,governorate,city,listings_count,created_at,is_merchant,shop_name,merchant_since,merchant_activity,avatar_url").eq("id", l.user_id).maybeSingle(),
    queryListings({ userId: l.user_id, limit: 8 })
  ]);
  const mine = state.user && state.user.id === l.user_id;
  const isFav = state.favs.has(Number(l.id));
  const seenKey = "seen:" + l.id;
  if (!sessionStorage.getItem(seenKey)) { sessionStorage.setItem(seenKey, "1"); sb.rpc("increment_listing_views", { p_id: l.id }); }
  const images = (l.images && l.images.length) ? l.images : [PLACEHOLDER];
  const condMap = { new: "جديد", like_new: "كسر زيرو", used: "مستعمل" };
  const attrs = l.attributes && typeof l.attributes === "object" ? Object.entries(l.attributes).filter(([, v]) => v !== "" && v != null) : [];
  const others = more.rows.filter((x) => Number(x.id) !== Number(l.id)).slice(0, 4);
  const merchant = seller && seller.is_merchant;
  app.innerHTML = `<div class="container">
    <div class="breadcrumb"><a href="#/">الرئيسية</a><span>/</span><a href="#/c/${esc(l.categories ? l.categories.slug : "")}">${esc(l.categories ? l.categories.name : "")}</a><span>/</span><span>${esc(l.title)}</span></div>
    <div class="detail">
      <div>
        <div class="gallery" id="gallery">
          <div class="gallery__main"><img id="main-img" src="${esc(images[0])}" alt="${esc(l.title)}" onerror="this.src='${PLACEHOLDER}'">
            ${images.length > 1 ? `<span class="gallery__count"><span id="img-idx">1</span>/${images.length}</span>` : ""}</div>
          ${images.length > 1 ? `<div class="gallery__thumbs">${images.map((src, i) => `<button class="${i === 0 ? "is-active" : ""}" data-src="${esc(src)}" aria-label="صورة ${i + 1}"><img src="${esc(src)}" alt=""></button>`).join("")}</div>` : ""}
        </div>
        <div class="detail-desc">
          <h3>وصف الإعلان</h3>
          <div class="body">${esc(l.description || "مفيش وصف مكتوب.")}</div>
          ${attrs.length ? `<div class="detail-facts" style="margin-top:14px">${attrs.map(([k, v]) => `<span class="fact"><b>${esc(k)}:</b> ${esc(v)}</span>`).join("")}</div>` : ""}
          <div class="detail-facts" style="margin-top:12px">
            <span class="fact">${num(l.views)} مشاهدة</span>
            <span class="fact">${esc(timeAgo(l.created_at))}</span>
            <span class="fact">رقم الإعلان: ${l.id}</span>
          </div>
          ${["active","sold"].includes(l.status)?`<button type="button" class="btn btn--sm review-jump" id="review-jump">شوف التقييمات واكتب رأيك</button>`:""}
        </div>
        <section class="reviews" id="listing-reviews" aria-label="تقييمات وتعليقات" ${!["active","sold"].includes(l.status) ? "hidden" : ""}></section>
        ${others.length ? `<section class="section">
          <div class="section__head"><div><h2>إعلانات تانية من ${esc((seller && (seller.shop_name || seller.full_name)) || "نفس البائع")}</h2></div>${merchant ? `<a class="link-more" href="#/shop/${esc(l.user_id)}">المتجر كامل ←</a>` : ""}</div>
          <div class="grid">${others.map(cardHTML).join("")}</div>
        </section>` : ""}
      </div>
      <aside class="detail-panel">
        <div class="detail-price">${servicePrice(l)}</div>
        <h1 class="detail-title">${esc(l.title)}</h1>
        <div class="detail-facts">
          <span class="fact">${esc(l.listing_kind === "service" ? "خدمة" : condMap[l.condition] || "مستعمل")}</span>
          <span class="fact">${esc(l.governorate)}${l.city ? " - " + esc(l.city) : ""}</span>
          <span class="fact">${esc(l.categories ? l.categories.name : "")}</span>
        </div>
        ${l.listing_kind === "service" ? `<div class="detail-facts"><span class="fact">المنطقة: ${esc(l.service_area)}</span><span class="fact">${esc(PRICE_TYPE[l.service_price_type])}</span><span class="fact">المواعيد: ${esc(l.service_availability)}</span></div>` : ""}
        <div class="seller">
          ${avatarHTML(seller)}
          <div class="seller__info">
            <b>${esc((seller && (seller.shop_name || seller.full_name)) || "بائع")} ${merchant ? `<span class="tag tag--merchant">متجر موثّق</span>` : ""}</b>
            <span>${seller ? `${num(seller.listings_count)} إعلان • عضو منذ ${new Date(seller.created_at).toLocaleDateString("ar-EG", { month: "long", year: "numeric" })}` : ""}</span>
            ${seller ? `<a class="seller__shop" href="#/shop/${esc(l.user_id)}">${merchant ? "زيارة المتجر" : "بروفايل البائع"} ←</a>` : ""}
          </div>
        </div>
        <div class="map-hint"><svg viewBox="0 0 24 24" fill="none" width="16" height="16"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11Z" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="10" r="2.4" stroke="currentColor" stroke-width="1.8"/></svg><span>${esc(l.governorate)}${l.city ? " — " + esc(l.city) : ""}</span></div>
        <div class="phone-reveal">
          <div id="phone-box"><button class="btn btn--amber btn--block" id="reveal">إظهار رقم الموبايل</button></div>
          <div class="detail-side-actions">
            <button class="btn btn--block ${isFav ? "" : "btn--ghost"}" id="fav-toggle">${isFav ? "في المفضلة" : "أضف للمفضلة"}</button>
            <button class="btn btn--ghost btn--block" id="report-btn">بلّغ عن الإعلان</button>
          </div>
          ${mine ? `<a class="btn btn--primary btn--block" style="margin-top:8px" href="#/edit/${l.id}">تعديل الإعلان</a>` : ""}
        </div>
      </aside>
    </div>
  </div>
  <div class="sticky-contact">
    <div class="sticky-contact__price">${servicePrice(l)}</div>
    <button class="btn btn--amber" id="reveal-mobile">اتصل بالبائع</button>
  </div>`;

  if (["active", "sold"].includes(l.status)) {
    const reviews=$("#listing-reviews"); renderListingReviews(l,reviews);
    $("#review-jump").onclick=()=>reviews.scrollIntoView({block:"start"});
  }

  let idx = 0;
  const show = (i) => {
    idx = (i + images.length) % images.length;
    $("#main-img").src = images[idx];
    const counter = $("#img-idx"); if (counter) counter.textContent = idx + 1;
    $$(".gallery__thumbs button").forEach((x, xi) => x.classList.toggle("is-active", xi === idx));
  };
  $$(".gallery__thumbs button").forEach((b, i) => b.onclick = () => show(i));
  const g = $("#gallery");
  let tx = 0;
  g.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
  g.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - tx;
    if (Math.abs(dx) > 45) show(idx + (dx > 0 ? 1 : -1));
  }, { passive: true });

  const reveal = async () => {
    if (!state.user) { toast("سجل دخول الأول عشان تشوف رقم البائع", "err"); location.hash = "#/login"; return; }
    const { data, error } = await sb.rpc("reveal_phone", { p_listing_id: l.id });
    if (error) {
      const msg = String(error.message || "");
      toast(/الحد الأقصى/.test(msg) ? msg : /موقوف/.test(msg) ? "حسابك موقوف" : "مش قادرين نعرض الرقم دلوقتي", "err");
      return;
    }
    if (!data) { toast("صاحب الإعلان ماحطش رقم تواصل", "err"); return; }
    const html = `<a class="phone-number" href="tel:${esc(data)}">${esc(data)}</a>
      <a class="btn btn--block" style="margin-top:8px" href="https://wa.me/2${esc(String(data).replace(/\D/g, ""))}" target="_blank" rel="noopener">واتساب</a>`;
    $("#phone-box").innerHTML = html;
    const mob = $(".sticky-contact");
    if (mob) mob.innerHTML = `<a class="btn btn--amber btn--block" href="tel:${esc(data)}">${esc(data)}</a>`;
  };
  $("#reveal").onclick = reveal;
  const rm = $("#reveal-mobile"); if (rm) rm.onclick = reveal;

  $("#fav-toggle").onclick = async () => {
    if (!state.user) { location.hash = "#/login"; return; }
    await toggleFav(l.id);
    const on = state.favs.has(Number(l.id));
    $("#fav-toggle").textContent = on ? "في المفضلة" : "أضف للمفضلة";
    $("#fav-toggle").classList.toggle("btn--ghost", !on);
  };
  $("#report-btn").onclick = () => openReport(l.id);
  bindFavButtons();
}

async function toggleFav(id) {
  if (!state.user) return;
  const has = state.favs.has(Number(id));
  if (has) {
    await sb.from("favorites").delete().eq("user_id", state.user.id).eq("listing_id", id);
    state.favs.delete(Number(id));
  } else {
    const { error } = await sb.from("favorites").insert({ user_id: state.user.id, listing_id: id });
    if (error) { toast("مش قادرين نضيف للمفضلة", "err"); return; }
    state.favs.add(Number(id));
  }
  document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => {
    const on = state.favs.has(Number(id));
    b.classList.toggle("is-on", on);
    b.querySelector("svg").setAttribute("fill", on ? "currentColor" : "none");
  });
}

function openReport(listingId) {
  const m = modal(`<h3>بلّغ عن الإعلان</h3><p class="sub">ساعدنا نحافظ على سوقنا آمن. البلاغ بيتراجع من فريق الإدارة.</p>
    <div class="field"><label>سبب البلاغ</label><select class="select" id="rep-reason">
      <option value="محتوى مخالف">محتوى مخالف</option>
      <option value="سعر مضلل">سعر مضلل</option>
      <option value="إعلان مكرر">إعلان مكرر</option>
      <option value="احتيال أو نصب">احتيال أو نصب</option>
      <option value="منتج ممنوع">منتج ممنوع</option>
      <option value="أخرى">سبب آخر</option></select></div>
    <div class="field"><label>تفاصيل (اختياري)</label><textarea class="textarea" id="rep-details" maxlength="500" placeholder="اشرح المشكلة بإيجاز..."></textarea></div>
    <div class="modal-actions"><button class="btn" id="rep-cancel">إلغاء</button><button class="btn btn--danger" id="rep-send">إرسال البلاغ</button></div>`);
  m.querySelector("#rep-cancel").onclick = closeModal;
  m.querySelector("#rep-send").onclick = async () => {
    if (!state.user) { closeModal(); location.hash = "#/login"; return; }
    const reason = m.querySelector("#rep-reason").value;
    const details = m.querySelector("#rep-details").value.trim().slice(0, 500);
    const btn = m.querySelector("#rep-send"); btn.disabled = true; btn.textContent = "جاري الإرسال...";
    const { error } = await sb.from("reports").insert({ listing_id: listingId, reporter_id: state.user.id, reason, details });
    if (error) { toast("البلاغ مابعتش، جرّب تاني", "err"); btn.disabled = false; btn.textContent = "إرسال البلاغ"; return; }
    closeModal(); toast("تم إرسال البلاغ، شكراً ليك ❤️", "ok");
  };
}

/* ---------------- auth ---------------- */
function pageLogin(next) {
  $("#app").innerHTML = `<div class="auth-wrap"><div class="auth-card">
    <h1>أهلاً بيك في سوقنا</h1>
    <p class="sub">سجّل دخولك أو اعمل حساب جديد وابدأ تبيع وتشتري</p>
    <div class="auth-tabs"><button class="is-active" id="tab-in">دخول</button><button id="tab-up">حساب جديد</button></div>
    <form id="auth-form" novalidate>
      <div class="field" id="f-name" style="display:none"><label>الاسم بالكامل</label><input class="input" name="full_name" autocomplete="name" maxlength="60"><div class="err">اكتب اسمك (3 حروف على الأقل)</div></div>
      <div class="field"><label>البريد الإلكتروني</label><input class="input" name="email" type="email" required autocomplete="email" maxlength="120"><div class="err">بريد إلكتروني غير صحيح</div></div>
      <div class="field"><label>كلمة السر</label><input class="input" name="password" type="password" required minlength="6" autocomplete="current-password" maxlength="72"><div class="err">كلمة السر 6 حروف على الأقل</div></div>
      <div class="field" id="f-phone" style="display:none"><label>رقم الموبايل</label><input class="input" name="phone" inputmode="tel" placeholder="01xxxxxxxxx" maxlength="14"><div class="err">رقم مصري غير صحيح</div></div>
      <button class="btn btn--primary btn--block" id="auth-submit" style="margin-top:6px">دخول</button>
      <p class="hint" style="text-align:center;margin-top:12px"><a href="#" id="forgot" style="color:#0d3b32;font-weight:600">نسيت كلمة السر؟</a></p>
    </form>
  </div></div>`;
  let mode = "in";
  const setMode = (m) => {
    mode = m;
    $("#tab-in").classList.toggle("is-active", m === "in");
    $("#tab-up").classList.toggle("is-active", m === "up");
    $("#f-name").style.display = $("#f-phone").style.display = m === "up" ? "" : "none";
    $("#auth-submit").textContent = m === "up" ? "اعمل حساب" : "دخول";
  };
  $("#tab-in").onclick = () => setMode("in");
  $("#tab-up").onclick = () => setMode("up");
  $("#forgot").onclick = async (e) => {
    e.preventDefault();
    const email = $("#auth-form").email.value.trim();
    if (!email) { toast("اكتب بريدك الأول", "err"); return; }
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/#/login" });
    toast(error ? "مش قادرين نبعت اللينك دلوقتي" : "بعتنا لينك استرجاع على بريدك", error ? "err" : "ok");
  };
  $("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const email = f.email.value.trim();
    const password = f.password.value;
    const btn = $("#auth-submit"); btn.disabled = true;
    try {
      if (mode === "up") {
        const full_name = f.full_name.value.trim();
        const phone = f.phone.value.trim();
        if (full_name.length < 3) { toast("اكتب اسمك كامل", "err"); return; }
        if (phone && !/^01[0-9]{9}$/.test(phone)) { toast("رقم الموبايل لازم يبقى مصري صحيح", "err"); return; }
        const { error } = await sb.auth.signUp({ email, password, options: { data: { full_name, phone } } });
        if (error) { toast(arErr(error.message), "err"); return; }
        toast("تم إنشاء الحساب، أهلاً بيك! 🎉", "ok");
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) { toast(arErr(error.message), "err"); return; }
      }
      await afterAuth();
      const pr = state.profile;
      const stillBanned = pr && (pr.is_banned || (pr.banned_until && new Date(pr.banned_until) > new Date()));
      if (stillBanned) {
        const until = pr.banned_until ? new Date(pr.banned_until) : null;
        const left = until ? humanLeft(until) : "دائم";
        await fetch("/api/query", {method:"DELETE"}).catch(() => {}); await sb.auth.signOut(); state.user = null; state.profile = null;
        toast(`حسابك موقوف: ${pr.ban_reason || "مخالفة السياسة"} — ${until ? "باقي " + left : "حظر دائم"}`, "err");
        return;
      }
      if (!next && state.profile?.is_admin) { location.hash = "#/"; return; }
      location.hash = next ? (next === "post" ? "#/post" : "#/" + next) : "#/my";
    } finally { btn.disabled = false; }
  };
}
function arErr(m = "") {
  if (/Invalid login credentials/i.test(m)) return "البريد أو كلمة السر غلط";
  if (/already registered/i.test(m)) return "البريد ده مسجل قبل كده، جرّب تدخل";
  if (/Password should be/i.test(m)) return "كلمة السر ضعيفة، 6 حروف على الأقل";
  if (/rate limit|too many/i.test(m)) return "محاولات كتير، استنى شوية وجرّب تاني";
  return "حصلت مشكلة، جرّب تاني";
}

/* ---------------- post / edit ---------------- */
async function pagePost(editId) {
  if (!state.user) { location.hash = "#/login?next=post"; return; }
  await loadProfile();
  if (state.profile && (state.profile.is_banned || (state.profile.banned_until && new Date(state.profile.banned_until) > new Date()))) {
    $("#app").innerHTML = `<div class="container"><section class="section">${banNotice(state.profile)}</section></div>`;
    return;
  }
  let existing = null;
  if (editId) {
    const { data } = await sb.from("listings").select("*").eq("id", editId).maybeSingle();
    if (!data || data.user_id !== state.user.id) { toast("الإعلان مش بتاعك", "err"); location.hash = "#/my"; return; }
    existing = data;
    const { data: ownPhone } = await sb.rpc("listing_phone", { p_listing_id: Number(editId) });
    existing.phone = ownPhone || "";
  }
  const cats = state.cats;
  const initialKind = existing?.listing_kind || (state.profile?.merchant_activity === "services" ? "service" : "goods");
  const approvedCat = cats.find((c) => String(c.id) === String(state.profile?.merchant_category_id));
  const serviceCat = cats.find((c) => c.slug === "services");
  const selCat = existing?.category_id ?? (approvedCat || (initialKind === "service" ? serviceCat : null) || cats[0])?.id;
  $("#app").innerHTML = `<div class="container form-wrap">
    <div class="breadcrumb"><a href="#/">الرئيسية</a><span>/</span><span>${editId ? "تعديل إعلان" : "أضف إعلان"}</span></div>
    <div class="section__head" style="margin-top:14px"><div><h2>${editId ? "تعديل الإعلان" : "اعرض حاجتك للبيع"}</h2><p>املأ البيانات بدقة عشان تبيع أسرع</p></div></div>
    <form class="card-panel" id="post-form" novalidate>
      <div class="field"><label for="listing-kind">نوع الإعلان</label><select class="select" id="listing-kind" name="listing_kind">${options({goods:"منتج",service:"خدمة"},initialKind)}</select></div>
      <div class="field"><label>صور الإعلان</label>
        <div class="upload" id="drop"><svg viewBox="0 0 24 24" fill="none"><path d="M12 16V4m0 0 4 4m-4-4L8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <b>اضغط لاختيار الصور</b><span>حتى ${SITE.maxImages} صور، JPG أو PNG، أقصى ${SITE.maxImageMB} ميجا للصورة</span></div>
        <input type="file" id="file-input" accept="image/jpeg,image/png,image/webp" multiple class="sr-only">
        <div class="thumbs" id="thumbs"></div><div class="err" id="img-err">أقصى عدد ${SITE.maxImages} صور</div>
      </div>
      <div class="field"><label>عنوان الإعلان *</label><input class="input" name="title" maxlength="80" required placeholder="اكتب اسم المنتج وحالته" value="${esc(existing ? existing.title : "")}"><div class="err">العنوان لازم 5 حروف على الأقل</div></div>
      <div class="row-2">
        <div class="field"><label>القسم *</label><select class="select" name="category_id" id="cat-sel">${cats.map((c) => `<option value="${c.id}" ${String(c.id) === String(selCat) ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        <div class="field" id="condition-field"><label>الحالة *</label><select class="select" name="condition">
          <option value="used" ${existing && existing.condition === "used" ? "selected" : ""}>مستعمل</option>
          <option value="like_new" ${existing && existing.condition === "like_new" ? "selected" : ""}>كسر زيرو</option>
          <option value="new" ${existing && existing.condition === "new" ? "selected" : ""}>جديد</option></select></div>
      </div>
      <div id="extra-fields"></div>
      <div id="service-fields" hidden>
        <div class="field"><label for="service-area">منطقة تقديم الخدمة *</label><input class="input" id="service-area" name="service_area" maxlength="100" placeholder="اكتب المناطق اللي بتخدمها" value="${esc(existing?.service_area)}"></div>
        <div class="row-2"><div class="field"><label for="service-price-type">طريقة التسعير</label><select class="select" id="service-price-type" name="service_price_type">${options(PRICE_TYPE,existing?.service_price_type || "fixed")}</select></div>
        <div class="field"><label for="service-availability">مواعيد التوفر *</label><input class="input" id="service-availability" name="service_availability" maxlength="120" placeholder="اكتب أيام وساعات العمل" value="${esc(existing?.service_availability)}"></div></div>
      </div>
      <div class="row-2">
        <div class="field"><label>السعر (جنيه) *</label><input class="input" name="price" type="number" min="0" step="1" required placeholder="0" value="${existing ? existing.price : ""}"><div class="err">اكتب سعر صحيح</div></div>
        <div class="field"><label>&nbsp;</label><label style="display:flex;align-items:center;gap:8px;font-weight:500;font-size:14px"><input type="checkbox" name="is_negotiable" ${existing && existing.is_negotiable ? "checked" : ""}> السعر قابل للتفاوض</label></div>
      </div>
      <div class="row-2">
        <div class="field"><label>المحافظة *</label><select class="select" name="governorate">${GOVERNORATES.map((g) => `<option ${((existing && existing.governorate) || (state.profile && state.profile.governorate)) === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div>
        <div class="field"><label>المدينة / المنطقة</label><input class="input" name="city" maxlength="40" placeholder="اكتب اسم المدينة أو المنطقة" value="${esc((existing && existing.city) || (state.profile && state.profile.city) || "")}"></div>
      </div>
      <div class="field"><label>رقم الموبايل للتواصل *</label><input class="input" name="phone" inputmode="tel" maxlength="14" required placeholder="01xxxxxxxxx" value="${esc((existing && existing.phone) || (state.profile && state.profile.phone) || "")}"><div class="err">رقم مصري غير صحيح</div></div>
      <div class="field"><label>وصف الإعلان *</label><textarea class="textarea" name="description" maxlength="2000" required placeholder="اكتب تفاصيل الحاجة: حالتها، سبب البيع، أي ملاحظات...">${esc(existing ? existing.description : "")}</textarea><div class="err">الوصف لازم 15 حرف على الأقل</div></div>
      <button class="btn btn--primary btn--block" id="submit-post" type="submit">${editId ? "حفظ التعديلات" : "انشر الإعلان"}</button>
      <p class="hint" style="text-align:center;margin-top:10px">الإعلان بيتراجع من الإدارة قبل ما يظهر للجميع</p>
    </form></div>`;

  let files = [];
  if (existing && existing.images) files = existing.images.map((u) => ({ url: u }));
  const drawThumbs = () => {
    $("#thumbs").innerHTML = files.map((f, i) => `<div class="thumb"><img src="${esc(f.url || f.preview)}" alt=""><button type="button" data-i="${i}">×</button></div>`).join("");
    $$("#thumbs button").forEach((b) => b.onclick = () => { files.splice(Number(b.dataset.i), 1); drawThumbs(); });
  };
  drawThumbs();
  const addFiles = (list) => {
    for (const f of list) {
      if (files.length >= SITE.maxImages) { toast(`أقصى ${SITE.maxImages} صور`, "err"); break; }
      if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast("نوع الصورة مش مدعوم", "err"); continue; }
      if (f.size > SITE.maxImageMB * 1024 * 1024) { toast("الصورة كبيرة أوي", "err"); continue; }
      files.push({ file: f, preview: URL.createObjectURL(f) });
    }
    drawThumbs();
  };
  $("#drop").onclick = () => $("#file-input").click();
  $("#file-input").onchange = (e) => { addFiles(e.target.files); e.target.value = ""; };
  $("#drop").addEventListener("dragover", (e) => { e.preventDefault(); });
  $("#drop").addEventListener("drop", (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });

  const renderExtra = () => {
    const c = cats.find((x) => String(x.id) === String($("#cat-sel").value));
    const fields = (c && Array.isArray(c.fields)) ? c.fields : [];
    $("#extra-fields").innerHTML = fields.length ? `<div class="row-2">${fields.map((f) => {
      const val = existing && existing.attributes ? (existing.attributes[f.label] || "") : "";
      if (f.type === "select") return `<div class="field"><label>${esc(f.label)}</label><select class="select" data-attr="${esc(f.label)}">${(f.options || []).map((o) => `<option ${o === val ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></div>`;
      return `<div class="field"><label>${esc(f.label)}</label><input class="input" data-attr="${esc(f.label)}" value="${esc(val)}" maxlength="60"></div>`;
    }).join("")}</div>` : "";
  };
  renderExtra();
  $("#cat-sel").onchange = renderExtra;
  const syncListingKind = () => {
    const service = $("#listing-kind").value === 'service';
    $("#service-fields").hidden = !service;
    $("#condition-field").hidden = service;
    const priceInput = $("#post-form").elements.namedItem("price");
    priceInput.disabled = service && $("#service-price-type").value === "quote";
    $("#post-form").elements.namedItem("title").placeholder = service ? "اكتب اسم الخدمة" : "اكتب اسم المنتج وحالته";
    $("#post-form").elements.namedItem("description").placeholder = service ? "اكتب تفاصيل الخدمة وما يشمله السعر..." : "اكتب تفاصيل الحاجة: حالتها، سبب البيع، أي ملاحظات...";
  };
  $("#listing-kind").onchange = () => {
    const category = $("#cat-sel");
    if (!existing && $("#listing-kind").value === "service" && serviceCat && category.value === String(cats[0]?.id) && !approvedCat) {
      category.value = String(serviceCat.id);
      renderExtra();
    }
    syncListingKind();
  };
  $("#service-price-type").onchange = syncListingKind;
  syncListingKind();

  $("#post-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const errs = [];
    const title = f.title.value.trim();
    const description = f.description.value.trim();
    const service = f.listing_kind.value === "service";
    const quote = service && f.service_price_type.value === "quote";
    const price = quote ? 0 : (f.price.value === "" ? NaN : Number(f.price.value));
    if (service && f.service_area.value.trim().length < 2) errs.push(f.service_area);
    if (service && f.service_availability.value.trim().length < 2) errs.push(f.service_availability);
    const phone = f.phone.value.trim();
    if (title.length < 5) errs.push(f.title);
    if (description.length < 15) errs.push(f.description);
    if (!Number.isFinite(price) || price < 0 || price > 99999999 || (service && !quote && price <= 0)) errs.push(f.price);
    if (!/^01[0-9]{9}$/.test(phone)) errs.push(f.phone);
    $$("#post-form .field").forEach((el) => el.classList.remove("has-err"));
    if (errs.length) { errs.forEach((el) => el.closest(".field").classList.add("has-err")); toast("راجع البيانات المطلوبة", "err"); return; }

    const btn = $("#submit-post"); btn.disabled = true; btn.textContent = "جاري النشر...";
    try {
      const urls = [];
      for (const item of files) {
        if (item.url) { urls.push(item.url); continue; }
        const ext = (item.file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
        const path = `${state.user.id}/${crypto.randomUUID()}.${ext}`;
        const { error } = await sb.storage.from("listing-images").upload(path, item.file, { cacheControl: "3600", upsert: false, contentType: item.file.type });
        if (error) { toast("فشل رفع صورة، جرّب تاني", "err"); btn.disabled = false; btn.textContent = "انشر الإعلان"; return; }
        const { data } = sb.storage.from("listing-images").getPublicUrl(path);
        urls.push(data.publicUrl);
      }
      const attributes = {};
      $$("#extra-fields [data-attr]").forEach((el) => { const v = el.value.trim(); if (v) attributes[el.dataset.attr] = v; });
      const payload = {
        title, description, price,
        is_negotiable: quote || f.is_negotiable.checked,
        condition: service ? "used" : f.condition.value,
        listing_kind: service ? "service" : "goods",
        service_area: service ? f.service_area.value.trim() : null,
        service_price_type: service ? f.service_price_type.value : null,
        service_availability: service ? f.service_availability.value.trim() : null,
        category_id: Number(f.category_id.value),
        governorate: f.governorate.value,
        city: f.city.value.trim().slice(0, 40),
        images: urls, attributes,
        status: editId ? (existing.status === "rejected" ? "pending" : existing.status) : "pending"
      };
      let savedId = editId ? Number(editId) : null;
      if (editId) {
        const { error } = await sb.from("listings").update(payload).eq("id", editId);
        if (error) throw error;
      } else {
        const { data, error } = await sb.from("listings").insert({ ...payload, user_id: state.user.id }).select("id").single();
        if (error) throw error;
        savedId = data.id;
      }
      const { error: phErr } = await sb.rpc("set_listing_phone", { p_listing_id: savedId, p_phone: phone });
      if (phErr) throw phErr;
      toast(editId ? "تم حفظ التعديلات" : "إعلانك اتنشر وهو دلوقتي في المراجعة", "ok");
      location.hash = `#/l/${savedId}`;
    } catch (err) {
      console.error(err);
      toast("مش قادرين ننشر الإعلان، جرّب تاني", "err");
    } finally { btn.disabled = false; btn.textContent = editId ? "حفظ التعديلات" : "انشر الإعلان"; }
  };
}

/* ---------------- merchant ---------------- */
async function pageMerchant() {
  if (!state.user) { location.hash = "#/login?next=merchant"; return; }
  await loadProfile();
  const p = state.profile || {};
  const { data: req } = await sb.from("merchant_requests").select("id,shop_name,status,admin_note,created_at,activity").eq("user_id", state.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const app = $("#app");
  const head = `<div class="section__head" style="margin-top:18px"><div><h2>حساب تاجر</h2><p>بيع منتجاتك أو اعرض خدماتك ووصل لعملاء أكتر</p></div></div>`;

  if (p.is_merchant) {
    app.innerHTML = `<div class="container form-wrap">${head}
      <div class="card-panel">
        <div class="merchant-head"><div class="avatar">${esc((p.shop_name || p.full_name || "م").trim().charAt(0))}</div>
          <div><b>${esc(p.shop_name || p.full_name || "")}</b><span>متجر معتمد منذ ${p.merchant_since ? new Date(p.merchant_since).toLocaleDateString("ar-EG", { month: "long", year: "numeric" }) : ""}</span></div>
          <span class="tag tag--merchant">تاجر معتمد</span></div>
        <ul class="perk-list">
          <li>نوع النشاط: ${esc(ACTIVITY[p.merchant_activity] || ACTIVITY.goods)}.</li>
          <li>حد نشر أعلى: 20 إعلان كل 10 دقايق بدل 5.</li>
          <li>صفحة متجر باسمك بتجمع كل إعلاناتك.</li>
          <li>شارة "متجر موثّق" على كل إعلاناتك.</li>
        </ul>
        <a class="btn btn--primary" href="#/shop/${esc(state.user.id)}">افتح صفحة متجري</a>
      </div></div>`;
    return;
  }

  if (req && req.status === "pending") {
    app.innerHTML = `<div class="container form-wrap">${head}
      <div class="card-panel"><div class="notice notice--info"><b>طلبك تحت المراجعة</b>
        <p>استلمنا طلب متجر باسم "${esc(req.shop_name)}" (${esc(ACTIVITY[req.activity])}) وهنراجعه ونجاوبك من خلال الموقع.</p></div>
        <a class="btn" href="#/support">افتح تذكرة دعم</a></div></div>`;
    return;
  }

  app.innerHTML = `<div class="container form-wrap">${head}
    ${req && req.status === "rejected" ? `<div class="notice notice--danger"><b>الطلب السابق اترفض</b><p>${esc(req.admin_note || "مفيش سبب مكتوب")}</p><span class="notice__meta">تقدر تقدّم طلب جديد بعد تصحيح البيانات.</span></div>` : ""}
    ${banNotice(p)}
    <form class="card-panel" id="merchant-form">
      <div class="field"><label>اسم المتجر *</label><input class="input" name="shop_name" maxlength="60" required placeholder="اكتب اسم متجرك" value="${esc((req && req.shop_name) || "")}"></div>
      <div class="row-2">
        <div class="field"><label>رقم الموبايل *</label><input class="input" name="phone" inputmode="tel" maxlength="14" required placeholder="01xxxxxxxxx" value="${esc(p.phone || "")}"></div>
        <div class="field"><label>القسم الأساسي</label><select class="select" name="category_id">${state.cats.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div>
      </div>
      <div class="field"><label for="merchant-activity">نوع النشاط *</label><select class="select" id="merchant-activity" name="activity">${options(ACTIVITY,req?.activity || "goods")}</select></div>
      <div class="field"><label>نبذة عن المتجر</label><textarea class="textarea" name="message" maxlength="600" placeholder="بتشتغل في إيه ومن إمتى..."></textarea></div>
      <button class="btn btn--primary btn--block" type="submit">ابعت طلب التاجر</button>
      <p class="hint" style="text-align:center;margin-top:10px">الطلب بيراجعه فريق سوقنا قبل التفعيل.</p>
    </form></div>`;
  $("#merchant-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector("button[type=submit]");
    btn.disabled = true;
    const { error } = await sb.rpc("request_merchant_activity", {
      p_activity: f.activity.value,
      p_shop_name: f.shop_name.value.trim(),
      p_phone: f.phone.value.trim(),
      p_category_id: Number(f.category_id.value),
      p_message: f.message.value.trim()
    });
    btn.disabled = false;
    if (error) { toast(error.message || "مش قادرين نبعت الطلب", "err"); return; }
    toast("طلبك اتبعت وهيتراجع قريب", "ok");
    pageMerchant();
  };
}

async function pageShop(userId) {
  const app = $("#app");
  app.innerHTML = `<div class="container"><section class="section">${gridSkeleton(6)}</section></div>`;
  const { data: seller } = await sb.from("sellers_public").select("id,full_name,governorate,city,listings_count,created_at,is_merchant,shop_name,merchant_since,merchant_activity,avatar_url").eq("id", userId).maybeSingle();
  if (!seller) { app.innerHTML = `<div class="container">${emptyState("البروفايل مش موجود", "يمكن الحساب اتشال.", `<a class="btn" href="#/">الرئيسية</a>`)}</div>`; return; }
  const { rows, count } = await queryListings({ userId, limit: 48 });
  app.innerHTML = `<div class="container">
    <div class="shop-head">
      ${avatarHTML(seller, true)}
      <div class="shop-head__info">
        <h1>${esc(seller.shop_name || seller.full_name || "متجر")} ${seller.is_merchant ? `<span class="tag tag--merchant">متجر موثّق</span>` : ""}</h1>
        <p>${seller.is_merchant ? `${esc(ACTIVITY[seller.merchant_activity] || ACTIVITY.goods)} • ` : ""}${num(count)} إعلان • عضو منذ ${new Date(seller.created_at).toLocaleDateString("ar-EG", { month: "long", year: "numeric" })}${seller.governorate ? " • " + esc(seller.governorate) : ""}</p>
      </div>
    </div>
    <section class="section"><div class="section__head"><div><h2>${seller.is_merchant ? "إعلانات المتجر" : "إعلانات المستخدم"}</h2></div></div>
      ${rows.length ? `<div class="grid">${rows.map(cardHTML).join("")}</div>` : emptyState("مفيش إعلانات منشورة", "الحساب ده مفيش عنده إعلانات متاحة دلوقتي.")}
    </section></div>`;
  bindFavButtons();
}

/* ---------------- support tickets ---------------- */
const TICKET_CATS = [["account", "الحساب"], ["listing", "إعلان"], ["payment", "دفع"], ["merchant", "متجر"], ["bug", "مشكلة تقنية"], ["other", "حاجة تانية"]];
const TICKET_STATUS = { open: "مفتوحة", answered: "فيه رد", closed: "مقفولة" };

async function pageSupport() {
  if (!state.user) { location.hash = "#/login?next=support"; return; }
  const app = $("#app");
  app.innerHTML = `<div class="container"><section class="section">
    <div class="section__head"><div><h2>الدعم والمساعدة</h2><p>ابعتلنا مشكلتك وهنرد عليك هنا في الموقع</p></div><button class="btn btn--primary btn--sm" id="new-ticket">تذكرة جديدة</button></div>
    <div id="ticket-list"><div class="sk" style="height:90px"></div></div>
  </section></div>`;
  const { data } = await sb.from("tickets").select("id,subject,category,status,priority,created_at,updated_at").order("updated_at", { ascending: false }).limit(50);
  const rows = data || [];
  $("#ticket-list").innerHTML = rows.length ? `<div class="ticket-list">${rows.map((t) => `
    <a class="ticket-row" href="#/support/${t.id}">
      <div class="ticket-row__main"><b>${esc(t.subject)}</b><span>${esc((TICKET_CATS.find(([k]) => k === t.category) || [, "عام"])[1])} • ${esc(timeAgo(t.updated_at))}</span></div>
      <span class="pill pill--${t.status === "answered" ? "ok" : t.status === "closed" ? "" : "warn"}">${esc(TICKET_STATUS[t.status] || t.status)}</span>
    </a>`).join("")}</div>`
    : emptyState("مفيش تذاكر", "لو عندك مشكلة أو سؤال، افتح تذكرة وفريق الدعم هيرد عليك.");
  $("#new-ticket").onclick = () => {
    const m = modal(`<h3>تذكرة جديدة</h3>
      <div class="field"><label>الموضوع</label><input class="input" id="t-subject" maxlength="120" placeholder="اكتب الموضوع في سطر"></div>
      <div class="row-2">
        <div class="field"><label>النوع</label><select class="select" id="t-cat">${TICKET_CATS.map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
        <div class="field"><label>الأهمية</label><select class="select" id="t-prio"><option value="normal">عادي</option><option value="high">مهم</option><option value="urgent">عاجل</option></select></div>
      </div>
      <div class="field"><label>التفاصيل</label><textarea class="textarea" id="t-body" maxlength="4000" placeholder="اشرح المشكلة بالتفصيل..."></textarea></div>
      <div class="modal-actions"><button class="btn" id="t-cancel">إلغاء</button><button class="btn btn--primary" id="t-send">ابعت</button></div>`);
    m.querySelector("#t-cancel").onclick = closeModal;
    m.querySelector("#t-send").onclick = async () => {
      const { data: id, error } = await sb.rpc("create_ticket", {
        p_subject: m.querySelector("#t-subject").value.trim(),
        p_category: m.querySelector("#t-cat").value,
        p_body: m.querySelector("#t-body").value.trim(),
        p_priority: m.querySelector("#t-prio").value
      });
      if (error) { toast(error.message || "مش قادرين نبعت التذكرة", "err"); return; }
      closeModal(); toast("تم فتح التذكرة", "ok");
      location.hash = `#/support/${id}`;
    };
  };
}

async function pageTicket(id) {
  if (!state.user) { location.hash = "#/login?next=support"; return; }
  const app = $("#app");
  const { data: t } = await sb.from("tickets").select("id,user_id,subject,category,status,priority,created_at,updated_at").eq("id", id).maybeSingle();
  if (!t) { app.innerHTML = `<div class="container">${emptyState("التذكرة مش موجودة", "يمكن الرابط غلط.", `<a class="btn" href="#/support">كل التذاكر</a>`)}</div>`; return; }
  const { data: msgs } = await sb.from("ticket_messages").select("id,body,is_admin,created_at,author_id").eq("ticket_id", id).order("created_at");
  app.innerHTML = `<div class="container form-wrap">
    <a href="#/support" class="link-more" style="margin-bottom:10px;display:inline-block">← كل التذاكر</a>
    <div class="section__head"><div><h2>${esc(t.subject)}</h2><p>${esc((TICKET_CATS.find(([k]) => k === t.category) || [, "عام"])[1])} • ${esc(timeAgo(t.created_at))}</p></div>
      <span class="pill pill--${t.status === "answered" ? "ok" : t.status === "closed" ? "" : "warn"}">${esc(TICKET_STATUS[t.status] || t.status)}</span></div>
    <div class="thread">${(msgs || []).map((m) => `<div class="msg ${m.is_admin ? "msg--admin" : "msg--me"}">
        <div class="msg__meta">${m.is_admin ? "فريق سوقنا" : "انت"} • ${esc(timeAgo(m.created_at))}</div>
        <div class="msg__body">${esc(m.body)}</div></div>`).join("")}</div>
    ${t.status === "closed" ? `<div class="notice notice--info"><b>التذكرة مقفولة</b><p>لو المشكلة لسه موجودة افتح تذكرة جديدة.</p></div>` : `
    <form class="card-panel" id="reply-form" style="margin-top:14px">
      <div class="field"><label>ردك</label><textarea class="textarea" name="body" maxlength="4000" placeholder="اكتب ردك..." required></textarea></div>
      <div class="detail-side-actions"><button class="btn btn--primary" type="submit">ابعت الرد</button><button class="btn btn--ghost" type="button" id="close-ticket">اقفل التذكرة</button></div>
    </form>`}
  </div>`;
  const rf = $("#reply-form");
  if (rf) rf.onsubmit = async (e) => {
    e.preventDefault();
    const body = rf.body.value.trim();
    if (body.length < 2) return;
    const { error } = await sb.rpc("reply_ticket", { p_ticket_id: Number(id), p_body: body });
    if (error) { toast(error.message || "مش قادرين نبعت الرد", "err"); return; }
    pageTicket(id);
  };
  const ct = $("#close-ticket");
  if (ct) ct.onclick = async () => {
    const { error } = await sb.rpc("set_ticket_status", { p_ticket_id: Number(id), p_status: "closed" });
    if (error) { toast(error.message || "مش قادرين نقفل التذكرة", "err"); return; }
    toast("تم قفل التذكرة", "ok"); pageTicket(id);
  };
}

/* ---------------- my listings / favourites / profile ---------------- */
async function pageMy() {
  if (!state.user) { location.hash = "#/login"; return; }
  await loadProfile();
  const app = $("#app");
  app.innerHTML = `<div class="container"><div class="section">
    <div class="section__head"><div><h2>إعلاناتي</h2><p>كل الإعلانات اللي نشرتها</p></div><a class="btn btn--primary btn--sm" href="#/post">+ إعلان جديد</a></div>
    <div id="my-grid">${gridSkeleton(4)}</div></div></div>`;
  const { rows } = await queryListings({ userId: state.user.id, status: ["active", "pending", "sold", "rejected"], limit: 100, sort: "new" });
  const st = { active: `<span class="pill pill--ok">منشور</span>`, pending: `<span class="pill pill--warn">قيد المراجعة</span>`, sold: `<span class="pill pill--muted">تم البيع</span>`, rejected: `<span class="pill pill--bad">مرفوض</span>` };
  $("#my-grid").innerHTML = rows.length ? `<div class="grid">${rows.map((l) => `
    <div style="position:relative">${cardHTML(l)}
      <div style="display:flex;gap:6px;margin-top:6px;align-items:center">
        ${st[l.status] || ""}
        <a class="btn btn--sm" href="#/edit/${l.id}" style="flex:1">تعديل</a>
        ${l.status === "active" ? `<button class="btn btn--sm" data-sold="${l.id}">تم البيع</button>` : ""}
        <button class="btn btn--sm btn--danger" data-del="${l.id}">حذف</button>
      </div>
      ${l.status === "rejected" ? `<p class="hint" style="color:#a32b18;margin-top:4px">السبب: ${esc(l.rejection_reason || "غير محدد")}</p>` : ""}
    </div>`).join("")}</div>`
    : emptyState("لسه ماعندكش إعلانات", "ابدأ بيع حاجة مستغني عنها دلوقتي.", `<a class="btn btn--primary" href="#/post">أضف إعلانك الأول</a>`);
  $$("[data-del]").forEach((b) => b.onclick = async () => {
    if (!confirm("متأكد إنك عايز تحذف الإعلان؟")) return;
    const { error } = await sb.from("listings").delete().eq("id", b.dataset.del);
    if (error) { toast("مش قادرين نحذف", "err"); return; }
    toast("تم حذف الإعلان", "ok"); pageMy();
  });
  $$("[data-sold]").forEach((b) => b.onclick = async () => {
    const { error } = await sb.from("listings").update({ status: "sold" }).eq("id", b.dataset.sold);
    if (error) { toast("مش قادرين نحدّث", "err"); return; }
    toast("مبروك على البيع 🎉", "ok"); pageMy();
  });
}

async function pageFavourites() {
  if (!state.user) { location.hash = "#/login"; return; }
  const app = $("#app");
  app.innerHTML = `<div class="container"><div class="section"><div class="section__head"><div><h2>المفضلة</h2><p>الإعلانات اللي حفظتها</p></div></div><div id="fav-grid">${gridSkeleton(4)}</div></div></div>`;
  const { data } = await sb.from("favorites").select("listing_id, listings(" + LISTING_SELECT + ")").order("created_at", { ascending: false });
  const rows = (data || []).map((r) => r.listings).filter(Boolean);
  $("#fav-grid").innerHTML = rows.length ? `<div class="grid">${rows.map(cardHTML).join("")}</div>`
    : emptyState("مفيش حاجة في المفضلة", "اضغط على القلب في أي إعلان عشان تحفظه هنا.", `<a class="btn btn--primary" href="#/search">اتفرج على الإعلانات</a>`);
}

async function pageProfile() {
  if (!state.user) { location.hash = "#/login"; return; }
  const p = (await loadProfile()) || {};
  const userId = state.user.id;
  $("#app").innerHTML = `<div class="container form-wrap profile-page">
    <div class="section__head"><div><h2>حسابي</h2><p>عدّل صورتك وبياناتك، أو سجّل خروج.</p></div>
      ${p.is_admin ? `<a class="btn btn--primary btn--sm" href="/admin.html">لوحة التحكم</a>` : ""}</div>
    <section class="card-panel profile-intro">
      <div id="profile-avatar">${avatarHTML(p, true)}</div><div class="profile-intro__text"><h3>${esc(p.full_name || "حسابي")}</h3><p dir="ltr">${esc(state.user.email || "")}</p><span class="hint">البريد ورقم الموبايل مش ظاهرين في البروفايل العام.</span></div>
      <div class="profile-photo-controls"><label class="btn btn--sm btn--primary" for="avatar-file">${p.avatar_url ? "غيّر صورتك" : "أضف صورتك"}</label><input class="avatar-file" type="file" id="avatar-file" accept="image/jpeg,image/png,image/webp" aria-label="صورة البروفايل"><button class="btn btn--sm" type="button" id="avatar-remove" ${p.avatar_url ? "" : "hidden"}>احذف الصورة</button></div>
      <p class="hint profile-photo-note" id="avatar-note" aria-live="polite">الصورة بتظهر للناس في بروفايلك العام والتعليقات.</p>
    </section>
    <form class="card-panel" id="prof-form"><h3>بيانات الحساب</h3>
      <div class="row-2">
        <div class="field"><label>الاسم بالكامل</label><input class="input" name="full_name" maxlength="60" value="${esc(p.full_name || "")}"></div>
        <div class="field"><label>رقم الموبايل</label><input class="input" name="phone" maxlength="14" inputmode="tel" value="${esc(p.phone || "")}"></div>
      </div>
      <div class="row-2">
        <div class="field"><label>المحافظة</label><select class="select" name="governorate"><option value="">—</option>${GOVERNORATES.map((g) => `<option ${g === p.governorate ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div>
        <div class="field"><label>المدينة / المنطقة</label><input class="input" name="city" maxlength="40" value="${esc(p.city || "")}"></div>
      </div>
      <button class="btn btn--primary" type="submit">حفظ التغييرات</button>
    </form>
    <div class="card-panel" style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <a class="btn btn--sm" href="#/shop/${esc(userId)}">بروفايلي العام</a><a class="btn btn--sm" href="#/my">إعلاناتي</a><a class="btn btn--sm" href="#/favourites">المفضلة</a>
      <button class="btn btn--sm btn--danger" id="logout" style="margin-inline-start:auto">تسجيل الخروج</button>
    </div>
  </div>`;
  $("#prof-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const phone = f.phone.value.trim();
    if (phone && !/^01[0-9]{9}$/.test(phone)) { toast("رقم الموبايل غير صحيح", "err"); return; }
    const { error } = await sb.from("profiles").update({ full_name: f.full_name.value.trim().slice(0, 60), phone, governorate: f.governorate.value, city: f.city.value.trim().slice(0, 40) }).eq("id", state.user.id);
    if (error) { toast("مش قادرين نحفظ", "err"); return; }
    toast("تم الحفظ", "ok"); await loadProfile(); paintChrome();
  };
  const fileInput = $("#avatar-file"), remove = $("#avatar-remove"), note = $("#avatar-note");
  const avatarKey = `${userId}/avatar.webp`;
  const setAvatar = async (path) => {
    const {error} = await sb.from("profiles").update({avatar_url:path}).eq("id", userId).select("id").single();
    if(error) throw error;
    p.avatar_url = path;
    $("#profile-avatar").innerHTML = avatarHTML(p, true);
    remove.hidden = !path;
    $("label[for=avatar-file]").textContent = path ? "غيّر صورتك" : "أضف صورتك";
  };
  fileInput.onchange = async () => {
    const file = fileInput.files[0]; if (!file) return;
    fileInput.disabled = remove.disabled = true; note.textContent = "جاري حفظ الصورة…";
    try {
      const blob = await cropAvatar(file);
      const {error} = await sb.storage.from("profile-avatars").upload(avatarKey, blob, {upsert:true,contentType:"image/webp",cacheControl:"60"});
      if(error) throw error;
      await setAvatar(`${avatarKey}?v=${Date.now()}`);
      note.textContent = "اتحفظت صورتك وظهرت في البروفايل العام.";
    } catch { note.textContent = "الصورة ما اتحفظتش. جرّب صورة JPG أو PNG أو WebP أقل من 8 ميجا."; }
    finally { fileInput.value = ""; fileInput.disabled = remove.disabled = false; }
  };
  remove.onclick = async () => {
    fileInput.disabled = remove.disabled = true;
    try {
      const {error} = await sb.storage.from("profile-avatars").remove([avatarKey]); if(error) throw error;
      await setAvatar(null); note.textContent = "اتحذفت الصورة من البروفايل.";
    } catch { note.textContent = "مش قادرين نحذف الصورة دلوقتي."; }
    finally { fileInput.disabled = remove.disabled = false; }
  };
  $("#logout").onclick = async (e) => {
    const button=e.currentTarget; button.disabled=true;
    await fetch("/api/query", {method:"DELETE"}).catch(() => {});
    const {error}=await sb.auth.signOut({scope:"local"});
    if(error){button.disabled=false;toast("الخروج ما تمش. جرّب تاني.","err");return;}
    state.user=null; state.profile=null; state.favs=new Set(); paintChrome(); location.hash="#/"; toast("تم تسجيل الخروج", "ok");
  };
}

function avatarHTML(p, large=false) {
  const path=p?.avatar_url || "";
  const safePath=/^[a-f0-9-]{36}\/avatar\.webp\?v=[0-9]{10,17}$/.test(path) && path.startsWith(`${p.id}/`);
  const initial=(p?.full_name || p?.shop_name || "س").trim().charAt(0) || "س";
  return `<div class="avatar ${large ? "avatar--lg" : ""}"><span aria-hidden="true">${esc(initial)}</span>${safePath ? `<img src="${esc(SUPABASE_URL + "/storage/v1/object/public/profile-avatars/" + path)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</div>`;
}
async function cropAvatar(file) {
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>8*1024*1024) throw Error("Unsupported avatar");
  const image=await createImageBitmap(file);
  try {
    const c=document.createElement("canvas");c.width=c.height=384;
    const size=Math.min(image.width,image.height);
    c.getContext("2d").drawImage(image,(image.width-size)/2,(image.height-size)/2,size,size,0,0,384,384);
    return await new Promise((ok,fail)=>c.toBlob((b)=>b?.type==="image/webp"?ok(b):fail(Error("Unsupported image format")),"image/webp",.84));
  } finally { image.close(); }
}

/* ---------------- router ---------------- */
async function afterAuth() {
  const { data: { user } } = await sb.auth.getUser();
  state.user = user || null;
  if (user) { await loadProfile(); await loadFavs(); }
  paintChrome();
}

async function route() {
  const raw = location.hash.slice(1) || "/";
  const [path, qs] = raw.split("?");
  const params = new URLSearchParams(qs || "");
  window.scrollTo({ top: 0 });
  paintChrome();
  const seg = path.split("/").filter(Boolean);
  try {
    if (!seg.length) return await pageHome();
    if (seg[0] === "c" && seg[1]) return await pageCategory(seg[1]);
    if (seg[0] === "search") return await pageSearch(params);
    if (seg[0] === "l" && seg[1]) return await pageListing(seg[1]);
    if (seg[0] === "post") return await pagePost();
    if (seg[0] === "edit" && seg[1]) return await pagePost(seg[1]);
    if (seg[0] === "my") return await pageMy();
    if (seg[0] === "favourites") return await pageFavourites();
    if (seg[0] === "profile") return await pageProfile();
    if (seg[0] === "logout") {
      if (!state.user) { location.hash="#/"; return; }
      $("#app").innerHTML = '<div class="container profile-page"><section class="card-panel"><h2>تسجيل الخروج</h2><p>هتخرج من حسابك على الجهاز ده.</p><button class="btn btn--danger" id="confirm-logout" type="button">أكّد تسجيل الخروج</button> <a class="btn" href="#/">إلغاء</a></section></div>';
      $("#confirm-logout").onclick=async e=>{ const button=e.currentTarget; button.disabled=true; const {error}=await sb.auth.signOut({scope:"local"}); if(error){button.disabled=false;toast("الخروج ما تمش. جرّب تاني.","err");return;} location.hash="#/"; toast("تم تسجيل الخروج","ok"); };
      return;
    }
    if (seg[0] === "merchant") return await pageMerchant();
    if (seg[0] === "shop" && seg[1]) return await pageShop(seg[1]);
    if (seg[0] === "support") return await (seg[1] ? pageTicket(seg[1]) : pageSupport());
    if (seg[0] === "login") return pageLogin(params.get("next"));
    $("#app").innerHTML = `<div class="container"><section class="section">${emptyState("الصفحة مش موجودة", "يمكن الرابط قديم أو فيه خطأ.", `<a class="btn btn--primary" href="#/">الرئيسية</a>`)}</section></div>`;
  } catch (err) {
    console.error(err);
    $("#app").innerHTML = `<div class="container"><section class="section">${emptyState("حصلت مشكلة", "جرّب تعمل تحديث للصفحة.", `<a class="btn" href="#/">الرئيسية</a>`)}</section></div>`;
  }
}

/* ---------------- boot ---------------- */
(async function boot() {
  await Promise.all([loadCategories(), loadSettings()]);
  await afterAuth();
  await route();
  window.addEventListener("hashchange", route);
  sb.auth.onAuthStateChange(async (evt) => {
    if (evt === "SIGNED_OUT") { state.user = null; state.profile = null; state.favs = new Set(); paintChrome(); }
  });
  document.addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]");
    if (fav) { e.preventDefault(); toggleFav(fav.dataset.fav); }
  });
})();
