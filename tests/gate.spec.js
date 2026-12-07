const { test, expect } = require("@playwright/test");
const path = require("node:path");

test("Lunaが拒否した入力に具体化を促す", async ({ page }) => {
  await page.goto("/tests/harness.html");
  await page.getByRole("textbox", { name: "Xを開く目的" }).fill("なんとなく");
  await page.getByRole("button", { name: "開く", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("具体的");
  await expect(page.locator("html")).not.toHaveClass(/xig-approved/);
});

test("意味のない文字を足した入力もLuna判定へ送る", async ({ page }) => {
  await page.goto("/tests/harness.html");
  await page.getByRole("textbox", { name: "Xを開く目的" }).fill("なんとなくxxxっっx");
  await page.getByRole("button", { name: "開く", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("具体的");
  const message = await page.evaluate(() => window.__runtimeMessage);
  expect(message).toEqual({ type: "evaluateIntent", purpose: "なんとなくxxxっっx" });
});

test("具体的な入力を承認し、残り時間と終了操作を表示する", async ({ page }) => {
  await page.goto("/tests/harness.html");
  await page.getByRole("textbox", { name: "Xを開く目的" }).fill("公式発表の一次情報を確認する");
  await page.getByRole("button", { name: "開く", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/xig-approved/);
  await expect(page.locator("#fake-x")).toBeVisible();
  await expect(page.locator("#xig-timer")).toContainText("残り 2:");
  await page.locator("#xig-timer").getByRole("button", { name: "終了" }).click();
  await expect(page.getByRole("heading", { name: "Xを開く目的は？" })).toBeVisible();
  await expect(page.getByText("利用を終了しました", { exact: false })).toHaveCount(0);
  await page.screenshot({ path: path.join("test-results", "gate-manual-end.png"), fullPage: true });
  const history = await page.evaluate(() => window.__xigState.history);
  expect(history[0].status).toBe("completed");
});

test("拡張機能との接続が切れても再読み込みを案内する", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/tests/harness.html");
  await page.getByRole("textbox", { name: "Xを開く目的" }).fill("DMを送る");
  await page.evaluate(() => { delete chrome.runtime; });
  const submit = page.getByRole("button", { name: "開く", exact: true });
  await submit.click();
  await expect(submit).toBeEnabled();
  await expect(page.getByRole("alert")).toContainText("再読み込みしてください");
  await expect(page.locator("html")).not.toHaveClass(/xig-approved/);
  await page.screenshot({ path: path.join("test-results", "gate-disconnected.png") });
  expect(errors).toEqual([]);
});

test("日次集計の導線からStayFreeを開くよう依頼する", async ({ page }) => {
  await page.goto("/tests/harness.html");
  await page.getByRole("button", { name: "日次集計を見る" }).click();
  const message = await page.evaluate(() => window.__runtimeMessage);
  expect(message).toEqual({ type: "openStayFree" });
});

test("X側のスタイルがあっても開くボタンを中央配置する", async ({ page }) => {
  await page.goto("/tests/harness.html");
  await page.addStyleTag({ content: '#xig-root button { justify-content: flex-start; text-align: left; }' });
  const button = page.getByRole("button", { name: "開く", exact: true });
  await expect(button).toHaveCSS("justify-content", "center");
  await expect(button).toHaveCSS("text-align", "center");
});

test("別タブが承認状態を消した場合も期限後に確認画面へ戻る", async ({ page }) => {
  await page.goto("/tests/harness.html");
  await page.getByRole("textbox", { name: "Xを開く目的" }).fill("公式発表の一次情報を確認する");
  await page.getByRole("button", { name: "開く", exact: true }).click();
  await page.evaluate(() => {
    window.__xigState.activeSession.expiresAt = Date.now() + 50;
    window.__xigState.activeSession = null;
  });
  await expect(page.getByRole("heading", { name: "Xを開く目的は？" })).toBeVisible({ timeout: 2000 });
  await expect(page.getByText("予定時間になりました", { exact: false })).toHaveCount(0);
  await page.screenshot({ path: path.join("test-results", "gate-expired.png"), fullPage: true });
});

for (const viewport of [{ name: "desktop", width: 1440, height: 900 }, { name: "narrow", width: 390, height: 844 }]) {
  test(`${viewport.name}幅の確認画面`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/tests/harness.html");
    await expect(page.locator("#xig-root")).toBeVisible();
    await page.screenshot({ path: path.join("test-results", `gate-${viewport.name}.png`), fullPage: true });
  });
}
