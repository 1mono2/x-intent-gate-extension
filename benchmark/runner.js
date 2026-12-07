(function () {
  "use strict";

  const repetitions = 2;
  const cases = globalThis.XIntentBenchmarkCases;
  const summarize = globalThis.XIntentBenchmarkMetrics.summarize;
  const runButton = document.querySelector("#run");
  const downloadButton = document.querySelector("#download");
  const progress = document.querySelector("#progress");
  const summaryNode = document.querySelector("#summary");
  const failuresNode = document.querySelector("#failures");
  let latestReport = null;

  function sendMessage(message) {
    return new Promise((resolve) => chrome.runtime.sendMessage(message, resolve));
  }

  function percentage(value) {
    return `${(value * 100).toFixed(1)}%`;
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function render(report) {
    const metrics = report.metrics;
    const items = [
      ["正解率", percentage(metrics.accuracy)],
      ["再現性", percentage(metrics.consistency)],
      ["誤許可", String(metrics.falseAllows)],
      ["誤拒否", String(metrics.falseDenies)],
      ["中央値", `${metrics.latencyMs.median} ms`],
      ["95%点", `${metrics.latencyMs.p95} ms`],
      ["APIエラー", String(metrics.errors)],
      ["完了", `${metrics.completed}/${metrics.requests}`]
    ];
    summaryNode.innerHTML = items.map(([label, value]) => (
      `<div class="metric">${label}<strong>${value}</strong></div>`
    )).join("");

    const failures = report.results.filter((result) => !result.ok || result.actual !== result.expected);
    failuresNode.innerHTML = failures.length
      ? failures.map((result) => `<tr>
          <td><strong>${escapeHtml(result.id)}</strong><br>${escapeHtml(result.purpose)}</td>
          <td>${result.expected ? "許可" : "拒否"}</td>
          <td>${result.ok ? (result.actual ? "許可" : "拒否") : escapeHtml(result.error)}</td>
          <td>${result.latencyMs} ms</td>
        </tr>`).join("")
      : '<tr><td colspan="4" class="empty">誤判定とエラーはありません。</td></tr>';
  }

  async function run() {
    runButton.disabled = true;
    downloadButton.hidden = true;
    summaryNode.innerHTML = "";
    failuresNode.innerHTML = '<tr><td colspan="4" class="empty">実行中です。</td></tr>';
    const results = [];
    const total = cases.length * repetitions;

    for (let repetition = 1; repetition <= repetitions; repetition += 1) {
      for (const testCase of cases) {
        progress.textContent = `${results.length + 1}/${total} を判定中`;
        document.title = `Luna ${results.length + 1}/${total}`;
        const startedAt = performance.now();
        let response;
        try {
          response = await sendMessage({ type: "evaluateIntent", purpose: testCase.purpose });
        } catch (_error) {
          response = { ok: false, error: "runtime_error" };
        }
        results.push({
          ...testCase,
          repetition,
          ok: Boolean(response?.ok),
          actual: response?.ok ? Boolean(response.allow) : null,
          error: response?.ok ? null : response?.error || "unknown_error",
          latencyMs: Math.round(performance.now() - startedAt)
        });
      }
    }

    latestReport = {
      generatedAt: new Date().toISOString(),
      metrics: summarize(results, cases, repetitions),
      results
    };
    await chrome.storage.local.set({ benchmarkLastRun: latestReport });
    render(latestReport);
    progress.textContent = `${total}件の判定が完了しました。`;
    document.title = `Luna完了 ${percentage(latestReport.metrics.accuracy)} / 誤許可${latestReport.metrics.falseAllows}`;
    runButton.disabled = false;
    downloadButton.hidden = false;

    if (new URLSearchParams(location.search).has("download")) downloadButton.click();
  }

  runButton.addEventListener("click", run);
  downloadButton.addEventListener("click", () => {
    if (!latestReport) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(latestReport, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `luna-benchmark-${latestReport.generatedAt.replaceAll(":", "-")}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  });

  if (new URLSearchParams(location.search).has("autorun")) run();
})();
