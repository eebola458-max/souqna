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
const L_STATUS = { pending: "قيد المراجعة", active: "منشور", rejected: "مرفوض", sold: "تم البيع", all: "الكل" };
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
  { id: "merchants", label: "طلبات التجار", icon: '<path d="M4 9h16l-1 11H5L4 9Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 9V6a3 3 0 0 1 6 0v3" stroke="currentColor" stroke-width="1.7"/>' },
  { id: "tickets", label: "الدعم", icon: '<path d="M4 6h16v9H9l-4 4v-4H4V6Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>' },
  { id: "bans", label: "الحظر", icon: '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.7"/><path d="M7 17 17 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>' },
  { id: "reports", label: "البلاغات", icon: '<path d="M12 4l9 16H3L12 4Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 10v4M12 17.5v.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>' },
  { id: "users", label: "المستخدمين", icon: '<circle cx="12" cy="8" r="3.4" stroke="currentColor" stroke-width="1.7"/><path d="M5 20c.8-3.4 3.5-5.4 7-5.4s6.2 2 7 5.4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>' },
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
  $("#logout").onclick = async () => { await fetch("/api/query",{method:"DELETE"}).catch(()=>{}); await sb.auth.signOut(); location.href = "/"; };
  $("#menu-btn").onclick = () => $("#side").classList.toggle("is-open");
  window.addEventListener("hashchange", route);
  await loadCats();
  await route();
}
function deny(msg, cta) {
  $("#view").innerHTML = `<div class="empty" style="margin-top:60px"><h3>${esc(msg)}</h3><p>هذه الصفحة محمية وبتظهر للمسؤولين فقط.</p>${cta || ""}</div>`;
}
async function loadCats() {
  const { data } = await sb.from("categories").select("id,name,slug,icon,image_url,fields,sort_order,is_active").order("sort_order");
  state.cats = data || [];
}

/* ---------------- overview ---------------- */
function daysAgo(n) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

function trendBars(series, label) {
  const max = Math.max(1, ...series.map((x) => x.count));
  return `<div class="trend">
    <div class="trend__head"><b>${esc(label)}</b><span>آخر 14 يوم</span></div>
    <div class="trend__bars">${series.map((x) => `<div class="trend__col" title="${esc(x.day)}: ${num(x.count)}">
      <span class="trend__bar" style="height:${Math.max(4, Math.round((x.count / max) * 100))}%"></span>
      <span class="trend__day">${esc(x.short)}</span></div>`).join("")}</div>
  </div>`;
}

function series14(rows, field) {
  const out = [];
  for (let i = 13; i >= 0; i--) {
    const d = daysAgo(i);
    const key = d.toISOString().slice(0, 10);
    const count = rows.filter((r) => (r[field] || "").slice(0, 10) === key).length;
    out.push({ day: key, short: d.toLocaleDateString("ar-EG", { day: "numeric", month: "numeric" }), count });
  }
  return out;
}

