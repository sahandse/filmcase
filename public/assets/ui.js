export const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const safeUrl = (value) => {
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password ? u.href : "";
  } catch {
    return "";
  }
};
export const fa = (value) => Number(value || 0).toLocaleString("fa-IR");
export const titleName = (t) => t.title_fa || t.title || "بدون عنوان";
export const read = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
};
export const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  series:
    '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="m8 2 4 4 4-4m-6 9 5 3-5 3z"/>',
  bookmark: '<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',
  play: '<path d="m9 5 11 7-11 7z"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  moon: '<path d="M20 13a8 8 0 0 1-9-9 8 8 0 1 0 9 9z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  dashboard:
    '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="11" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="18" width="7" height="3" rx="1"/>',
  settings:
    '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  refresh:
    '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-2l2 3M4 16l2 3a7 7 0 0 0 12-2"/>',
  alert: '<path d="m12 3 10 18H2zM12 9v4m0 4h.01"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>',
  logout: '<path d="M10 4H4v16h6m4-12 4 4-4 4M8 12h13"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  edit: '<path d="m15 5 4 4M4 20l4-1L20 7a3 3 0 0 0-4-4L4 15z"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  star: '<path d="m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3L2.8 9.7l6.4-.9z"/>',
  link: '<path d="m9 15 6-6M8 11l-2 2a4 4 0 0 0 6 6l2-2M10 7l2-2a4 4 0 0 1 6 6l-2 2"/>',
  cloud:
    '<path d="M6 18a5 5 0 0 1-1-10 7 7 0 0 1 13-1 5 5 0 0 1 0 11M12 12v9m-3-3 3 3 3-3"/>',
  shield:
    '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6z"/><path d="m8 12 3 3 5-6"/>',
  volume:
    '<path d="m11 4-6 5H2v6h3l6 5zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  subtitle:
    '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M5 12h5m3 0h6M5 16h3m3 0h8"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  table:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12M3 15h18"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',
  filter: '<path d="M3 4h18l-7 8v8l-4-2v-6z"/>',
};
export const icon = (name, cls = "") =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.film}</svg>`;
export const badge = (text, tone = "neutral") =>
  `<span class="badge tone-${tone}">${esc(text)}</span>`;
export const placeholder = () =>
  `<div class="poster-placeholder">${icon("film")}<span>پوستر موجود نیست</span></div>`;
export const poster = (t, eager = false) =>
  safeUrl(t.poster)
    ? `<img src="${esc(safeUrl(t.poster))}" alt="پوستر ${esc(titleName(t))}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
    : placeholder();
export function card(t, options = {}) {
  const a = t.availability || {};
  const episode = t.kind === "episode";
  return `<article class="movie-card"><a href="#title/${t.id}" class="card-link" aria-label="${esc(titleName(t))}"><div class="poster">${poster(t)}<div class="poster-top">${t.rating ? `<span class="poster-rating">${icon("star")}${esc(t.rating)}</span>` : ""}${a.paid && !a.free ? badge("خریدی", "glass") : a.free ? badge("رایگان", "glass") : ""}</div><div class="poster-bottom">${a.dubbed ? `<span>${icon("volume")}دوبله</span>` : ""}${a.subtitled ? `<span>${icon("subtitle")}زیرنویس</span>` : ""}</div><span class="poster-play">${icon("play")}</span></div><h3>${esc(titleName(t))}</h3><div class="card-meta"><span>${episode ? `فصل ${fa(t.season)} · قسمت ${fa(t.episode)}` : t.kind === "series" ? "سریال" : "فیلم"}</span><span>${esc(t.year)}</span></div></a>${options.resume ? '<span class="resume-note">ادامه از آخرین موقعیت</span>' : ""}</article>`;
}
export const empty = (heading, description, action = "") =>
  `<section class="empty"><span class="empty-symbol">${icon("film")}</span><h2>${esc(heading)}</h2><p>${esc(description)}</p>${action}</section>`;
