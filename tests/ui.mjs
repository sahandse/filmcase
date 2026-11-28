// DOM integration checks. These fixtures are never shipped with the cPanel app.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";
const require = createRequire(import.meta.url);
const { JSDOM } = require("jsdom");
const site = new URL("../public/", import.meta.url);
const errors = [];
const dom = new JSDOM(await readFile(new URL("index.php", site), "utf8"), {
  url: "https://filmcase.example.test/",
  runScripts: "outside-only",
  pretendToBeVisual: true,
});
const w = dom.window;
w.matchMedia = () => ({ matches: false });
w.scrollTo = () => {};
w.HTMLElement.prototype.scrollIntoView = () => {};
w.HTMLMediaElement.prototype.play = function () {
  return Promise.resolve();
};
w.HTMLMediaElement.prototype.pause = function () {
  this.dispatchEvent(new w.Event("pause"));
};
w.HTMLMediaElement.prototype.load = function () {};

w.HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
w.HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new w.Event("close"));
};
w.addEventListener("error", (e) => {
  errors.push(e.error || e.message);
  e.preventDefault();
});
w.addEventListener("unhandledrejection", (e) => {
  errors.push(e.reason);
  e.preventDefault();
});
let authenticated = false;
const t = {
  id: 1,
  kind: "movie",
  title: "Integration title",
  title_fa: "عنوان بررسی رابط",
  year: "2024",
  rating: "8.1",
  rated: "PG",
  runtime: "100 min",
  published: true,
  poster: null,
  backdrop: null,
  plot_fa: "خلاصه بررسی رابط",
  plot: "UI test plot",
  genre: "Drama",
  updated_at: "2026-11-27T20:00:00Z",
  omdb: {
    Title: "Integration title",
    Actors: "Actor One, Actor Two",
    Country: "Iran",
  },
  availability: {
    dubbed: true,
    subtitled: true,
    free: true,
    paid: false,
    versions: 2,
  },
  episodes: [],
  sources: [{ provider_id: "provider-test", owner: "7", traffic: 1 }],
  raw: {},
  groups: {
    dubbed: [
      {
        id: 11,
        quality: "720",
        size_label: "1 GB",
        access_mode: "free",
        stream_url: "https://example.test/dub.mp4",
        download_url: "https://example.test/dub.mp4",
      },
    ],
    subtitled: [
      {
        id: 12,
        quality: "HQ_1080",
        size_label: "2 GB",
        access_mode: "free",
        stream_url: "https://example.test/sub.mp4",
        download_url: "https://example.test/sub.mp4",
      },
    ],
  },
  similar: [],
};
const listing = () => ({
  items: [structuredClone(t)],
  page: 1,
  last_page: 1,
  total: 1,
});
const calls = [];
w.fetch = async (target, options = {}) => {
  const u = new URL(target, w.location.href),
    route = u.searchParams.get("route");
  const body = options.body ? JSON.parse(options.body) : null;
  calls.push({ route, body });
  let payload;
  if (route === "session")
    payload = { csrf: "test-csrf", admin: authenticated };
  else if (route === "login") {
    authenticated = true;
    payload = { csrf: "signed-in-csrf", admin: true };
  } else if (route === "logout") {
    authenticated = false;
    payload = { ok: true };
  } else if (route === "home")
    payload = {
      latest: [t],
      movies: [t],
      series: [],
      dubbed: [t],
      episodes: [],
    };
  else if (route === "catalog" || route === "admin/catalog")
    payload = listing();
  else if (route === "facets")
    payload = { genre: ["Drama"], country: ["Iran"], year: ["2024"] };
  else if (["title", "admin/title", "admin/preview"].includes(route))
    payload = structuredClone(t);
  else if (route === "admin/status")
    payload = {
      titles: 1,
      media: 2,
      metrics: { published: 1, draft: 0, incomplete: 0, errors: 0 },
      runs: [],
      configured: { omdb: true, upera_ref: true, upera_token: false },
      blocked_owners: [],
    };
  else if (route === "admin/health") payload={ok:true,checks:[{key:'database',label:'اتصال دیتابیس',ok:true,help:''}],services:[],checked_at:'2026-11-28T05:00:00Z'};
  else if (route === "admin/logs")
    payload = { items: [], total: 0, page: 1, last_page: 1 };
  else if (route === "admin/update-title") {
    Object.assign(t, body);
    payload = { id: 1 };
  } else if (route === "admin/bulk-publish") {
    t.published = body.published;
    payload = { updated: body.ids.length };
  } else if (route === "admin/resolve-imdb")
    payload = { id: 1, title: structuredClone(t) };
  else if (route === "admin/discover-imdb")
    payload = { matched: 1, warnings: [], title: structuredClone(t) };
  else if (route === "admin/import-plan")
    payload = {
      id: 1,
      tasks: [
        {
          action: "detail",
          kind: "movie",
          provider_id: "provider-test",
          label: "جزئیات اثر",
        },
        {
          action: "links",
          kind: "movie",
          provider_id: "provider-test",
          label: "لینک‌ها",
        },
      ],
    };
  else if (route === "admin/import-detail") payload = { id: 1 };
  else if (route === "admin/links") payload = { saved: 2 };
  else if (route === "admin/publish") {
    t.published = body.published;
    payload = { saved: true };
  } else if (route === "admin/settings") payload = { saved: true };
  else throw Error("Unexpected test route: " + route);
  return { ok: true, status: 200, json: async () => payload };
};
const context = dom.getInternalVMContext();
const ui = new vm.SourceTextModule(
  await readFile(new URL("assets/ui.js", site), "utf8"),
  { context },
);
const app = new vm.SourceTextModule(
  await readFile(new URL("assets/app.js", site), "utf8"),
  { context,initializeImportMeta(meta){meta.url='https://filmcase.example.test/assets/app.js?v=unit-test';},importModuleDynamically:async()=>ui },
);
await ui.link(() => {});
await ui.evaluate();
await app.link(() => ui);
await app.evaluate();
const $ = (selector) => w.document.querySelector(selector);
async function waitFor(fn, label) {
  for (let n = 0; n < 60; n++) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw Error("Timed out: " + label);
}
async function visit(hash, selector) {
  w.location.hash = hash;
  await waitFor(() => $(selector), "route " + hash);
}
function input(el, value) {
  el.value = value;
  el.dispatchEvent(new w.Event("input", { bubbles: true }));
}
function submit(el) {
  el.dispatchEvent(new w.Event("submit", { bubbles: true, cancelable: true }));
}
await waitFor(() => $(".hero"), "home");
assert.equal(w.document.querySelectorAll("#mobile-nav a").length, 5);
assert.ok(w.document.body.textContent.includes("Sahand Rezvan"));
$(".hero [data-save]").click();
assert.deepEqual(JSON.parse(w.localStorage.getItem("filmcase-saved")), [1]);
await visit("title/1", "#version-tab-dubbed");
$("#version-tab-subtitled").click();
assert.equal($("#version-subtitled").hidden, false);
assert.equal($("#version-dubbed").hidden, true);
$("#version-tab-dubbed").dispatchEvent(
  new w.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
);
assert.equal($("#version-tab-subtitled").getAttribute("aria-selected"), "true");
assert.equal(w.document.querySelectorAll(".cast-person").length, 2);
$("[data-play]").click();
$("#player").currentTime = 37;
$("#close-player").click();
assert.equal(JSON.parse(w.localStorage.getItem("filmcase-position-1-11")), 37);
assert.equal(JSON.parse(w.localStorage.getItem("filmcase-history"))[0].id, 1);

