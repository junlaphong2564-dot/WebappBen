import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import pixelmatch from "pixelmatch";
import pngjs from "pngjs";

const { PNG } = pngjs;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectParent = path.dirname(root);
const originalEvidenceDir = path.join(projectParent, "evidence", "benchama-audit-2026-12-29");
const evidenceDir = path.join(root, "evidence");
const screenshotDir = path.join(evidenceDir, "screenshots");
const comparisonDir = path.join(evidenceDir, "visual-comparison");
const apiSamplesDir = path.join(evidenceDir, "api-samples");
const base = "http://127.0.0.1:8788";
const COMPARISON_VIEWPORT = { width: 1920, height: 947 };

const results = [];
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

async function check(name, fn) {
  try {
    const details = await fn();
    results.push({ name, ok: true, details: details ?? null });
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    results.push({ name, ok: false, error: error.message });
    console.log(`FAIL ${name}: ${error.message}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function ensureDirs() {
  for (const dir of [screenshotDir, comparisonDir, apiSamplesDir, path.join(root, ".wrangler")]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate));
}

async function waitForServer(child, timeoutMs = 60000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode !== null) {
      throw new Error(`Wrangler exited early with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${base}/api/site`, { signal: AbortSignal.timeout(2000) });
      if (response.status === 200) return;
    } catch {
      // Server is still starting.
    }
    await sleep(500);
  }
  throw new Error("Timed out waiting for Wrangler on http://127.0.0.1:8788");
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") {
    spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else {
    child.kill("SIGTERM");
  }
}

async function apiSuite(fixture) {
  await check("route: /, /academic-demo, /admin all return 200", async () => {
    for (const route of ["/", "/academic-demo", "/admin"]) {
      const response = await fetch(base + route);
      assertEqual(response.status, 200, `${route} status`);
      assert((response.headers.get("content-type") || "").includes("text/html"), `${route} should be HTML`);
    }
    return "3 routes";
  });

  await check("clean URL redirects match old site behavior", async () => {
    const expected = {
      "/index.html": "/",
      "/academic-demo.html": "/academic-demo",
      "/admin.html": "/admin",
    };
    const actual = {};
    for (const [from, to] of Object.entries(expected)) {
      const response = await fetch(base + from, { redirect: "manual" });
      assertEqual(response.status, 308, `${from} status`);
      const location = response.headers.get("location");
      assertEqual(location, to, `${from} redirect target`);
      actual[from] = { status: response.status, location };
    }
    return actual;
  });

  await check("GET /api/site returns the full test fixture and expected schema", async () => {
    const response = await fetch(`${base}/api/site`);
    const text = await response.text();
    const body = JSON.parse(text);
    assertEqual(response.status, 200, "status");
    assertEqual(response.headers.get("content-type"), "application/json; charset=utf-8", "content-type");
    assertEqual(response.headers.get("cache-control"), "public, max-age=30", "cache-control");
    assertEqual(JSON.stringify(body), JSON.stringify(fixture), "API payload should equal data/site.test.json");
    assertEqual(body.announcements.length, 3, "announcements count");
    assertEqual(body.calendar.length, 14, "calendar count");
    assertEqual(body.evalCalendar.length, 0, "evalCalendar count");
    assertEqual(body.documents.length, 4, "documents count");
    assertEqual(body.guides.length, 3, "guides count");
    assertEqual(body.rules.length, 3, "rules count");
    assert(!/drive\.google\.com|\[REDACTED|https?:\/\//i.test(text), "public test API must not contain live or redacted URLs");
    fs.writeFileSync(path.join(apiSamplesDir, "site.response.json"), JSON.stringify(body, null, 2) + "\n", "utf8");
    return { bytes: Buffer.byteLength(text), counts: { announcements: 3, calendar: 14, docs: 4 } };
  });

  await check("HEAD /api/site is supported without a body", async () => {
    const response = await fetch(`${base}/api/site`, { method: "HEAD" });
    assertEqual(response.status, 200, "status");
    assertEqual(response.headers.get("content-type"), "application/json; charset=utf-8", "content-type");
    assertEqual(await response.text(), "", "HEAD body");
    return "HEAD 200";
  });

  await check("POST /api/site is rejected with 405", async () => {
    const response = await fetch(`${base}/api/site`, { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
    assertEqual(response.status, 405, "status");
    assertEqual(response.headers.get("allow"), "GET, HEAD", "allow header");
    const body = await response.json();
    assertEqual(body.error, "Method Not Allowed", "error");
    return body;
  });

  await check("GET /api/admin/whoami is always logged out (401 JSON, no store)", async () => {
    const response = await fetch(`${base}/api/admin/whoami`);
    const text = await response.text();
    const body = JSON.parse(text);
    assertEqual(response.status, 401, "status");
    assertEqual(response.headers.get("content-type"), "application/json; charset=utf-8", "content-type");
    assertEqual(response.headers.get("cache-control"), "no-store", "cache-control");
    assertEqual(body.error, "ต้องเข้าสู่ระบบผู้ดูแลก่อน", "error text");
    fs.writeFileSync(path.join(apiSamplesDir, "whoami.response.json"), JSON.stringify(body, null, 2) + "\n", "utf8");
    return body;
  });

  await check("whoami ignores a fake cookie and never sets a session", async () => {
    const response = await fetch(`${base}/api/admin/whoami`, { headers: { cookie: "admin_session=local-test-not-a-real-session" } });
    assertEqual(response.status, 401, "status");
    assertEqual(response.headers.get("set-cookie"), null, "set-cookie");
    return { status: response.status, setCookie: null };
  });

  await check("no login or admin write endpoints exist in this test build", async () => {
    const calls = [
      ["/api/login", "POST", {}],
      ["/api/admin/upload-ticket", "POST", {}],
      ["/api/admin/announcements", "POST", {}],
      ["/api/admin/settings", "PUT", {}],
    ];
    const actual = [];
    for (const [route, method, payload] of calls) {
      const response = await fetch(base + route, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      assert([404, 405].includes(response.status), `${method} ${route} should not be implemented, got ${response.status}`);
      assertEqual(response.headers.get("set-cookie"), null, `${method} ${route} set-cookie`);
      actual.push({ method, route, status: response.status });
    }
    return actual;
  });

  await check("all test attachment URLs return local test resources", async () => {
    const urls = [
      fixture.settings.teachTableUrl,
      fixture.settings.studyTableUrl,
      ...fixture.announcements.filter((item) => item.attachmentUrl).map((item) => item.attachmentUrl),
      ...fixture.documents.map((item) => item.driveUrl),
    ];
    const actual = [];
    for (const url of urls) {
      assert(url.startsWith("/test-files/"), `${url} should be local`);
      const response = await fetch(base + url);
      assertEqual(response.status, 200, `GET ${url}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (url.endsWith(".pdf")) {
        assert(bytes.subarray(0, 5).toString("ascii") === "%PDF-", `${url} should be a PDF`);
        assert((response.headers.get("content-type") || "").includes("application/pdf"), `${url} content-type`);
      } else if (url.endsWith(".svg")) {
        assert((response.headers.get("content-type") || "").includes("image/svg+xml"), `${url} content-type`);
        assert(bytes.toString("utf8").includes("ภาพทดสอบไฟล์แนบ"), `${url} test image text`);
      }
      actual.push({ url, status: response.status, bytes: bytes.length });
    }
    return actual;
  });

  await check("recovered frontend is unchanged except one local preview branch", async () => {
    const exactFiles = ["index.html", "admin.html", "logo.png", "school.jpg"];
    const hashes = {};
    for (const file of exactFiles) {
      const original = sha256(path.join(originalEvidenceDir, "recovered-public", file));
      const rebuilt = sha256(path.join(root, "public", file));
      assertEqual(rebuilt, original, `${file} SHA-256`);
      hashes[file] = rebuilt;
    }
    const originalDemo = fs.readFileSync(path.join(originalEvidenceDir, "recovered-public", "academic-demo.html"), "utf8").replace(/\r\n/g, "\n");
    const rebuiltDemo = fs.readFileSync(path.join(root, "public", "academic-demo.html"), "utf8").replace(/\r\n/g, "\n");
    const added = "  // Local rebuild test fixtures open in the same dialog without calling Google Drive.\n  if(/^\\/test-files\\/[\\w.-]+$/.test(String(url))) return url;\n";
    assert(rebuiltDemo.includes(added), "expected local preview branch was not found");
    assertEqual(rebuiltDemo.replace(added, ""), originalDemo, "academic-demo.html should differ only by the local preview branch");
    return { exactFiles: hashes, academicDemoChange: "one 2-line local /test-files/ preview branch" };
  });

  await check("test fixture source keeps public snapshot counts and contains no live URLs", async () => {
    const source = JSON.parse(fs.readFileSync(path.join(root, "data", "api-site.redacted.source.json"), "utf8"));
    for (const key of ["announcements", "calendar", "evalCalendar", "documents", "guides", "rules"]) {
      assertEqual(fixture[key].length, source[key].length, `${key} count preserved`);
    }
    return "counts preserved";
  });
}