async function pageOverview() {
  paintNav("overview");
  const since = daysAgo(13).toISOString();
  const [{ count: users }, { count: totalListings }, { count: pending }, { count: active }, { count: openReports },
    { count: pendingMerchants }, { count: openTickets }, { count: activeBans },
    { data: lRows }, { data: uRows }] = await Promise.all([
    sb.from("profiles").select("id", { count: "exact", head: true }),
    sb.from("listings").select("id", { count: "exact", head: true }),
    sb.from("listings").select("id", { count: "exact", head: true }).eq("status", "pending"),
    sb.from("listings").select("id", { count: "exact", head: true }).eq("status", "active"),
    sb.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
    sb.from("merchant_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    sb.from("tickets").select("id", { count: "exact", head: true }).in("status", ["open", "answered"]),
    sb.from("profiles").select("id", { count: "exact", head: true }).or("is_banned.eq.true,banned_until.gt." + new Date().toISOString()),
    sb.from("listings").select("created_at").gte("created_at", since).limit(1000),
    sb.from("profiles").select("created_at").gte("created_at", since).limit(1000)
  ]);
  const { data: recent } = await sb.from("listings").select("id,title,price,status,images,created_at,profiles!listings_user_id_fkey(full_name)").order("created_at", { ascending: false }).limit(6);
  const { data: latestTickets } = await sb.from("tickets").select("id,subject,status,priority,created_at,profiles!tickets_user_id_fkey(full_name)").in("status", ["open", "answered"]).order("created_at", { ascending: false }).limit(4);

  $("#view").innerHTML = `<div class="admin-top"><div><h1>نظرة عامة</h1><div class="who">أهلاً ${esc((state.profile && state.profile.full_name) || "")} — ${new Date().toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div></div>
    <div class="search-inline"><input id="gsearch" placeholder="ابحث عن مستخدم أو إعلان..."><svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div></div>
    <div class="kpi-grid">
      <a class="kpi" href="#/listings?status=pending"><span>قيد المراجعة</span><b>${num(pending)}</b><i>محتاجة قرارك</i></a>
      <a class="kpi" href="#/merchants"><span>طلبات تجار</span><b>${num(pendingMerchants)}</b><i>مستنية موافقة</i></a>
      <a class="kpi" href="#/tickets"><span>تذاكر دعم</span><b>${num(openTickets)}</b><i>مفتوحة أو فيها رد</i></a>
      <a class="kpi" href="#/bans"><span>حظر نشط</span><b>${num(activeBans)}</b><i>حسابات موقوفة</i></a>
      <a class="kpi" href="#/reports"><span>بلاغات مفتوحة</span><b>${num(openReports)}</b><i>محتاجة متابعة</i></a>
      <a class="kpi" href="#/users"><span>المستخدمين</span><b>${num(users)}</b><i>إجمالي</i></a>
      <a class="kpi" href="#/listings?status=active"><span>إعلانات منشورة</span><b>${num(active)}</b><i>من ${num(totalListings)} إعلان</i></a>
    </div>
    <div class="panel"><div class="panel__head"><h2>اتجاهات آخر 14 يوم</h2></div>
      <div class="panel__body trend-grid">
        ${trendBars(series14(lRows || [], "created_at"), "إعلانات جديدة")}
        ${trendBars(series14(uRows || [], "created_at"), "تسجيلات جديدة")}
      </div></div>
    <div class="panel"><div class="panel__head"><h2>أحدث الإعلانات</h2><a href="#/listings?status=all">الكل ←</a></div><div class="table-wrap">
      <table><thead><tr><th>الإعلان</th><th>البائع</th><th>السعر</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>
      ${(recent || []).map((l) => `<tr><td><div style="display:flex;gap:8px;align-items:center"><img class="thumb-sm" src="${esc((l.images && l.images[0]) || PLACEHOLDER)}" alt=""><a href="#/listing/${l.id}" style="font-weight:600">${esc(l.title)}</a></div></td><td>${esc((l.profiles && l.profiles.full_name) || "—")}</td><td class="nowrap">${num(l.price)} ج.م</td><td><span class="pill">${esc(L_STATUS[l.status] || l.status)}</span></td><td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(l.created_at)}</td></tr>`).join("")}
      </tbody></table></div></div>
    <div class="panel"><div class="panel__head"><h2>تذاكر محتاجة رد</h2><a href="#/tickets">الكل ←</a></div><div class="table-wrap">
      ${(latestTickets || []).length ? `<table><thead><tr><th>الموضوع</th><th>المستخدم</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${latestTickets.map((t) => `<tr><td>${esc(t.subject)}</td><td>${esc((t.profiles && t.profiles.full_name) || "—")}</td><td><span class="pill pill--${t.status === "answered" ? "ok" : "warn"}">${t.status === "answered" ? "فيه رد" : "مفتوحة"}</span></td><td><a class="icon-btn" href="#/ticket/${t.id}">فتح</a></td></tr>`).join("")}
      </tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش تذاكر مفتوحة.</div>`}
    </div></div>`;
  const gs = $("#gsearch");
  gs.onkeydown = (e) => {
    if (e.key !== "Enter") return;
    const q = gs.value.trim();
    if (q) location.hash = `#/users?q=${encodeURIComponent(q)}`;
  };
}

