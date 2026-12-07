const { chromium } = require("@playwright/test");
const assert = require("node:assert/strict");

(async () => {
  const extensionPath = process.cwd();
  const context = await chromium.launchPersistentContext("", {
    headless: false,
    channel: "chromium",
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`
    ]
  });

  try {
    await context.route("https://x.com/**", (route) => route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body><h1>Xの試験用内容</h1></body></html>"
    }));
    const page = await context.newPage();
    await page.goto("https://x.com/");
    await page.locator("#xig-root").waitFor({ state: "visible" });
    assert.equal(await page.locator("html.xig-approved").count(), 0);
    assert.equal(await page.getByText("Xの試験用内容").isVisible(), false);
    console.log("extension smoke: gate visible before X content");

    const serviceWorker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
    const extensionId = new URL(serviceWorker.url()).host;
    const options = await context.newPage();
    await options.goto(`chrome-extension://${extensionId}/options/options.html`);
    await options.getByRole("heading", { name: "設定" }).waitFor({ state: "visible" });
    assert.equal(await options.locator("#api-key").getAttribute("type"), "password");
    await options.screenshot({ path: "test-results/options-desktop.png", fullPage: true });
    await options.setViewportSize({ width: 390, height: 844 });
    await options.screenshot({ path: "test-results/options-narrow.png", fullPage: true });
    console.log("extension smoke: API key settings visible and masked");
  } finally {
    await context.close();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
