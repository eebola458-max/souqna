/* ============================================================
   Souqna — admin dashboard
   ============================================================ */
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY, SITE, GOVERNORATES } from "./config.js";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => new Intl.NumberFormat("en-US").format(Number(n) || 0);
const dt = (t) => new Date(t).toLocaleString("ar-EG", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const PLACEHOLDER = "/assets/img/placeholder.svg";

function toast(msg, kind = "") {
  const el = document.createElement("div");
  el.className = "toast " + (kind ? "toast--" + kind : "");
  el.textContent = msg;
  $("#toasts").appendChild(el);
  setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .3s"; setTimeout(() => el.remove(), 320); }, 3200);
}
function modal(html) {
  $("#modal-root").innerHTML = `<div class="modal-back"><div class="modal">${html}</div></div>`;
  $("#modal-root .modal-back").addEventListener("click", (e) => { if (e.target.classList.contains("modal-back")) closeModal(); });
  return $("#modal-root .modal");
}
const closeModal = () => ($("#modal-root").innerHTML = "");

const state = { profile: null, cats: [] };

const NAV = [
  { id: "overview", label: "نظرة عامة", icon: '<path d="M4 13h6V4H4v9Zm10 7h6V11h-6v9ZM4 20h6v-4H4v4Zm10-13h6V4h-6v3Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' },
  { id: "listings", label: "الإعلانات", icon: '<path d="M4 7h16M4 12h16M4 17h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' },
  { id: "users", label: "المستخدمين", icon: '<circle cx="12" cy="8" r="3.4" stroke="currentColor" stroke-width="1.7"/><path d="M5 20c.8-3.4 3.5-5.4 7-5.4s6.2 2 7 5.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' },
  { id: "reports", label: "البلاغات", icon: '<path d="M12 4l9 16H3L12 4Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 10v4M12 17.5v.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' },
  { id: "categories", label: "الأقسام", icon: '<rect x="4" y="4" width="7" height="7" rx="1.6" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="4" width="7" height="7" rx="1.6" stroke="currentColor" stroke-width="1.7"/><rect x="4" y="13" width="7" height="7" rx="1.6" stroke="currentColor" stroke-width="1.7"/><rect x="13" y="13" width="7" height="7" rx="1.6" stroke="currentColor" stroke-width="1.7"/>' },
  { id: "settings", label: "إعدادات الموقع", icon: '<circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.7"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' }
];

function paintNav(active, counts = {}) {
  $("#nav").innerHTML = NAV.map((n) => `<a href="#/${n.id}" class="${active === n.id ? "is-active" : ""}">
    <svg viewBox="0 0 24 24" fill="none">${n.icon}</svg>${n.label}
    ${counts[n.id] ? `<span class="count">${counts[n.id]}</span>` : ""}</a>`).join("");
}

/* ---------------- guards ---------------- */
async function boot() {
  $("#view").innerHTML = `<div class="admin-loading"><div class="spin"></div><span>بنجهّز لوحة التحكم...</span></div>`;
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return deny("لازم تسجل دخول الأول", `<a class="btn btn--primary" href="/#/login">تسجيل الدخول</a>`);
  const { data: prof } = await sb.from("profiles").select("id,email,full_name,is_admin,is_banned").eq("id", session.user.id).maybeSingle();
  if (!prof || !prof.is_admin) return deny("الصفحة دي للإدارة بس", `<a class="btn" href="/">رجوع للموقع</a>`);
  if (prof.is_banned) return deny("حسابك موقوف", `<a class="btn" href="/">رجوع للموقع</a>`);
  state.profile = prof;
  $("#logout").onclick = async () => { await sb.auth.signOut(); location.href = "/"; };
  $("#menu-btn").onclick = () => $("#side").classList.toggle("is-open");
  window.addEventListener("hashchange", route);
  await loadCats();
  await route();
}
function deny(msg, cta) {
  $("#view").innerHTML = `<div class="empty" style="margin-top:60px"><h3>${esc(msg)}</h3><p>هذه الصفحة محمية وبتظهر للمسؤولين فقط.</p>${cta || ""}</div>`;
}
async function loadCats() {
  const { data } = await sb.from("categories").select("id,name,slug,icon,fields,sort_order,is_active").order("sort_order");
  state.cats = data || [];
}

/* ---------------- overview ---------------- */
async function pageOverview() {
  paintNav("overview");
  $("#view").innerHTML = `<div class="admin-top"><div><h1>نظرة عامة</h1><div class="who">أهلاً ${esc(state.profile.full_name || state.profile.email)} 👋 — ${esc(new Date().toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric" }))}</div></div></div>
    <div class="stat-grid" id="stats">${Array.from({ length: 6 }).map(() => `<div class="stat"><div class="sk" style="height:14px;width:60%"></div><div class="sk" style="height:26px;width:40%;margin-top:8px"></div></div>`).join("")}</div>
    <div class="panel"><div class="panel__head"><h2>أحدث الإعلانات</h2><a class="link-more" href="#/listings">الكل ←</a></div><div class="table-wrap" id="recent-listings"></div></div>
    <div class="panel"><div class="panel__head"><h2>بلاغات مفتوحة</h2><a class="link-more" href="#/reports">الكل ←</a></div><div class="table-wrap" id="recent-reports"></div></div>`;

  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const [users, listings, pending, active, sold, reports, newUsers, newListings, recent, reps] = await Promise.all([
    sb.from("profiles").select("*", { count: "exact", head: true }),
    sb.from("listings").select("*", { count: "exact", head: true }).in("status", ["active", "pending", "sold"]),
    sb.from("listings").select("*", { count: "exact", head: true }).eq("status", "pending"),
    sb.from("listings").select("*", { count: "exact", head: true }).eq("status", "active"),
    sb.from("listings").select("*", { count: "exact", head: true }).eq("status", "sold"),
    sb.from("reports").select("*", { count: "exact", head: true }).eq("status", "open"),
    sb.from("profiles").select("*", { count: "exact", head: true }).gte("created_at", weekAgo),
    sb.from("listings").select("*", { count: "exact", head: true }).gte("created_at", weekAgo),
    sb.from("listings").select("id,title,price,status,images,created_at,profiles!listings_user_id_fkey(full_name,email),categories(name)").order("created_at", { ascending: false }).limit(6),
    sb.from("reports").select("id,reason,created_at,status,listings(id,title)").eq("status", "open").order("created_at", { ascending: false }).limit(5)
  ]);
  const stats = [
    { label: "المستخدمين", value: users.count, sub: `+${num(newUsers.count)} هذا الأسبوع` },
    { label: "إجمالي الإعلانات", value: listings.count, sub: `+${num(newListings.count)} هذا الأسبوع` },
    { label: "قيد المراجعة", value: pending.count, sub: "محتاجة قرارك" },
    { label: "إعلانات منشورة", value: active.count, sub: "ظاهرة للجميع" },
    { label: "تم البيع", value: sold.count, sub: "عمليات ناجحة" },
    { label: "بلاغات مفتوحة", value: reports.count, sub: "محتاجة متابعة" }
  ];
  $("#stats").innerHTML = stats.map((s) => `<div class="stat"><span>${s.label}</span><b>${num(s.value)}</b><i>${esc(s.sub)}</i></div>`).join("");
  const stPill = (s) => s === "active" ? `<span class="pill pill--ok">منشور</span>` : s === "pending" ? `<span class="pill pill--warn">مراجعة</span>` : s === "rejected" ? `<span class="pill pill--bad">مرفوض</span>` : `<span class="pill pill--muted">تم البيع</span>`;
  $("#recent-listings").innerHTML = (recent.data || []).length ? `<table><thead><tr><th>الإعلان</th><th>البائع</th><th>السعر</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>
    ${recent.data.map((l) => `<tr>
      <td><div style="display:flex;align-items:center;gap:8px"><img class="thumb-sm" src="${esc((l.images && l.images[0]) || PLACEHOLDER)}" alt=""><div><div style="font-weight:600;max-width:230px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.title)}</div><div style="font-size:11.5px;color:#6b7a74">${esc(l.categories ? l.categories.name : "")}</div></div></div></td>
      <td class="nowrap">${esc(l.profiles ? (l.profiles.full_name || l.profiles.email) : "—")}</td>
      <td class="nowrap">${num(l.price)} ج.م</td><td>${stPill(l.status)}</td><td class="nowrap" style="color:#6b7a74;font-size:12px">${dt(l.created_at)}</td>
      <td><a class="icon-btn" href="#/listing/${l.id}" title="تفاصيل"><svg viewBox="0 0 24 24" fill="none"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="2.6" stroke="currentColor" stroke-width="1.7"/></svg></a></td></tr>`).join("")}
    </tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش إعلانات لسه.</div>`;
  $("#recent-reports").innerHTML = (reps.data || []).length ? `<table><thead><tr><th>السبب</th><th>الإعلان</th><th>التاريخ</th><th></th></tr></thead><tbody>
    ${reps.data.map((r) => `<tr><td><span class="pill pill--bad">${esc(r.reason)}</span></td><td>${esc(r.listings ? r.listings.title : "—")}</td><td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(r.created_at)}</td><td><a class="icon-btn" href="#/reports">فتح</a></td></tr>`).join("")}
    </tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش بلاغات مفتوحة 🎉</div>`;
}

