/* Kind of Us — 前台：讀取 Pages CMS 內容（content/*.json、data/posts.json），單位搜尋、收藏（存在瀏覽器）、文章 */
(function () {
  "use strict";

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
  const setText = (id, v) => { const n = document.getElementById(id); if (n && v) n.textContent = v; };

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
  }

  // ---------- 導覽列、對話框 ----------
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

  // ---------- 收藏（只存在訪客自己的瀏覽器） ----------
  const FAV_KEY = "kou:favs";
  let favSet;
  try { favSet = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || "[]")); } catch { favSet = new Set(); }
  const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...favSet])); } catch {} };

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

  function toggleFav(name) {
    if (favSet.has(name)) { favSet.delete(name); toast("已取消收藏"); }
    else { favSet.add(name); toast("已加入收藏"); }
    saveFavs(); renderOrgs();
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
    else list.sort((a, b) => String(a.name).localeCompare(String(b.name), "zh-Hant"));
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
    const fund = fmtFund(o.fund_avg);
    if (fund) add("年均募款", fund + (o.fund_year ? `（${o.fund_year}）` : ""));
    const site = safeUrl(o.url);
    if (site) add("官網", el("a", { href: site, target: "_blank", rel: "noopener" }, site.replace(/^https?:\/\//, "")));
    const donate = safeUrl(o.donate_url);
    if (donate) add("捐款方式", el("a", { href: donate, target: "_blank", rel: "noopener" }, "前往捐款頁面 →"));
    add("資料更新", o.updated);
    const sources = (o.sources || []).filter(s => s && safeUrl(s.url));
    $("#org-dialog-body").replaceChildren(...[
      el("div", { class: "label" }, TYPE_LABEL[o.type] || o.type || ""),
      el("h3", {}, o.name),
      o.description ? el("p", {}, o.description) : null,
      el("dl", {}, rows),
      sources.length ? el("div", { class: "sources" },
        el("div", { class: "label" }, "資料來源"),
        sources.map(s => el("a", { href: safeUrl(s.url), target: "_blank", rel: "noopener" }, s.title || s.url))
      ) : null
    ].filter(Boolean));
    $("#org-dialog").showModal();
  }

  $("#org-search").addEventListener("input", e => { state.q = e.target.value.trim(); renderOrgs(); });
  $("#filter-fav").addEventListener("click", () => { state.favOnly = !state.favOnly; renderOrgs(); });
  chips($("#filter-sort"), SORTS, "sort");

  // ---------- 社會議題 ----------
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

  function bodyNode(md) {
    const box = el("div", { class: "post-body" });
    if (window.marked && window.DOMPurify) box.innerHTML = window.DOMPurify.sanitize(window.marked.parse(String(md || "")));
    else String(md || "").split(/\n{2,}/).forEach(p => box.append(el("p", { class: "pre" }, p)));
    box.querySelectorAll("a").forEach(a => { a.target = "_blank"; a.rel = "noopener"; });
    return box;
  }

  function openPost(p) {
    $("#post-dialog-body").replaceChildren(...[
      el("div", { class: "label" }, [p.cat, p.date].filter(Boolean).join(" · ")),
      el("h3", {}, p.title),
      bodyNode(p.body || p.excerpt),
      p.org ? el("span", { class: "pill" }, p.org) : null
    ].filter(Boolean));
    $("#post-dialog").showModal();
  }

  function renderPosts(posts) {
    const box = $("#post-list");
    if (!posts.length) { box.replaceChildren(el("p", { class: "empty" }, "文章整理中，敬請期待。")); return; }
    box.replaceChildren(...posts.map(p => {
      const [y, m, d] = String(p.date || "").split("-").map(Number);
      const ok = y && m && d;
      return el("article", { class: "post" },
        el("div", { class: "date" },
          el("span", { class: "m" }, ok ? MONTHS[m - 1] : ""),
          el("span", { class: "d" }, ok ? String(d).padStart(2, "0") : "")
        ),
        el("div", {},
          p.cat ? el("div", { class: "tag" }, p.cat) : null,
          el("h3", {}, el("button", { class: "linklike", type: "button", onclick: () => openPost(p) }, p.title)),
          p.excerpt ? el("p", {}, p.excerpt) : null,
          el("div", { class: "post-foot" },
            p.org ? el("span", { class: "pill" }, p.org) : null,
            el("button", { class: "linklike small", type: "button", onclick: () => openPost(p) }, "閱讀全文 →")
          )
        )
      );
    }));
  }

  // ---------- 網站文字 ----------
  function lines(v, emFirst) {
    return String(v).split(/\n/).flatMap((l, i) => {
      const node = (i === 0) === emFirst ? el("em", {}, l) : l;
      return i === 0 ? [node] : [el("br"), node];
    });
  }
  function applySite(d) {
    if (!d) return;
    const a = d.about || {}, c = d.contact || {};
    setText("hero-desc", d.hero && d.hero.desc);
    if (a.headline) $("#about-headline").replaceChildren(...lines(a.headline, false));
    setText("about-p1", a.p1); setText("about-p2", a.p2); setText("about-p3", a.p3);
    (a.values || []).slice(0, 4).forEach((v, i) => { setText("val-title-" + i, v.title); setText("val-desc-" + i, v.desc); });
    setText("about-quote", a.quote); setText("about-cite", a.cite);
    if (c.headline) $("#contact-intro").replaceChildren(...lines(c.headline, true));
    setText("contact-body", c.body); setText("contact-email", c.email);
    setText("contact-ig", c.ig); setText("contact-location", c.location);
  }

  // ---------- 聯繫表單：開啟郵件程式 ----------
  $("#contact-form").addEventListener("submit", e => {
    e.preventDefault();
    const to = $("#contact-email").textContent.trim();
    const name = $("#c-name").value.trim();
    const subject = `來自 Kind of Us 網站：${name}`;
    const body = `${$("#c-msg").value.trim()}\n\n— ${name}（${$("#c-email").value.trim()}）`;
    location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  });

  // ---------- 載入 ----------
  const load = path => fetch(path, { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(path); return r.json(); });

  load("content/orgs.json").then(data => {
    orgs = (data.orgs || []).filter(o => o && o.name && o.published !== false);
    const present = new Set(orgs.map(o => o.type));
    chips($("#filter-category"), [["", "全部"], ...TYPES.filter(([v]) => present.has(v)), ...[...present].filter(t => t && !TYPE_LABEL[t]).map(t => [t, t])], "type");
    chips($("#filter-city"), [["", "全部"], ...[...new Set(orgs.map(o => o.city).filter(Boolean))].map(c => [c, c])], "city");
    renderOrgs();
  }).catch(() => { $("#org-count").textContent = ""; $("#org-empty").textContent = "單位資料暫時無法載入，請稍後再試。"; $("#org-empty").hidden = false; });

  load("data/posts.json").then(data => renderPosts(Array.isArray(data) ? data : [])).catch(() => renderPosts([]));
  load("content/site.json").then(applySite).catch(() => {});
})();