/* ---------------- merchant requests ---------------- */
async function pageMerchants(params) {
  const status = params.get("status") || "pending";
  paintNav("merchants");
  $("#view").innerHTML = `<div class="admin-top"><div><h1>طلبات التجار</h1><div class="who">راجع طلبات المتاجر ووافق أو ارفض مع سبب</div></div></div>
    <div class="tabs">${[["pending", "مستنية"], ["approved", "مقبولة"], ["rejected", "مرفوضة"], ["all", "الكل"]].map(([k, v]) => `<button data-st="${k}" class="${k === status ? "is-active" : ""}">${v}</button>`).join("")}</div>
    <div class="panel"><div class="table-wrap" id="mtable"><div class="panel__body"><div class="sk" style="height:110px"></div></div></div></div>`;
  $$(".tabs button").forEach((b) => b.onclick = () => (location.hash = `#/merchants?status=${b.dataset.st}`));
  let query = sb.from("merchant_requests").select("id,shop_name,phone,message,activity,status,admin_note,created_at,reviewed_at,category_id,profiles!merchant_requests_user_id_fkey(id,full_name,email,is_merchant)", { count: "exact" });
  if (status !== "all") query = query.eq("status", status);
  const { data } = await query.order("created_at", { ascending: false }).limit(100);
  const rows = data || [];
  $("#mtable").innerHTML = rows.length ? `<table><thead><tr><th>المتجر</th><th>صاحب الحساب</th><th>الموبايل</th><th>الحالة</th><th>التاريخ</th><th>إجراءات</th></tr></thead><tbody>
    ${rows.map((r) => `<tr>
      <td><b>${esc(r.shop_name)}</b><div class="hint">${esc(({goods:"بيع منتجات",services:"تقديم خدمات",both:"منتجات وخدمات"})[r.activity] || "بيع منتجات")}</div>${r.message ? `<div style="font-size:11.5px;color:#6b7a74;max-width:240px">${esc(r.message)}</div>` : ""}</td>
      <td><a href="#/user/${esc(r.profiles ? r.profiles.id : "")}">${esc((r.profiles && (r.profiles.full_name || r.profiles.email)) || "—")}</a>${r.profiles && r.profiles.is_merchant ? ' <span class="pill pill--ok">تاجر</span>' : ""}</td>
      <td class="nowrap" style="direction:ltr;text-align:right">${esc(r.phone)}</td>
      <td><span class="pill ${r.status === "approved" ? "pill--ok" : r.status === "rejected" ? "pill--warn" : ""}">${r.status === "approved" ? "مقبول" : r.status === "rejected" ? "مرفوض" : "مستني"}</span>${r.admin_note ? `<div style="font-size:11px;color:#6b7a74">${esc(r.admin_note)}</div>` : ""}</td>
      <td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(r.created_at)}</td>
      <td class="nowrap">${r.status === "pending" ? `<button class="btn btn--sm" data-ok="${r.id}">موافقة</button> <button class="btn btn--sm btn--danger" data-no="${r.id}">رفض</button>` : "—"}</td>
    </tr>`).join("")}</tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش طلبات في الحالة دي.</div>`;

  const review = (id, approve) => {
    const m = modal(`<h3>${approve ? "الموافقة على طلب متجر" : "رفض طلب متجر"}</h3>
      <div class="field"><label>${approve ? "ملاحظة (اختياري)" : "سبب الرفض"}</label><input class="input" id="rv-note" maxlength="300" placeholder="${approve ? "تم التحقق من بيانات المتجر" : "اكتب سبب واضح للمستخدم"}"></div>
      <div class="modal-actions"><button class="btn" id="rv-c">إلغاء</button><button class="btn ${approve ? "btn--primary" : "btn--danger"}" id="rv-ok">${approve ? "موافقة" : "رفض"}</button></div>`);
    m.querySelector("#rv-c").onclick = closeModal;
    m.querySelector("#rv-ok").onclick = async () => {
      const note = m.querySelector("#rv-note").value.trim();
      if (!approve && note.length < 3) { toast("اكتب سبب الرفض", "err"); return; }
      const { error } = await sb.rpc("review_merchant_request", { p_id: Number(id), p_approve: approve, p_note: note });
      if (error) { toast(error.message || "فشل", "err"); return; }
      closeModal(); toast(approve ? "تم اعتماد المتجر" : "تم رفض الطلب", "ok"); pageMerchants(params);
    };
  };
  $$("[data-ok]").forEach((b) => b.onclick = () => review(b.dataset.ok, true));
  $$("[data-no]").forEach((b) => b.onclick = () => review(b.dataset.no, false));
}