/* ---------------- listings ---------------- */
const L_STATUS = { all: "الكل", pending: "قيد المراجعة", active: "منشورة", rejected: "مرفوضة", sold: "تم البيع" };
async function pageListings(params) {
  const status = params.get("status") || "pending";
  const q = params.get("q") || "";
  paintNav("listings");
  $("#view").innerHTML = `<div class="admin-top"><div><h1>الإعلانات</h1><div class="who">راجع، اعتمد، ارفض، أو ميّز الإعلانات</div></div>
    <div class="search-inline"><input id="lq" placeholder="ابحث بعنوان الإعلان..." value="${esc(q)}"><svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div></div>
    <div class="tabs">${Object.entries(L_STATUS).map(([k, v]) => `<button data-st="${k}" class="${k === status ? "is-active" : ""}">${v}</button>`).join("")}</div>
    <div class="panel"><div class="table-wrap" id="ltable"><div class="panel__body"><div class="sk" style="height:120px"></div></div></div></div>`;
  $$(".tabs button").forEach((b) => b.onclick = () => { location.hash = `#/listings?status=${b.dataset.st}${q ? "&q=" + encodeURIComponent(q) : ""}`; });
  $("#lq").onkeydown = (e) => { if (e.key === "Enter") location.hash = `#/listings?status=${status}&q=${encodeURIComponent(e.target.value.trim())}`; };
  await drawListings(status, q);
}
async function drawListings(status, q) {
  let query = sb.from("listings").select("id,title,price,status,is_featured,views,images,created_at,rejection_reason,profiles!listings_user_id_fkey(full_name,email),categories(name)", { count: "exact" });
  if (status !== "all") query = query.eq("status", status);
  if (q) query = query.ilike("title", `%${q.replace(/[%,()]/g, " ")}%`);
  const { data, count } = await query.order("created_at", { ascending: false }).limit(60);
  const rows = data || [];
  const stPill = (s) => s === "active" ? `<span class="pill pill--ok">منشور</span>` : s === "pending" ? `<span class="pill pill--warn">مراجعة</span>` : s === "rejected" ? `<span class="pill pill--bad">مرفوض</span>` : s === "sold" ? `<span class="pill pill--muted">تم البيع</span>` : `<span class="pill">${esc(s)}</span>`;
  $("#ltable").innerHTML = rows.length ? `<table><thead><tr><th>الإعلان</th><th>البائع</th><th>القسم</th><th>السعر</th><th>الحالة</th><th>مشاهدات</th><th>التاريخ</th><th>إجراءات</th></tr></thead><tbody>
    ${rows.map((l) => `<tr>
      <td><div style="display:flex;align-items:center;gap:8px"><img class="thumb-sm" src="${esc((l.images && l.images[0]) || PLACEHOLDER)}" alt=""><div><a href="#/listing/${l.id}" style="font-weight:600;max-width:220px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.title)}</a>${l.is_featured ? '<span class="pill pill--warn" style="margin-top:3px">⭐ مميز</span>' : ""}</div></div></td>
      <td class="nowrap" style="font-size:12.5px">${esc(l.profiles ? (l.profiles.full_name || l.profiles.email) : "—")}</td>
      <td class="nowrap" style="font-size:12.5px">${esc(l.categories ? l.categories.name : "—")}</td>
      <td class="nowrap">${num(l.price)} ج.م</td><td>${stPill(l.status)}</td><td>${num(l.views)}</td>
      <td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(l.created_at)}</td>
      <td><div class="actions">
        ${l.status === "pending" ? `<button class="icon-btn ok" data-approve="${l.id}" title="اعتماد"><svg viewBox="0 0 24 24" fill="none"><path d="m5 13 4 4L19 7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : ""}
        ${l.status !== "rejected" ? `<button class="icon-btn danger" data-reject="${l.id}" title="رفض"><svg viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>` : ""}
        <button class="icon-btn" data-feature="${l.id}" title="${l.is_featured ? "إزالة التمييز" : "تمييز"}"><svg viewBox="0 0 24 24" fill="${l.is_featured ? "#ffb020" : "none"}"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></button>
        <a class="icon-btn" href="#/listing/${l.id}" title="تفاصيل"><svg viewBox="0 0 24 24" fill="none"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="2.6" stroke="currentColor" stroke-width="1.7"/></svg></a>
        <button class="icon-btn danger" data-del="${l.id}" title="حذف"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>
      </div></td></tr>`).join("")}
    </tbody></table>
    <div class="panel__body" style="border-top:1px solid #f0ece3;font-size:12.5px;color:#6b7a74">إجمالي ${num(count)} إعلان${rows.length < count ? ` — بيظهر أول ${rows.length}` : ""}</div>`
    : `<div class="panel__body" style="text-align:center;padding:40px 20px;color:#6b7a74"><div style="font-size:32px;margin-bottom:8px">📭</div>مفيش إعلانات في الحالة دي.</div>`;

  $$("[data-approve]").forEach((b) => b.onclick = async () => {
    const { error } = await sb.from("listings").update({ status: "active", approved_at: new Date().toISOString(), rejection_reason: null }).eq("id", b.dataset.approve);
    if (error) return toast("فشل الاعتماد: " + error.message, "err");
    toast("تم اعتماد الإعلان ونشره ✅", "ok"); drawListings(status, q);
  });
  $$("[data-reject]").forEach((b) => b.onclick = () => {
    const m = modal(`<h3>رفض الإعلان</h3><p class="sub">اكتب سبب الرفض — هيظهر لصاحب الإعلان.</p>
      <div class="field"><label>سبب الرفض</label><select class="select" id="rj-sel"><option>محتوى مخالف للسياسة</option><option>صور غير واضحة أو غير حقيقية</option><option>سعر غير منطقي</option><option>إعلان مكرر</option><option>بيانات ناقصة</option><option>سبب آخر</option></select></div>
      <div class="field"><label>تفاصيل (اختياري)</label><input class="input" id="rj-note" maxlength="120" placeholder="توضيح بسيط..."></div>
      <div class="modal-actions"><button class="btn" id="rj-c">إلغاء</button><button class="btn btn--danger" id="rj-ok">رفض الإعلان</button></div>`);
    m.querySelector("#rj-c").onclick = closeModal;
    m.querySelector("#rj-ok").onclick = async () => {
      const reason = m.querySelector("#rj-sel").value + (m.querySelector("#rj-note").value.trim() ? " — " + m.querySelector("#rj-note").value.trim().slice(0, 120) : "");
      const { error } = await sb.from("listings").update({ status: "rejected", rejection_reason: reason }).eq("id", b.dataset.reject);
      if (error) return toast("فشل الرفض", "err");
      closeModal(); toast("تم رفض الإعلان", "ok"); drawListings(status, q);
    };
  });
  $$("[data-feature]").forEach((b) => b.onclick = async () => {
    const row = rows.find((x) => String(x.id) === String(b.dataset.feature));
    const { error } = await sb.from("listings").update({ is_featured: !row.is_featured }).eq("id", b.dataset.feature);
    if (error) return toast("فشل التحديث", "err");
    toast(row.is_featured ? "تم إزالة التمييز" : "تم تمييز الإعلان ⭐", "ok"); drawListings(status, q);
  });
  $$("[data-del]").forEach((b) => b.onclick = () => {
    const m = modal(`<h3>حذف الإعلان نهائياً</h3><p class="sub">الحذف مش هينفع التراجع عنه. الإعلان هيتشال من الموقع خالص.</p>
      <div class="modal-actions"><button class="btn" id="dl-c">إلغاء</button><button class="btn btn--danger" id="dl-ok">احذف</button></div>`);
    m.querySelector("#dl-c").onclick = closeModal;
    m.querySelector("#dl-ok").onclick = async () => {
      const { error } = await sb.from("listings").delete().eq("id", b.dataset.del);
      if (error) return toast("فشل الحذف", "err");
      closeModal(); toast("تم حذف الإعلان", "ok"); drawListings(status, q);
    };
  });
}

/* ---------------- single listing ---------------- */
async function pageListing(id) {
  paintNav("listings");
  const { data: l } = await sb.from("listings").select("*, profiles!listings_user_id_fkey(full_name,email,id), categories(name,icon)").eq("id", id).maybeSingle();
  if (!l) { $("#view").innerHTML = `<div class="empty">الإعلان مش موجود</div>`; return; }
  $("#view").innerHTML = `<div class="admin-top"><div><a href="#/listings" style="font-size:12.5px;color:#6b7a74">← رجوع للإعلانات</a><h1 style="margin-top:6px">${esc(l.title)}</h1></div>
    <div class="actions">
      ${l.status !== "active" ? `<button class="btn btn--primary btn--sm" id="ap">اعتماد ونشر</button>` : ""}
      ${l.status !== "rejected" ? `<button class="btn btn--danger btn--sm" id="rj">رفض</button>` : ""}
      <button class="btn btn--sm" id="ft">${l.is_featured ? "إزالة التمييز" : "تمييز ⭐"}</button>
      <a class="btn btn--sm" href="/#/l/${l.id}" target="_blank" rel="noopener">فتح على الموقع ↗</a>
    </div></div>
    <div style="display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:16px" class="detail">
      <div class="panel"><div class="panel__body">
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">${(l.images || []).map((src) => `<img src="${esc(src)}" alt="" style="width:150px;height:110px;object-fit:cover;border-radius:10px;border:1px solid #e6ddcc">`).join("") || "<p style='color:#6b7a74'>مفيش صور</p>"}</div>
        <h3 style="font-size:14px;margin-bottom:6px">الوصف</h3>
        <p style="white-space:pre-wrap;font-size:14px;line-height:1.8;color:#2b3a35">${esc(l.description)}</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">${Object.entries(l.attributes || {}).map(([k, v]) => `<span class="pill">${esc(k)}: ${esc(v)}</span>`).join("")}</div>
      </div></div>
      <div>
        <div class="panel"><div class="panel__body">
          <div style="display:flex;justify-content:space-between;margin-bottom:10px"><span style="color:#6b7a74;font-size:12.5px">السعر</span><b>${num(l.price)} ج.م</b></div>
          <div style="display:flex;justify-content:space-between;margin-bottom:10px"><span style="color:#6b7a74;font-size:12.5px">الحالة</span><b>${esc(l.status)}</b></div>
          <div style="display:flex;justify-content:space-between;margin-bottom:10px"><span style="color:#6b7a74;font-size:12.5px">القسم</span><b>${esc(l.categories ? l.categories.name : "—")}</b></div>
          <div style="display:flex;justify-content:space-between;margin-bottom:10px"><span style="color:#6b7a74;font-size:12.5px">المكان</span><b>${esc(l.governorate)}${l.city ? " - " + esc(l.city) : ""}</b></div>
          <div style="display:flex;justify-content:space-between;margin-bottom:10px"><span style="color:#6b7a74;font-size:12.5px">المشاهدات</span><b>${num(l.views)}</b></div>
          <div style="display:flex;justify-content:space-between"><span style="color:#6b7a74;font-size:12.5px">تاريخ النشر</span><b style="font-size:12.5px">${dt(l.created_at)}</b></div>
          ${l.rejection_reason ? `<div style="margin-top:12px;padding:10px;background:rgba(232,86,63,.08);border-radius:9px;font-size:12.5px;color:#a32b18">سبب الرفض: ${esc(l.rejection_reason)}</div>` : ""}
        </div></div>
        <div class="panel"><div class="panel__head"><h2>البائع</h2></div><div class="panel__body">
          <b style="display:block">${esc(l.profiles ? (l.profiles.full_name || "—") : "—")}</b>
          <span style="font-size:12.5px;color:#6b7a74">${esc(l.profiles ? l.profiles.email : "")}</span>
          <div style="margin-top:10px"><a class="btn btn--sm" href="#/user/${l.profiles ? l.profiles.id : ""}">ملف البائع</a></div>
        </div></div>
      </div>
    </div>`;
  const ap = $("#ap"), rj = $("#rj"), ft = $("#ft");
  if (ap) ap.onclick = async () => { const { error } = await sb.from("listings").update({ status: "active", approved_at: new Date().toISOString(), rejection_reason: null }).eq("id", id); if (error) return toast("فشل", "err"); toast("تم النشر ✅", "ok"); pageListing(id); };
  if (rj) rj.onclick = async () => { const { error } = await sb.from("listings").update({ status: "rejected", rejection_reason: "تم الرفض من صفحة الإعلان" }).eq("id", id); if (error) return toast("فشل", "err"); toast("تم الرفض", "ok"); pageListing(id); };
  ft.onclick = async () => { const { error } = await sb.from("listings").update({ is_featured: !l.is_featured }).eq("id", id); if (error) return toast("فشل", "err"); toast("تم التحديث ⭐", "ok"); pageListing(id); };
}

/* ---------------- users ---------------- */
async function pageUsers(params) {
  const q = params.get("q") || "";
  paintNav("users");
  $("#view").innerHTML = `<div class="admin-top"><div><h1>المستخدمين</h1><div class="who">كل الحسابات المسجلة على سوقنا</div></div>
    <div class="search-inline"><input id="uq" placeholder="ابحث بالاسم أو البريد..." value="${esc(q)}"><svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div></div>
    <div class="panel"><div class="table-wrap" id="utable"><div class="panel__body"><div class="sk" style="height:120px"></div></div></div></div>`;
  $("#uq").onkeydown = (e) => { if (e.key === "Enter") location.hash = `#/users?q=${encodeURIComponent(e.target.value.trim())}`; };
  let query = sb.from("profiles").select("id,full_name,email,phone,governorate,city,is_admin,is_banned,ban_reason,created_at", { count: "exact" });
  if (q) query = query.or(`full_name.ilike.%${q.replace(/[%,()]/g, " ")}%,email.ilike.%${q.replace(/[%,()]/g, " ")}%`);
  const { data, count } = await query.order("created_at", { ascending: false }).limit(60);
  const rows = data || [];
  $("#utable").innerHTML = rows.length ? `<table><thead><tr><th>المستخدم</th><th>البريد</th><th>الموبايل</th><th>المحافظة</th><th>الحالة</th><th>التسجيل</th><th>إجراءات</th></tr></thead><tbody>
    ${rows.map((u) => `<tr>
      <td><div style="display:flex;align-items:center;gap:8px"><div class="avatar" style="width:30px;height:30px;font-size:12px">${esc((u.full_name || u.email || "؟").trim().charAt(0))}</div><a href="#/user/${u.id}" style="font-weight:600">${esc(u.full_name || "بدون اسم")}</a>${u.is_admin ? '<span class="pill pill--warn">أدمن</span>' : ""}</div></td>
      <td style="font-size:12.5px">${esc(u.email || "—")}</td>
      <td class="nowrap" style="font-size:12.5px;direction:ltr;text-align:right">${esc(u.phone || "—")}</td>
      <td class="nowrap" style="font-size:12.5px">${esc(u.governorate || "—")}</td>
      <td>${u.is_banned ? `<span class="pill pill--bad">محظور</span>` : `<span class="pill pill--ok">نشط</span>`}</td>
      <td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(u.created_at)}</td>
      <td><div class="actions">
        ${u.is_banned ? `<button class="btn btn--sm" data-unban="${u.id}">إلغاء الحظر</button>` : `<button class="btn btn--sm btn--danger" data-ban="${u.id}" data-name="${esc(u.full_name || u.email)}">حظر</button>`}
        <a class="icon-btn" href="#/user/${u.id}" title="تفاصيل"><svg viewBox="0 0 24 24" fill="none"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="12" r="2.6" stroke="currentColor" stroke-width="1.7"/></svg></a>
      </div></td></tr>`).join("")}</tbody></table>
      <div class="panel__body" style="border-top:1px solid #f0ece3;font-size:12.5px;color:#6b7a74">إجمالي ${num(count)} مستخدم</div>`
    : `<div class="panel__body" style="text-align:center;padding:40px;color:#6b7a74">مفيش نتايج.</div>`;
  $$("[data-ban]").forEach((b) => b.onclick = () => {
    const m = modal(`<h3>حظر المستخدم</h3><p class="sub">${esc(b.dataset.name)} — الحساب مش هيعرف ينشر إعلانات ولا يدخل للموقع.</p>
      <div class="field"><label>سبب الحظر</label><input class="input" id="bn" maxlength="120" placeholder="مثال: تكرار إعلانات مخالفة"></div>
      <div class="modal-actions"><button class="btn" id="bn-c">إلغاء</button><button class="btn btn--danger" id="bn-ok">حظر الحساب</button></div>`);
    m.querySelector("#bn-c").onclick = closeModal;
    m.querySelector("#bn-ok").onclick = async () => {
      const reason = m.querySelector("#bn").value.trim().slice(0, 120) || "مخالفة سياسة الاستخدام";
      const { error } = await sb.from("profiles").update({ is_banned: true, ban_reason: reason }).eq("id", b.dataset.ban);
      if (error) return toast("فشل الحظر: " + error.message, "err");
      closeModal(); toast("تم حظر المستخدم", "ok"); pageUsers(new URLSearchParams({ q }));
    };
  });
  $$("[data-unban]").forEach((b) => b.onclick = async () => {
    const { error } = await sb.from("profiles").update({ is_banned: false, ban_reason: null }).eq("id", b.dataset.unban);
    if (error) return toast("فشل إلغاء الحظر", "err");
    toast("تم إلغاء الحظر ✅", "ok"); pageUsers(new URLSearchParams({ q }));
  });
}

