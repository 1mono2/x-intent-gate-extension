(function () {
  const state = { history: [], activeSession: null };
  window.chrome = {
    storage: { local: {
      get(keys, callback) {
        const list = Array.isArray(keys) ? keys : [keys];
        callback(Object.fromEntries(list.map((key) => [key, state[key]])));
      },
      set(values, callback) { Object.assign(state, values); callback?.(); }
    } },
    runtime: {
      sendMessage(message, callback) {
        window.__runtimeMessage = message;
        if (message.type === "evaluateIntent") {
          const vague = /なんとなく|暇つぶし|ちょっと見る/.test(message.purpose);
          queueMicrotask(() => callback?.({ ok: true, allow: !vague }));
        }
      }
    }
  };
  window.__xigState = state;
})();
