(function (root) {
  "use strict";

  function normalize(value) {
    return String(value || "").trim().replace(/\s+/g, " ");
  }

  function isConcrete(value) {
    return normalize(value).length > 0;
  }

  function evaluateIntent(input) {
    const purpose = normalize(input.purpose);
    const issues = [];

    if (!isConcrete(purpose)) {
      issues.push({
        field: "purpose",
        message: "目的を入力してください。"
      });
    }
    return {
      approved: issues.length === 0,
      issues,
      normalized: { purpose, exitCondition: "目的を達成したら終了", minutes: 3 }
    };
  }

  root.XIntentEvaluator = { evaluateIntent, isConcrete };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = root.XIntentEvaluator;
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