async function pageUser(id) {
  paintNav("users");
  const [{ data: u }, { data: ls, count }, { data: reps }] = await Promise.all([
    sb.from("profiles").select("*").eq("id", id).maybeSingle(),
    sb.from("listings").select("id,title,price,status,images,created_at", { count: "exact" }).eq("user_id", id).order("created_at", { ascending: false }).limit(20),
    sb.from("reports").select("id,reason,status,created_at,listings!inner(user_id,title)").eq("listings.user_id", id).limit(20)
  ]);
  if (!u) { $("#view").innerHTML = `<div class="empty">المستخدم مش موجود</div>`; return; }
  $("#view").innerHTML = `<div class="admin-top"><div><a href="#/users" style="font-size:12.5px;color:#6b7a74">← رجوع للمستخدمين</a><h1 style="margin-top:6px">${esc(u.full_name || "بدون اسم")}</h1><div class="who">${esc(u.email || "")}</div></div>
    <div class="actions">${u.is_admin ? `<button class="btn btn--sm" id="rmadm">إلغاء صلاحية الأدمن</button>` : `<button class="btn btn--sm" id="mkadm">ترقية لأدمن</button>`}${u.is_banned ? `<button class="btn btn--sm" id="ub">إلغاء الحظر</button>` : `<button class="btn btn--sm btn--danger" id="bn">حظر الحساب</button>`}</div></div>
    <div class="stat-grid">
      <div class="stat"><span>الإعلانات</span><b>${num(count)}</b><i>إجمالي</i></div>
      <div class="stat"><span>الحالة</span><b style="font-size:18px">${u.is_banned ? "محظور" : "نشط"}</b><i>${esc(u.ban_reason || "")}</i></div>
      <div class="stat"><span>الموبايل</span><b style="font-size:18px;direction:ltr;text-align:right">${esc(u.phone || "—")}</b><i>${esc(u.governorate || "")}</i></div>
      <div class="stat"><span>عضو منذ</span><b style="font-size:16px">${new Date(u.created_at).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}</b><i>${u.is_admin ? "مسؤول" : "مستخدم عادي"}</i></div>
    </div>
    <div class="panel"><div class="panel__head"><h2>إعلاناته</h2></div><div class="table-wrap">
      ${(ls || []).length ? `<table><thead><tr><th>الإعلان</th><th>السعر</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>${ls.map((l) => `<tr><td><div style="display:flex;gap:8px;align-items:center"><img class="thumb-sm" src="${esc((l.images && l.images[0]) || PLACEHOLDER)}" alt="">${esc(l.title)}</div></td><td class="nowrap">${num(l.price)} ج.م</td><td><span class="pill">${esc(l.status)}</span></td><td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(l.created_at)}</td><td><a class="icon-btn" href="#/listing/${l.id}">فتح</a></td></tr>`).join("")}</tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش إعلانات.</div>`}
    </div></div>
    <div class="panel"><div class="panel__head"><h2>بلاغات على إعلاناته</h2></div><div class="table-wrap">
      ${(reps || []).length ? `<table><thead><tr><th>السبب</th><th>الإعلان</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>${reps.map((r) => `<tr><td>${esc(r.reason)}</td><td>${esc(r.listings ? r.listings.title : "")}</td><td><span class="pill">${esc(r.status)}</span></td><td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(r.created_at)}</td></tr>`).join("")}</tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش بلاغات.</div>`}
    </div></div>`;
  const bn = $("#bn"), ub = $("#ub");
  if (bn) bn.onclick = async () => {
    const m = modal(`<h3>حظر المستخدم</h3><div class="field"><label>السبب</label><input class="input" id="bn2" maxlength="120" placeholder="سبب الحظر"></div>
      <div class="modal-actions"><button class="btn" id="c">إلغاء</button><button class="btn btn--danger" id="ok">حظر</button></div>`);
    m.querySelector("#c").onclick = closeModal;
    m.querySelector("#ok").onclick = async () => {
      const reason = m.querySelector("#bn2").value.trim().slice(0, 120) || "مخالفة سياسة الاستخدام";
      const { error } = await sb.from("profiles").update({ is_banned: true, ban_reason: reason }).eq("id", id);
      if (error) return toast("فشل", "err");
      closeModal(); toast("تم الحظر", "ok"); pageUser(id);
    };
  };
  if (ub) ub.onclick = async () => {
    const { error } = await sb.from("profiles").update({ is_banned: false, ban_reason: null }).eq("id", id);
    if (error) return toast("فشل", "err");
    toast("تم إلغاء الحظر ✅", "ok"); pageUser(id);
  };
  const mk = $("#mkadm"), rm = $("#rmadm");
  if (mk) mk.onclick = async () => {
    const { error } = await sb.rpc("set_admin", { p_user_id: id, p_is_admin: true });
    if (error) return toast(error.message || "فشل", "err");
    toast("تم ترقية المستخدم لأدمن ✅", "ok"); pageUser(id);
  };
  if (rm) rm.onclick = async () => {
    const { error } = await sb.rpc("set_admin", { p_user_id: id, p_is_admin: false });
    if (error) return toast(error.message || "فشل", "err");
    toast("تم إلغاء صلاحية الأدمن ✅", "ok"); pageUser(id);
  };
}

