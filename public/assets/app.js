const {
  esc,
  safeUrl,
  fa,
  titleName,
  read,
  write,
  icon,
  badge,
  poster,
  card,
  empty,
  metadata,
  mediaGroups,
} = await import(`./ui.js${new URL(import.meta.url).search}`);
const root = document.querySelector("#app");
const url = (value) => esc(safeUrl(value));
let session = { csrf: "", admin: false },
  generation = 0,
  toastTimer,
  importBusy = false,
  autoImportTimer;
let stopPlayer = null;
const selected = new Set();
function toast(text, error = false) {
  const el = document.querySelector("#toast");
  el.textContent = text;
  el.classList.toggle("is-error", error);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 6500);
}
async function api(route, data, params = {}) {
  const r = await fetch(
    `api.php?${new URLSearchParams({ route, ...params })}`,
    {
      credentials: "same-origin",
      headers: data
        ? { "Content-Type": "application/json", "X-CSRF-Token": session.csrf }
        : {},
      method: data ? "POST" : "GET",
      body: data ? JSON.stringify(data) : undefined,
    },
  );
  let out;
  try {
    out = await r.json();
  } catch {
    throw Error("پاسخ سرور معتبر نیست؛ تنظیمات PHP و دیتابیس را بررسی کنید.");
  }
  if (!r.ok) throw Error(out.error || "دریافت اطلاعات ناموفق بود.");
  return out;
}
function routeInfo() {
  const [path, query = ""] = (location.hash.slice(1) || "home").split("?");
  return { path, query: new URLSearchParams(query) };
}
function navigate(path, params = {}) {
  const query = new URLSearchParams(
    Object.entries(params).filter(
      ([, v]) => v !== "" && v !== null && v !== undefined,
    ),
  );
  location.hash = path + (query.size ? "?" + query : "");
}
function applyTheme(admin = false) {
  document.body.classList.toggle(
    "light",
    read(
      admin ? "filmcase-admin-theme" : "filmcase-theme",
      admin ? "light" : "dark",
    ) === "light",
  );
  document
    .querySelectorAll("[data-theme],#theme")
    .forEach(
      (b) =>
        (b.innerHTML = icon(
          document.body.classList.contains("light") ? "moon" : "sun",
        )),
    );
}
function toggleTheme() {
  const key = document.body.classList.contains("is-admin")
    ? "filmcase-admin-theme"
    : "filmcase-theme";
  write(key, document.body.classList.contains("light") ? "dark" : "light");
  applyTheme(document.body.classList.contains("is-admin"));
}
function section(title, items, href = "", cls = "") {
  return items.length
    ? `<section class="shelf ${cls}"><div class="section-head"><h2>${esc(title)}</h2>${href ? `<a class="text-link" href="${esc(href)}">مشاهده همه</a>` : ""}</div><div class="poster-rail">${items.map((t) => card(t)).join("")}</div></section>`
    : "";
}
function hero(t, detail = false) {
  const a = t.availability || {};
  return `<section class="hero ${detail ? "detail-hero" : ""}">${safeUrl(t.backdrop) ? `<img src="${url(t.backdrop)}" alt="" fetchpriority="high">` : ""}<div class="hero-content"><div class="eyebrow">${detail ? "FILMCASE ORIGINAL EXPERIENCE" : "هر داستان، یک دنیای تازه"}</div><div class="meta">${badge(t.kind === "series" ? "سریال" : t.kind === "episode" ? `فصل ${fa(t.season)} · قسمت ${fa(t.episode)}` : "فیلم", "glass")}<span>${esc(t.year)}</span>${t.rating ? `<span class="hero-rating">${icon("star")}${esc(t.rating)} <small>IMDb</small></span>` : ""}${t.rated ? `<span>${esc(t.rated)}</span>` : ""}</div><h1>${esc(titleName(t))}</h1><div class="original-title" dir="auto">${esc(t.title)}</div><p>${esc(t.plot_fa || t.plot || "")}</p><div class="actions">${detail ? `<a class="primary" href="${t.kind === "series" ? "#episodes" : "#versions"}" data-scroll="${t.kind === "series" ? "episodes" : "versions"}">${icon("play")}${t.kind === "series" ? "انتخاب قسمت" : "انتخاب نسخه و تماشا"}</a>` : `<a class="primary" href="#title/${t.id}">${icon("play")}تماشا و اطلاعات بیشتر</a>`}<button class="hero-save quiet" data-save="${t.id}" aria-pressed="${read("filmcase-saved", []).includes(t.id)}">${icon("bookmark")}<span>${read("filmcase-saved", []).includes(t.id) ? "نشان شده" : "نشان کردن"}</span></button></div><div class="hero-tags">${a.dubbed ? `<span>${icon("volume")}دوبله فارسی</span>` : ""}${a.subtitled ? `<span>${icon("subtitle")}زیرنویس فارسی</span>` : ""}${a.free ? "<span>تماشای رایگان</span>" : a.paid ? "<span>خرید تک‌عنوان</span>" : ""}</div></div></section>`;
}
function bindSave(scope = root) {
  scope.querySelectorAll("[data-save]").forEach(
    (b) =>
      (b.onclick = () => {
        const id = Number(b.dataset.save);
        let ids = read("filmcase-saved", []).filter(Number.isInteger);
        const exists = ids.includes(id);
        ids = exists ? ids.filter((x) => x !== id) : [...ids, id].slice(-100);
        write("filmcase-saved", ids);
        b.setAttribute("aria-pressed", String(!exists));
        b.querySelector("span").textContent = exists ? "نشان کردن" : "نشان شده";
        toast(exists ? "از نشان‌شده‌ها حذف شد." : "برای بعد نشان شد.");
      }),
  );
}
async function home(gen) {
  const d = await api("home");
  if (gen !== generation) return;
  const history = read("filmcase-history", [])
    .filter((x) => Number.isInteger(x.id))
    .slice(0, 12);
  const resumed = (
    await Promise.all(
      history.map((x) => api("title", null, { id: x.id }).catch(() => null)),
    )
  ).filter(Boolean);
  if (gen !== generation) return;
  root.innerHTML = `${d.latest.length ? hero(d.latest[0]) : empty("داستان بعدی تو از اینجا شروع می‌شود", "فیلم‌ها و سریال‌ها پس از افزودن در پنل، اینجا نمایش داده می‌شوند.", '<a class="primary" href="#admin">مدیریت محتوا</a>')}<div class="genre-shortcuts">${[
    ["همه فیلم‌ها", "movies", "film"],
    ["سریال‌ها", "series", "series"],
    ["دوبله فارسی", "search?language=dubbed", "volume"],
    ["زیرنویس فارسی", "search?language=subtitled", "subtitle"],
    ["رایگان", "search?access=free", "play"],
  ]
    .map(([label, to, name]) => `<a href="#${to}">${icon(name)}${label}</a>`)
    .join(
      "",
    )}</div>${section("ادامه تماشا", resumed, "", "resume-shelf")}${section("تازه‌های فیلم کیس", d.latest, "#search")}${section("دوبله‌های تازه", d.dubbed, "#search?language=dubbed&sort=updated")}${section("فیلم‌ها", d.movies, "#movies")}${section("سریال‌ها", d.series, "#series")}${section("قسمت‌های تازه", d.episodes, "#search?kind=episode&sort=updated")}`;
  bindSave();
}
let facetCache;
async function facets() {
  return (facetCache ??= await api("facets"));
}
function selectField(name, label, values, current = "", allowAll = true) {
  return `<label class="filter-field"><span>${esc(label)}</span><select name="${name}" aria-label="${esc(label)}">${allowAll ? '<option value="">همه</option>' : ""}${values
    .map((v) => {
      const [value, text] = Array.isArray(v) ? v : [v, v];
      return `<option value="${esc(value)}" ${String(current) === String(value) ? "selected" : ""}>${esc(text)}</option>`;
    })
    .join("")}</select></label>`;
}
function pagination(d, path, params = {}) {
  return d.last_page > 1
    ? `<nav class="pagination" aria-label="صفحه‌بندی">${d.page > 1 ? `<a class="quiet" href="#${path}?${esc(new URLSearchParams({ ...params, page: d.page - 1 }).toString())}">قبلی</a>` : '<button class="quiet" disabled>قبلی</button>'}<span>صفحه ${fa(d.page)} از ${fa(d.last_page)}</span>${d.page < d.last_page ? `<a class="quiet" href="#${path}?${esc(new URLSearchParams({ ...params, page: d.page + 1 }).toString())}">بعدی</a>` : '<button class="quiet" disabled>بعدی</button>'}</nav>`
    : "";
}
async function catalog(view, gen) {
  const q = Object.fromEntries(routeInfo().query);
  const kind =
    view === "movies" ? "movie" : view === "series" ? "series" : q.kind || "";
  const [data, f] = await Promise.all([
    api("catalog", null, { ...q, kind }),
    facets(),
  ]);
  if (gen !== generation) return;
  const filterCount = ["genre", "country", "year", "language", "access"].filter(
    (k) => q[k],
  ).length;
  root.innerHTML = `<div class="page-intro"><div><div class="eyebrow">دنیای فیلم کیس</div><h1>${view === "movies" ? "فیلم‌ها" : view === "series" ? "سریال‌ها" : "جستجو و کشف"}</h1><p class="muted">فیلم بعدی‌ات را با سلیقه خودت پیدا کن.</p></div><span class="result-count">${fa(data.total)} عنوان</span></div><form id="browse-form" class="browse-form"><div class="search-box">${icon("search")}<input name="q" type="search" aria-label="جستجوی فیلم، سریال یا بازیگر" placeholder="نام فیلم، سریال، بازیگر یا IMDb…" value="${esc(q.q || "")}"><button type="submit" class="primary">جستجو</button></div><details class="filter-drawer" ${filterCount ? "open" : ""}><summary>${icon("filter")}فیلترها ${filterCount ? badge(fa(filterCount), "lime") : ""}</summary><div class="filter-grid">${
    view === "search"
      ? selectField(
          "kind",
          "نوع محتوا",
          [
            ["movie", "فیلم"],
            ["series", "سریال"],
            ["episode", "قسمت سریال"],
          ],
          kind,
        )
      : ""
  }${selectField("genre", "ژانر", f.genre, q.genre)}${selectField("country", "کشور", f.country, q.country)}${selectField("year", "سال", f.year, q.year)}${selectField(
    "language",
    "زبان نسخه",
    [
      ["dubbed", "دوبله فارسی"],
      ["subtitled", "زیرنویس فارسی"],
    ],
    q.language,
  )}${selectField(
    "access",
    "نوع دسترسی",
    [
      ["free", "رایگان"],
      ["paid", "خرید تک‌عنوان"],
    ],
    q.access,
  )}${selectField(
    "sort",
    "مرتب‌سازی",
    [
      ["latest", "تازه افزوده‌شده"],
      ["updated", "تازه به‌روز‌شده"],
      ["rating", "بالاترین امتیاز"],
      ["year", "جدیدترین سال"],
    ],
    q.sort || "latest",
  )}</div><div class="actions"><button type="submit" class="primary compact">اعمال فیلترها</button><a href="#${view}" class="quiet compact">پاک کردن فیلترها</a></div></details></form>${data.items.length ? `<div class="grid">${data.items.map((t) => card(t)).join("")}</div>` : empty("نتیجه‌ای پیدا نشد", "نام یا فیلترهای دیگری را امتحان کن.", '<a href="#' + view + '" class="quiet">پاک کردن فیلترها</a>')}${pagination(data, view, q)}`;
  document.querySelector("#browse-form").onsubmit = (e) => {
    e.preventDefault();
    navigate(view, Object.fromEntries(new FormData(e.target)));
  };
  if (view === "search")
    document.querySelector("input[name=q]")?.focus({ preventScroll: true });
}
function cast(t) {
  const names = String(t.omdb?.Actors || "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => x && x !== "N/A");
  if (!names.length) return "";
  return `<section class="panel"><div class="section-head"><h2>بازیگران</h2></div><div class="cast-rail">${names
    .map(
      (name) =>
        `<a class="cast-person" href="#search?q=${encodeURIComponent(name)}"><span class="avatar">${esc(
          name
            .split(/\s+/)
            .slice(0, 2)
            .map((x) => x[0])
            .join(""),
        )}</span><strong dir="auto">${esc(name)}</strong><small>بازیگر</small></a>`,
    )
    .join("")}</div></section>`;
}
function episodes(t) {
  const seasons = [...new Set(t.episodes.map((x) => String(x.season)))];
  return `<section class="panel episodes-panel" id="episodes"><div class="section-head"><div><div class="eyebrow">ادامه داستان</div><h2>فصل‌ها و قسمت‌ها</h2></div>${seasons.length ? `<label class="season-picker">فصل<select id="season-picker">${seasons.map((s) => `<option value="${esc(s)}">فصل ${fa(s)}</option>`).join("")}</select></label>` : ""}</div>${seasons.length ? `<div class="episode-list">${t.episodes.map((ep) => `<a class="episode" href="#title/${ep.id}" data-season="${ep.season}" ${String(ep.season) !== seasons[0] ? "hidden" : ""}><div class="episode-thumb">${safeUrl(ep.backdrop || ep.poster) ? `<img src="${url(ep.backdrop || ep.poster)}" alt="" loading="lazy">` : icon("series")}<span>${icon("play")}</span></div><div><span class="eyebrow">قسمت ${fa(ep.episode)}</span><h3>${esc(titleName(ep))}</h3><p>${esc(ep.plot_fa || ep.plot || "")}</p></div><span class="episode-runtime">${esc(ep.omdb?.Runtime || "")}${icon("play")}</span></a>`).join("")}</div>` : empty("هنوز قسمتی وارد نشده", "قسمت‌های این سریال پس از همگام‌سازی نمایش داده می‌شوند.")}</section>`;
}
function detailSections(t) {
  return `<div class="detail-grid"><div class="detail-main"><section class="panel synopsis"><div class="section-head"><h2>داستان ${t.kind === "series" ? "سریال" : "فیلم"}</h2></div><p>${esc(t.plot_fa || t.plot || "توضیحی ثبت نشده است.")}</p><div class="genre-tags">${String(
    t.genre || "",
  )
    .split(",")
    .filter(Boolean)
    .map(
      (g) =>
        `<a href="#search?genre=${encodeURIComponent(g.trim())}">${esc(g.trim())}</a>`,
    )
    .join(
      "",
    )}</div></section>${t.kind === "series" ? episodes(t) : mediaGroups(t)}${cast(t)}${Object.keys(t.omdb || {}).length ? `<section class="panel"><details class="full-details"><summary>اطلاعات کامل اثر ${icon("down")}</summary>${metadata(t.omdb)}</details></section>` : ""}</div><aside class="detail-aside"><div class="detail-poster">${poster(t)}</div><div class="aside-facts">${[
    ["کارگردان", t.omdb?.Director],
    ["نویسنده", t.omdb?.Writer],
    ["کشور", t.omdb?.Country],
    ["سال", t.year],
    ["مدت", t.omdb?.Runtime || t.runtime],
    ["رده سنی", t.rated],
  ]
    .filter(([, v]) => v && v !== "N/A")
    .map(
      ([k, v]) =>
        `<div><span>${k}</span><strong dir="auto">${esc(v)}</strong></div>`,
    )
    .join("")}</div></aside></div>`;
}
async function detail(id, gen) {
  const t = await api("title", null, { id });
  if (gen !== generation) return;
  if (t.id !== id) {
    location.hash = "title/" + t.id;
    return;
  }
  root.innerHTML = `<div class="breadcrumbs"><a href="#home">خانه</a>${icon("chevron")}<a href="#${t.kind === "series" ? "series" : "movies"}">${t.kind === "series" ? "سریال‌ها" : "فیلم‌ها"}</a>${t.parent ? `${icon("chevron")}<a href="#title/${t.parent.id}">${esc(titleName(t.parent))}</a>` : ""}</div>${hero(t, true)}${detailSections(t)}${section("پیشنهادهای بیشتر", t.similar || [], "#" + (t.kind === "series" ? "series" : "movies"))}`;
  bindSave();
  bindVersions(root, t);
  document
    .querySelector("#season-picker")
    ?.addEventListener("change", (e) =>
      root
        .querySelectorAll("[data-season]")
        .forEach((el) => (el.hidden = el.dataset.season !== e.target.value)),
    );
  root.querySelectorAll("[data-scroll]").forEach(
    (a) =>
      (a.onclick = (e) => {
        e.preventDefault();
        document.getElementById(a.dataset.scroll)?.scrollIntoView({
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
        });
      }),
  );
}
function bindVersions(scope, t) {
  const tabs = [...scope.querySelectorAll("[data-version]")];
  const activate = (b, focus = false) => {
    for (const tab of tabs) {
      const active = tab === b;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      scope.querySelector("#version-" + tab.dataset.version).hidden = !active;
    }
    if (focus) b.focus();
  };
  tabs.forEach((b, i) => {
    b.onclick = () => activate(b);
    b.onkeydown = (e) => {
      if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
        e.preventDefault();
        activate(
          tabs[
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? tabs.length - 1
                : (i + 1) % tabs.length
          ],
          true,
        );
      }
    };
  });
  if (!t.groups?.dubbed?.length && t.groups?.subtitled?.length && tabs[1])
    activate(tabs[1]);
  scope
    .querySelectorAll("[data-play]")
    .forEach(
      (b) => (b.onclick = () => play(b.dataset.play, t, b.dataset.media)),
    );
}
function play(src, t, media) {
  const video = document.querySelector("#player"),
    dialog = document.querySelector("#player-dialog");
  document.querySelector("#player-title").textContent = titleName(t);
  const key = `filmcase-position-${t.id}-${media}`;
  video.src = src;
  video.onloadedmetadata = () => {
    const pos = read(key, 0);
    if (pos > 0 && pos < video.duration - 10) video.currentTime = pos;
  };
  let last = 0;
  const save = () => {
    write(key, video.currentTime);
    const list = read("filmcase-history", []).filter((x) => x.id !== t.id);
    if (!video.ended)
      list.unshift({ id: t.id, media: Number(media), at: Date.now() });
    write("filmcase-history", list.slice(0, 30));
  };
  stopPlayer = () => {
    if (!video.ended && video.currentTime > 0) save();
  };
  video.ontimeupdate = () => {
    if (Date.now() - last > 5000) {
      save();
      last = Date.now();
    }
  };
  video.onpause = () => {
    if (video.currentTime > 0) save();
  };
  video.onended = () => {
    write(key, 0);
    write(
      "filmcase-history",
      read("filmcase-history", []).filter((x) => x.id !== t.id),
    );
  };
  video.onerror = () =>
    toast(
      "این فایل در مرورگر پخش نشد؛ لینک دانلود را در پخش‌کننده دستگاه باز کن.",
      true,
    );
  dialog.showModal();
  video.play().catch(() => {});
}
document.querySelector("#close-player").onclick = () =>
  document.querySelector("#player-dialog").close();
