const trainingHistory = (() => {
  "use strict";
  const get = id => document.getElementById(id);
  const select = get("patient-select");
  const info = get("patient-info");
  const dialog = get("history-dialog");
  const patient = get("history-patient");
  const task = get("history-task");
  const list = get("history-list");
  const count = get("history-count");
  const confirm = get("patient-confirm");
  const code = id => "CRT-" + String(id).padStart(6, "0");
  const dateTime = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "medium" });
  const dateKey = new Intl.DateTimeFormat("sv-SE");
  let attempt, registeredAt;
  let registrations = new Map();
  let entries = [];
  let revision = 0;
  let action;

  function element(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
  }

  function selection() {
    info.textContent = select.value ? code(select.value) + " に終了時の結果を自動保存します。" :
      "記録する場合は開始前に患者IDを選択してください。";
  }

  async function refresh(preferred = select.value) {
    const {people} = await trainingDB.overview();
    registrations = new Map(people.map(row => [row.id,row.created]));
    const ids = [...registrations.keys()];
    const options = () => ids.map(id => new Option(code(id), id));
    select.replaceChildren(new Option("お試し（保存なし）", ""), ...options());
    select.value = ids.includes(Number(preferred)) ? preferred : "";
    select.disabled = false;
    get("patient-new").disabled = false;
    get("history-open").disabled = !ids.length;
    const previous = patient.value;
    patient.replaceChildren(...options());
    if (ids.includes(Number(previous))) patient.value = previous;
    selection();
  }

  function begin() {
    const patientId = practiceMode.locked() ? practiceMode.patient() : select.value;
    if (!patientId) {
      attempt = null;
      return;
    }
    registeredAt = registrations.get(Number(patientId));
    attempt = {
      purpose: sessionPurpose.current(), patient: Number(patientId), started: Date.now(),
      attempt: Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-")
    };
  }

  function pairs(id) {
    return Array.from(get(id).children, row => [row.querySelector("dt").textContent, row.querySelector("dd").textContent]);
  }

  const pending = new Map();
  const retryButton = get("pending-retry");
  let retrying = false;
  function warnBeforeExit(event) {
    event.preventDefault();
    event.returnValue = "";
  }

  function updatePending() {
    const failed = [...pending.values()].filter(item => !item.writing);
    get("pending-results").hidden = !failed.length && !retrying;
    get("pending-count").textContent = retrying ? "未保存の結果を保存中…" :
      failed.length + "件の結果が未保存です。この画面を閉じたり、再読み込みしたりすると失われます。";
    retryButton.disabled = retrying || !failed.length;
    get("backup-unsaved").hidden = pending.size === 0;
    if (pending.size) window.addEventListener("beforeunload",warnBeforeExit);
    else window.removeEventListener("beforeunload",warnBeforeExit);
  }

  async function write(item) {
    if (item.writing || !pending.has(item.session.attempt)) return;
    item.writing = true;
    const {session, label, status, notice, created} = item;
    status.textContent = label + " に保存中…";
    updatePending();
    try {
      await trainingDB.save(session, created);
      pending.delete(session.attempt);
      status.textContent = label + " に保存しました";
      if (notice.contains(status)) notice.classList.remove("save-error");
    } catch (error) {
      storageStatus.failure(error);
      const reason = error.name === "QuotaExceededError" ? "容量不足です。" :
        error.message === "Patient changed" ? "保存先の患者登録が変わりました。" : "患者登録と空き容量を確認してください。";
      status.textContent = label + " に保存できません。"+ (practiceMode.locked() ? "療法士を呼んでください。" : reason);
      if (notice.contains(status)) notice.classList.add("save-error");
      const retry = element("button", "保存を再試行");
      retry.onclick = () => write(item);
      status.append(retry);
    } finally {
      item.writing = false;
      updatePending();
    }
  }

  retryButton.onclick = async () => {
    if (!staffAccess.allowed() || retrying) return;
    retrying = true;
    updatePending();
    try {
      for (const item of [...pending.values()]) {
        if (!staffAccess.allowed()) break;
        await write(item);
      }
    } finally {
      retrying = false;
      updatePending();
    }
  };

  function finish(container, result) {
    const assigned = practiceMode.locked();
    practiceMode.simplify(container, result);
    let notice = container.querySelector(".save-state");
    if (!notice) {
      notice = document.createElement("p");
      notice.className = "save-state";
      notice.setAttribute("role", "status");
      container.querySelector("h1").after(notice);
    }
    notice.classList.remove("save-error");
    const status = element("span", "お試し（保存なし）");
    notice.replaceChildren(...(assigned ? [] : [sessionPurpose.title() + "　"]), status);
    if (!attempt) {
      notice.hidden = assigned;
      return;
    }
    notice.hidden = false;
    const session = JSON.parse(JSON.stringify({ ...attempt, ...result, ended: Date.now(), version: 1 }));
    attempt = null;
    const label = assigned ? "訓練履歴" : code(session.patient);
    const item = {session, created:registeredAt, label, status, notice, writing:false};
    pending.set(session.attempt,item);
    write(item);
  }

  function ask(title, description, accept, callback) {
    if (!staffAccess.allowed()) return;
    get("patient-question").textContent = title;
    get("patient-description").textContent = description;
    get("patient-accept").textContent = accept;
    get("patient-accept").classList.toggle("danger", accept === "削除する");
    action = callback;
    confirm.showModal();
  }

  get("patient-cancel").onclick = () => confirm.close();
  confirm.onclose = () => { if (!confirm.open) action = null; };
  get("patient-accept").onclick = async () => {
    if (!staffAccess.allowed()) return;
    const run = action;
    action = null;
    confirm.close();
    try {
      await run();
    } catch (error) {
      if (error.message === "History changed") {
        if (dialog.open) {
          await load();
          count.textContent = "保存内容が変わったため削除を中止しました。 " + count.textContent;
        }
        return;
      }
      storageStatus.failure(error);
      (dialog.open ? count : info).textContent = "処理を確認できません。登録状況と空き容量を確認してください。";
    }
  };

  get("patient-new").onclick = () => ask("新しい患者IDを発行しますか？",
    "氏名や生年月日は入力不要です。発行したIDを訓練対象に選択します。", "登録する", async () => {
      const id = await trainingDB.register();
      await refresh(id);
    });
  select.onchange = selection;

  // Reuse the live charts and restore their original DOM positions on close.
  function replay(entry) {
    const viewer = get("history-view");
    const chartIds = entry.cells ? ["spatial"] : ["rt-caption", "rt-chart", "rt-axis"];
    const positions = chartIds.map(id => {
      const chart = get(id);
      const marker = document.createComment(id);
      chart.before(marker);
      get("view-content").append(chart);
      return { marker, chart };
    });
    viewer.onclose = () => {
      for (const { marker, chart } of positions) marker.replaceWith(chart);
      if (entry.cells) spatialResults.clear();
      else reactionResults.plot([]);
    };
    get("view-title").textContent = code(entry.patient) + "　" + entry.name;
    viewer.showModal();
    viewer.scrollTop = 0;
    if (entry.cells) spatialResults.replay(entry.cells, entry.options.side, entry.answers);
    else reactionResults.plot(entry.records);
  }
  get("view-close").onclick = () => get("history-view").close();

  function showDetail(entry, panel) {
    const settings = element("p", entry.conditions);
    const metrics = document.createElement("dl");
    for (const [name, value] of (memoryMeasures.metrics(entry))) {
      const group = document.createElement("div");
      group.append(element("dt", name), element("dd", value));
      metrics.append(group);
    }
    const pdf = element("button", entry.cells ? "個別・探索結果PDFを保存" : "個別結果PDFを保存");
    pdf.className = "report-button";
    pdf.onclick = () => reports.single(entry);
    panel.append(settings, metrics, pdf);
    if (reports.canSharePDF()) {
      const share = element("button","個別PDFの共有画面を開く");
      share.onclick = () => reports.single(entry,true);
      panel.append(share);
    }
    if (entry.cells || entry.options.kind) {
      const view = element("button", entry.cells ? "探索軌跡・ヒートマップ" : "反応時間グラフ");
      view.className = "replay";
      view.onclick = () => replay(entry);
      panel.append(view);
    }
    if (entry.lines.length) {
      const details = document.createElement("details");
      const log = document.createElement("ol");
      for (const line of entry.lines) log.append(element("li", line));
      details.append(element("summary", "回答の詳細"), log);
      panel.append(details);
    }
    const remove = element("button", "この記録を削除");
    remove.className = "danger";
    remove.onclick = () => ask("この記録を削除しますか？",
      code(entry.patient) + "　" + dateTime.format(entry.started) + "　" + entry.name + "。削除後は復元できません。",
      "削除する", async () => {
        await trainingDB.remove(entry.patient, entry.id, loadedChange);
        await load();
      });
    panel.append(remove);
  }

  const purpose = get("history-purpose");
  function matchesSelection(rows, name, from, until, selected = purpose.value) {
    return rows.filter(entry => {
      const day = dateKey.format(entry.started);
      return (!selected || sessionPurpose.key(entry) === selected) && (!name || entry.name === name) && (!from || day >= from) && (!until || day <= until);
    });
  }

  const exportMessage = get("export-message");
  const saveCSV = get("csv-save");
  saveCSV.onclick = async () => {
    if (!staffAccess.allowed()) return;
    const from = get("history-from").value;
    const until = get("history-until").value;
    const name = task.value;
    const selected = purpose.value;
    const scopeLabel = purpose.selectedOptions[0].textContent;
    const id = Number(patient.value);
    const scope = get("csv-scope").value;
    const all = scope === "all";
    const kind = get("csv-kind").value;
    const token = revision;
    const current = () => token === revision && dialog.open && staffAccess.allowed() &&
      Number(patient.value) === id && scope === get("csv-scope").value && kind === get("csv-kind").value &&
      name === task.value && selected === purpose.value &&
      from === get("history-from").value && until === get("history-until").value;
    const cancelled = () => {
      if (dialog.open && staffAccess.allowed())
        exportMessage.textContent = "条件または保存内容が変わりました。履歴を開き直し、対象を確認してください。";
    };
    if (!Number.isSafeInteger(id) || id < 1 || !["one","all"].includes(scope) ||
        !["session","trial"].includes(kind) || (from && until && from > until)) {
      exportMessage.textContent = "患者と出力条件、日付の範囲を確認してください。";
      return;
    }
    saveCSV.disabled = true;
    try {
      const snapshot = await trainingDB.readSnapshot(all ? undefined : id);
      if (!current() || snapshot.change !== loadedChange) return cancelled();
      const rows = snapshot.data.sessions;
      if (!all && rows.some(row => row.patient !== id)) return cancelled();
      const matches = matchesSelection(rows, name, from, until, selected)
        .filter(e => kind === "session" || (e.answers ?? e.records).length)
        .sort((a,b) => a.patient - b.patient || a.started - b.started || a.id - b.id);
      if (!matches.length) {
        exportMessage.textContent = "出力対象の記録がありません。集計単位と条件を確認してください。";
        return;
      }
      const count = kind === "session" ? matches.length : matches.reduce((n,e)=>n+(e.answers ?? e.records).length,0);
      const people = new Set(matches.map(e=>e.patient)).size;
      const target = all ? "全患者" : code(id);
      const summary = [scopeLabel, name || "全課題", (from || "開始指定なし")+" 〜 "+(until || "終了指定なし"),
        kind === "session" ? "実施別" : "回答・試行別", people+"人・"+matches.length+"件・データ"+count+"行",
        "CSVは暗号化されません。"].join("　");
      ask(target+" のCSVを保存しますか？", summary, "CSVを保存", async () => {
        try {
          if (!current() || (await trainingDB.overview()).lastChange !== snapshot.change || !current()) return cancelled();
          const filename = (all ? "CRT_all" : code(id))+"_"+kind+"_"+dateKey.format(Date.now())+".csv";
          const blob = trainingCSV.build(matches,kind);
          if (!current()) return cancelled();
          reports.download(blob,filename);
          exportMessage.textContent = target+" のCSVを作成しました（データ"+count+"行）。保存先を確認してください。";
          get("csv-scope").value = "one";
        } catch {
          exportMessage.textContent = "CSVを作成できませんでした。対象と保存状態を確認してください。";
        }
      });
    } catch {
      exportMessage.textContent = "記録を読み込めませんでした。";
    } finally {
      saveCSV.disabled = false;
    }
  };

  let loadedChange;
  const more = get("history-more");
  function clearList() {
    list.replaceChildren();
    more.hidden = true;
    more.onclick = null;
  }

  function filter() {
    exportMessage.textContent = "";
    const from = get("history-from").value;
    const until = get("history-until").value;
    clearList();
    if (from && until && from > until) {
      trainingTrends.clear();
      count.textContent = "終了日は開始日以降にしてください。";
      return;
    }
    const matches = matchesSelection(entries, task.value, from, until);
    const filtered = purpose.value || task.value || from || until;
    count.textContent = code(patient.value) + "　" + matches.length + "件" +
      (filtered ? "（絞り込み中・全" + entries.length + "件）" : "") +
      (filtered && entries.length && !matches.length ? "　絞り込みを解除すると全件を確認できます。" : "");
    trainingTrends.update(matches, task.value, code(patient.value));
    let offset = 0;
    function appendPage() {
      const page = matches.slice(offset, offset + 50);
      offset += page.length;
      more.hidden = offset >= matches.length;
      more.textContent = "さらに表示（残り" + (matches.length-offset) + "件）";
      page.forEach(renderEntry);
    }
    more.onclick = appendPage;
    appendPage();
    function renderEntry(entry) {
      const panel = document.createElement("details");
      panel.append(element("summary", dateTime.format(entry.started) + "　" + entry.name + "　" + sessionPurpose.label(entry) + "　" + entry.reason));
      panel.ontoggle = () => {
        if (panel.open && panel.children.length === 1) showDetail(entry, panel);
      };
      list.append(panel);
    }
  }

  async function load() {
    trainingTrends.clear();
    get("csv-scope").value = "one";
    get("csv-panel").open = false;
    exportMessage.textContent = "";
    const token = ++revision;
    entries = [];
    loadedChange = null;
    clearList();
    count.textContent = "読み込み中…";
    const id = Number(patient.value);
    get("patient-remove").disabled = true;
    if (!id) return;
    try {
      const snapshot = await trainingDB.readSnapshot(id);
      if (token !== revision) return;
      if (!snapshot.data.patients.length || snapshot.data.patients[0].created !== registrations.get(id)) {
        count.textContent = "患者登録が変更されました。再読み込みしてください。";
        return;
      }
      loadedChange = snapshot.change;
      const rows = snapshot.data.sessions;
      entries = rows.sort((a,b) => b.started - a.started || b.id - a.id);
      const names = [...new Set(entries.map(row => row.name))];
      const previous = task.value;
      task.replaceChildren(new Option("すべての課題", ""), ...names.map(name => new Option(name, name)));
      if (names.includes(previous)) task.value = previous;
      get("patient-remove").disabled = false;
      filter();
    } catch {
      if (token === revision) count.textContent = "履歴を読み込めません。再認証しても開けない場合は、サイトデータを消去せず、バックアップを確認してください。";
    }
  }

  function reset() {
    purpose.value = "";
    task.value = "";
    get("history-from").value = "";
    get("history-until").value = "";
    filter();
  }

  get("history-open").onclick = () => {
    if (!staffAccess.allowed()) return;
    if (select.value) patient.value = select.value;
    reset();
    dialog.showModal();
    load();
  };
  get("history-close").onclick = () => dialog.close();
  dialog.onclose = () => {
    trainingTrends.clear();
    get("trend-panel").open = false;
    revision++;
    entries = [];
    clearList();
  };
  patient.onchange = load;
  for (const control of [purpose, task, get("history-from"), get("history-until")]) control.onchange = filter;
  get("history-reset").onclick = reset;
  get("patient-remove").onclick = () => {
    const id = Number(patient.value);
    ask(code(id) + " を削除しますか？", "絞り込みにかかわらず、このIDの全履歴（" + entries.length + "件）も削除します。復元できません。",
      "削除する", async () => {
        await trainingDB.remove(id, undefined, loadedChange);
        dialog.close();
        await refresh();
      });
  };


  return { refresh, code, begin, finish, pairs };
})();
