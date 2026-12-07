(function () {
  "use strict";

  const SESSION_KEY = "activeSession";
  const HISTORY_KEY = "history";
  let timerId = null;
  let gateNode = null;
  let timerNode = null;
  let initialized = false;

  const storage = {
    get(keys) { return new Promise((resolve) => chrome.storage.local.get(keys, resolve)); },
    set(values) { return new Promise((resolve) => chrome.storage.local.set(values, resolve)); }
  };

  function sendMessage(message) {
    const unavailable = { ok: false, error: "extension_unavailable" };
    return new Promise((resolve) => {
      try {
        const runtime = globalThis.chrome?.runtime;
        if (!runtime?.sendMessage) {
          resolve(unavailable);
          return;
        }
        runtime.sendMessage(message, (response) => {
          resolve(runtime.lastError ? unavailable : response);
        });
      } catch {
        resolve(unavailable);
      }
    });
  }

  function nowIso() { return new Date().toISOString(); }
  function makeId() { return `${Date.now()}-${Math.random().toString(16).slice(2)}`; }

  async function updateHistory(session, status, outcome) {
    const data = await storage.get(HISTORY_KEY);
    const history = Array.isArray(data[HISTORY_KEY]) ? data[HISTORY_KEY] : [];
    const index = history.findIndex((item) => item.id === session.id);
    const entry = {
      id: session.id,
      purpose: session.purpose,
      exitCondition: session.exitCondition,
      minutes: session.minutes,
      startedAt: session.startedAt,
      endedAt: status === "active" ? null : nowIso(),
      status,
      outcome,
      bypassed: Boolean(session.bypassed)
    };
    if (index >= 0) history[index] = { ...history[index], ...entry };
    else history.unshift(entry);
    await storage.set({ [HISTORY_KEY]: history.slice(0, 500) });
  }

  async function expire(session) {
    const data = await storage.get(SESSION_KEY);
    const activeSession = data[SESSION_KEY];
    if (activeSession && activeSession.id !== session.id && Number(activeSession.expiresAt) > Date.now()) {
      showTimer(activeSession);
      return;
    }
    if (activeSession?.id === session.id) {
      await updateHistory(session, "expired", "予定時間が終了");
      await storage.set({ [SESSION_KEY]: null });
    }
    showGate();
  }

  function remove(id) { document.getElementById(id)?.remove(); }

  function showTimer(session) {
    gateNode = null;
    remove("xig-root");
    document.documentElement.classList.add("xig-approved");
    let timer = document.getElementById("xig-timer");
    if (!timer) {
      timer = document.createElement("aside");
      timer.id = "xig-timer";
      timer.setAttribute("aria-live", "polite");
      timer.innerHTML = '<span data-xig-remaining></span><button type="button">終了</button>';
      timer.querySelector("button").addEventListener("click", async () => {
        clearInterval(timerId);
        await updateHistory(session, "completed", "手動で終了");
        await storage.set({ [SESSION_KEY]: null });
        showGate();
      });
      document.body.appendChild(timer);
    }
    timerNode = timer;

    const tick = () => {
      const remaining = session.expiresAt - Date.now();
      if (remaining <= 0) {
        clearInterval(timerId);
        expire(session);
        return;
      }
      const totalSeconds = Math.ceil(remaining / 1000);
      const minutes = Math.floor(totalSeconds / 60);
      const seconds = String(totalSeconds % 60).padStart(2, "0");
      timer.querySelector("[data-xig-remaining]").textContent = `残り ${minutes}:${seconds}`;
    };
    tick();
    clearInterval(timerId);
    timerId = setInterval(tick, 1000);
  }

  async function startSession(values, bypassed) {
    const startedAt = nowIso();
    const session = {
      id: makeId(),
      purpose: values.purpose,
      exitCondition: values.exitCondition,
      minutes: values.minutes,
      startedAt,
      expiresAt: Date.now() + values.minutes * 60 * 1000,
      bypassed: Boolean(bypassed)
    };
    await storage.set({ [SESSION_KEY]: session });
    await updateHistory(session, "active", bypassed ? "緊急回避で利用中" : "利用中");
    showTimer(session);
  }

  function gateMarkup() {
    return `<main class="xig-shell"><section class="xig-card" aria-labelledby="xig-title">
      <h1 id="xig-title">Xを開く目的は？</h1>
      <form id="xig-form" novalidate>
        <label class="xig-field"><input name="purpose" aria-label="Xを開く目的" autocomplete="off" placeholder="例：公式発表を確認する"><span class="xig-hint" data-error="purpose"></span></label>
        <button class="xig-primary" type="submit">開く</button>
        <p class="xig-feedback" id="xig-feedback" role="alert"></p>
      </form>
      <div class="xig-actions"><button class="xig-link" id="xig-history" type="button">日次集計を見る</button></div>
    </section></main>`;
  }

  function showGate() {
    clearInterval(timerId);
    timerNode = null;
    remove("xig-timer");
    document.documentElement.classList.remove("xig-approved");
    let root = document.getElementById("xig-root");
    if (!root) {
      root = document.createElement("div");
      root.id = "xig-root";
      document.body.appendChild(root);
    }
    gateNode = root;
    root.innerHTML = gateMarkup();

    const form = root.querySelector("#xig-form");
    const feedback = root.querySelector("#xig-feedback");
    const reconnectMessage = "拡張機能に接続できません。Xのタブを再読み込みしてください。";
    async function requestNavigation(type) {
      const response = await sendMessage({ type });
      if (response?.error === "extension_unavailable") feedback.textContent = reconnectMessage;
    }
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      const result = globalThis.XIntentEvaluator.evaluateIntent(values);
      root.querySelectorAll("input").forEach((input) => input.removeAttribute("aria-invalid"));
      root.querySelectorAll("[data-error]").forEach((node) => node.classList.remove("xig-error"));
      if (!result.approved) {
        for (const issue of result.issues) {
          const input = form.elements[issue.field];
          input?.setAttribute("aria-invalid", "true");
          const hint = root.querySelector(`[data-error="${issue.field}"]`);
          if (hint) { hint.textContent = issue.message; hint.classList.add("xig-error"); }
        }
        root.querySelector("#xig-feedback").textContent = "目的をもう少し具体的にすると開けます。";
        form.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
      const submitButton = form.querySelector("button[type=submit]");
      submitButton.disabled = true;
      submitButton.textContent = "確認中…";
      const decision = await sendMessage({ type: "evaluateIntent", purpose: result.normalized.purpose });
      submitButton.disabled = false;
      submitButton.textContent = "開く";
      if (!decision?.ok) {
        if (decision?.error === "missing_key") {
          feedback.innerHTML = 'APIキーが必要です。<button class="xig-inline-link" id="xig-open-options" type="button">設定</button>';
          root.querySelector("#xig-open-options").addEventListener("click", () => requestNavigation("openOptions"));
        } else if (decision?.error === "invalid_key") {
          feedback.innerHTML = 'APIキーを確認してください。<button class="xig-inline-link" id="xig-open-options" type="button">設定</button>';
          root.querySelector("#xig-open-options").addEventListener("click", () => requestNavigation("openOptions"));
        } else if (decision?.error === "extension_unavailable") {
          feedback.textContent = reconnectMessage;
        } else {
          feedback.textContent = "判定できませんでした。もう一度お試しください。";
        }
        return;
      }
      if (!decision.allow) {
        root.querySelector("#xig-feedback").textContent = "目的をもう少し具体的にしてください。";
        form.elements.purpose.setAttribute("aria-invalid", "true");
        form.elements.purpose.focus();
        return;
      }
      await startSession(result.normalized, false);
    });

    root.querySelector("#xig-history").addEventListener("click", () => requestNavigation("openStayFree"));
    form.elements.purpose.focus();
  }

  async function initialize() {
    const data = await storage.get(SESSION_KEY);
    const session = data[SESSION_KEY];
    if (session && Number(session.expiresAt) > Date.now()) showTimer(session);
    else {
      if (session) await expire(session);
      else showGate();
    }
  }

  function initializeOnce() {
    if (initialized || !document.body) return;
    initialized = true;
    initialize();
  }

  const mountObserver = new MutationObserver(() => {
    if (!document.body) return;
    initializeOnce();
    if (!document.documentElement.classList.contains("xig-approved") && gateNode && !gateNode.isConnected) {
      document.body.appendChild(gateNode);
    }
    if (document.documentElement.classList.contains("xig-approved") && timerNode && !timerNode.isConnected) {
      document.body.appendChild(timerNode);
    }
  });
  mountObserver.observe(document.documentElement, { childList: true, subtree: true });

  if (document.body) initializeOnce();
  else document.addEventListener("DOMContentLoaded", initializeOnce, { once: true });
})();
