import { checkAndroid, emulateLauncher } from "./android.mjs";
import { checkTerminal } from "./terminal.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium, webkit } from "playwright";

const origin = new URL(process.env.BB_SERVER_URL).origin;
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname),
  "Run against a local BB, inside its thread terminal.");
const engine = process.env.ENGINE === "webkit" ? webkit : chromium;
const launch = engine === chromium && process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH } : {};

async function open(browser, touch, width, height, platform, path="/", launcher=false) {
  const page = await browser.newPage({
    userAgent: touch && engine === chromium
      ? "Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36"
      : undefined,
    hasTouch: touch, isMobile: touch, viewport: { width, height },
    colorScheme: engine === webkit ? "light" : "dark",
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  if (launcher) await emulateLauncher(page);
  if (platform) await page.addInitScript(value => {
    Object.defineProperty(navigator, "platform", { value });
  }, platform);
  page.setDefaultTimeout(12500);
  await page.routeWebSocket("**/*", () => {});
  await page.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const read = /^\/api\/v1\/plugins\/(focus-board\/rpc\/(done|park)_list|thread-list\/rpc\/listPreferences|ambient\/rpc\/state)$/;
    return url.origin === origin && (req.method() === "GET" ||
      (req.method() === "POST" && read.test(url.pathname)))
      ? route.continue() : route.abort();
  });
  await page.goto(origin + path, { waitUntil: "domcontentloaded" });
  await page.locator("[data-promptbox-submit-action]").first().waitFor();
  await page.waitForFunction(() => [...document.styleSheets].some(s => {
    try { return [...s.cssRules].some(r => r.cssText.includes("--mf-hit")); }
    catch { return false; }
  }));
  return page;
}

async function sized(locator) {
  const box = await locator.evaluate(e => {
    const {width, height} = e.getBoundingClientRect();
    return {width, height};
  });
  assert.ok(box && box.width >= 43.99 && box.height >= 43.99,
    `Expected a 44px target on ${locator}, received ${JSON.stringify(box)}`);
}

async function checkDrawer(page) {
  const toggle = page.locator('[data-sidebar="trigger"]').first();
  await sized(toggle);
  await toggle.tap();
  const head = page.locator(".tl-lane-head").first();
  await head.waitFor();
  await sized(head);
  await sized(page.locator(".tl-row").first());
  const initial = await head.getAttribute("aria-expanded");
  await head.tap();
  assert.notEqual(await head.getAttribute("aria-expanded"), initial);
  await head.tap();
  assert.equal(await head.getAttribute("aria-expanded"), initial);
  await toggle.tap();
  await page.locator('[data-sidebar="panel"][data-state="open"]').waitFor({state:"hidden"});
}