/* ---------------- bans ---------------- */
function banState(p) {
  const until = p.banned_until ? new Date(p.banned_until) : null;
  if (p.is_banned) return { active: true, label: "حظر دائم", left: "—" };
  if (until && until.getTime() > Date.now()) return { active: true, label: "حظر مؤقت", left: humanLeft(until) };
  if (until) return { active: false, label: "منتهي", left: "خلص " + humanLeft(until) };
  return { active: false, label: "مش محظور", left: "—" };
}

async function pageBans(params) {
  const tab = params.get("tab") || "active";
  paintNav("bans");
  $("#view").innerHTML = `<div class="admin-top"><div><h1>إدارة الحظر</h1><div class="who">حظر دائم أو مؤقت مع سبب، وبيتشال تلقائياً في ميعاده</div></div>
    <div class="search-inline"><input id="bq" placeholder="ابحث بالإيميل أو الاسم..."><svg viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="m16.5 16.5 4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div></div>
    <div class="tabs">${[["active", "حظر نشط"], ["expired", "حظر منتهي"], ["all", "الكل"]].map(([k, v]) => `<button data-tab="${k}" class="${k === tab ? "is-active" : ""}">${v}</button>`).join("")}</div>
    <div class="panel"><div class="table-wrap" id="btable"><div class="panel__body"><div class="sk" style="height:110px"></div></div></div></div>`;
  $$(".tabs button").forEach((b) => b.onclick = () => (location.hash = `#/bans?tab=${b.dataset.tab}`));
  const q = params.get("q") || "";
  if (q) $("#bq").value = q;
  $("#bq").onkeydown = (e) => { if (e.key === "Enter") location.hash = `#/bans?tab=${tab}&q=${encodeURIComponent(e.target.value.trim())}`; };

  let query = sb.from("profiles").select("id,full_name,email,is_banned,banned_until,ban_reason,is_merchant,created_at").order("created_at", { ascending: false }).limit(300);
  if (tab === "active") query = query.or("is_banned.eq.true,banned_until.gt." + new Date().toISOString());
  if (tab === "expired") query = query.eq("is_banned", false).lt("banned_until", new Date().toISOString());
  if (q) query = query.or(`email.ilike.%${q.replace(/[%,()]/g, " ")}%,full_name.ilike.%${q.replace(/[%,()]/g, " ")}%`);
  const { data } = await query;
  const rows = data || [];
  $("#btable").innerHTML = rows.length ? `<table><thead><tr><th>المستخدم</th><th>حالة الحظر</th><th>باقي</th><th>السبب</th><th>إجراءات</th></tr></thead><tbody>
    ${rows.map((u) => { const st = banState(u); return `<tr>
      <td><a href="#/user/${u.id}"><b>${esc(u.full_name || "بدون اسم")}</b></a><div style="font-size:11.5px;color:#6b7a74">${esc(u.email || "")}</div></td>
      <td><span class="pill ${st.active ? "pill--warn" : ""}">${st.label}</span></td>
      <td class="nowrap" style="font-size:12.5px">${esc(st.left)}</td>
      <td style="font-size:12px;color:#3b4a45;max-width:220px">${esc(u.ban_reason || "—")}</td>
      <td class="nowrap">${st.active ? `<button class="btn btn--sm" data-unban="${u.id}">فك الحظر</button>` : `<button class="btn btn--sm btn--danger" data-ban="${u.id}">حظر</button>`}</td>
    </tr>`; }).join("")}</tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش حسابات في الحالة دي.</div>`;

  const doBan = (id) => {
    const m = modal(`<h3>حظر حساب</h3>
      <div class="field"><label>نوع الحظر</label><select class="select" id="bn-type"><option value="temp">مؤقت</option><option value="perm">دائم</option></select></div>
      <div class="field" id="bn-days-wrap"><label>المدة بالأيام</label><input class="input" id="bn-days" type="number" min="1" max="3650" value="7"></div>
      <div class="field"><label>السبب (المستخدم هيشوفه)</label><input class="input" id="bn-reason" maxlength="200" placeholder="مثال: تكرار إعلانات مخالفة"></div>
      <div class="modal-actions"><button class="btn" id="bn-c">إلغاء</button><button class="btn btn--danger" id="bn-ok">حظر</button></div>`);
    const type = m.querySelector("#bn-type");
    type.onchange = () => { m.querySelector("#bn-days-wrap").style.display = type.value === "perm" ? "none" : ""; };
    m.querySelector("#bn-c").onclick = closeModal;
    m.querySelector("#bn-ok").onclick = async () => {
      const perm = type.value === "perm";
      const days = Number(m.querySelector("#bn-days").value);
      const reason = m.querySelector("#bn-reason").value.trim();
      const { error } = await sb.rpc("set_ban", { p_user_id: id, p_permanent: perm, p_days: perm ? null : days, p_reason: reason });
      if (error) { toast(error.message || "فشل", "err"); return; }
      closeModal(); toast("تم الحظر", "ok"); pageBans(params);
    };
  };
  $$("[data-ban]").forEach((b) => b.onclick = () => doBan(b.dataset.ban));
  $$("[data-unban]").forEach((b) => b.onclick = async () => {
    const { error } = await sb.rpc("clear_ban", { p_user_id: b.dataset.unban });
    if (error) return toast(error.message || "فشل", "err");
    toast("تم فك الحظر", "ok"); pageBans(params);
  });
}

