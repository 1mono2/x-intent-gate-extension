const test = require("node:test");
const assert = require("node:assert/strict");
const { evaluateIntent } = require("../src/evaluator.js");
const { buildRequest, parseDecision } = require("../src/llm-evaluator.js");

test("具体的な目的を承認し、3分に固定する", () => {
  const result = evaluateIntent({ purpose: "新製品の公式発表を確認する" });
  assert.equal(result.approved, true);
  assert.equal(result.normalized.minutes, 3);
});

test("空欄だけを端末内で拒否する", () => {
  assert.equal(evaluateIntent({ purpose: "" }).approved, false);
  assert.equal(evaluateIntent({ purpose: "なんとなくxxxっっx" }).approved, true);
});

test("Decisions APIへ許可と拒否の二択を要求する", () => {
  const request = buildRequest("DMを送る");
  assert.equal(request.model, "gpt-6-luna");
  assert.equal(request.input, "DMを送る");
  assert.equal(request.questions[0].type, "choice");
  assert.deepEqual(request.questions[0].choices.map(item => item.value), ["allow", "deny"]);
});

test("Lunaのallow判定を読み取る", () => {
  assert.equal(parseDecision({ answers: [{ type: "choice", name: "intent_decision", choice: "allow" }] }), true);
  assert.equal(parseDecision({ answers: [{ type: "choice", name: "intent_decision", choice: "deny" }] }), false);
  assert.throws(() => parseDecision({ answers: [] }));
  assert.throws(() => parseDecision({ answers: [{ type: "choice", name: "intent_decision", choice: "unknown" }] }));
});

test("短い検索・調査目的を許可し詳細を要求しない指示を送る", () => {
  for (const purpose of ["人を検索する", "ある人について調べる"]) {
    const request = buildRequest(purpose);
    assert.equal(request.input, purpose);
    assert.ok(request.questions[0].instructions.includes(`『${purpose}』`));
    assert.ok(request.questions[0].instructions.includes("記載は要求しません"));
  }
});