async function checkPicker(page) {
  const model = page.locator('[data-promptbox-standard-actions] button[aria-haspopup="dialog"]').first();
  await sized(model);
  await model.tap();
  const drawer = page.locator('[data-persistent-drawer-content][data-state="open"]').filter({
    has: page.locator('[aria-label="Reasoning"]'),
  });
  await drawer.waitFor();
  const group = drawer.locator('[role="radiogroup"][aria-label="Reasoning"]');
  await group.waitFor();
  const options = group.getByRole("radio");
  const count = await options.count();
  assert.ok(count > 0);
  for (const [width, height] of [[320,568], [375,812], [390,490], [430,932], [360,380]]) {
    await page.setViewportSize({width, height});
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const list = drawer.locator('[role="listbox"][aria-label="Models"]');
    const listBox = await list.boundingBox();
    assert.ok(listBox.height >= 110, "Model list collapsed");
    for (const option of await options.all()) {
      await sized(option);
      const metrics = await option.evaluate(e => ({
        name: e.getAttribute("aria-label"), text: e.innerText.trim(),
        fits: e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().left >= 0 &&
          e.getBoundingClientRect().right <= innerWidth + 1,
      }));
      assert.ok(metrics.fits && metrics.text && metrics.text === metrics.name,
        `At ${width}px a reasoning option was clipped or blank: ${JSON.stringify(metrics)}`);
    }
    await options.first().tap({ trial: true });
    await options.last().tap({ trial: true });
    await list.getByRole("option").first().tap({ trial: true });
    await list.getByRole("option").last().tap({ trial: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
}

async function checkRecents(page) {
  const row = page.locator("[data-root-compose-mobile-recents] li a:has(.bb-thread-title > .truncate:only-child)").first();
  const title = row.locator(".bb-thread-title > .truncate:only-child");
  await title.waitFor();
  const original = await title.textContent();
  try {
    // Exercise long names independently of the user's current threads.
    await title.evaluate(el => { el.textContent = "Check the latest mobile terminal changes before release"; });
    for (const width of [320, 390]) {
      await page.setViewportSize({width, height: 844});
      const fit = await row.evaluate(el => {
        const title = el.querySelector(".bb-thread-title").getBoundingClientRect();
        const detail = el.querySelector("span[title]").getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return title.height > 30 && title.top >= box.top && title.bottom <= detail.top &&
          detail.bottom <= box.bottom && box.height === 60;
      });
      assert.ok(fit, `Title or metadata clipped at ${width}px`);
    }
  } finally {
    await title.evaluate((el, text) => { el.textContent = text; }, original);
  }
}

async function checkThreadControls(page) {
  const drawer = page.locator('[data-persistent-drawer-content][data-state="open"]');
  await page.getByRole("button", {name:"Thread actions", exact:true}).tap();
  const items = drawer.locator('button[role="menuitem"]');
  await items.first().waitFor();
  for (const item of await items.all()) await sized(item);
  const last = items.last();
  const bounds = await last.boundingBox();
  assert.ok(bounds.y + bounds.height <= 568, "Last thread action cropped");
  await page.setViewportSize({width:320,height:380});
  await last.scrollIntoViewIfNeeded();
  await last.tap({trial:true});
  await items.first().tap({trial:true});
  await page.keyboard.press("Escape");
  await drawer.waitFor({state:"hidden"});
  await page.setViewportSize({width:320,height:568});
  await page.getByRole("button", {name:/^Show right panel/}).first().tap();
  const chrome = page.getByTestId("thread-secondary-panel-top-chrome");
  const search = page.getByRole("button", {name:"Search files",exact:true}).first();
  // BB remounts the file section while the right panel slides into view.
  await search.tap({trial:true});
  await sized(search);
  const group = page.locator('[data-info-section]:has(button[aria-label="Search files"])').first();
  for (const button of await group.locator('li button[title], li button[aria-label="Open file in tab"]').all()) {
    await sized(button);
  }
  await search.tap();
  const field = page.locator('[data-info-section] input[aria-label="Search files"]').first();
  await sized(field);
  assert.ok(await field.evaluate(e => parseFloat(getComputedStyle(e).fontSize) >= 16));
  const close = page.getByRole("button",{name:"Close search",exact:true}).first();
  await sized(close);
  await close.tap();
  const plus = chrome.locator("[data-panel-new-tab]");
  await sized(plus);
  await plus.tap();
  const terminal = page.locator("[data-panel-new-tab-page] [data-panel-new-tab-item][title='Start terminal']").first();
  await terminal.waitFor();
  await sized(terminal);
  const handle = page.getByRole("button",{name:"Reorder Start terminal",exact:true});
  await sized(handle);
  const launchBox = await terminal.boundingBox();
  const dragBox = await handle.boundingBox();
  assert.ok(launchBox.x + launchBox.width <= dragBox.x, "Action overlaps drag handle");
  const tab = chrome.locator('[data-panel-tab-measure] button[aria-pressed="true"]');
  await tab.waitFor();
  if (await chrome.locator("[data-panel-tab-measure]").count() === 1) {
    const label = tab.locator(".truncate").first();
    await page.waitForFunction(el => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 1, await label.elementHandle());
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
}

test(`${engine.name()} · installed Mobile Fit`, async t => {
  const browser = await engine.launch(launch);
  t.after(() => browser.close());
  await t.test("fine pointers keep the host layout, even in a narrow window", async () => {
    const p = await open(browser, false, 1280, 800);
    for (const width of [1280, 390]) {
      await p.setViewportSize({width, height: 800});
      assert.equal(await p.locator("html").getAttribute("data-bb-mobile-fit"), null);
    }
    await p.close();
  });
  await t.test("select visible terminal output without typing or automatic copies", async t => {
    const session = await open(browser, true, 320, 640, engine === chromium ? "Linux armv8l" : "iPhone");
    t.after(() => session.close());
    await checkTerminal(session, engine);
  });
  const p = await open(browser, true, 390, 844);
  const marker = p.locator("html[data-bb-mobile-fit]");
  await t.test("resizing a touch screen applies and releases the styling", async () => {
    await marker.waitFor();
    assert.equal(await p.locator("html[data-mf-android-app]").count(),0);
    await p.setViewportSize({width: 768, height: 844});
    await marker.waitFor({state:"detached"});
    await p.setViewportSize({width: 767, height: 844});
    await marker.waitFor();
    await p.setViewportSize({width: 390, height: 844});
  });
  await t.test("two-line recent titles stay inside the host rows", () => checkRecents(p));
  if (/^thr_[a-z0-9]+$/.test(process.env.BB_THREAD_ID)) {
    if (engine === chromium) {
      await t.test("Android launcher Back, safe areas and short or multiline replies", async t => {
        const page = await open(browser, true, 390, 844, "Linux armv8l", "/threads/" + process.env.BB_THREAD_ID, true);
        t.after(() => page.close());
        await checkAndroid(page);
      });
    }
    await t.test("thread actions, file controls and the new tab launcher", async t => {
      const thread = await open(browser, true, 320, 568, undefined, "/threads/" + process.env.BB_THREAD_ID);
      t.after(() => thread.close());
      await checkThreadControls(thread);
    });
  }
  await t.test("drawer targets and collapse behaviour", () => checkDrawer(p));
  await t.test("prompt menu and editor focus", async () => {
    const plus = p.getByRole("button", { name: "Prompt actions", exact: true });
    await sized(plus);
    await sized(p.locator("[data-promptbox-submit-action]").first());
    await plus.tap();
    const menu = p.locator('[data-persistent-drawer-content][data-state="open"] [role="menuitem"]');
    await menu.first().waitFor();
    for (const item of await menu.all()) await sized(item);
    await p.keyboard.press("Escape");
    await p.locator('[data-promptbox-editor-content] [contenteditable="true"]').first().focus();
    assert.ok(await p.locator("[data-promptbox]:focus-within").count());
  });
  await t.test("reasoning labels, hit testing and scroll reachability on short screens", () => checkPicker(p));
});