/* ---------------- tickets ---------------- */
const T_STATUS = { open: "مفتوحة", answered: "فيه رد", closed: "مقفولة" };
const T_PRIO = { low: "منخفضة", normal: "عادية", high: "مهمة", urgent: "عاجلة" };

async function pageTickets(params) {
  const status = params.get("status") || "open";
  paintNav("tickets");
  $("#view").innerHTML = `<div class="admin-top"><div><h1>الدعم والتذاكر</h1><div class="who">كل تذاكر المستخدمين — رد، اقفل، أو رجّع التذكرة</div></div></div>
    <div class="tabs">${[["open", "مفتوحة"], ["answered", "فيها رد"], ["closed", "مقفولة"], ["all", "الكل"]].map(([k, v]) => `<button data-st="${k}" class="${k === status ? "is-active" : ""}">${v}</button>`).join("")}</div>
    <div class="panel"><div class="table-wrap" id="ttable"><div class="panel__body"><div class="sk" style="height:110px"></div></div></div></div>`;
  $$(".tabs button").forEach((b) => b.onclick = () => (location.hash = `#/tickets?status=${b.dataset.st}`));
  let query = sb.from("tickets").select("id,subject,category,status,priority,created_at,updated_at,profiles!tickets_user_id_fkey(full_name,email)", { count: "exact" });
  if (status !== "all") query = query.eq("status", status);
  const { data } = await query.order("updated_at", { ascending: false }).limit(100);
  const rows = data || [];
  $("#ttable").innerHTML = rows.length ? `<table><thead><tr><th>الموضوع</th><th>المستخدم</th><th>الأهمية</th><th>الحالة</th><th>آخر تحديث</th><th></th></tr></thead><tbody>
    ${rows.map((t) => `<tr>
      <td><b>${esc(t.subject)}</b><div style="font-size:11.5px;color:#6b7a74">${esc(t.category)}</div></td>
      <td>${esc((t.profiles && (t.profiles.full_name || t.profiles.email)) || "—")}</td>
      <td><span class="pill ${t.priority === "urgent" ? "pill--warn" : ""}">${esc(T_PRIO[t.priority] || t.priority)}</span></td>
      <td><span class="pill ${t.status === "answered" ? "pill--ok" : t.status === "closed" ? "" : "pill--warn"}">${esc(T_STATUS[t.status] || t.status)}</span></td>
      <td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(t.updated_at)}</td>
      <td><a class="icon-btn" href="#/ticket/${t.id}">فتح</a></td>
    </tr>`).join("")}</tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش تذاكر في الحالة دي.</div>`;
}