await visit("search?language=subtitled", "#browse-form");
assert.equal($("#browse-form select[name=language]").value, "subtitled");
input($("#browse-form input[name=q]"), "Actor One");
submit($("#browse-form"));
await waitFor(
  () => w.location.hash.includes("Actor+One"),
  "search filters serialized",
);
await visit("admin", "#login");
input($("#login input[name=email]"), "admin@example.test");
input($("#login input[name=password]"), "test-password-only");
submit($("#login"));
await waitFor(() => $(".metric-grid"), "admin login and dashboard");
assert.equal(w.document.querySelectorAll(".metric-card").length, 4);
assert.equal(w.document.body.classList.contains("light"), true);
$("#admin-menu").click();
assert.equal($("#admin-sidebar").classList.contains("open"), true);
$("#sidebar-backdrop").click();
assert.equal($("#admin-sidebar").classList.contains("open"), false);
await visit("admin/content", "#content-table");
const box = $("[data-select]");
box.checked = true;
box.dispatchEvent(new w.Event("change", { bubbles: true }));
assert.equal($("#bulk-toolbar").hidden, false);
$("[data-bulk=hide]").click();
await waitFor(
  () => calls.some((x) => x.route === "admin/bulk-publish"),
  "bulk operation",
);
await waitFor(() => $("#content-table"), "content reload");
assert.equal(t.published, false);
$("[data-view=grid]").click();
assert.equal($("#content-grid").hidden, false);
assert.equal($("#content-table").hidden, true);
await visit("edit/1", "#title-fields");
input($("#title-fields input[name=title_fa]"), "اصلاح زنده عنوان");
assert.ok($("#live-preview").textContent.includes("اصلاح زنده عنوان"));
assert.ok($("#save-state").textContent.includes("ذخیره‌نشده"));
assert.notEqual(t.title_fa, "اصلاح زنده عنوان");
$("#live-preview-mobile").click();
assert.equal($("#preview-dialog").open, true);
assert.ok($("#preview-content").textContent.includes("اصلاح زنده عنوان"));
$("#close-preview").click();
submit($("#title-fields"));
await waitFor(() => t.title_fa === "اصلاح زنده عنوان", "save shared title");
await waitFor(() => $("#title-fields"), "editor reload");
$("[data-edit-tab=links]").click();
assert.equal($("#edit-pane-links").hidden, false);
assert.equal(w.document.querySelectorAll(".quality-table tbody tr").length, 10);
const paid = $("#media select[name=access_mode]");
paid.value = "paid";
paid.dispatchEvent(new w.Event("change", { bubbles: true }));
assert.equal($("[data-media-paid]").hidden, false);
assert.equal($("#media input[name=purchase_url]").required, true);
$('[data-add-quality="subtitled:BLURAY"]').click();
assert.ok($("#media input[name=code]").placeholder.includes("11-BLURAY"));
await visit("admin/settings", "#settings");
assert.equal($("#settings input[name=omdb_key]").type, "password");
await visit("add", "#add-imdb");
input($("#imdb-input"), "tt1234567");
submit($("#add-imdb"));
await waitFor(
  () => $("#import-percent")?.textContent === "۱۰۰٪",
  "IMDb import completion",
);
assert.equal(w.document.querySelectorAll(".import-stepper .done").length, 4);
assert.ok($("#import-preview").textContent.includes("اصلاح زنده عنوان"));
await visit("admin/health", ".health-checks");
assert.ok($(".health-checks").textContent.includes("اتصال دیتابیس"));
await visit("admin/logs", ".log-tabs");
assert.equal(errors.length, 0, String(errors));
assert.ok(calls.some((x) => x.route === "admin/links"));
console.log(
  "UI DOM integration passed: home, bookmarks, quality tabs, filters, login, dashboard, mobile menu, bulk actions, live preview, save, media form and IMDb import.",
);
w.close();
