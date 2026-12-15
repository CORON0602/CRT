const staffAccess = (() => {
  "use strict";
  const get = name => document.getElementById("staff-" + name);
  const dialog = get("dialog");
  const form = get("form");
  const current = get("current");
  const password = get("password");
  const repeat = get("repeat");
  const submit = get("submit");
  const cancel = get("cancel");
  const error = get("error");
  const idleMs = 5 * 60 * 1000;
  const signal = "crt.staff.changed";
  let session, expected, screen, idleTimer, countdown, onUnlock;
  let expires = 0, generation = 0;
  let busy = false;

  function invalidate() {
    generation++;
    session = undefined;
    storageStatus.clear();
    document.getElementById("migration-info").hidden = true;
    busy = false;
    clearTimeout(idleTimer);
    clearInterval(countdown);
    countdown = null;
    form.reset();
    get("progress").textContent = "";
    error.textContent = "";
  }

  function patient() {
    trainingDB.restrict(practiceMode.patient());
    invalidate();
    if (dialog.open) dialog.close();
    document.body.classList.remove("staff-locked");
  }

  function pauseTask() {
    if (!document.body.classList.contains("in-task") || document.querySelector("dialog[open]")) return;
    for (const id of ["stop", "rt-stop", "mem-stop", "exec-stop"]) {
      const button = document.getElementById(id);
      if (button.getClientRects().length) {
        button.click();
        break;
      }
    }
  }

  function waitUntil(until) {
    clearInterval(countdown);
    const update = () => {
      const seconds = Math.ceil((until - Date.now()) / 1000);
      submit.disabled = seconds > 0;
      error.textContent = seconds > 0 ? "連続して5回間違えました。あと" + seconds + "秒お待ちください。" : "";
      if (seconds <= 0) {
        clearInterval(countdown);
        countdown = null;
      }
    };
    countdown = setInterval(update, 500);
    update();
  }

  function show(mode, row) {
    screen = mode;
    expected = row?.salt;
    form.reset();
    error.textContent = "";
    const setup = mode === "setup";
    const login = mode === "login";
    get("title").textContent = setup ? "療法士用パスワードの設定" : login ? "療法士モードのロック解除" : "パスワードの変更";
    get("hint").textContent = login ? "このブラウザに設定した療法士用パスワードを入力してください。" :
      "12文字以上で設定します。紛失時はこの保存領域の記録を開けなくなります。院内で安全に管理してください。";
    if (setup || row?.version === 1) {
      get("hint").textContent += "　初回の認証に合わせて端末内の既存データを暗号化します。完了まで画面を開いてください。";
    }
    get("current-label").textContent = login ? "療法士用パスワード" : "現在のパスワード";
    current.closest("label").hidden = current.disabled = setup;
    get("new").hidden = password.disabled = repeat.disabled = login;
    submit.textContent = setup ? "設定して始める" : login ? "ロックを解除" : "変更して再ログイン";
    cancel.hidden = mode !== "change";
    cancel.disabled = submit.disabled = false;
    form.hidden = false;
    if (!dialog.open) dialog.showModal();
    if (row?.until > Date.now()) waitUntil(row.until);
    (setup ? password : current).focus();
  }

  function unavailable() {
    form.hidden = true;
    get("title").textContent = "認証を開始できません";
    get("hint").textContent = "他のCRTタブを閉じ、ブラウザの保存設定と空き容量を確認してから開き直してください。サイトデータは消去しないでください。";
  }

  async function lock() {
    if (practiceMode.locked()) return;
    invalidate();
    trainingDB.unlock(undefined);
    screen = "loading";
    const token = generation;
    if (dialog.open) dialog.close();
    for (const id of ["backup-dialog","mode-dialog","patient-confirm","history-view","history-dialog"]) {
      document.getElementById(id).close();
    }
    pauseTask();
    document.body.classList.add("staff-locked");
    form.hidden = true;
    get("title").textContent = "認証を準備中";
    get("hint").textContent = "";
    dialog.showModal();
    try {
      if (!window.crypto?.subtle) throw new Error("Web Crypto");
      const row = await staffCredentials.read();
      if (token === generation) show(row ? "login" : "setup",row);
    } catch {
      if (token === generation) unavailable();
    }
  }

  function activity() {
    if (!session) return;
    if (Date.now() >= expires) {
      lock();
      return;
    }
    expires = Date.now() + idleMs;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(lock, idleMs);
  }

  function allowed() {
    if (session && Date.now() >= expires) lock();
    return !!session && !practiceMode.locked();
  }

  function cancelChange() {
    if (busy || screen !== "change") return;
    generation++;
    clearInterval(countdown);
    countdown = null;
    form.reset();
    dialog.close();
  }

  dialog.oncancel = event => {
    event.preventDefault();
    cancelChange();
  };
  cancel.onclick = cancelChange;
  get("lock").onclick = () => { if (session) lock(); };
  get("change").onclick = () => {
    if (allowed()) show("change", {salt:session});
  };

  form.onsubmit = async event => {
    event.preventDefault();
    if (busy || submit.disabled || !dialog.open || form.hidden || practiceMode.locked()) return;
    const next = screen === "login" ? "" : password.value.normalize("NFC");
    if (screen !== "login") {
      if (Array.from(next.trim()).length < 12) {
        error.textContent = "前後の空白を除いて12文字以上にしてください。";
        password.focus();
        return;
      }
      if (next !== repeat.value.normalize("NFC")) {
        error.textContent = "確認用のパスワードが一致しません。";
        repeat.value = "";
        repeat.focus();
        return;
      }
      if (screen === "change" && current.value.normalize("NFC") === next) {
        error.textContent = "現在と異なるパスワードを入力してください。";
        return;
      }
    }
    const token = generation;
    busy = submit.disabled = cancel.disabled = true;
    error.textContent = "";
    try {
      get("progress").textContent = screen === "change" ? "保存用の鍵を更新中…" : "認証と保存データの確認中…";
      const result = await staffCredentials.verify(expected, current.value, next);
      if (token !== generation) return;
      current.value = "";
      if (result.changed) return lock();
      if (!result.ok) {
        if (result.until && screen === "change") return lock();
        if (result.until) waitUntil(result.until);
        else error.textContent = "パスワードを確認してください。あと" + (5-result.failures) + "回で30秒間停止します。";
        current.focus();
        return;
      }
      if (next) {
        try { localStorage.setItem(signal, result.salt); } catch { /* Recheck on focus. */ }
      }
      if (screen === "change") return lock();
      trainingDB.unlock(result.key);
      if (result.migrated?.patients) {
        const note = document.getElementById("migration-info");
        note.textContent = "暗号化が完了しました。患者 " + result.migrated.patients +
          "人・履歴 " + result.migrated.sessions + "件を移行しました。";
        note.hidden = false;
      }
      session = result.salt;
      expires = Date.now() + idleMs;
      form.reset();
      dialog.close();
      document.body.classList.remove("staff-locked");
      activity();
      onUnlock();
    } catch {
      if (token === generation) error.textContent = "認証または暗号化処理を完了できませんでした。サイトデータを消去せず、空き容量を確認して再試行してください。";
    } finally {
      if (token === generation) {
        get("progress").textContent = "";
        busy = cancel.disabled = false;
        if (!countdown) submit.disabled = false;
      }
    }
  };

  function init(callback) {
    onUnlock = callback;
    for (const name of ["pointerdown","keydown","wheel","touchstart","input"]) {
      document.addEventListener(name, activity, {capture:true, passive:true});
    }
    window.addEventListener("storage", event => {
      if (event.key === signal || event.key === null) lock();
    });
    window.addEventListener("pagehide", () => { if (session) lock(); });
    window.addEventListener("focus", async () => {
      if (!allowed()) return;
      const token = generation;
      try {
        const row = await staffCredentials.read();
        if (token === generation && row?.salt !== session) lock();
      } catch {
        if (token === generation) lock();
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && session && Date.now() >= expires) lock();
    });
    if (practiceMode.locked()) patient();
    else lock();
  }

  return { init, allowed, lock, patient };
})();