/* ---------------- reports ---------------- */
async function pageReports(params) {
  const status = params.get("status") || "open";
  paintNav("reports");
  $("#view").innerHTML = `<div class="admin-top"><div><h1>البلاغات</h1><div class="who">بلاغات المستخدمين على الإعلانات</div></div></div>
    <div class="tabs">${[["open", "مفتوحة"], ["resolved", "تم حلها"], ["dismissed", "مرفوضة"], ["all", "الكل"]].map(([k, v]) => `<button data-st="${k}" class="${k === status ? "is-active" : ""}">${v}</button>`).join("")}</div>
    <div class="panel"><div class="table-wrap" id="rtable"><div class="panel__body"><div class="sk" style="height:100px"></div></div></div></div>`;
  $$(".tabs button").forEach((b) => b.onclick = () => (location.hash = `#/reports?status=${b.dataset.st}`));
  let query = sb.from("reports").select("id,reason,details,status,created_at,admin_note,listings(id,title,status,images),profiles!reports_reporter_id_fkey(full_name,email)", { count: "exact" });
  if (status !== "all") query = query.eq("status", status);
  const { data, count } = await query.order("created_at", { ascending: false }).limit(60);
  const rows = data || [];
  $("#rtable").innerHTML = rows.length ? `<table><thead><tr><th>الإعلان</th><th>السبب</th><th>المُبلِّغ</th><th>التاريخ</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>
    ${rows.map((r) => `<tr>
      <td><div style="display:flex;gap:8px;align-items:center"><img class="thumb-sm" src="${esc((r.listings && r.listings.images && r.listings.images[0]) || PLACEHOLDER)}" alt=""><a href="#/listing/${r.listings ? r.listings.id : ""}" style="font-weight:600;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.listings ? r.listings.title : "—")}</a></div>
        ${r.details ? `<div style="font-size:11.5px;color:#6b7a74;margin-top:3px;max-width:260px">${esc(r.details)}</div>` : ""}</td>
      <td><span class="pill pill--bad">${esc(r.reason)}</span></td>
      <td style="font-size:12.5px">${esc(r.profiles ? (r.profiles.full_name || r.profiles.email) : "—")}</td>
      <td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(r.created_at)}</td>
      <td><span class="pill ${r.status === "open" ? "pill--warn" : r.status === "resolved" ? "pill--ok" : "pill--muted"}">${r.status === "open" ? "مفتوح" : r.status === "resolved" ? "محلول" : "مرفوض"}</span></td>
      <td><div class="actions">
        ${r.status === "open" ? `
          <button class="btn btn--sm" data-resolve="${r.id}">حل البلاغ</button>
          <button class="btn btn--sm btn--danger" data-takedown="${r.id}" data-lid="${r.listings ? r.listings.id : ""}">شيل الإعلان</button>
          <button class="icon-btn" data-dismiss="${r.id}" title="تجاهل"><svg viewBox="0 0 24 24" fill="none"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>` : `<span style="font-size:12px;color:#6b7a74">${esc(r.admin_note || "تم")}</span>`}
      </div></td></tr>`).join("")}</tbody></table>
      <div class="panel__body" style="border-top:1px solid #f0ece3;font-size:12.5px;color:#6b7a74">إجمالي ${num(count)} بلاغ</div>`
    : `<div class="panel__body" style="text-align:center;padding:40px;color:#6b7a74"><div style="font-size:32px;margin-bottom:8px">🛡️</div>مفيش بلاغات هنا.</div>`;

  $$("[data-resolve]").forEach((b) => b.onclick = async () => {
    const { error } = await sb.from("reports").update({ status: "resolved", resolved_at: new Date().toISOString(), resolved_by: state.profile.id, admin_note: "تمت المراجعة" }).eq("id", b.dataset.resolve);
    if (error) return toast("فشل", "err");
    toast("تم حل البلاغ ✅", "ok"); pageReports(new URLSearchParams({ status }));
  });
  $$("[data-dismiss]").forEach((b) => b.onclick = async () => {
    const { error } = await sb.from("reports").update({ status: "dismissed", resolved_at: new Date().toISOString(), resolved_by: state.profile.id, admin_note: "بلاغ غير مستحق" }).eq("id", b.dataset.dismiss);
    if (error) return toast("فشل", "err");
    toast("تم تجاهل البلاغ", "ok"); pageReports(new URLSearchParams({ status }));
  });
  $$("[data-takedown]").forEach((b) => b.onclick = async () => {
    const { error: e1 } = await sb.from("listings").update({ status: "rejected", rejection_reason: "تم إزالته بعد بلاغ من المستخدمين" }).eq("id", b.dataset.lid);
    const { error: e2 } = await sb.from("reports").update({ status: "resolved", resolved_at: new Date().toISOString(), resolved_by: state.profile.id, admin_note: "تم شيل الإعلان" }).eq("id", b.dataset.takedown);
    if (e1 || e2) return toast("فشل", "err");
    toast("تم شيل الإعلان وحل البلاغ ✅", "ok"); pageReports(new URLSearchParams({ status }));
  });
}