function attachGuards(page) {
  const externalHits = [];
  const issues = { pageErrors: [], failedLocal: [], badLocalResponses: [], consoleErrors: [] };
  page.on("pageerror", (error) => issues.pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") issues.consoleErrors.push(message.text());
  });
  page.on("requestfailed", (request) => {
    if (request.url().startsWith(base)) {
      issues.failedLocal.push(`${request.method()} ${request.url()} ${request.failure()?.errorText || ""}`);
    }
  });
  page.on("response", (response) => {
    const url = response.url();
    if (url.startsWith(base) && response.status() >= 400 && !url.endsWith("/api/admin/whoami")) {
      issues.badLocalResponses.push(`${response.status()} ${url}`);
    }
  });
  return { externalHits, issues };
}

async function newGuardedPage(browser, options) {
  const context = await browser.newContext({
    viewport: options.viewport,
    screen: options.viewport,
    colorScheme: options.colorScheme || "light",
    isMobile: Boolean(options.isMobile),
    hasTouch: Boolean(options.hasTouch),
    deviceScaleFactor: 1,
    locale: "th-TH",
  });
  const blockedHosts = /^https:\/\/(benchama-academic\.pages\.dev|drive\.google\.com|docs\.google\.com|script\.google\.com|[^/]+\.googleusercontent\.com)\//i;
  const externalHits = [];
  await context.route(blockedHosts, async (route) => {
    externalHits.push(route.request().url());
    await route.abort();
  });
  const page = await context.newPage();
  const { issues } = attachGuards(page);
  return { context, page, issues, externalHits };
}

