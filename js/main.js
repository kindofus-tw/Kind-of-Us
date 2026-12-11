/* Kind of Us — 前台：Supabase 讀取單位、文章、關於文字；登入、收藏、發文 */
(function () {
  "use strict";

  const SUPABASE_URL = "https://amxuewlxbhbimsqjpchj.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_74i7hvw4DAYA-70fI3J6XQ_FYA5Sz7N"; // 公開金鑰，權限由資料庫 RLS 控制
  const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, attrs = {}, ...children) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of children.flat()) if (c != null && c !== false) n.append(c);
    return n;
  };
  const safeUrl = u => (typeof u === "string" && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // 後台文字只允許 <br> 與 <em>，其餘一律當純文字
  const richText = s => esc(s).replace(/&lt;br\s*\/?&gt;/gi, "<br>").replace(/&lt;(\/?)em&gt;/gi, "<$1em>");

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  // ---------- 導覽列 ----------
  const nav = $(".nav");
  $(".nav-toggle").addEventListener("click", e => {
    const open = nav.classList.toggle("open");
    e.currentTarget.setAttribute("aria-expanded", open);
  });
  nav.querySelectorAll(".nav-links a").forEach(a => a.addEventListener("click", () => nav.classList.remove("open")));
  $("#year").textContent = new Date().getFullYear();

  document.querySelectorAll("dialog").forEach(d => {
    d.querySelector(".dialog-close").addEventListener("click", () => d.close());
    d.addEventListener("click", e => { if (e.target === d) d.close(); });
  });

  // ---------- 會員 ----------
  let currentUser = null;
  let favSet = new Set();
  let authMode = "login";

  function renderAuth() {
    const box = $("#nav-auth");
    if (currentUser) {
      box.replaceChildren(el("button", { class: "nav-btn", type: "button", title: currentUser.email, onclick: signOut }, "登出"));
    } else {
      box.replaceChildren(
        el("button", { class: "nav-btn", type: "button", onclick: () => openAuth("login") }, "登入"),
        el("button", { class: "nav-btn solid", type: "button", onclick: () => openAuth("signup") }, "加入")
      );
    }
  }
  function setAuthMode(m) {
    authMode = m;
    $("#tab-login").setAttribute("aria-pressed", String(m === "login"));
    $("#tab-signup").setAttribute("aria-pressed", String(m === "signup"));
    $("#auth-submit").textContent = m === "login" ? "登入" : "註冊";
    $("#auth-msg").hidden = true;
  }
  function openAuth(m) { setAuthMode(m); nav.classList.remove("open"); $("#auth-dialog").showModal(); }
  $("#tab-login").addEventListener("click", () => setAuthMode("login"));
  $("#tab-signup").addEventListener("click", () => setAuthMode("signup"));

  $("#auth-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (!sb) return;
    const email = $("#a-email").value.trim(), password = $("#a-pw").value;
    const msg = $("#auth-msg"), btn = $("#auth-submit");
    btn.disabled = true; btn.textContent = "處理中…";
    const { error } = authMode === "login"
      ? await sb.auth.signInWithPassword({ email, password })
      : await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
    btn.disabled = false; setAuthMode(authMode);
    if (error) { msg.textContent = authMode === "login" ? "信箱或密碼錯誤" : error.message; msg.className = "form-msg err"; msg.hidden = false; return; }
    if (authMode === "signup") { msg.textContent = "請到信箱點選驗證信，完成註冊。"; msg.className = "form-msg ok"; msg.hidden = false; return; }
    $("#auth-dialog").close(); toast("歡迎回來。");
  });

  async function signOut() { if (sb) await sb.auth.signOut(); toast("已登出"); }

  async function onSession(session) {
    currentUser = session ? session.user : null;
    favSet = new Set();
    if (currentUser) {
      const { data } = await sb.from("favourites").select("org_name").eq("user_id", currentUser.id);
      favSet = new Set((data || []).map(r => r.org_name));
    } else {
      state.favOnly = false;
    }
    renderAuth(); renderOrgs(); renderPosts();
  }

  // ---------- 公益單位 ----------
  const TYPES = [["兒少", "兒少教育"], ["長者", "長者照護"], ["身障", "身心障礙"], ["動物", "動物保護"], ["環境", "環境生態"], ["綜合", "綜合社福"]];
  const TYPE_LABEL = Object.fromEntries(TYPES);
  const SORTS = [["name", "名稱"], ["hi", "募款高→低"], ["lo", "募款低→高"]];
  const state = { q: "", type: "", city: "", sort: "name", favOnly: false };
  let orgs = [];

  const fmtFund = v => {
    v = Number(v) || 0;
    if (!v) return "";
    if (v >= 1) return (v % 1 === 0 ? v : v.toFixed(1)) + " 億";
    return Math.round(v * 10000).toLocaleString() + " 萬";
  };

  function chips(container, options, key) {
    container.replaceChildren(...options.map(([val, label]) =>
      el("button", {
        class: "chip", type: "button", "aria-pressed": String(state[key] === val),
        onclick: () => { state[key] = val; chips(container, options, key); renderOrgs(); }
      }, label)
    ));
  }

  function matches(o) {
    if (state.type && o.type !== state.type) return false;
    if (state.city && o.city !== state.city) return false;
    if (state.favOnly && !favSet.has(o.name)) return false;
    if (state.q) {
      const hay = [o.name, TYPE_LABEL[o.type] || o.type, o.city, o.description].join(" ").toLowerCase();
      if (!hay.includes(state.q.toLowerCase())) return false;
    }
    return true;
  }

  async function toggleFav(name) {
    if (!currentUser) { toast("登入後就能收藏"); openAuth("login"); return; }
    if (favSet.has(name)) {
      favSet.delete(name); renderOrgs();
      const { error } = await sb.from("favourites").delete().eq("user_id", currentUser.id).eq("org_name", name);
      if (error) { favSet.add(name); renderOrgs(); toast("取消收藏失敗"); } else toast("已取消收藏");
    } else {
      favSet.add(name); renderOrgs();
      const { error } = await sb.from("favourites").insert({ user_id: currentUser.id, org_name: name });
      if (error) { favSet.delete(name); renderOrgs(); toast("收藏失敗"); } else toast("已加入收藏");
    }
  }

  function orgCard(o) {
    const pressed = favSet.has(o.name);
    const fund = fmtFund(o.fund_avg);
    return el("article", {
      class: "org-card", tabindex: "0", role: "button", "aria-label": `${o.name}，查看詳細`,
      onclick: () => openOrg(o),
      onkeydown: e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); openOrg(o); } }
    },
      el("div", { class: "cat" }, TYPE_LABEL[o.type] || o.type || ""),
      el("div", { class: "name" }, o.name),
      el("div", { class: "city" }, o.city || ""),
      fund ? el("div", { class: "stat" }, el("span", { class: "k" }, "年均募款"), el("span", { class: "v" }, fund)) : null,
      el("button", {
        class: "fav", type: "button", "aria-pressed": String(pressed), "aria-label": pressed ? "取消收藏" : "加入收藏",
        onclick: e => { e.stopPropagation(); toggleFav(o.name); }
      }, pressed ? "♥" : "♡")
    );
  }

  function renderOrgs() {
    let list = orgs.filter(matches);
    const f = o => Number(o.fund_avg) || 0;
    if (state.sort === "hi") list.sort((a, b) => f(b) - f(a));
    else if (state.sort === "lo") list.sort((a, b) => f(a) - f(b));
    else list.sort((a, b) => a.name.localeCompare(b.name, "zh-Hant"));
    $("#org-grid").replaceChildren(...list.map(orgCard));
    $("#org-empty").hidden = list.length > 0 || !orgs.length;
    $("#org-count").textContent = `${list.length} 個單位`;
    $("#filter-fav").setAttribute("aria-pressed", String(state.favOnly));
  }

  function openOrg(o) {
    const rows = [];
    const add = (k, v) => { if (v) rows.push(el("dt", {}, k), el("dd", {}, v)); };
    add("類別", TYPE_LABEL[o.type] || o.type);
    add("縣市", o.city);
    add("年均募款", fmtFund(o.fund_avg));
    const site = safeUrl(o.url);
    if (site) add("官網", el("a", { href: site, target: "_blank", rel: "noopener" }, site.replace(/^https?:\/\//, "")));
    $("#org-dialog-body").replaceChildren(...[
      el("div", { class: "label" }, TYPE_LABEL[o.type] || o.type || ""),
      el("h3", {}, o.name),
      o.description ? el("p", {}, o.description) : null,
      el("dl", {}, rows)
    ].filter(Boolean));
    $("#org-dialog").showModal();
  }

  $("#org-search").addEventListener("input", e => { state.q = e.target.value.trim(); renderOrgs(); });
  $("#filter-fav").addEventListener("click", () => {
    if (!currentUser) { toast("登入後就能使用收藏"); openAuth("login"); return; }
    state.favOnly = !state.favOnly; renderOrgs();
  });
  chips($("#filter-sort"), SORTS, "sort");

  async function loadOrgs() {
    const { data, error } = await sb.from("orgs").select("*").order("name");
    if (error) { $("#org-count").textContent = ""; $("#org-empty").textContent = "單位資料暫時無法載入，請稍後再試。"; $("#org-empty").hidden = false; return; }
    orgs = data || [];
    const present = new Set(orgs.map(o => o.type));
    chips($("#filter-category"), [["", "全部"], ...TYPES.filter(([v]) => present.has(v)), ...[...present].filter(t => t && !TYPE_LABEL[t]).map(t => [t, t])], "type");
    const cities = [...new Set(orgs.map(o => o.city).filter(Boolean))];
    chips($("#filter-city"), [["", "全部"], ...cities.map(c => [c, c])], "city");
    renderOrgs();
  }

  // ---------- 社會議題 ----------
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  let posts = [];

  function openPost(p) {
    $("#post-dialog-body").replaceChildren(...[
      el("div", { class: "label" }, [p.cat, (p.created_at || "").slice(0, 10)].filter(Boolean).join(" · ")),
      el("h3", {}, p.title),
      ...String(p.body || "").split(/\n{2,}/).map(par => el("p", { class: "pre" }, par)),
      p.org ? el("span", { class: "pill" }, p.org) : null
    ].filter(Boolean));
    $("#post-dialog").showModal();
  }

  async function delPost(p) {
    if (!currentUser || currentUser.id !== p.user_id) return;
    const { error } = await sb.from("posts").delete().eq("id", p.id).eq("user_id", currentUser.id);
    if (error) { toast("刪除失敗"); return; }
    toast("已刪除"); loadPosts();
  }

  function renderPosts() {
    const box = $("#post-list");
    if (!posts.length) { box.replaceChildren(el("p", { class: "empty" }, "還沒有文章。")); return; }
    box.replaceChildren(...posts.map(p => {
      const d = new Date(p.created_at);
      const ok = !isNaN(d);
      const body = String(p.body || "");
      const mine = currentUser && currentUser.id === p.user_id;
      return el("article", { class: "post" },
        el("div", { class: "date" },
          el("span", { class: "m" }, ok ? MONTHS[d.getMonth()] : ""),
          el("span", { class: "d" }, ok ? String(d.getDate()).padStart(2, "0") : "")
        ),
        el("div", {},
          p.cat ? el("div", { class: "tag" }, p.cat) : null,
          el("h3", {}, el("button", { class: "linklike", type: "button", onclick: () => openPost(p) }, p.title)),
          el("p", {}, body.length > 100 ? body.slice(0, 100) + "…" : body),
          el("div", { class: "post-foot" },
            p.org ? el("span", { class: "pill" }, p.org) : null,
            el("button", { class: "linklike small", type: "button", onclick: () => openPost(p) }, "閱讀全文 →"),
            mine ? el("button", { class: "linklike small", type: "button", onclick: () => { if (window.confirm("確定刪除這篇文章？")) delPost(p); } }, "刪除") : null
          )
        )
      );
    }));
  }

  async function loadPosts() {
    const { data } = await sb.from("posts").select("*").order("created_at", { ascending: false });
    posts = data || [];
    renderPosts();
  }

  $("#compose-btn").addEventListener("click", () => {
    if (!currentUser) { toast("登入後就能發文"); openAuth("login"); return; }
    $("#compose").hidden = !$("#compose").hidden;
  });
  $("#compose-cancel").addEventListener("click", () => { $("#compose").hidden = true; });
  $("#compose").addEventListener("submit", async e => {
    e.preventDefault();
    if (!currentUser) return;
    const title = $("#p-title").value.trim(), body = $("#p-body").value.trim();
    if (!title || !body) { toast("請填寫標題與內文"); return; }
    const { error } = await sb.from("posts").insert({ user_id: currentUser.id, title, body, cat: $("#p-cat").value, org: $("#p-org").value.trim() });
    if (error) { toast("發佈失敗"); return; }
    e.target.reset(); $("#compose").hidden = true; toast("已發佈。"); loadPosts();
  });

  // ---------- 關於 / 聯繫文字（後台「關於頁面文字」可覆寫） ----------
  async function loadSiteContent() {
    const { data } = await sb.from("site_content").select("value").eq("key", "about").maybeSingle();
    if (!data || !data.value) return;
    let d; try { d = JSON.parse(data.value); } catch { return; }
    const setText = (id, v) => { const n = document.getElementById(id); if (n && v) n.textContent = v; };
    const setRich = (id, v) => { const n = document.getElementById(id); if (n && v) n.innerHTML = richText(v); };
    setText("hero-desc", d.heroDesc);
    setRich("about-headline", d.aboutHeadline);
    setText("about-p1", d.p1); setText("about-p2", d.p2); setText("about-p3", d.p3);
    setRich("about-quote", d.quote); setText("about-cite", d.cite);
    setRich("contact-intro", d.contactIntro); setText("contact-body", d.contactBody);
    setText("contact-email", d.email); setText("contact-ig", d.ig); setText("contact-location", d.location);
    (d.values || []).forEach((v, i) => { setText("val-title-" + i, v.title); setText("val-desc-" + i, v.desc); });
  }

  // ---------- 聯繫表單：開啟郵件程式 ----------
  $("#contact-form").addEventListener("submit", e => {
    e.preventDefault();
    const to = $("#contact-email").textContent.trim();
    const subject = `來自 Kind of Us 網站：${$("#c-name").value.trim()}`;
    const body = `${$("#c-msg").value.trim()}\n\n— ${$("#c-name").value.trim()}（${$("#c-email").value.trim()}）`;
    location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });

  // ---------- 啟動 ----------
  renderAuth();
  if (!sb) { $("#org-count").textContent = ""; $("#org-empty").textContent = "資料暫時無法載入，請稍後再試。"; $("#org-empty").hidden = false; return; }
  sb.auth.getSession().then(({ data: { session } }) => onSession(session));
  sb.auth.onAuthStateChange((evt, session) => { if (evt === "SIGNED_IN" || evt === "SIGNED_OUT") onSession(session); });
  loadOrgs(); loadPosts(); loadSiteContent();
})();