async function pageTicket(id) {
  paintNav("tickets");
  const { data: t } = await sb.from("tickets").select("id,user_id,subject,category,status,priority,created_at,updated_at,profiles!tickets_user_id_fkey(id,full_name,email)").eq("id", id).maybeSingle();
  if (!t) { $("#view").innerHTML = `<div class="empty">التذكرة مش موجودة</div>`; return; }
  const { data: msgs } = await sb.from("ticket_messages").select("id,body,is_admin,created_at").eq("ticket_id", id).order("created_at");
  $("#view").innerHTML = `<div class="admin-top"><div><a href="#/tickets" style="font-size:12.5px;color:#6b7a74">← رجوع للتذاكر</a><h1 style="margin-top:6px">${esc(t.subject)}</h1>
    <div class="who">${esc((t.profiles && (t.profiles.full_name || t.profiles.email)) || "")} • ${esc(T_PRIO[t.priority] || "")} • ${dt(t.created_at)}</div></div>
    <div class="actions">
      <select class="select" id="t-status" style="width:auto">${Object.entries(T_STATUS).map(([k, v]) => `<option value="${k}" ${k === t.status ? "selected" : ""}>${v}</option>`).join("")}</select>
      <a class="btn btn--sm" href="#/user/${esc(t.user_id)}">ملف المستخدم</a>
    </div></div>
    <div class="panel"><div class="panel__body">
      <div class="thread">${(msgs || []).map((m) => `<div class="msg ${m.is_admin ? "msg--admin" : "msg--me"}">
        <div class="msg__meta">${m.is_admin ? "الإدارة" : esc((t.profiles && t.profiles.full_name) || "المستخدم")} • ${dt(m.created_at)}</div>
        <div class="msg__body">${esc(m.body)}</div></div>`).join("")}</div>
      <div class="field" style="margin-top:16px"><label>ردك</label><textarea class="textarea" id="t-reply" maxlength="4000" placeholder="اكتب الرد..."></textarea></div>
      <button class="btn btn--primary" id="t-send">ابعت الرد</button>
    </div></div>`;
  $("#t-send").onclick = async () => {
    const body = $("#t-reply").value.trim();
    if (body.length < 2) { toast("اكتب رد", "err"); return; }
    const { error } = await sb.rpc("reply_ticket", { p_ticket_id: Number(id), p_body: body });
    if (error) { toast(error.message || "فشل", "err"); return; }
    toast("تم إرسال الرد", "ok"); pageTicket(id);
  };
  $("#t-status").onchange = async (e) => {
    const { error } = await sb.rpc("set_ticket_status", { p_ticket_id: Number(id), p_status: e.target.value });
    if (error) return toast(error.message || "فشل", "err");
    toast("تم تحديث الحالة", "ok");
  };
}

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
      <td><div style="display:flex;align-items:center;gap:8px"><img class="thumb-sm" src="${esc((l.images && l.images[0]) || PLACEHOLDER)}" alt=""><div><a href="#/listing/${l.id}" style="font-weight:600;max-width:220px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(l.title)}</a>${l.is_featured ? '<span class="pill pill--warn" style="margin-top:3px">مميز</span>' : ""}</div></div></td>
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
    : `<div class="panel__body" style="text-align:center;padding:40px 20px;color:#6b7a74"><div style="font-size:32px;margin-bottom:8px;opacity:.35">—</div>مفيش إعلانات في الحالة دي.</div>`;

  $$("[data-approve]").forEach((b) => b.onclick = async () => {
    const { error } = await sb.from("listings").update({ status: "active", approved_at: new Date().toISOString(), rejection_reason: null }).eq("id", b.dataset.approve);
    if (error) return toast("فشل الاعتماد: " + error.message, "err");
    toast("تم اعتماد الإعلان ونشره", "ok"); drawListings(status, q);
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
    toast(row.is_featured ? "تم إزالة التمييز" : "تم تمييز الإعلان", "ok"); drawListings(status, q);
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
      <button class="btn btn--sm" id="ft">${l.is_featured ? "إزالة التمييز" : "تمييز"}</button>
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
  if (ap) ap.onclick = async () => { const { error } = await sb.from("listings").update({ status: "active", approved_at: new Date().toISOString(), rejection_reason: null }).eq("id", id); if (error) return toast("فشل", "err"); toast("تم النشر", "ok"); pageListing(id); };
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
    toast("تم إلغاء الحظر", "ok"); pageUsers(new URLSearchParams({ q }));
  });
}