document.querySelector("#player-dialog").addEventListener("close", () => {
  const v = document.querySelector("#player");
  stopPlayer?.();
  stopPlayer = null;
  v.ontimeupdate =
    v.onpause =
    v.onended =
    v.onerror =
    v.onloadedmetadata =
      null;
  v.pause();
  v.removeAttribute("src");
  v.load();
});
document.querySelector("#close-preview").onclick = () =>
  document.querySelector("#preview-dialog").close();
async function savedView(gen) {
  const ids = read("filmcase-saved", [])
    .filter(Number.isInteger)
    .slice(-100)
    .reverse();
  const records = (
    await Promise.all(
      ids.map((id) => api("title", null, { id }).catch(() => null)),
    )
  ).filter(Boolean);
  if (gen !== generation) return;
  root.innerHTML = `<div class="page-intro"><div><div class="eyebrow">برای وقت مناسب</div><h1>نشان‌شده‌های من</h1><p class="muted">انتخاب‌هایت در همین دستگاه ذخیره می‌شوند.</p></div><span class="result-count">${fa(records.length)} عنوان</span></div>${records.length ? `<div class="grid">${records.map((t) => card(t)).join("")}</div>` : empty("داستانی برای بعد نگه دار", "از صفحه هر فیلم یا سریال، دکمه نشان کردن را بزن.", '<a class="primary" href="#home">کشف فیلم‌ها</a>')}`;
}
function adminShell(path) {
  document.body.classList.add("is-admin");
  applyTheme(true);
  const item = (to, name, label) =>
    `<a href="#${to}" class="${path === to || (to === "add" && path.startsWith("add/")) ? "active" : ""}">${icon(name)}<span>${label}</span></a>`;
  document.querySelector("#admin-chrome").innerHTML =
    `<aside class="admin-sidebar" id="admin-sidebar" aria-label="منوی مدیریت"><a class="brand" href="#admin"><span class="brand-icon">F<span>c</span></span><strong>فیلم کیس<small>CONTENT STUDIO</small></strong></a><div class="sidebar-caption">فضای مدیریت</div><nav>${item("admin", "dashboard", "نمای کلی")}${item("admin/content", "film", "فیلم‌ها و سریال‌ها")}${item("add", "plus", "افزودن با IMDb")}${item("admin/import", "cloud", "همگام‌سازی Upera")}${item("admin/logs", "clock", "گزارش‌ها")}${item("admin/health", "shield", "سلامت هاست")}${item("admin/settings", "settings", "تنظیمات سرویس‌ها")}</nav><div class="sidebar-bottom"><a class="quiet" href="#home">${icon("eye")}نمایش وب‌سایت</a><button id="logout" class="sidebar-logout">${icon("logout")}خروج از حساب</button><small>طراحی و توسعه</small><strong dir="ltr">Sahand Rezvan</strong></div></aside><button id="sidebar-backdrop" class="sidebar-backdrop" aria-label="بستن منو" hidden></button><header class="admin-topbar"><div><button class="icon-button admin-menu" id="admin-menu" aria-controls="admin-sidebar" aria-expanded="false" aria-label="باز کردن منو">${icon("menu")}</button><span class="studio-title">فیلم کیس <span>/</span> مدیریت محتوا</span></div><div class="header-tools"><button class="icon-button" data-theme aria-label="تغییر تم">${icon("sun")}</button><span class="admin-avatar">SR</span></div></header>`;
  const menu = document.querySelector("#admin-menu"),
    side = document.querySelector("#admin-sidebar"),
    back = document.querySelector("#sidebar-backdrop");
  const close = () => {
    side.classList.remove("open");
    back.hidden = true;
    menu.setAttribute("aria-expanded", "false");
  };
  menu.onclick = () => {
    const opened = side.classList.toggle("open");
    back.hidden = !opened;
    menu.setAttribute("aria-expanded", String(opened));
  };
  back.onclick = close;
  side.querySelectorAll("a").forEach((a) => a.addEventListener("click", close));
  document.querySelector("[data-theme]").onclick = toggleTheme;
  document.querySelector("#logout").onclick = async () => {
    try {
      await api("logout", {});
      session = await api("session");
      render();
    } catch (e) {
      toast(e.message, true);
    }
  };
}
function pageHeading(title, subtitle = "", action = "") {
  return `<div class="page-intro"><div><div class="eyebrow">FILMCASE STUDIO</div><h1>${esc(title)}</h1>${subtitle ? `<p class="muted">${esc(subtitle)}</p>` : ""}</div>${action}</div>`;
}
async function login(gen) {
  root.innerHTML = `<section class="login-layout"><div class="login-story"><span class="eyebrow">FILMCASE STUDIO</span><h1>داستان‌ها از اینجا<br>شروع می‌شوند.</h1><p>فیلم‌ها، سریال‌ها و نسخه‌ها را در یک فضای منظم مدیریت کن.</p><span class="credit" dir="ltr">Sahand Rezvan</span></div><div class="panel login"><span class="login-mark">${icon("shield")}</span><h2>ورود به مدیریت</h2><p class="muted">به فضای مدیریت فیلم کیس خوش آمدی.</p><form id="login" class="stack"><label>ایمیل مدیر<input name="email" type="email" autocomplete="username" required dir="ltr" placeholder="you@example.com"></label><label>رمز عبور<input name="password" type="password" autocomplete="current-password" required></label><button type="submit" class="primary">ورود به پنل</button><p id="login-error" class="error" role="alert" hidden></p></form><a href="#home" class="text-link">بازگشت به وب‌سایت</a></div></section>`;
  document.querySelector("#login").onsubmit = async (e) => {
    e.preventDefault();
    const b = e.target.querySelector("button");
    b.disabled = true;
    try {
      session = {
        ...session,
        ...(await api("login", Object.fromEntries(new FormData(e.target)))),
      };
      if (gen === generation) render();
    } catch (error) {
      const el = document.querySelector("#login-error");
      if (el) {
        el.textContent = error.message;
        el.hidden = false;
      }
      b.disabled = false;
    }
  };
}
async function formSubmit(form, route, convert, after) {
  form.onsubmit = async (e) => {
    e.preventDefault();
    const b = form.querySelector("button[type=submit]");
    b.disabled = true;
    try {
      const fd = new FormData(form),
        result = await api(
          route,
          convert ? convert(fd) : Object.fromEntries(fd),
        );
      facetCache = null;
      toast("تغییرات ذخیره شد.");
      if (after) await after(result);
      else await render();
    } catch (error) {
      toast(error.message, true);
      if (b.isConnected) b.disabled = false;
    }
  };
}
function logList(runs) {
  return runs.length
    ? `<div class="activity-list">${runs.map((r) => `<details class="activity-item"><summary><span class="activity-symbol ${r.status === "error" ? "danger" : r.status === "success" ? "success" : ""}">${icon(r.status === "error" ? "alert" : r.status === "success" ? "check" : "refresh")}</span><span><strong>${esc(r.operation)}</strong><small>${esc(new Date(r.started_at).toLocaleString("fa-IR"))}</small></span>${badge(r.status === "error" ? "ناموفق" : r.status === "success" ? "انجام شده" : "در حال اجرا", r.status === "error" ? "danger" : r.status === "success" ? "success" : "neutral")}${icon("down")}</summary><pre class="raw">${esc(prettyMessage(r.message))}</pre></details>`).join("")}</div>`
    : empty(
        "گزارشی ثبت نشده",
        "نتیجه دریافت اطلاعات و لینک‌ها اینجا ثبت می‌شود.",
      );
}
function prettyMessage(value) {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}
async function dashboard(gen) {
  const [s, recent] = await Promise.all([
    api("admin/status"),
    api("admin/catalog", null, { limit: 5 }),
  ]);
  if (gen !== generation) return;
  root.innerHTML =
    pageHeading(
      "نمای کلی",
      "همه چیز برای مدیریت داستان‌های فیلم کیس.",
      '<a href="#add" class="primary">' + icon("plus") + "افزودن با IMDb</a>",
    ) +
    `<div class="metric-grid">${[
      ["published", "منتشرشده", "eye", "success"],
      ["draft", "پیش‌نویس", "edit", "neutral"],
      ["incomplete", "لینک ناقص", "link", "warning"],
      ["errors", "خطای همگام‌سازی", "alert", "danger"],
    ]
      .map(
        ([key, label, name, tone]) =>
          `<a class="metric-card" href="#${key === "errors" ? "admin/logs?status=error" : "admin/content?status=" + key}"><span class="metric-icon tone-${tone}">${icon(name)}</span><span>${label}</span><strong>${fa(s.metrics[key])}</strong><small>${key === "errors" ? "مشاهده گزارش خطاها" : "مشاهده عنوان‌ها"}</small></a>`,
      )
      .join(
        "",
      )}</div><div class="dashboard-grid"><section class="panel"><div class="section-head"><h2>آخرین عنوان‌ها</h2><a class="text-link" href="#admin/content">همه محتوا</a></div>${recent.items.length ? `<div class="recent-list">${recent.items.map((t) => `<a class="recent-item" href="#edit/${t.id}"><div class="mini-poster">${poster(t)}</div><div><strong>${esc(titleName(t))}</strong><small>${esc(t.title)} · ${esc(t.year)}</small></div>${badge(t.published ? "منتشرشده" : "پیش‌نویس", t.published ? "success" : "neutral")}</a>`).join("")}</div>` : empty("اولین عنوان را اضافه کن", "فقط شناسه IMDb فیلم یا سریال را وارد کن.", '<a class="primary compact" href="#add">افزودن عنوان</a>')}</section><section class="panel"><div class="section-head"><h2>وضعیت اتصال سرویس‌ها</h2>${icon("settings")}</div><div class="service-list">${[
      ["omdb", "OMDb", "اطلاعات کامل فیلم و سریال"],
      ["upera_ref", "Upera", "لینک‌های پخش و دانلود"],
      ["upera_token", "توکن Upera", "دسترسی اختصاصی قرارداد"],
    ]
      .map(
        ([key, label, description]) =>
          `<div class="service-row"><span class="service-logo">${key === "omdb" ? "O" : "U"}</span><div><strong>${label}</strong><small>${description}</small></div>${badge(s.configured[key] ? "تنظیم شده" : "تنظیم نشده", s.configured[key] ? "success" : "warning")}</div>`,
      )
      .join(
        "",
      )}</div><a class="quiet" href="#admin/settings">تنظیم اتصال‌ها</a><div class="notice">${icon("layers")}<span>${fa(s.titles)} عنوان و قسمت · ${fa(s.media)} نسخه پخش، دانلود یا خرید</span></div></section><section class="panel wide"><div class="section-head"><h2>فعالیت‌های اخیر</h2><a class="text-link" href="#admin/logs">همه گزارش‌ها</a></div>${logList(s.runs.slice(0, 5))}</section></div>`;
}
async function contentDesk(gen) {
  const q = Object.fromEntries(routeInfo().query);
  const c = await api("admin/catalog", null, q);
  if (gen !== generation) return;
  root.innerHTML =
    pageHeading(
      "فیلم‌ها و سریال‌ها",
      "نمایش، ویرایش و انتشار محتوا از یک فهرست.",
      '<a class="primary" href="#add">' + icon("plus") + "افزودن عنوان</a>",
    ) +
    `<section class="panel content-panel"><form id="content-filters" class="content-filters"><div class="search-box">${icon("search")}<input name="q" type="search" aria-label="جستجو در محتوا" placeholder="عنوان یا IMDb…" value="${esc(q.q || "")}"></div>${selectField(
      "kind",
      "نوع",
      [
        ["movie", "فیلم"],
        ["series", "سریال"],
        ["episode", "قسمت"],
      ],
      q.kind,
    )}${selectField(
      "status",
      "وضعیت",
      [
        ["published", "منتشرشده"],
        ["draft", "پیش‌نویس"],
        ["incomplete", "لینک ناقص"],
      ],
      q.status,
    )}<button type="submit" class="quiet">اعمال</button><a class="text-link" href="#admin/content">پاک کردن</a></form><div class="desk-toolbar"><span>${fa(c.total)} عنوان</span><div class="view-switch" aria-label="نوع نمایش"><button class="icon-button" data-view="table" aria-label="نمایش جدولی" aria-pressed="true">${icon("table")}</button><button class="icon-button" data-view="grid" aria-label="نمایش کارت‌ها" aria-pressed="false">${icon("grid")}</button></div></div><div class="bulk-toolbar" id="bulk-toolbar" hidden><strong id="bulk-count"></strong><button class="primary compact" data-bulk="publish">انتشار انتخاب‌شده‌ها</button><button class="quiet compact" data-bulk="hide">تبدیل به پیش‌نویس</button><button class="text-button" id="clear-selection">لغو انتخاب</button></div>${c.items.length ? `<div class="table-wrap" id="content-table"><table class="content-table"><thead><tr><th><input type="checkbox" id="select-all" aria-label="انتخاب همه عنوان‌های این صفحه"></th><th>عنوان</th><th>نوع</th><th>وضعیت</th><th>نسخه‌ها</th><th>آخرین تغییر</th><th>مدیریت</th></tr></thead><tbody>${c.items.map((t) => `<tr><td><input type="checkbox" data-select="${t.id}" aria-label="انتخاب ${esc(titleName(t))}"></td><td><a href="#edit/${t.id}" class="table-title"><div class="mini-poster">${poster(t)}</div><span><strong>${esc(titleName(t))}</strong><small dir="auto">${esc(t.imdb_id || t.title)}</small></span></a></td><td>${t.kind === "series" ? "سریال" : t.kind === "episode" ? "قسمت" : "فیلم"}</td><td>${badge(t.published ? "منتشرشده" : "پیش‌نویس", t.published ? "success" : "neutral")}</td><td>${t.availability?.versions ? `<div class="availability-icons">${t.availability.dubbed ? `<span title="دوبله فارسی">${icon("volume")}</span>` : ""}${t.availability.subtitled ? `<span title="زیرنویس فارسی">${icon("subtitle")}</span>` : ""}${badge(fa(t.availability.versions))}</div>` : badge("لینک ناقص", "warning")}</td><td class="date-cell">${esc(new Date(t.updated_at).toLocaleDateString("fa-IR"))}</td><td><a class="icon-button" href="#edit/${t.id}" aria-label="ویرایش ${esc(titleName(t))}">${icon("edit")}</a><button class="icon-button" data-preview="${t.id}" aria-label="پیش‌نمایش ${esc(titleName(t))}">${icon("eye")}</button></td></tr>`).join("")}</tbody></table></div><div class="admin-card-grid" id="content-grid" hidden>${c.items.map((t) => `<a href="#edit/${t.id}" class="admin-media-card"><div class="poster">${poster(t)}</div><strong>${esc(titleName(t))}</strong>${badge(t.published ? "منتشرشده" : "پیش‌نویس", t.published ? "success" : "neutral")}</a>`).join("")}</div>` : empty("عنوانی با این شرایط نیست", "فیلترها را تغییر بده یا یک عنوان جدید اضافه کن.", '<a class="primary compact" href="#add">افزودن عنوان</a>')}${pagination(c, "admin/content", q)}</section>`;
  document.querySelector("#content-filters").onsubmit = (e) => {
    e.preventDefault();
    navigate("admin/content", Object.fromEntries(new FormData(e.target)));
  };
  selected.clear();
  const syncSelection = () => {
    const boxes = [...root.querySelectorAll("[data-select]")];
    const all = document.querySelector("#select-all");
    if (all) {
      all.checked = boxes.length > 0 && selected.size === boxes.length;
      all.indeterminate = selected.size > 0 && selected.size < boxes.length;
    }
    document.querySelector("#bulk-toolbar").hidden = !selected.size;
    document.querySelector("#bulk-count").textContent =
      fa(selected.size) + " عنوان انتخاب شده";
  };
  root.querySelectorAll("[data-select]").forEach(
    (b) =>
      (b.onchange = () => {
        b.checked
          ? selected.add(Number(b.dataset.select))
          : selected.delete(Number(b.dataset.select));
        syncSelection();
      }),
  );
  document.querySelector("#select-all")?.addEventListener("change", (e) => {
    root.querySelectorAll("[data-select]").forEach((b) => {
      b.checked = e.target.checked;
      e.target.checked
        ? selected.add(Number(b.dataset.select))
        : selected.delete(Number(b.dataset.select));
    });
    syncSelection();
  });
  document.querySelector("#clear-selection").onclick = () => {
    selected.clear();
    root.querySelectorAll("[data-select]").forEach((b) => (b.checked = false));
    syncSelection();
  };
  root.querySelectorAll("[data-bulk]").forEach(
    (b) =>
      (b.onclick = async () => {
        b.disabled = true;
        try {
          await api("admin/bulk-publish", {
            ids: [...selected],
            published: b.dataset.bulk === "publish",
          });
          toast("وضعیت " + fa(selected.size) + " عنوان ذخیره شد.");
          render();
        } catch (e) {
          toast(e.message, true);
          b.disabled = false;
        }
      }),
  );
  root.querySelectorAll("[data-view]").forEach(
    (b) =>
      (b.onclick = () => {
        const grid = b.dataset.view === "grid";
        document.querySelector("#content-grid").hidden = !grid;
        document.querySelector("#content-table").hidden = grid;
        root
          .querySelectorAll("[data-view]")
          .forEach((el) => el.setAttribute("aria-pressed", String(el === b)));
      }),
  );
  bindPreviewButtons();
}
function bindPreviewButtons() {
  root.querySelectorAll("[data-preview]").forEach(
    (b) =>
      (b.onclick = async () => {
        b.disabled = true;
        try {
          const t = await api("admin/preview", null, { id: b.dataset.preview });
          const area = document.querySelector("#preview-content");
          area.innerHTML =
            hero(t, true) +
            `<div class="preview-readonly">${detailSections(t)}</div>`;
          area.querySelectorAll("[data-scroll]").forEach(
            (a) =>
              (a.onclick = (e) => {
                e.preventDefault();
                area.querySelector("#" + a.dataset.scroll)?.scrollIntoView();
              }),
          );
          area.querySelectorAll("[data-save]").forEach((b) => b.remove());
          bindVersions(area, t);
          area
            .querySelector("#season-picker")
            ?.addEventListener("change", (e) =>
              area
                .querySelectorAll("[data-season]")
                .forEach(
                  (el) => (el.hidden = el.dataset.season !== e.target.value),
                ),
            );
          document.querySelector("#preview-dialog").showModal();
        } catch (e) {
          toast(e.message, true);
        } finally {
          b.disabled = false;
        }
      }),
  );
}
async function settings(gen) {
  const s = await api("admin/status");
  if (gen !== generation) return;
  root.innerHTML =
    pageHeading(
      "تنظیمات سرویس‌ها",
      "اتصال‌ها و دسترسی‌های واردسازی را از اینجا مدیریت کن.",
    ) +
    `<div class="settings-grid"><section class="panel"><div class="section-head"><h2>کلیدها و شناسه همکاری</h2>${icon("shield")}</div><p class="muted">مقادیر ذخیره‌شده نمایش داده نمی‌شوند. کادر خالی، مقدار قبلی را حفظ می‌کند.</p><form id="settings" class="stack"><label>کلید OMDb ${badge(s.configured.omdb ? "تنظیم شده" : "نیاز به تنظیم", s.configured.omdb ? "success" : "warning")}<input name="omdb_key" type="password" autocomplete="new-password" dir="ltr" placeholder="OMDb API key"></label><label>شناسه همکاری Upera ${badge(s.configured.upera_ref ? "تنظیم شده" : "نیاز به تنظیم", s.configured.upera_ref ? "success" : "warning")}<input name="upera_ref" dir="ltr" inputmode="numeric" pattern="[0-9]+" placeholder="ref"></label><label>توکن اختصاصی Upera ${badge(s.configured.upera_token ? "تنظیم شده" : "اختیاری طبق قرارداد")}<input name="upera_token" type="password" autocomplete="new-password" dir="ltr"></label><label>شناسه صاحبان محتوای مسدود<input name="blocked_owners" value="${esc(s.blocked_owners.join(","))}" dir="ltr" placeholder="123,456"><small>شناسه‌ها را با کاما جدا کنید.</small></label><button type="submit" class="primary">ذخیره تنظیمات</button></form></section><aside><section class="panel"><span class="panel-symbol">${icon("cloud")}</span><h2>اطلاعات از کجا می‌آید؟</h2><p>OMDb اطلاعات کامل اثر را فراهم می‌کند. نام و توضیحات فارسی، تصاویر و لینک‌های موجود از Upera دریافت می‌شوند.</p><p class="muted">در صورت نبود کلید یا تغییر پاسخ سرویس، خطا در همان مرحله نمایش داده می‌شود.</p><a href="#add" class="quiet">افزودن با IMDb</a></section><section class="panel"><h2>اعتبار سازنده</h2><strong dir="ltr">Sahand Rezvan</strong><p class="muted">Filmcase Web & Content Studio</p></section></aside></div>`;
  formSubmit(document.querySelector("#settings"), "admin/settings", (fd) => ({
    ...Object.fromEntries(fd),
    blocked_owners: fd
      .get("blocked_owners")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  }));
}
async function syncPage(gen) {
  root.innerHTML =
    pageHeading(
      "همگام‌سازی Upera",
      "دریافت فهرست محتوا یا به‌روزرسانی عنوان‌های موجود.",
    ) +
    `<div class="settings-grid"><section class="panel"><span class="panel-symbol">${icon("cloud")}</span><h2>دریافت فهرست محتوا</h2><p class="muted">هر بار یک صفحه دریافت می‌شود. برای دریافت یک عنوان مشخص، از افزودن با IMDb استفاده کن.</p><form id="import" class="stack">${selectField(
      "kind",
      "نوع محتوا",
      [
        ["movie", "فیلم"],
        ["series", "سریال"],
      ],
      "movie",
      false,
    )}${selectField(
      "traffic",
      "نوع دسترسی",
      [
        ["1", "رایگان ترافیکی"],
        ["0", "تک‌فروشی"],
      ],
      "1",
      false,
    )}<label>شماره صفحه<input type="number" name="page" value="1" min="1" required></label><button class="primary" type="submit">دریافت یک صفحه</button><p class="form-result" id="page-result" role="status"></p></form></section><section class="panel"><span class="panel-symbol">${icon("refresh")}</span><h2>دریافت تغییرات اخیر</h2><p class="muted">عنوان‌ها و قسمت‌های تازه یا به‌روزشده را از Upera دریافت کن.</p><form id="changes" class="stack">${selectField(
      "traffic",
      "نوع دسترسی",
      [
        ["1", "رایگان ترافیکی"],
        ["0", "تک‌فروشی"],
      ],
      "1",
      false,
    )}<label>بازه زمانی، ساعت<input type="number" name="hours" min="1" max="168" value="24" required></label><button class="primary" type="submit">همگام‌سازی تغییرات</button><p class="form-result" id="changes-result" role="status"></p></form><a href="#admin/logs" class="text-link">مشاهده گزارش عملیات</a></section></div>`;
  formSubmit(
    document.querySelector("#import"),
    "admin/import-page",
    (fd) => ({
      kind: fd.get("kind") || "movie",
      page: Number(fd.get("page")),
      traffic: Number(fd.get("traffic")),
    }),
    (r) => {
      const el = document.querySelector("#page-result");
      if (el)
        el.textContent = `${fa(r.imported)} عنوان دریافت شد. صفحه ${fa(r.page)} از ${fa(r.last_page)}.${r.errors.length ? " " + fa(r.errors.length) + " مورد نیازمند بررسی در گزارش‌ها است." : ""}`;
      document.querySelector("#import button").disabled = false;
    },
  );
  formSubmit(
    document.querySelector("#changes"),
    "admin/changes",
    (fd) => ({
      traffic: Number(fd.get("traffic")),
      hours: Number(fd.get("hours")),
    }),
    (r) => {
      const el = document.querySelector("#changes-result");
      if (el) el.textContent = fa(r.updated) + " عنوان/قسمت به‌روز شد.";
      document.querySelector("#changes button").disabled = false;
    },
  );
}
async function logsPage(gen) {
  const query = Object.fromEntries(routeInfo().query);
  const data = await api("admin/logs", null, query);
  if (gen !== generation) return;
  const filter = query.status || "";
  root.innerHTML =
    pageHeading(
      "گزارش همگام‌سازی",
      "نتیجه دریافت داده‌ها و لینک‌ها؛ هر گزارش را برای دیدن جزئیات باز کن.",
    ) +
    `<div class="tabs log-tabs"><a href="#admin/logs" class="${!filter ? "active" : ""}">همه</a><a href="#admin/logs?status=success" class="${filter === "success" ? "active" : ""}">موفق</a><a href="#admin/logs?status=error" class="${filter === "error" ? "active" : ""}">ناموفق</a><a href="#admin/logs?status=running" class="${filter === "running" ? "active" : ""}">در حال اجرا</a></div><section class="panel">${logList(data.items)}${pagination(data, "admin/logs", query)}</section>`;
}
async function healthPage(gen) {
  const report=await api('admin/health');if(gen!==generation)return;
  root.innerHTML=pageHeading('سلامت هاست','وضعیت محیط نصب و اتصال‌های فیلم کیس.')+`<div class="settings-grid"><section class="panel"><div class="section-head"><h2>آمادگی محیط</h2>${badge(report.ok?'آماده':'نیازمند بررسی',report.ok?'success':'warning')}</div><div class="health-checks">${report.checks.map(c=>`<div class="health-row"><span class="health-state ${c.ok?'success':'warning'}">${icon(c.ok?'check':'alert')}</span><div><strong>${esc(c.label)}</strong>${c.help?`<small>${esc(c.help)}</small>`:''}</div>${badge(c.ok?'برقرار':'بررسی شود',c.ok?'success':'warning')}</div>`).join('')}</div><p class="help">آخرین بررسی: ${esc(new Date(report.checked_at).toLocaleString('fa-IR'))}</p><button id="recheck-health" class="quiet">${icon('refresh')}بررسی دوباره</button></section><section class="panel"><h2>اتصال سرویس‌های محتوا</h2>${report.services.map(s=>`<div class="service-row"><strong>${esc(s.label)}</strong>${badge(s.configured?'تنظیم شده':'نیاز به تنظیم',s.configured?'success':'warning')}</div>`).join('')}<p class="help">وضعیت تنظیم‌شده یعنی مقدار اتصال ذخیره شده است. صحت دریافت داده در فرم افزودن با IMDb بررسی می‌شود.</p><a href="#admin/settings" class="primary">تنظیم سرویس‌ها</a></section></div>`;
  document.querySelector('#recheck-health').onclick=render;
}
function editorPreview(t) {
  return `<div class="live-preview-card"><div class="poster">${poster(t, true)}</div><div><span class="eyebrow">پیش‌نمایش کارت فیلم</span><h3>${esc(titleName(t))}</h3><p dir="auto">${esc(t.title)}</p><div class="meta"><span>${esc(t.year)}</span>${t.rating ? `<span>${icon("star")}${esc(t.rating)}</span>` : ""}</div></div></div><div class="live-page-preview">${safeUrl(t.backdrop) ? `<img src="${url(t.backdrop)}" alt="">` : ""}<div><span>پیش‌نمایش صفحه</span><h3>${esc(titleName(t))}</h3><p>${esc(t.plot_fa || t.plot || "")}</p></div></div>`;
}
function qualityMatrix(t) {
  const qualities = ["480", "720", "1080", "HQ_1080", "BLURAY"];
  return `<div class="media-matrix">${[
    ["dubbed", "دوبله فارسی", "volume"],
    ["subtitled", "زیرنویس فارسی", "subtitle"],
  ]
    .map(
      ([key, label, name]) =>
        `<section class="language-panel"><h3>${icon(name)}${label} ${badge(fa(t.groups[key].length))}</h3><div class="table-wrap"><table class="quality-table"><thead><tr><th>کیفیت</th><th>حجم / وضعیت</th><th>عملیات</th></tr></thead><tbody>${qualities
          .map((q) => {
            const versions = t.groups[key].filter((m) => m.quality === q);
            return versions.length
              ? versions
                  .map(
                    (m) =>
                      `<tr><td><b dir="ltr">${esc(q)}</b></td><td>${esc(m.size_label || "حجم اعلام نشده")}<small>${m.access_mode === "paid" ? "لینک خرید" : m.stream_url && m.download_url ? "پخش و دانلود" : m.stream_url ? "فقط پخش" : "فقط دانلود"}</small></td><td><div class="actions">${m.access_mode === "paid" ? badge("خریدی", "warning") : badge("رایگان", "success")}<button type="button" class="icon-button danger-button" data-delete="${m.id}" aria-label="حذف نسخه ${esc(q)} ${label}">${icon("trash")}</button></div></td></tr>`,
                  )
                  .join("")
              : `<tr class="missing-quality"><td dir="ltr">${q}</td><td>موجود نیست</td><td><button class="icon-button" data-add-quality="${key}:${q}" aria-label="افزودن ${label} ${q}">${icon("plus")}</button></td></tr>`;
          })
          .join("")}</tbody></table></div></section>`,
    )
    .join("")}</div>`;
}
async function edit(id, gen) {
  const t = await api("admin/title", null, { id });
  if (gen !== generation) return;
  if (t.id !== id) {
    location.hash = "edit/" + t.id;
    return;
  }
  root.innerHTML =
    `<div class="breadcrumbs"><a href="#admin/content">محتوا</a>${icon("chevron")}<span>ویرایش عنوان</span></div>` +
    pageHeading(
      titleName(t),
      `${t.imdb_id || "IMDb ثبت نشده"} · ${t.kind === "series" ? "سریال" : t.kind === "episode" ? "قسمت سریال" : "فیلم"}`,
      `<div class="actions"><button class="quiet" data-preview="${id}">${icon("eye")}پیش‌نمایش کامل</button><button class="primary" id="publish">${icon(t.published ? "edit" : "check")}${t.published ? "تبدیل به پیش‌نویس" : "انتشار در وب"}</button></div>`,
    ) +
    `<div class="edit-status">${badge(t.published ? "منتشرشده" : "پیش‌نویس", t.published ? "success" : "neutral")}<span id="save-state" role="status">همه تغییرات ذخیره شده‌اند.</span><button class="quiet compact mobile-live-preview" id="live-preview-mobile" type="button">پیش‌نمایش تغییرات</button>${t.published ? `<a class="text-link" href="#title/${id}">دیدن در وب‌سایت</a>` : ""}</div><div class="tabs editor-tabs" role="tablist" aria-label="بخش‌های ویرایش">${[
      ["information", "اطلاعات اثر", "film"],
      ["links", "کیفیت‌ها و لینک‌ها", "link"],
      ["sources", "منابع و همگام‌سازی", "refresh"],
    ]
      .map(
        ([key, label, name], i) =>
          `<button type="button" data-edit-tab="${key}" id="edit-tab-${key}" role="tab" aria-controls="edit-pane-${key}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${icon(name)}${label}</button>`,
      )
      .join(
        "",
      )}</div><section data-edit-pane="information" id="edit-pane-information" role="tabpanel" aria-labelledby="edit-tab-information"><div class="editor-layout"><section class="panel"><div class="section-head"><h2>اطلاعات نمایش در وب</h2>${icon("edit")}</div><form id="title-fields" class="form-grid">${[
      ["title_fa", "عنوان فارسی"],
      ["title", "عنوان اصلی"],
      ["year", "سال تولید"],
      ["genre", "ژانر"],
      ["runtime", "مدت"],
      ["rated", "رده سنی"],
      ["poster", "نشانی پوستر"],
      ["backdrop", "نشانی پس‌زمینه"],
    ]
      .map(
        ([key, label]) =>
          `<label>${label}<input name="${key}" value="${esc(t[key])}" ${["poster", "backdrop"].includes(key) ? 'type="url" dir="ltr"' : ""} ${key === "title" ? "required" : ""}></label>`,
      )
      .join(
        "",
      )}<label class="wide">خلاصه فارسی<textarea name="plot_fa" dir="rtl">${esc(t.plot_fa)}</textarea></label><label class="wide">خلاصه اصلی<textarea name="plot">${esc(t.plot)}</textarea></label><div class="sticky-save wide"><span>اصلاحات شما در دریافت خودکار بعدی حفظ می‌شوند.</span><button type="submit" class="primary">${icon("check")}ذخیره تغییرات</button></div></form></section><aside class="preview-aside"><div class="panel live-preview"><div class="section-head"><h2>پیش‌نمایش زنده</h2>${badge("بدون انتشار")}</div><div id="live-preview">${editorPreview(t)}</div><p class="help">تغییرات فرم، پیش از ذخیره اینجا دیده می‌شوند.</p><button class="quiet mobile-preview-button" data-preview="${id}">پیش‌نمایش ذخیره‌شده</button></div></aside></div><section class="panel"><details class="full-details"><summary>تمام اطلاعات دریافت‌شده از OMDb ${icon("down")}</summary>${Object.keys(t.omdb).length ? metadata(t.omdb) : '<p class="muted">اطلاعات OMDb هنوز دریافت نشده است.</p>'}</details></section></section><section data-edit-pane="links" id="edit-pane-links" role="tabpanel" aria-labelledby="edit-tab-links" hidden><section class="panel"><div class="section-head"><div><h2>کیفیت‌ها و نسخه‌ها</h2><p class="muted">هر زبان و کیفیت، لینک و وضعیت مستقل دارد.</p></div></div>${qualityMatrix(t)}</section><section class="panel" id="media-form-panel"><h2>افزودن نسخه</h2><form id="media" class="form-grid"><label class="wide">کد نسخه یا لینک حاوی کد<input name="code" required dir="ltr" placeholder="3086132-11-HQ_1080"><small id="media-destination">با واردکردن کد، بخش دوبله یا زیرنویس تشخیص داده می‌شود.</small></label><label>منبع<select name="source_id"><option value="manual">ثبت توسط مدیر</option>${t.sources.map((s) => `<option value="${esc(s.provider_id)}">${esc(s.provider_id)}</option>`).join("")}</select></label><label>نوع دسترسی<select name="access_mode"><option value="free">رایگان</option><option value="paid">خرید تک‌عنوان با لینک</option></select></label><label data-media-free>لینک پخش<input name="stream_url" type="url" dir="ltr" placeholder="https://…"></label><label data-media-free>لینک دانلود<input name="download_url" type="url" dir="ltr" placeholder="https://…"></label><label data-media-paid hidden>لینک خرید<input name="purchase_url" type="url" dir="ltr" placeholder="https://…"></label><label>حجم فایل<input name="size_label" dir="ltr" placeholder="1.2 GB"></label><div class="wide"><button type="submit" class="primary">${icon("plus")}ثبت نسخه</button></div></form></section></section><section data-edit-pane="sources" id="edit-pane-sources" role="tabpanel" aria-labelledby="edit-tab-sources" hidden><div class="settings-grid"><section class="panel"><h2>اطلاعات خودکار</h2>${t.imdb_id ? `<a class="primary" href="#add/${esc(t.imdb_id)}">${icon("refresh")}دریافت مجدد اطلاعات و لینک‌ها</a>` : ""}<form id="imdb" class="stack"><label>شناسه IMDb<input name="imdb_id" value="${esc(t.imdb_id)}" pattern="tt[0-9]{7,10}" required dir="ltr"></label><button class="quiet" type="submit">ثبت شناسه</button></form><button class="quiet" id="enrich">تکمیل همه فیلدها از OMDb</button></section><section class="panel"><h2>منابع Upera</h2>${t.sources.length ? t.sources.map((s) => `<div class="source-item"><div class="source-heading">${badge(Number(s.traffic) === 1 ? "رایگان ترافیکی" : "تک‌فروشی", Number(s.traffic) === 1 ? "success" : "warning")}<small>صاحب محتوا: ${esc(s.owner || "ثبت نشده")}</small></div><code>${esc(s.provider_id)}</code><div class="actions">${t.kind !== "episode" ? `<button class="quiet compact" data-detail="${esc(s.provider_id)}">دریافت جزئیات ${t.kind === "series" ? "و قسمت‌ها" : ""}</button>` : ""}${t.kind !== "series" && Number(s.traffic) === 1 ? `<button class="quiet compact" data-links="${esc(s.provider_id)}">دریافت لینک‌ها</button>` : ""}</div></div>`).join("") : '<p class="muted">هنوز منبع Upera متصل نشده است.</p>'}</section></div><section class="panel"><details><summary>داده خام سرویس‌ها</summary><pre class="raw">${esc(JSON.stringify(t.raw, null, 2))}</pre></details></section></section>`;
  const tabs = [...root.querySelectorAll("[data-edit-tab]")];
  const activate = (button) => {
    tabs.forEach((b) => {
      const chosen = b === button;
      b.setAttribute("aria-selected", String(chosen));
      b.tabIndex = chosen ? 0 : -1;
      root.querySelector("[data-edit-pane=" + b.dataset.editTab + "]").hidden =
        !chosen;
    });
  };
  tabs.forEach((b, i) => {
    b.onclick = () => activate(b);
    b.onkeydown = (e) => {
      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        const target = tabs[(i + 1) % tabs.length];
        activate(target);
        target.focus();
      }
    };
  });
  const form = document.querySelector("#title-fields");
  form.addEventListener("input", () => {
    const preview = { ...t, ...Object.fromEntries(new FormData(form)) };
    document.querySelector("#live-preview").innerHTML = editorPreview(preview);
    document.querySelector("#save-state").textContent = "تغییرات ذخیره‌نشده";
    document.querySelector("#save-state").classList.add("unsaved");
  });
  document.querySelector("#live-preview-mobile").onclick = () => {
    const preview = { ...t, ...Object.fromEntries(new FormData(form)) };
    const area = document.querySelector("#preview-content");
    area.innerHTML = hero(preview, true) + detailSections(preview);
    area.querySelectorAll("[data-save]").forEach((el) => el.remove());
    area.querySelectorAll("[data-scroll]").forEach(
      (a) =>
        (a.onclick = (e) => {
          e.preventDefault();
          area.querySelector("#" + a.dataset.scroll)?.scrollIntoView();
        }),
    );
    bindVersions(area, preview);
    area
      .querySelector("#season-picker")
      ?.addEventListener("change", (e) =>
        area
          .querySelectorAll("[data-season]")
          .forEach((el) => (el.hidden = el.dataset.season !== e.target.value)),
      );
    document.querySelector("#preview-dialog").showModal();
  };
  formSubmit(form, "admin/update-title", (fd) => ({
    id,
    ...Object.fromEntries(fd),
  }));
  formSubmit(document.querySelector("#imdb"), "admin/imdb", (fd) => ({
    id,
    imdb_id: fd.get("imdb_id"),
  }));
  formSubmit(document.querySelector("#media"), "admin/media", (fd) => ({
    title_id: id,
    ...Object.fromEntries(fd),
  }));
  const action = (el, route, data) => {
    el.onclick = async () => {
      el.disabled = true;
      try {
        await api(route, data);
        facetCache = null;
        toast("اطلاعات ذخیره شد.");
        render();
      } catch (e) {
        toast(e.message, true);
        el.disabled = false;
      }
    };
  };
  action(document.querySelector("#enrich"), "admin/enrich", { id });
  action(document.querySelector("#publish"), "admin/publish", {
    id,
    published: !t.published,
  });
  root.querySelectorAll("[data-detail]").forEach((b) =>
    action(b, "admin/import-detail", {
      kind: t.kind,
      provider_id: b.dataset.detail,
    }),
  );
  root
    .querySelectorAll("[data-links]")
    .forEach((b) =>
      action(b, "admin/links", { kind: t.kind, provider_id: b.dataset.links }),
    );
  root.querySelectorAll("[data-delete]").forEach(
    (b) =>
      (b.onclick = async () => {
        if (!confirm("این نسخه از لینک‌های اثر حذف شود؟")) return;
        b.disabled = true;
        try {
          await api("admin/delete-media", { id: Number(b.dataset.delete) });
          toast("نسخه حذف شد.");
          await render();
          root.querySelector("[data-edit-tab=links]")?.click();
        } catch (e) {
          toast(e.message, true);
          b.disabled = false;
        }
      }),
  );
  root.querySelectorAll("[data-add-quality]").forEach(
    (b) =>
      (b.onclick = () => {
        const [language, quality] = b.dataset.addQuality.split(":");
        const input = document.querySelector("#media input[name=code]");
        input.placeholder = `شناسه-${language === "dubbed" ? "0" : "11"}-${quality}`;
        document.querySelector("#media-form-panel").scrollIntoView();
        input.focus();
        toast(
          "کد نسخه " +
            quality +
            " " +
            (language === "dubbed" ? "دوبله" : "زیرنویس") +
            " را وارد کن.",
        );
      }),
  );
  const access = document.querySelector("#media select[name=access_mode]");
  access.onchange = () => {
    const paid = access.value === "paid";
    root.querySelectorAll("[data-media-free]").forEach((el) => {
      el.hidden = paid;
      el.querySelector("input").disabled = paid;
    });
    root.querySelector("[data-media-paid]").hidden = !paid;
    root.querySelector("input[name=purchase_url]").required = paid;
  };
  document.querySelector("#media input[name=code]").oninput = (e) => {
    const match = e.target.value.match(
      /(?:^|\/)(\d+)-(0|11)-(480|720|1080|HQ_1080|BLURAY)(?:\.|\?|$)/i,
    );
    document.querySelector("#media-destination").textContent = match
      ? `این نسخه در بخش ${match[2] === "0" ? "دوبله فارسی" : "زیرنویس فارسی"} با کیفیت ${match[3].toUpperCase()} ثبت می‌شود.`
      : "فرمت: شناسه، کد زبان و کیفیت؛ برای نمونه 3086132-11-720";
  };
  bindPreviewButtons();
}
async function addImdb(gen) {
  const status = await api("admin/status");
  if (gen !== generation) return;
  const initial = routeInfo().path.split("/")[1] || "";
  root.innerHTML =
    pageHeading(
      "افزودن فیلم و سریال",
      "یک شناسه؛ اطلاعات کامل و نسخه‌های مرتب.",
    ) +
    `<ol class="import-stepper" aria-label="مراحل دریافت">${[
      ["OMDb", "اطلاعات اثر"],
      ["Upera", "تطبیق محتوا"],
      ["نسخه‌ها", "کیفیت‌ها و لینک‌ها"],
      ["نمایش وب", "آماده انتشار"],
    ]
      .map(
        ([name, label], i) =>
          `<li data-phase="${i}" class="${i === 0 ? "current" : ""}"><span class="step-symbol">${i === 0 ? icon("film") : i === 1 ? icon("cloud") : i === 2 ? icon("layers") : icon("eye")}</span><div><strong>${name}</strong><small>${label}</small></div><span class="phase-status">${i === 0 ? "منتظر شناسه" : ""}</span></li>`,
      )
      .join(
        "",
      )}</ol><div class="import-layout"><section class="panel imdb-card"><span class="imdb-mark">IMDb</span><h2>از کدام داستان شروع کنیم؟</h2><p class="muted">شناسه فیلم یا سریال را وارد کن؛ باقی اطلاعات خودکار دریافت می‌شوند.</p><form id="add-imdb" class="stack"><label>شناسه IMDb<input id="imdb-input" name="imdb_id" dir="ltr" placeholder="tt33043892" value="${esc(initial)}" pattern="tt[0-9]{7,10}" autocomplete="off" required></label><label class="check-label"><input name="publish" type="checkbox" checked>نمایش در وب پس از دریافت اطلاعات</label><button type="submit" class="primary">${icon("cloud")}دریافت اطلاعات و لینک‌ها</button></form>${!status.configured.omdb ? '<div class="notice tone-warning">ابتدا کلید OMDb را در <a href="#admin/settings">تنظیمات سرویس‌ها</a> وارد کن.</div>' : ""}${!status.configured.upera_ref ? '<p class="help">برای دریافت لینک‌های اختصاصی، شناسه همکاری Upera را در تنظیمات وارد کن.</p>' : ""}<p class="help">با واردکردن شناسه کامل، دریافت خودکار آغاز می‌شود.</p></section><section class="panel import-monitor"><div class="section-head"><h2>وضعیت دریافت</h2><span id="import-percent">۰٪</span></div><p id="import-step" role="status">منتظر شناسه IMDb…</p><progress id="import-progress" max="100" value="0"></progress><div id="import-log" class="import-log" role="log" aria-live="polite"><p class="muted">نتیجه هر مرحله اینجا نمایش داده می‌شود.</p></div></section></div><section id="import-preview"></section>`;
  const form = document.querySelector("#add-imdb"),
    input = document.querySelector("#imdb-input");
  input.addEventListener("input", () => {
    clearTimeout(autoImportTimer);
    if (/^tt\d{7,10}$/.test(input.value.trim()))
      autoImportTimer = setTimeout(() => {
        if (form.isConnected && !importBusy) form.requestSubmit();
      }, 1200);
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (importBusy) return;
    clearTimeout(autoImportTimer);
    const imdb = input.value.trim();
    if (!/^tt\d{7,10}$/.test(imdb)) {
      toast("شناسه IMDb معتبر نیست.", true);
      return;
    }
    importBusy = true;
    const publish = new FormData(form).get("publish") === "on";
    [...form.elements].forEach((el) => (el.disabled = true));
    const log = document.querySelector("#import-log"),
      step = document.querySelector("#import-step"),
      progress = document.querySelector("#import-progress");
    log.replaceChildren();
    const failures = [];
    const failedPhases = new Set();
    let activePhase = 0;
    const current = () => gen === generation && form.isConnected;
    const report = (text, bad = false, phaseIndex = activePhase) => {
      if (bad) {
        failedPhases.add(phaseIndex);
        const el = root.querySelector(`[data-phase="${phaseIndex}"]`);
        el?.classList.add("has-warning");
      }
      const p = document.createElement("p");
      p.className = bad ? "import-line error" : "import-line";
      const symbol = document.createElement("span");
      symbol.innerHTML = icon(bad ? "alert" : "check");
      const message = document.createElement("span");
      message.textContent = text;
      p.append(symbol, message);
      log.append(p);
      log.scrollTop = log.scrollHeight;
    };
    const phase = (index) => {
      activePhase = index;
      root.querySelectorAll("[data-phase]").forEach((el, i) => {
        el.classList.toggle("current", i === index);
        el.classList.toggle("done", i < index);
        el.querySelector(".phase-status").textContent = failedPhases.has(i)
          ? "نیازمند بررسی"
          : i < index
            ? "دریافت شد"
            : i === index
              ? "در حال دریافت"
              : "";
        if (i === index) el.setAttribute("aria-current", "step");
        else el.removeAttribute("aria-current");
      });
    };
    const task = async (label, route, payload, percent, index) => {
      if (!current())
        throw Error("دریافت متوقف شد؛ اطلاعات دریافت‌شده ذخیره شده‌اند.");
      step.textContent = label;
      progress.value = percent;
      document.querySelector("#import-percent").textContent = fa(percent) + "٪";
      phase(index);
      return api(route, payload);
    };
    let id;
    try {
      const resolved = await task(
        "دریافت اطلاعات کامل اثر از OMDb…",
        "admin/resolve-imdb",
        { imdb_id: imdb },
        5,
        0,
      );
      id = resolved.id;
      if (!current()) return;
      report("اطلاعات اثر ذخیره شد: " + resolved.title.title);
      document.querySelector("#import-preview").innerHTML =
        `<section class="panel import-result">${editorPreview(resolved.title)}<p class="muted">در حال تکمیل اطلاعات فارسی و نسخه‌های موجود…</p></section>`;
      for (const traffic of [1, 0]) {
        try {
          const matched = await task(
            traffic === 1
              ? "جستجوی محتوای رایگان Upera…"
              : "جستجوی محتوای تک‌فروشی Upera…",
            "admin/discover-imdb",
            { id, traffic },
            traffic === 1 ? 15 : 25,
            1,
          );
          if (!current()) return;
          report(
            `${fa(matched.matched)} نتیجه متناظر ${traffic === 1 ? "رایگان" : "فروشی"} دریافت شد.`,
          );
          for (const w of matched.warnings) {
            report(w.message, true);
            failures.push(w.message);
          }
        } catch (error) {
          if (!current()) throw error;
          failures.push(error.message);
          report(error.message, true);
        }
      }
      let plan = await api("admin/import-plan", null, { id });
      if (!current()) return;
      if (!plan.tasks.length) {
        const warning = "محتوای متناظر یا لینک آماده‌ای در Upera یافت نشد.";
        failures.push(warning);
        report(warning, true);
      }
      for (const t of plan.tasks.filter((t) => t.action === "detail")) {
        try {
          await task(
            t.label,
            "admin/import-detail",
            { kind: t.kind, provider_id: t.provider_id },
            35,
            1,
          );
          if (!current()) return;
          report("جزئیات Upera و قسمت‌های موجود ذخیره شدند.");
        } catch (error) {
          if (!current()) throw error;
          failures.push(error.message);
          report(error.message, true);
        }
      }
      plan = await api("admin/import-plan", null, { id });
      if (!current()) return;
      const remaining = plan.tasks.filter((t) => t.action !== "detail");
      if (
        !status.configured.upera_ref &&
        remaining.some((t) => t.action === "links")
      ) {
        failures.push("لینک‌ها منتظر شناسه همکاری Upera هستند.");
        report("لینک‌ها منتظر شناسه همکاری Upera هستند.", true, 2);
      }
      for (let i = 0; i < remaining.length; i++) {
        const t = remaining[i];
        if (t.action === "links" && !status.configured.upera_ref) continue;
        try {
          const result = await task(
            t.label,
            t.action === "links" ? "admin/links" : "admin/enrich",
            t.action === "links"
              ? { kind: t.kind, provider_id: t.provider_id }
              : { id: t.id },
            40 + Math.round((50 * (i + 1)) / Math.max(1, remaining.length)),
            2,
          );
          if (!current()) return;
          report(
            t.label +
              " ذخیره شد" +
              (result.saved ? ` (${fa(result.saved)} لینک)` : "") +
              ".",
          );
        } catch (error) {
          if (!current()) throw error;
          failures.push(error.message);
          report(t.label + ": " + error.message, true);
        }
      }
      if (publish)
        await task(
          "هماهنگ‌سازی نمایش وب…",
          "admin/publish",
          { id, published: true },
          95,
          3,
        );
      const t = await api("admin/title", null, { id });
      if (!current()) return;
      facetCache = null;
      progress.value = 100;
      document.querySelector("#import-percent").textContent = "۱۰۰٪";
      step.textContent = failures.length
        ? "اطلاعات ذخیره شد؛ موارد نیازمند بررسی در گزارش دریافت مشخص‌اند."
        : "اطلاعات و لینک‌ها دریافت و ذخیره شدند.";
      root.querySelectorAll("[data-phase]").forEach((el) => {
        el.classList.remove("current");
        el.classList.add("done");
        el.querySelector(".phase-status").textContent =
          el.dataset.phase === "3"
            ? publish
              ? "نمایش در وب"
              : "پیش‌نویس"
            : "پایان مرحله";
      });
      for (const index of failedPhases) {
        const el = root.querySelector(`[data-phase="${index}"]`);
        el.classList.add("has-warning");
        el.querySelector(".phase-status").textContent = "نیازمند بررسی";
      }
      const links = [...t.groups.dubbed, ...t.groups.subtitled].length;
      document.querySelector("#import-preview").innerHTML =
        `<section class="panel import-result"><div class="section-head"><h2>${esc(titleName(t))}</h2>${badge(t.kind === "series" ? "سریال" : "فیلم")}</div>${editorPreview(t)}<p class="muted">${fa(links)} نسخه برای این عنوان · ${fa(t.episodes.length)} قسمت</p><div class="actions"><a href="#edit/${t.id}" class="primary">${icon("edit")}بازکردن فرم مدیریت</a>${t.published ? `<a href="#title/${t.id}" class="quiet">${icon("eye")}مشاهده در وب</a>` : badge("ذخیره به‌صورت پیش‌نویس")}</div><details><summary>همه اطلاعات OMDb</summary>${metadata(t.omdb)}</details></section>`;
    } catch (error) {
      if (current()) {
        report(error.message, true);
        step.textContent = "دریافت کامل نشد؛ می‌توانی دوباره امتحان کنی.";
        if (id) report("شناسه داخلی ذخیره‌شده: " + id);
      }
    } finally {
      importBusy = false;
      if (form.isConnected)
        [...form.elements].forEach((el) => (el.disabled = false));
    }
  };
}
async function render() {
  const gen = ++generation,
    { path } = routeInfo();
  const adminPath =
    path === "admin" ||
    path.startsWith("admin/") ||
    path === "add" ||
    path.startsWith("add/") ||
    path.startsWith("edit/");
  document.body.classList.toggle("is-admin", adminPath && session.admin);
  document.querySelector("#admin-chrome").replaceChildren();
  applyTheme(adminPath && session.admin);
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const active = a.dataset.nav === path;
    a.classList.toggle("active", active);
    if (active) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  root.innerHTML =
    '<div class="loading" role="status"><span class="loader"></span><span>در حال دریافت اطلاعات…</span></div>';
  try {
    if (adminPath && !session.admin) {
      await login(gen);
      return;
    }
    if (adminPath) adminShell(path);
    if (path.startsWith("title/"))
      await detail(Number(path.split("/")[1]), gen);
    else if (path.startsWith("edit/"))
      await edit(Number(path.split("/")[1]), gen);
    else if (path === "add" || path.startsWith("add/")) await addImdb(gen);
    else if (path === "admin") await dashboard(gen);
    else if (path === "admin/content") await contentDesk(gen);
    else if (path === "admin/settings") await settings(gen);
    else if (path === "admin/import") await syncPage(gen);
    else if (path === "admin/logs") await logsPage(gen);
    else if (path === "admin/health") await healthPage(gen);
    else if (path === "saved") await savedView(gen);
    else if (["movies", "series", "search"].includes(path))
      await catalog(path, gen);
    else await home(gen);
  } catch (error) {
    if (gen === generation) {
      root.innerHTML = empty(
        "دریافت اطلاعات انجام نشد",
        error.message,
        '<button id="retry" class="primary">تلاش دوباره</button>',
      );
      document.querySelector("#retry").onclick = render;
    }
  }
}
document.querySelector("#mobile-nav").innerHTML = [
  ["home", "home", "خانه"],
  ["search", "search", "جستجو"],
  ["movies", "film", "فیلم‌ها"],
  ["series", "series", "سریال‌ها"],
  ["saved", "bookmark", "نشان‌شده‌ها"],
]
  .map(
    ([to, name, label]) =>
      `<a href="#${to}" data-nav="${to}">${icon(name)}<span>${label}</span></a>`,
  )
  .join("");
document.querySelector("#header-search").innerHTML = icon("search");
document.querySelector("#theme").onclick = toggleTheme;
document.querySelector(".skip-link").onclick = (e) => {
  e.preventDefault();
  root.focus();
  root.scrollIntoView();
};
window.addEventListener("hashchange", () => {
  clearTimeout(autoImportTimer);
  render();
  window.scrollTo(0, 0);
});
try {
  session = await api("session");
} catch (error) {
  toast(error.message, true);
}
render();
