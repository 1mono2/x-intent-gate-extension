(function () {
  "use strict";

  const form = document.querySelector("#api-form");
  const input = document.querySelector("#api-key");
  const status = document.querySelector("#key-status");
  const removeButton = document.querySelector("#remove-key");

  function renderSavedState(saved) {
    input.value = "";
    input.placeholder = saved ? "保存済み" : "sk-…";
    status.textContent = saved ? "APIキーは保存されています。" : "APIキーはまだ保存されていません。";
    removeButton.hidden = !saved;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const apiKey = input.value.trim();
    if (!apiKey.startsWith("sk-") || apiKey.length < 20) {
      status.textContent = "OpenAIのAPIキーを確認してください。";
      input.focus();
      return;
    }
    chrome.storage.local.set({ openaiApiKey: apiKey }, () => renderSavedState(true));
  });

  removeButton.addEventListener("click", () => {
    if (!confirm("保存したAPIキーをこのブラウザーから削除しますか？")) return;
    chrome.storage.local.remove("openaiApiKey", () => renderSavedState(false));
  });

  chrome.storage.local.get("openaiApiKey", (data) => renderSavedState(Boolean(data.openaiApiKey)));
})();