async function pageUser(id) {
  paintNav("users");
  const [{ data: u }, { data: ls, count }, { data: reps }, { data: tks }] = await Promise.all([
    sb.from("profiles").select("*").eq("id", id).maybeSingle(),
    sb.from("listings").select("id,title,price,status,images,created_at", { count: "exact" }).eq("user_id", id).order("created_at", { ascending: false }).limit(20),
    sb.from("reports").select("id,reason,status,created_at,listings!inner(user_id,title)").eq("listings.user_id", id).limit(20),
    sb.from("tickets").select("id,subject,status,priority,updated_at").eq("user_id", id).order("updated_at", { ascending: false }).limit(10)
  ]);
  if (!u) { $("#view").innerHTML = `<div class="empty">المستخدم مش موجود</div>`; return; }
  $("#view").innerHTML = `<div class="admin-top"><div><a href="#/users" style="font-size:12.5px;color:#6b7a74">← رجوع للمستخدمين</a><h1 style="margin-top:6px">${esc(u.full_name || "بدون اسم")}</h1><div class="who">${esc(u.email || "")}</div></div>
    <div class="actions">${u.is_admin ? `<button class="btn btn--sm" id="rmadm">إلغاء صلاحية الأدمن</button>` : `<button class="btn btn--sm" id="mkadm">ترقية لأدمن</button>`}${u.is_merchant ? `<button class="btn btn--sm" id="rmmerch">إلغاء صفة التاجر</button>` : `<button class="btn btn--sm" id="mkmerch">اعتماد كتاجر</button>`}${banState(u).active ? `<button class="btn btn--sm" id="ub">فك الحظر</button>` : `<button class="btn btn--sm btn--danger" id="bn">حظر الحساب</button>`}</div></div>
    <div class="stat-grid">
      <div class="stat"><span>الإعلانات</span><b>${num(count)}</b><i>إجمالي</i></div>
      <div class="stat"><span>الحالة</span><b style="font-size:18px">${banState(u).active ? banState(u).label : "نشط"}</b><i>${esc(banState(u).active ? (u.ban_reason || "") + " • باقي " + banState(u).left : (u.is_merchant ? `تاجر معتمد · ${({goods:"منتجات",services:"خدمات",both:"منتجات وخدمات"})[u.merchant_activity] || "منتجات"}` : "مستخدم عادي"))}</i></div>
      <div class="stat"><span>الموبايل</span><b style="font-size:18px;direction:ltr;text-align:right">${esc(u.phone || "—")}</b><i>${esc(u.governorate || "")}</i></div>
      <div class="stat"><span>عضو منذ</span><b style="font-size:16px">${new Date(u.created_at).toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" })}</b><i>${u.is_admin ? "مسؤول" : "مستخدم عادي"}</i></div>
    </div>
    <div class="panel"><div class="panel__head"><h2>إعلاناته</h2></div><div class="table-wrap">
      ${(ls || []).length ? `<table><thead><tr><th>الإعلان</th><th>السعر</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>${ls.map((l) => `<tr><td><div style="display:flex;gap:8px;align-items:center"><img class="thumb-sm" src="${esc((l.images && l.images[0]) || PLACEHOLDER)}" alt="">${esc(l.title)}</div></td><td class="nowrap">${num(l.price)} ج.م</td><td><span class="pill">${esc(l.status)}</span></td><td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(l.created_at)}</td><td><a class="icon-btn" href="#/listing/${l.id}">فتح</a></td></tr>`).join("")}</tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش إعلانات.</div>`}
    </div></div>
    <div class="panel"><div class="panel__head"><h2>بلاغات على إعلاناته</h2></div><div class="table-wrap">
      ${(reps || []).length ? `<table><thead><tr><th>السبب</th><th>الإعلان</th><th>الحالة</th><th>التاريخ</th></tr></thead><tbody>${reps.map((r) => `<tr><td>${esc(r.reason)}</td><td>${esc(r.listings ? r.listings.title : "")}</td><td><span class="pill">${esc(r.status)}</span></td><td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(r.created_at)}</td></tr>`).join("")}</tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش بلاغات.</div>`}
    </div></div>
    <div class="panel"><div class="panel__head"><h2>تذاكر الدعم</h2></div><div class="table-wrap">
      ${(tks || []).length ? `<table><thead><tr><th>الموضوع</th><th>الحالة</th><th>آخر تحديث</th><th></th></tr></thead><tbody>${tks.map((t) => `<tr><td>${esc(t.subject)}</td><td><span class="pill ${t.status === "answered" ? "pill--ok" : t.status === "closed" ? "" : "pill--warn"}">${esc(T_STATUS[t.status] || t.status)}</span></td><td class="nowrap" style="font-size:12px;color:#6b7a74">${dt(t.updated_at)}</td><td><a class="icon-btn" href="#/ticket/${t.id}">فتح</a></td></tr>`).join("")}</tbody></table>` : `<div class="panel__body" style="color:#6b7a74;font-size:13px">مفيش تذاكر.</div>`}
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
    const { error } = await sb.rpc("clear_ban", { p_user_id: id });
    if (error) return toast("فشل", "err");
    toast("تم إلغاء الحظر", "ok"); pageUser(id);
  };
  const mkmerch = $("#mkmerch"), rmmerch = $("#rmmerch");
  if (mkmerch) mkmerch.onclick = async () => {
    const { error } = await sb.rpc("set_merchant", { p_user_id: id, p_is_merchant: true, p_shop_name: u.full_name || "" });
    if (error) return toast(error.message || "فشل", "err");
    toast("تم اعتماد الحساب كتاجر", "ok"); pageUser(id);
  };
  if (rmmerch) rmmerch.onclick = async () => {
    const { error } = await sb.rpc("set_merchant", { p_user_id: id, p_is_merchant: false, p_shop_name: null });
    if (error) return toast(error.message || "فشل", "err");
    toast("تم إلغاء صفة التاجر", "ok"); pageUser(id);
  };
  const mk = $("#mkadm"), rm = $("#rmadm");
  if (mk) mk.onclick = async () => {
    const { error } = await sb.rpc("set_admin", { p_user_id: id, p_is_admin: true });
    if (error) return toast(error.message || "فشل", "err");
    toast("تم ترقية المستخدم لأدمن", "ok"); pageUser(id);
  };
  if (rm) rm.onclick = async () => {
    const { error } = await sb.rpc("set_admin", { p_user_id: id, p_is_admin: false });
    if (error) return toast(error.message || "فشل", "err");
    toast("تم إلغاء صلاحية الأدمن", "ok"); pageUser(id);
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
    : `<div class="panel__body" style="text-align:center;padding:40px;color:#6b7a74"><div style="font-size:32px;margin-bottom:8px;opacity:.35">—</div>مفيش بلاغات هنا.</div>`;

  $$("[data-resolve]").forEach((b) => b.onclick = async () => {
    const { error } = await sb.from("reports").update({ status: "resolved", resolved_at: new Date().toISOString(), resolved_by: state.profile.id, admin_note: "تمت المراجعة" }).eq("id", b.dataset.resolve);
    if (error) return toast("فشل", "err");
    toast("تم حل البلاغ", "ok"); pageReports(new URLSearchParams({ status }));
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
    toast("تم شيل الإعلان وحل البلاغ", "ok"); pageReports(new URLSearchParams({ status }));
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
      <td style="font-weight:600"><div style="display:flex;align-items:center;gap:8px">${c.image_url ? `<img src="${esc(c.image_url)}" alt="" style="width:44px;height:33px;border-radius:6px;object-fit:cover">` : `<span style="width:44px;height:33px;border-radius:6px;background:#f3ecdf;display:inline-block"></span>`}${esc(c.name)}</div></td>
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
      <div class="field"><label>رابط صورة القسم</label><input class="input" id="ci" maxlength="300" placeholder="https://..." value="${esc(c && c.image_url ? c.image_url : "")}"></div>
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
      const { error } = await sb.from("categories").insert({ name, slug, icon: "", image_url: m.querySelector("#ci").value.trim() || null, sort_order: Number(m.querySelector("#co").value) || 100, fields, is_active: m.querySelector("#ca").checked });
      if (error) return toast("فشل: " + error.message, "err");
      closeModal(); toast("تم إضافة القسم", "ok"); pageCategories();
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
        image_url: m.querySelector("#ci").value.trim() || null, sort_order: Number(m.querySelector("#co").value) || 100,
        fields, is_active: m.querySelector("#ca").checked
      }).eq("id", c.id);
      if (error) return toast("فشل: " + error.message, "err");
      closeModal(); toast("تم الحفظ", "ok"); pageCategories();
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
    toast("تم حفظ الإعدادات", "ok");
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
  if (seg[0] === "merchants") return pageMerchants(params);
  if (seg[0] === "bans") return pageBans(params);
  if (seg[0] === "tickets") return pageTickets(params);
  if (seg[0] === "ticket") return pageTicket(seg[1]);
  if (seg[0] === "reports") return pageReports(params);
  if (seg[0] === "categories") return pageCategories();
  if (seg[0] === "settings") return pageSettings();
  return pageOverview();
}

boot();
