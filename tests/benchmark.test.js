const test = require("node:test");
const assert = require("node:assert/strict");
const cases = require("../benchmark/cases.js");
const { summarize } = require("../benchmark/metrics.js");

test("ベンチマークは許可20例と拒否20例を重複なく含む", () => {
  assert.equal(cases.length, 40);
  assert.equal(cases.filter((item) => item.expected).length, 20);
  assert.equal(cases.filter((item) => !item.expected).length, 20);
  assert.equal(new Set(cases.map((item) => item.id)).size, 40);
  assert.equal(new Set(cases.map((item) => item.purpose)).size, 40);
});

test("集計は誤許可、誤拒否、再現性、応答時間を計算する", () => {
  const sampleCases = cases.slice(0, 2).concat(cases.slice(20, 22));
  const results = sampleCases.flatMap((item, index) => [
    { ...item, ok: true, actual: index % 2 === 0 ? item.expected : !item.expected, latencyMs: 100 },
    { ...item, ok: true, actual: index % 2 === 0 ? !item.expected : item.expected, latencyMs: 200 }
  ]);
  const metrics = summarize(results, sampleCases, 2);
  assert.equal(metrics.accuracy, 0.5);
  assert.equal(metrics.falseAllows, 2);
  assert.equal(metrics.falseDenies, 2);
  assert.equal(metrics.consistency, 0);
  assert.equal(metrics.latencyMs.median, 100);
  assert.equal(metrics.latencyMs.p95, 200);
});
