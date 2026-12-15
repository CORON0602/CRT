const practiceMode = (() => {
  "use strict";
  const get = id => document.getElementById(id);
  const dialog = get("mode-dialog");
  const form = get("mode-form");
  const select = get("assigned-search");
  const pin = get("mode-pin");
  const repeat = get("mode-repeat");
  const storageKey = "crt.practice.lock.v1";
  const returns = ["return", "mem-return", "rt-return", "exec-return"];
  const originalText = new Map();
  let categoryId;
  let assignment;
  let lock = null;
  let render;
  let pending = false;
  let proposal;

  function category(id) {
    categoryId = id;
    get("assigned-label").hidden = id !== "attention";
  }

  function currentTask() {
    if (categoryId === "attention") {
      const task = searchTasks.find(item => item.id === select.value);
      const settings = searchSettings.get(task);
      const text = task.sequence ? "1から" + settings.side ** 2 + "まで順番に押してください。" :
        "「" + settings.symbol + "」をすべて押してください。";
      return { search:task, name: task.name, text, start: () => searchExercise.start(task, settings) };
    }
    if (categoryId === "spatial-neglect") {
      const settings = scanningTask.read();
      return {
        search:scanningTask.task, name: scanningTask.task.name, text: "「" + settings.symbol + "」をすべて押してください。",
        start: () => searchExercise.start(scanningTask.task, settings)
      };
    }
    if (categoryId === "memory" || categoryId === "working-memory") {
      const mode = memoryRounds.modes.find(item => item.id === memoryTask.form.elements.mode.value);
      return { name: mode.name, text: get("mem-rule").textContent, start: () => memoryTask.start(mode) };
    }
    if (categoryId === "executive") {
      return { name: executiveTask.form.elements.exerciseKind.selectedOptions[0].textContent,
        text: get("exec-help").textContent, start: executiveTask.start };
    }
    return { name: reactionTask.form.elements.kind.selectedOptions[0].textContent,
      text: get("rt-rule").textContent + "。「＋」の間は待ち、●が出たときだけ枠内を押してください。", start: reactionTask.start };
  }

  function settingsText(task) {
    if (categoryId === "attention" || categoryId === "spatial-neglect") {
      const scan = categoryId === "spatial-neglect";
      const options = sessionPurpose.search(scan ? scanningTask.read() : searchSettings.get(searchTasks.find(item => item.id === select.value)));
      const size = { small: "小", normal: "中", large: "大" };
      const parts = [
        options.side + "×" + options.side,
        options.symbol ? options.symbol + " " + options.amount + "個" : task.text,
        "大きさ " + size[options.size],
        options.layout === "regular" ? "整列" : "不規則",
        options.seconds ? options.seconds + "秒" : "時間制限なし",
        options.feedback ? "正誤表示あり" : "正誤表示なし",
        options.remaining ? "残り個数あり" : "残り個数なし"
      ];
      if (scan) parts.push(...scanningTask.conditions(options).map(pair => pair.join(" ")));
      return parts.join("　");
    }
    const activeForm = document.querySelector("#detail form:not([hidden])");
    return Array.from(activeForm.querySelectorAll("select")).filter(field =>
      !field.closest("[hidden]") && !["mode", "exerciseKind", "kind"].includes(field.name)
    ).map(field => {
      const label = field.closest("label").cloneNode(true);
      label.querySelector("select").remove();
      return label.textContent.trim() + " " + field.selectedOptions[0].textContent;
    }).join("　");
  }

  function protectSettings(active) {
    for (const id of ["home","detail","patient-bar"]) get(id).inert = active;
  }

  function captureSettings() {
    const target = categoryId === "executive" ? executiveTask.form :
      ["memory","working-memory"].includes(categoryId) ? memoryTask.form :
      ["attention","spatial-neglect"].includes(categoryId) ? null : reactionTask.form;
    return target && {target, values:Object.fromEntries(new FormData(target))};
  }

  // Reapply only the assigned controls, including on the task's retry path.
  function prepare(target) {
    if (!lock) return staffAccess.allowed();
    const settings = assignment?.settings;
    if (!settings || settings.target !== target || stored() !== lock) return false;
    for (const [name,value] of Object.entries(settings.values)) {
      const field = target.elements.namedItem(name);
      if (field) field.value = value;
      if (!field || field.value !== value) {
        assignment = null;
        ready();
        return false;
      }
    }
    return true;
  }

  function ready() {
    protectSettings(true);
    staffAccess.patient();
    for (const task of [executiveTask, memoryTask, reactionTask, searchExercise]) task.close();
    document.body.classList.add("assigned");
    document.body.dataset.controls = assignment?.side || "standard";
    get("home").hidden = true;
    get("detail").hidden = true;
    get("practice").hidden = false;
    get("mode-label").textContent = "患者モード";
    get("practice-title").textContent = assignment?.name ?? "療法士を呼んでください";
    get("practice-instruction").textContent = assignment?.text ?? "訓練を再開するには、療法士の操作が必要です。";
    get("practice-start").textContent = sessionPurpose.evaluating() ? "課題を始める" : "訓練を始める";
    get("practice-start").hidden = !assignment;
    document.title = "患者モード | CRT";
    get("practice-title").focus();
    window.scrollTo(0, 0);
  }

  function simplify(container, result) {
    container.querySelector(".simple-result")?.remove();
    if (!lock) return;
    const summary = document.createElement("p");
    summary.className = "simple-result";
    const score = result.result;
    let text;
    if (result.cells) text = "見つけた数　" + score.correct + " / " + (score.correct + score.missed);
    else if (result.options.kind) text = "正しく押せた数　" + score.hits + " / " + (score.hits + score.misses);
    else text = "正解した数　" + (score.complete ?? score.correct) + " / " + score.count;
    summary.textContent = result.reason === "途中終了" ? "ここまでで終わります。" : sessionPurpose.evaluating() ? "お疲れさまでした。" : text;
    container.querySelector("h1").after(summary);
    const button = container.querySelector("button.secondary");
    if (!originalText.has(button)) originalText.set(button, button.textContent);
    button.textContent = "終わる";
  }

  async function digest(value, salt) {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey("raw", encoder.encode(value), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({
      name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 300000
    }, key, 256);
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  }

  function stored() {
    try { return localStorage.getItem(storageKey); }
    catch { return null; }
  }

  function prompt() {
    if (!lock && !staffAccess.allowed()) return;
    form.reset();
    get("mode-error").textContent = "";
    get("mode-heading").textContent = lock ? "療法士モードに戻る" : "患者モードに切り替える";
    get("mode-setup").hidden = !!lock;
    repeat.required = !lock;
    get("mode-apply").textContent = lock ? "解除する" : "切り替える";
    if (lock) {
      get("mode-caption").textContent = "PINまたは12桁の復帰コードを入力し、次の画面で療法士用パスワードを入力してください。";
    } else {
      const target = get("patient-select").selectedOptions[0].textContent;
      proposal = { ...currentTask(), settings:captureSettings(), patient: get("patient-select").value };
      get("mode-caption").textContent = target + "　／　" + sessionPurpose.title() + "　／　" + proposal.name + "　" + settingsText(proposal);
      get("mode-backup").textContent = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n % 10).join("");
    }
    dialog.showModal();
    pin.focus();
  }

  function leave() {
    protectSettings(false);
    assignment = null;
    lock = null;
    get("practice").hidden = true;
    document.body.classList.remove("assigned");
    delete document.body.dataset.controls;
    get("mode-label").textContent = "療法士モード";
    for (const [button, text] of originalText) button.textContent = text;
    originalText.clear();
    document.querySelectorAll(".simple-result").forEach(item => item.remove());
    history.replaceState(null, "", location.href.split("#")[0]);
    render();
  }

  function sync() {
    const next = stored();
    if (next === lock) return;
    for (const open of document.querySelectorAll("dialog[open]")) open.close();
    assignment = null;
    lock = next;
    if (lock) ready();
    else leave();
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (pending) return;
    const value = pin.value;
    const error = get("mode-error");
    if (!lock && (!/^[0-9]{4,8}$/.test(value) || value !== repeat.value)) {
      error.textContent = "同じ4〜8桁の数字を2回入力してください。";
      return;
    }
    pending = true;
    get("mode-apply").disabled = true;
    get("mode-cancel").disabled = true;
    const side = get("control-side").value;
    const before = lock;
    try {
      if (lock) {
        const saved = JSON.parse(lock);
        const hash = await digest(value, saved.salt);
        if (!dialog.open || stored() !== before) return;
        if (hash !== saved.pin && hash !== saved.backup) {
          error.textContent = "PINまたは復帰コードを確認してください。";
          pin.value = "";
          pin.focus();
          return;
        }
        localStorage.removeItem(storageKey);
        dialog.close();
        leave();
      } else {
        const salt = Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
        const [hash, backup] = await Promise.all([digest(value, salt), digest(get("mode-backup").textContent, salt)]);
        if (!dialog.open || stored() !== before) return;
        if (!staffAccess.allowed() || !proposal || proposal.patient !== get("patient-select").value) {
          error.textContent = "患者IDを再確認し、設定画面からやり直してください。";
          return;
        }
        const next = JSON.stringify({ salt, pin: hash, backup });
        const selected = proposal;
        localStorage.setItem(storageKey, next);
        lock = next;
        assignment = { ...selected, side };
        dialog.close();
        ready();
      }
    } catch {
      error.textContent = "モードを切り替えられません。ブラウザの保存設定と実行環境を確認してください。";
    } finally {
      pending = false;
      get("mode-apply").disabled = false;
      get("mode-cancel").disabled = false;
    }
  };

  function init(renderPage) {
    render = renderPage;
    select.replaceChildren(...searchTasks.map(task => new Option(task.name, task.id)));
    get("handoff-open").onclick = prompt;
    get("practice-unlock").onclick = prompt;
    get("practice-start").onclick = () => {
      if (!lock || !assignment || stored() !== lock || get("practice").hidden) return;
      get("practice").hidden = true;
      assignment.start();
    };
    get("mode-cancel").onclick = () => dialog.close();
    dialog.oncancel = event => { if (pending) event.preventDefault(); };
    dialog.onclose = () => {
      if (dialog.open) return;
      proposal = null;
      form.reset();
      get("mode-backup").textContent = "";
      get("mode-caption").textContent = "";
    };
    document.addEventListener("click", event => {
      if (!lock || !returns.includes(event.target.id)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      ready();
    }, true);
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", sync);
    sync();
  }

  function allowSearch(task) {
    return lock ? (assignment?.search === task && stored() === lock) : staffAccess.allowed();
  }

  return { allowSearch, prepare, category, init, simplify, locked: () => !!lock, patient: () => assignment?.patient };
})();