/* ---------------- categories ---------------- */
async function pageCategories() {
  paintNav("categories");
  await loadCats();
  $("#view").innerHTML = `<div class="admin-top"><div><h1>الأقسام</h1><div class="who">الأقسام اللي بتظهر في الموقع</div></div>
    <button class="btn btn--primary btn--sm" id="add-cat">+ قسم جديد</button></div>
    <div class="panel"><div class="table-wrap"><table><thead><tr><th>القسم</th><th>الرابط</th><th>الترتيب</th><th>حقول إضافية</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>
    ${state.cats.map((c) => `<tr>
      <td style="font-weight:600">${esc(c.icon)} ${esc(c.name)}</td>
      <td style="font-size:12.5px;color:#6b7a74">/${esc(c.slug)}</td>
      <td>${num(c.sort_order)}</td>
      <td style="font-size:12.5px">${(c.fields || []).length} حقل</td>
      <td>${c.is_active ? `<span class="pill pill--ok">ظاهر</span>` : `<span class="pill pill--muted">مخفي</span>`}</td>
      <td><div class="actions">
        <button class="icon-btn" data-edit="${c.id}" title="تعديل"><svg viewBox="0 0 24 24" fill="none"><path d="M4 20h4L20 8l-4-4L4 16v4Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg></button>
        <button class="icon-btn danger" data-cdel="${c.id}" title="حذف"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button>
      </div></td></tr>`).join("")}
    </tbody></table></div></div>`;

  const form = (c) => modal(`<h3>${c ? "تعديل القسم" : "قسم جديد"}</h3>
    <div class="row-2">
      <div class="field"><label>اسم القسم</label><input class="input" id="cn" maxlength="40" value="${esc(c ? c.name : "")}"></div>
      <div class="field"><label>الأيقونة (إيموجي)</label><input class="input" id="ci" maxlength="4" value="${esc(c ? c.icon : "📦")}"></div>
    </div>
    <div class="row-2">
      <div class="field"><label>الرابط (slug)</label><input class="input" id="cs" maxlength="30" value="${esc(c ? c.slug : "")}" placeholder="cars"></div>
      <div class="field"><label>الترتيب</label><input class="input" id="co" type="number" value="${c ? c.sort_order : 100}"></div>
    </div>
    <div class="field"><label>حقول إضافية (JSON)</label><textarea class="textarea" id="cf" style="min-height:90px;font-family:monospace;direction:ltr;text-align:left">${esc(JSON.stringify(c ? c.fields : [], null, 0))}</textarea>
      <div class="hint">مثال: [{"label":"الماركة","type":"text"},{"label":"ناقل الحركة","type":"select","options":["أوتوماتيك","مانيوال"]}]</div></div>
    <div class="field"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="ca" ${!c || c.is_active ? "checked" : ""}> ظاهر في الموقع</label></div>
    <div class="modal-actions"><button class="btn" id="cc">إلغاء</button><button class="btn btn--primary" id="cok">حفظ</button></div>`);

  $("#add-cat").onclick = () => {
    const m = form(null);
    m.querySelector("#cc").onclick = closeModal;
    m.querySelector("#cok").onclick = async () => {
      const name = m.querySelector("#cn").value.trim();
      const slug = (m.querySelector("#cs").value.trim() || name).toLowerCase().replace(/\s+/g, "-").replace(/[^\w\u0600-\u06FF-]/g, "");
      let fields = [];
      try { fields = JSON.parse(m.querySelector("#cf").value || "[]"); } catch { return toast("صيغة الحقول مش صحيحة (JSON)", "err"); }
      if (!name) return toast("اكتب اسم القسم", "err");
      const { error } = await sb.from("categories").insert({ name, slug, icon: m.querySelector("#ci").value.trim() || "📦", sort_order: Number(m.querySelector("#co").value) || 100, fields, is_active: m.querySelector("#ca").checked });
      if (error) return toast("فشل: " + error.message, "err");
      closeModal(); toast("تم إضافة القسم ✅", "ok"); pageCategories();
    };
  };
  $$("[data-edit]").forEach((b) => b.onclick = () => {
    const c = state.cats.find((x) => String(x.id) === String(b.dataset.edit));
    const m = form(c);
    m.querySelector("#cc").onclick = closeModal;
    m.querySelector("#cok").onclick = async () => {
      let fields = [];
      try { fields = JSON.parse(m.querySelector("#cf").value || "[]"); } catch { return toast("صيغة الحقول مش صحيحة (JSON)", "err"); }
      const { error } = await sb.from("categories").update({
        name: m.querySelector("#cn").value.trim(), slug: m.querySelector("#cs").value.trim(),
        icon: m.querySelector("#ci").value.trim() || "📦", sort_order: Number(m.querySelector("#co").value) || 100,
        fields, is_active: m.querySelector("#ca").checked
      }).eq("id", c.id);
      if (error) return toast("فشل: " + error.message, "err");
      closeModal(); toast("تم الحفظ ✅", "ok"); pageCategories();
    };
  });
  $$("[data-cdel]").forEach((b) => b.onclick = async () => {
    if (!confirm("حذف القسم؟ لازم ميكونش فيه إعلانات مرتبطة بيه.")) return;
    const { error } = await sb.from("categories").delete().eq("id", b.dataset.cdel);
    if (error) return toast("مش قادرين نحذف — فيه إعلانات في القسم ده", "err");
    toast("تم حذف القسم", "ok"); pageCategories();
  });
}

