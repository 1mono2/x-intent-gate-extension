importScripts("llm-evaluator.js");

const STAYFREE_DASHBOARD = "chrome-extension://elfaihghhjjoknimpccccmkioofjjfkf/dashboard.html#/";

function openStayFree() {
  chrome.tabs.create({ url: STAYFREE_DASHBOARD });
}

chrome.action.onClicked.addListener(openStayFree);

function getLocal(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

async function evaluateWithLuna(purpose) {
  const data = await getLocal("openaiApiKey");
  if (!data.openaiApiKey) return { ok: false, error: "missing_key" };

  const response = await fetch("https://api.openai.com/v1/decisions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${data.openaiApiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(globalThis.XIntentLlmEvaluator.buildRequest(purpose))
  });

  if (!response.ok) {
    const error = new Error(`OpenAI API: ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return { ok: true, allow: globalThis.XIntentLlmEvaluator.parseDecision(await response.json()) };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "openStayFree") {
    openStayFree();
    return undefined;
  }
  if (message?.type === "openOptions") {
    chrome.runtime.openOptionsPage();
    return undefined;
  }
  if (message?.type === "evaluateIntent") {
    evaluateWithLuna(message.purpose)
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, error: error.status === 401 ? "invalid_key" : "api_error" }));
    return true;
  }
  return undefined;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["history"], (data) => {
    if (!Array.isArray(data.history)) chrome.storage.local.set({ history: [] });
  });
});