async function waitForPortal(page) {
  await page.waitForFunction(() => document.querySelectorAll("#files .file").length === 4);
  await page.waitForFunction(() => document.getElementById("load-state")?.hidden === true);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.waitForTimeout(150);
}

async function runViewportSuite(browser, config) {
  const { context, page, issues, externalHits } = await newGuardedPage(browser, config);
  const shot = (name) => path.join(screenshotDir, name);

  try {
    await check(`${config.name}: home loads with original title, controls, and desktop/mobile fit`, async () => {
      await page.goto(`${base}/`, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      assertEqual(await page.title(), "วิชาการ เบ็ญจะมะมหาราช", "title");
      assert((await page.locator("h1").innerText()).includes("กลุ่มบริหารวิชาการ"), "hero heading");
      assertEqual(await page.locator("a.enter").getAttribute("href"), "academic-demo.html", "enter href");
      assertEqual(await page.locator("a.chip[href='admin.html']").count(), 1, "admin link");
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        photoLoaded: Boolean(document.querySelector(".photo")?.naturalWidth),
        logoLoaded: Boolean(document.querySelector(".emblem-img")?.naturalWidth),
      }));
      assert(layout.photoLoaded && layout.logoLoaded, "home images should load");
      assert(layout.scrollWidth <= layout.clientWidth + 1, `home horizontal overflow ${layout.scrollWidth}/${layout.clientWidth}`);
      await page.screenshot({ path: shot(config.homeShot) });
      return layout;
    });

    await check(`${config.name}: home theme toggles and persists in localStorage`, async () => {
      const before = await page.evaluate(() => ({ theme: document.documentElement.getAttribute("data-theme"), label: document.querySelector("#theme-btn span").textContent }));
      assertEqual(before.theme, null, "initial theme attribute");
      assertEqual(before.label, "โหมดมืด", "initial toggle label");
      await page.locator("#theme-btn").click();
      assertEqual(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark", "dark theme after click");
      assertEqual(await page.evaluate(() => localStorage.getItem("theme")), "dark", "stored theme");
      assertEqual(await page.locator("#theme-btn span").innerText(), "โหมดสว่าง", "toggle label after click");
      await page.reload({ waitUntil: "load" });
      assertEqual(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark", "theme after reload");
      await page.locator("#theme-btn").click();
      assertEqual(await page.evaluate(() => localStorage.getItem("theme")), "light", "restored light theme");
      return { before, after: "dark persisted, then restored light" };
    });

    await check(`${config.name}: entering the site follows the original link to /academic-demo`, async () => {
      await Promise.all([
        page.waitForURL("**/academic-demo", { timeout: 15000 }),
        page.locator("a.enter").click(),
      ]);
      await waitForPortal(page);
      assertEqual(new URL(page.url()).pathname, "/academic-demo", "pathname");
      return page.url();
    });

    await check(`${config.name}: academic page shows all original sections with fixture data`, async () => {
      assert((await page.locator(".demo").innerText()).includes("หน้าตัวอย่าง (DEMO)"), "demo banner");
      assertEqual(await page.locator("#notices .notice-row").count(), 3, "announcement rows");
      assertEqual(await page.locator("#files .file").count(), 4, "document cards");
      assert((await page.locator("#dl-list").innerText()).includes("ไม่มีกำหนดส่งที่ค้างอยู่ในภาคเรียนนี้"), "deadline empty state for capture date");
      assert((await page.locator(".nav ul").innerText()).includes("นักเรียน (เร็ว ๆ นี้)"), "student menu placeholder");
      assertEqual(await page.locator("#teach-btn").getAttribute("href"), "/test-files/timetable-teach.pdf", "teach timetable href");
      assertEqual(await page.locator("#teach-btn").getAttribute("aria-disabled"), null, "teach timetable enabled");
      const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
      assert(overflow.scrollWidth <= overflow.clientWidth + 1, `academic overflow ${overflow.scrollWidth}/${overflow.clientWidth}`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(100);
      await page.screenshot({ path: shot(config.portalLightShot) });
      return { overflow, notices: 3, documents: 4, calendarNote: await page.locator("#cal-note").innerText() };
    });

    await check(`${config.name}: document filter and search work`, async () => {
      await page.locator('#type-chips button[data-v="PDF"]').click();
      assertEqual(await page.locator("#files .file").count(), 3, "PDF filter count");
      assertEqual(await page.locator("#count-note").innerText(), "พบ 3 จาก 4 รายการ", "PDF count text");
      await page.locator('#type-chips button[data-v="ทุกชนิด"]').click();
      await page.locator("#q").fill("ปพ.5");
      assertEqual(await page.locator("#files .file").count(), 1, "search count");
      assertEqual(await page.locator("#count-note").innerText(), "พบ 1 จาก 4 รายการ", "search count text");
      await page.locator("#q").fill("");
      assertEqual(await page.locator("#files .file").count(), 4, "reset count");
      assertEqual(await page.locator("#count-note").innerText(), "พบ 4 จาก 4 รายการ", "reset count text");
      return { pdf: 3, search: 1, reset: 4 };
    });

    await check(`${config.name}: calendar expands to the full term and collapses again`, async () => {
      const initial = await page.locator("#cal-note").innerText();
      assertEqual(initial, "แสดง 1 จาก 2 เดือน", "initial calendar note");
      await page.locator("#cal-toggle").click();
      assertEqual(await page.locator("#cal-note").innerText(), "แสดงครบ 14 รายการ (2 เดือน)", "expanded calendar note");
      assertEqual(await page.locator("#cal .month:visible").count(), 2, "visible month cards");
      assertEqual(await page.locator("#cal-toggle").innerText(), "แสดงเฉพาะช่วงนี้", "expanded toggle label");
      await page.locator("#cal-toggle").click();
      assertEqual(await page.locator("#cal-note").innerText(), initial, "collapsed calendar note");
      return { initial, expanded: "14 items / 2 months" };
    });

    await check(`${config.name}: local attachment preview opens in the original dialog and loads test SVG`, async () => {
      await page.locator("#notices .attach").click();
      await page.waitForSelector("#viewer[open]");
      assertEqual(await page.locator("#viewer-title").innerText(), "ไฟล์แนบตัวอย่างสำหรับทดสอบ.svg", "viewer title");
      assertEqual(await page.locator("#viewer-frame").getAttribute("src"), "/test-files/announcement-sample.svg", "viewer iframe src");
      const frame = page.frameLocator("#viewer-frame");
      await frame.locator("text=ภาพทดสอบไฟล์แนบ").waitFor({ state: "visible", timeout: 10000 });
      await page.screenshot({ path: shot(config.previewShot) });
      await page.locator("#viewer-close").click();
      await page.waitForFunction(() => !document.getElementById("viewer").open);
      return { iframe: "/test-files/announcement-sample.svg", loaded: true };
    });

    await check(`${config.name}: timetable button also uses local test preview`, async () => {
      await page.locator("#teach-btn").click();
      await page.waitForSelector("#viewer[open]");
      assertEqual(await page.locator("#viewer-frame").getAttribute("src"), "/test-files/timetable-teach.pdf", "timetable iframe src");
      await page.locator("#viewer-close").click();
      await page.waitForFunction(() => !document.getElementById("viewer").open);
      return { iframe: "/test-files/timetable-teach.pdf" };
    });

    await check(`${config.name}: document links point only to local fixture PDFs and return 200`, async () => {
      const hrefs = await page.locator("#files .file a.open").evaluateAll((anchors) => anchors.map((a) => a.getAttribute("href")));
      assertEqual(hrefs.length, 4, "document links");
      for (const href of hrefs) {
        assert(/^\/test-files\/document-\d+\.pdf$/.test(href), `unexpected document href ${href}`);
        const response = await context.request.get(base + href);
        assertEqual(response.status(), 200, `${href} status`);
        assert((response.headers()["content-type"] || "").includes("application/pdf"), `${href} content-type`);
      }
      return hrefs;
    });

    await check(`${config.name}: theme toggle changes academic page and persists after reload`, async () => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.locator("#theme-btn").click();
      assertEqual(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark", "dark theme");
      assertEqual(await page.evaluate(() => localStorage.getItem("theme")), "dark", "stored dark theme");
      assertEqual(await page.locator("#theme-btn span").innerText(), "โหมดสว่าง", "toggle label");
      await page.waitForTimeout(100);
      await page.screenshot({ path: shot(config.portalDarkShot) });
      await page.reload({ waitUntil: "domcontentloaded" });
      await waitForPortal(page);
      assertEqual(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark", "dark theme persisted");
      await page.locator("#theme-btn").click();
      assertEqual(await page.evaluate(() => localStorage.getItem("theme")), "light", "restored light theme");
      return { persisted: "dark", restored: "light" };
    });

    await check(`${config.name}: admin stays logged out behind whoami 401 and shows original login form`, async () => {
      const whoamiResponse = page.waitForResponse((response) => response.url().endsWith("/api/admin/whoami") && response.request().method() === "GET", { timeout: 15000 });
      await page.goto(`${base}/admin`, { waitUntil: "domcontentloaded" });
      const response = await whoamiResponse;
      assertEqual(response.status(), 401, "whoami status in browser");
      await page.waitForSelector("#login:not([hidden])");
      assert(await page.locator("#login").isVisible(), "login form should be visible");
      assert(await page.locator("#panel").isHidden(), "admin panel should stay hidden");
      assert(await page.locator("#logout").isHidden(), "logout button should stay hidden");
      assertEqual(await page.locator("#pw").getAttribute("type"), "password", "password input type");
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.screenshot({ path: shot(config.adminShot) });
      return { whoamiStatus: 401, panelHidden: true, loginVisible: true };
    });

    await check(`${config.name}: no page errors, local failed requests, or calls to the real website/Drive`, async () => {
      assertEqual(issues.pageErrors.length, 0, `page errors: ${issues.pageErrors.join(" | ")}`);
      assertEqual(issues.failedLocal.length, 0, `failed local requests: ${issues.failedLocal.join(" | ")}`);
      assertEqual(externalHits.length, 0, `blocked external calls: ${externalHits.map((url) => url.replace(/\/d\/[^/]+/, "/d/[ID]")).join(" | ")}`);
      return { pageErrors: 0, failedLocal: 0, blockedExternal: 0, consoleErrorsObserved: issues.consoleErrors.length };
    });
  } finally {
    await context.close();
  }
}

async function captureOriginalComparison(browser) {
  const { context, page, issues, externalHits } = await newGuardedPage(browser, {
    name: "original-dark-desktop",
    viewport: COMPARISON_VIEWPORT,
    colorScheme: "dark",
  });
  try {
    await page.goto(`${base}/academic-demo`, { waitUntil: "domcontentloaded" });
    await waitForPortal(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    assertEqual(await page.locator("#theme-btn span").innerText(), "โหมดสว่าง", "dark preference should show light-mode toggle");
    const afterPath = path.join(screenshotDir, "academic-desktop-dark-1920.png");
    await page.screenshot({ path: afterPath });
    await check("original-viewport capture has no errors or live-site calls", async () => {
      assertEqual(issues.pageErrors.length, 0, "page errors");
      assertEqual(issues.failedLocal.length, 0, "local failed requests");
      assertEqual(externalHits.length, 0, "blocked external calls");
      return "clean";
    });

    const beforePath = path.join(originalEvidenceDir, "screenshots", "portal.png");
    const before = PNG.sync.read(fs.readFileSync(beforePath));
    const after = PNG.sync.read(fs.readFileSync(afterPath));
    await check("before/after screenshots have identical dimensions", async () => {
      assertEqual(after.width, before.width, "width");
      assertEqual(after.height, before.height, "height");
      return { width: before.width, height: before.height };
    });

    const diff = new PNG({ width: before.width, height: before.height });
    const threshold = 0.15;
    const differentPixels = before.width === after.width && before.height === after.height
      ? pixelmatch(before.data, after.data, diff.data, before.width, before.height, { threshold, includeAA: false })
      : null;
    if (differentPixels !== null) {
      fs.writeFileSync(path.join(comparisonDir, "portal-diff.png"), PNG.sync.write(diff));
    }
    const comparison = {
      before: path.relative(root, beforePath).replace(/\\/g, "/"),
      after: "evidence/screenshots/academic-desktop-dark-1920.png",
      viewport: COMPARISON_VIEWPORT,
      colorScheme: "dark",
      width: before.width,
      height: before.height,
      totalPixels: before.width * before.height,
      differentPixels,
      threshold,
      percentDifferent: differentPixels === null ? null : Number(((differentPixels / (before.width * before.height)) * 100).toFixed(4)),
      note: "Pixelmatch ignores anti-aliased edge pixels; both captures use the same public data snapshot and system date.",
    };
    fs.writeFileSync(path.join(comparisonDir, "comparison.json"), JSON.stringify(comparison, null, 2) + "\n", "utf8");

    // A readable side-by-side sheet for Atlas, built from the two full-size PNGs.
    const sheet = await context.newPage();
    await sheet.setViewportSize({ width: 1920, height: 630 });
    const beforeData = fs.readFileSync(beforePath).toString("base64");
    const afterData = fs.readFileSync(afterPath).toString("base64");
    await sheet.setContent(`<!doctype html><html lang="th"><head><meta charset="utf-8"><style>
      *{box-sizing:border-box}body{margin:0;background:#141311;color:#f3eee6;font-family:"Segoe UI",Tahoma,sans-serif;padding:16px 20px 20px}
      h1{font-size:20px;margin:0 0 12px;font-weight:600}.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}
      figure{margin:0;background:#221f1b;border:1px solid #4a443b;border-radius:10px;overflow:hidden}
      figcaption{padding:9px 14px;font-size:14px;font-weight:600;display:flex;justify-content:space-between;color:#f0c15a}
      img{display:block;width:100%;height:auto}
    </style></head><body><h1>หน้ากลุ่มบริหารวิชาการ: หลักฐานเดิม (ซ้าย) เทียบกับรุ่นทดลองในเครื่อง (ขวา) · 1920×947 · โหมดมืด</h1>
      <div class="grid"><figure><figcaption><span>ก่อน: เว็บเดิมที่ตรวจไว้</span><span>evidence/benchama-audit-2026-12-29/screenshots/portal.png</span></figcaption><img src="data:image/png;base64,${beforeData}" alt="before"></figure>
      <figure><figcaption><span>หลัง: benchama-academic-rebuild</span><span>evidence/screenshots/academic-desktop-dark-1920.png</span></figcaption><img src="data:image/png;base64,${afterData}" alt="after"></figure></div></body></html>`);
    await sheet.screenshot({ path: path.join(comparisonDir, "portal-before-after.png") });
    await sheet.close();

    await check("before/after visual comparison generated", async () => {
      assert(differentPixels !== null, "screenshots could not be compared");
      return comparison;
    });
  } finally {
    await context.close();
  }
}

async function main() {
  ensureDirs();

  const fixture = JSON.parse(fs.readFileSync(path.join(root, "data", "site.test.json"), "utf8"));
  const wranglerBin = path.join(root, "node_modules", "wrangler", "bin", "wrangler.js");
  assert(fs.existsSync(wranglerBin), "Wrangler is not installed; run npm install first");

  try {
    const probe = await fetch(`${base}/api/site`, { signal: AbortSignal.timeout(700) });
    if (probe) throw new Error("Port 8788 is already serving a response; stop the other process before running tests");
  } catch (error) {
    if (!/already serving/.test(error.message) && !/fetch failed|timed out|ECONNREFUSED/i.test(String(error.cause || error.message))) {
      // Any network failure is fine here: it means the port is not occupied.
    } else if (/already serving/.test(error.message)) {
      throw error;
    }
  }

  const logPath = path.join(root, ".wrangler", "local-test-server.log");
  const logFd = fs.openSync(logPath, "w");
  const server = spawn(process.execPath, [wranglerBin, "pages", "dev", "public", "--ip", "127.0.0.1", "--port", "8788", "--show-interactive-dev-session=false"], {
    cwd: root,
    env: { ...process.env, WRANGLER_HIDE_BANNER: "true", WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" },
    stdio: ["ignore", logFd, logFd],
    windowsHide: true,
  });

  let browser;
  let browserVersion = null;
  try {
    await waitForServer(server);
    await apiSuite(fixture);

    const executablePath = findBrowser();
    assert(executablePath, "Chrome or Edge executable not found for Playwright");
    browser = await chromium.launch({ executablePath, headless: true });
    browserVersion = browser.version();

    await runViewportSuite(browser, {
      name: "desktop-1440-light",
      viewport: { width: 1440, height: 900 },
      isMobile: false,
      hasTouch: false,
      homeShot: "home-desktop-light-1440.png",
      portalLightShot: "academic-desktop-light-1440.png",
      portalDarkShot: "academic-desktop-dark-1440.png",
      previewShot: "academic-desktop-preview-1440.png",
      adminShot: "admin-desktop-1440.png",
    });

    await runViewportSuite(browser, {
      name: "mobile-390-light",
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      homeShot: "home-mobile-light-390.png",
      portalLightShot: "academic-mobile-light-390.png",
      portalDarkShot: "academic-mobile-dark-390.png",
      previewShot: "academic-mobile-preview-390.png",
      adminShot: "admin-mobile-390.png",
    });

    if (fs.existsSync(path.join(originalEvidenceDir, "screenshots", "portal.png"))) {
      await captureOriginalComparison(browser);
    } else {
      console.log("SKIP original comparison: original portal.png was not found");
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    stopServer(server);
    try {
      fs.closeSync(logFd);
    } catch {
      // Already closed.
    }
  }

  const passed = results.filter((item) => item.ok).length;
  const report = {
    generatedAtUtc: new Date().toISOString(),
    localUrl: base,
    runtime: {
      node: process.version,
      wrangler: "4.177.0 (package-lock)",
      browser: browserVersion ? `Chromium ${browserVersion} via playwright-core 1.66.1` : null,
      browserMode: "system Chrome/Edge, headless",
    },
    originalEvidence: path.relative(root, originalEvidenceDir).replace(/\\/g, "/"),
    summary: { total: results.length, passed, failed },
    results,
  };
  fs.writeFileSync(path.join(evidenceDir, "test-results.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
  console.log(`\nSUMMARY passed=${passed} failed=${failed} total=${results.length}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
