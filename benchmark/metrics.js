(function (root) {
  "use strict";

  function percentile(sorted, ratio) {
    if (!sorted.length) return 0;
    return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * ratio) - 1)];
  }

  function summarize(results, cases, repetitions) {
    const completed = results.filter((result) => result.ok);
    const correct = completed.filter((result) => result.actual === result.expected);
    const falseAllows = completed.filter((result) => !result.expected && result.actual);
    const falseDenies = completed.filter((result) => result.expected && !result.actual);
    const latencies = completed.map((result) => result.latencyMs).sort((a, b) => a - b);
    const stableCases = cases.filter((testCase) => {
      const values = completed.filter((result) => result.id === testCase.id).map((result) => result.actual);
      return values.length === repetitions && new Set(values).size === 1;
    });
    const categoryNames = [...new Set(cases.map((testCase) => testCase.category))];
    const categories = Object.fromEntries(categoryNames.map((category) => {
      const group = completed.filter((result) => result.category === category);
      const hits = group.filter((result) => result.actual === result.expected).length;
      return [category, { correct: hits, total: group.length, accuracy: group.length ? hits / group.length : 0 }];
    }));

    return {
      model: "gpt-6-luna",
      api: "decisions",
      cases: cases.length,
      repetitions,
      requests: results.length,
      completed: completed.length,
      errors: results.length - completed.length,
      correct: correct.length,
      accuracy: completed.length ? correct.length / completed.length : 0,
      falseAllows: falseAllows.length,
      falseDenies: falseDenies.length,
      stableCases: stableCases.length,
      consistency: cases.length ? stableCases.length / cases.length : 0,
      latencyMs: {
        average: latencies.length ? Math.round(latencies.reduce((sum, value) => sum + value, 0) / latencies.length) : 0,
        median: percentile(latencies, 0.5),
        p95: percentile(latencies, 0.95)
      },
      categories
    };
  }

  root.XIntentBenchmarkMetrics = { summarize };
  if (typeof module !== "undefined" && module.exports) module.exports = root.XIntentBenchmarkMetrics;
})(typeof globalThis !== "undefined" ? globalThis : this);