export const labels = {
  Title: "عنوان اصلی",
  Year: "سال",
  Rated: "رده سنی",
  Released: "تاریخ انتشار",
  Runtime: "مدت",
  Genre: "ژانر",
  Director: "کارگردان",
  Writer: "نویسنده",
  Actors: "بازیگران",
  Plot: "خلاصه کامل",
  Language: "زبان اصلی",
  Country: "کشور",
  Awards: "جوایز",
  Poster: "پوستر",
  Ratings: "امتیاز منابع",
  Metascore: "متاکریتیک",
  imdbRating: "امتیاز IMDb",
  imdbVotes: "رأی‌های IMDb",
  imdbID: "شناسه IMDb",
  Type: "نوع",
  DVD: "انتشار خانگی",
  BoxOffice: "فروش گیشه",
  Production: "تولید",
  Website: "وب‌سایت",
  totalSeasons: "تعداد فصل‌ها",
  Season: "فصل",
  Episode: "قسمت",
  seriesID: "شناسه سریال",
};
export function metadata(fields) {
  return `<dl class="metadata">${Object.entries(fields || {})
    .filter(([k, v]) => k !== "Response" && v != null)
    .map(
      ([k, v]) =>
        `<dt>${esc(labels[k] || k)}</dt><dd>${Array.isArray(v) ? v.map((x) => (typeof x === "object" ? esc(`${x.Source || ""}: ${x.Value || ""}`) : esc(x))).join(" · ") : typeof v === "object" ? esc(JSON.stringify(v)) : esc(v)}</dd>`,
    )
    .join("")}</dl>`;
}
export function mediaGroups(t) {
  return `<section class="panel versions" id="versions"><div class="section-head"><div><div class="eyebrow">تماشا به انتخاب تو</div><h2>پخش و دانلود</h2></div><span class="muted">${fa((t.groups?.dubbed?.length || 0) + (t.groups?.subtitled?.length || 0))} نسخه موجود</span></div><div class="tabs" role="tablist" aria-label="زبان نسخه"><button type="button" role="tab" id="version-tab-dubbed" aria-controls="version-dubbed" aria-selected="true" data-version="dubbed">${icon("volume")}دوبله فارسی ${badge(fa(t.groups?.dubbed?.length))}</button><button type="button" role="tab" id="version-tab-subtitled" aria-controls="version-subtitled" aria-selected="false" tabindex="-1" data-version="subtitled">${icon("subtitle")}زیرنویس فارسی ${badge(fa(t.groups?.subtitled?.length))}</button></div>${["dubbed", "subtitled"].map((key, i) => `<div id="version-${key}" role="tabpanel" aria-labelledby="version-tab-${key}" ${i ? "hidden" : ""}>${t.groups?.[key]?.length ? `<div class="quality-header"><span>کیفیت</span><span>حجم</span><span>انتخاب نسخه</span></div>${t.groups[key].map((m) => `<div class="quality-row"><div class="quality-label">${esc(m.quality)}${m.access_mode === "paid" ? "<small>خرید تک‌عنوان</small>" : "<small>دسترسی رایگان</small>"}</div><span class="file-size" dir="ltr">${esc(m.size_label || "اعلام نشده")}</span><div class="actions">${m.access_mode === "paid" ? (safeUrl(m.purchase_url) ? `<a class="primary compact" href="${esc(safeUrl(m.purchase_url))}" target="_blank" rel="noopener noreferrer">خرید همین عنوان</a>` : '<span class="muted">خرید در دسترس نیست</span>') : `${safeUrl(m.stream_url) ? `<button class="primary compact" data-play="${esc(safeUrl(m.stream_url))}" data-media="${m.id}" data-title="${t.id}">${icon("play")}تماشا</button>` : ""}${safeUrl(m.download_url) ? `<a class="quiet compact" href="${esc(safeUrl(m.download_url))}" target="_blank" rel="noopener noreferrer">${icon("download")}دانلود</a>` : ""}`}</div></div>`).join("")}` : empty("این نسخه هنوز موجود نیست", "نسخه‌های موجود را از تب دیگر انتخاب کن.")}</div>`).join("")}</section>`;
}