/* ---------------- settings ---------------- */
async function pageSettings() {
  paintNav("settings");
  const { data } = await sb.from("settings").select("key,value");
  const s = Object.fromEntries((data || []).map((r) => [r.key, r.value]));
  $("#view").innerHTML = `<div class="admin-top"><div><h1>إعدادات الموقع</h1><div class="who">البيانات اللي بتظهر للزوار</div></div></div>
    <form class="panel" id="set-form"><div class="panel__body">
      <div class="row-2">
        <div class="field"><label>اسم الموقع</label><input class="input" name="site_name" maxlength="40" value="${esc(s.site_name || "سوقنا")}"></div>
        <div class="field"><label>البريد للتواصل</label><input class="input" name="contact_email" maxlength="80" value="${esc(s.contact_email || "")}"></div>
      </div>
      <div class="row-2">
        <div class="field"><label>رقم التواصل</label><input class="input" name="contact_phone" maxlength="20" value="${esc(s.contact_phone || "")}"></div>
        <div class="field"><label>وصف مختصر (SEO)</label><input class="input" name="site_description" maxlength="160" value="${esc(s.site_description || "")}"></div>
      </div>
      <div class="field"><label>نص الفوتر</label><textarea class="textarea" name="footer_text" maxlength="300" style="min-height:90px">${esc(s.footer_text || "")}</textarea></div>
      <button class="btn btn--primary" type="submit">حفظ الإعدادات</button>
    </div></form>`;
  $("#set-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const rows = ["site_name", "contact_email", "contact_phone", "site_description", "footer_text"].map((k) => ({ key: k, value: String(f[k].value || "").slice(0, 300) }));
    const { error } = await sb.from("settings").upsert(rows);
    if (error) return toast("فشل الحفظ", "err");
    toast("تم حفظ الإعدادات ✅", "ok");
  };
}

/* ---------------- router ---------------- */
async function route() {
  const raw = location.hash.slice(1) || "/";
  const [path, qs] = raw.split("?");
  const params = new URLSearchParams(qs || "");
  const seg = path.split("/").filter(Boolean);
  $("#side").classList.remove("is-open");
  window.scrollTo({ top: 0 });
  if (!seg.length || seg[0] === "overview") return pageOverview();
  if (seg[0] === "listings") return pageListings(params);
  if (seg[0] === "listing") return pageListing(seg[1]);
  if (seg[0] === "users") return pageUsers(params);
  if (seg[0] === "user") return pageUser(seg[1]);
  if (seg[0] === "reports") return pageReports(params);
  if (seg[0] === "categories") return pageCategories();
  if (seg[0] === "settings") return pageSettings();
  return pageOverview();
}

boot();
