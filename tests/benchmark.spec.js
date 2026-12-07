const { test, expect } = require("@playwright/test");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let requestIndex = 0;
    globalThis.chrome = {
      runtime: {
        sendMessage(_message, callback) {
          const allow = requestIndex % 40 < 20;
          requestIndex += 1;
          setTimeout(() => callback({ ok: true, allow }), 1);
        }
      },
      storage: { local: { set: async () => undefined } }
    };
  });
});

for (const [name, viewport] of [
  ["desktop", { width: 1280, height: 800 }],
  ["narrow", { width: 390, height: 844 }]
]) {
  test(`${name}幅のベンチマーク集計画面`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/benchmark/index.html?autorun=1");
    await expect(page).toHaveTitle(/Luna完了 100\.0%/);
    await expect(page.locator("#summary")).toContainText("正解率100.0%");
    await expect(page.locator("#failures")).toContainText("誤判定とエラーはありません");
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth);
    expect(bodyWidth).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: test.info().outputPath(`benchmark-${name}.png`), fullPage: true });
  });
}
