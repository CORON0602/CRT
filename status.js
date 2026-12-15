const storageStatus = (() => {
  "use strict";
  const get = id => document.getElementById(id);
  const details = get("storage-details");
  const request = get("persist-request");
  const date = new Intl.DateTimeFormat("ja-JP",{dateStyle:"medium", timeStyle:"medium"});
  const stamp = value => value ? date.format(value) : "記録なし";
  let serial = 0;
  let requested = "";
  let timer;
  let quotaError = false;

  function bytes(value) {
    const units = ["B","KiB","MiB","GiB","TiB"];
    let i = 0;
    while (value >= 1024 && i < units.length - 1) {
      value /= 1024;
      i++;
    }
    return value.toLocaleString("ja-JP", {maximumFractionDigits:1}) + " " + units[i];
  }

  function notify(id, text) {
    const node = get(id);
    node.textContent = text;
    node.hidden = !text;
  }

  function capacity(estimate) {
    const {usage, quota} = estimate || {};
    let warning = "";
    let critical = false;
    const meter = get("capacity-meter");
    meter.hidden = true;
    if (Number.isFinite(usage) && usage >= 0 && Number.isFinite(quota) && quota > 0) {
      const free = Math.max(0, quota - usage);
      const percent = 100 * usage / quota;
      meter.hidden = false;
      meter.value = Math.min(percent, 100);
      get("storage-summary").textContent = "使用率 " + percent.toFixed(1) + "%";
      get("capacity-text").textContent = "使用 " + bytes(usage) + " ／ 保存枠 " + bytes(quota) +
        "　残り " + bytes(free);
      critical = percent >= 95 || free < 10 * 1024 * 1024;
      if (critical) warning = "保存枠の残りが少なく、保存に失敗する可能性があります。バックアップを確認し、空き容量を確保してください。";
      else if (percent >= 80) warning = "保存枠の80%以上を使用しています。空き容量とバックアップを確認してください。";
    } else {
      get("storage-summary").textContent = "使用率を取得できません";
      get("capacity-text").textContent = "この環境では保存容量を取得できません。";
    }
    if (quotaError) warning = "容量不足で書き込みに失敗しました。サイトデータを消去せず、空き容量を確保して再試行してください。";
    get("capacity-alert").classList.toggle("critical", critical || quotaError);
    notify("capacity-alert", warning);
  }

  function backup(info) {
    const {people, count, lastChange, backup:log} = info;
    get("storage-count").textContent = "保存済み　患者 " + people.length + "人・履歴 " + count + "件";
    get("backup-latest").textContent = stamp(log.latest?.created) +
      (log.latest ? (log.latest.scope === "all" ? "（全患者）" : "（患者別）") : "");
    get("backup-full").textContent = stamp(log.full?.created);
    get("backup-verified").textContent = stamp(log.verified?.verified);
    let note = "";
    if (people.length && log.verified?.change !== lastChange) {
      if (log.full?.change === lastChange) note = "全患者ファイルを作成しました。保存先とファイルの内容を確認してください。";
      else if (log.full || log.verified) note = "保存済みの記録に変更があります。全患者のバックアップを更新してください。";
      else note = "全患者のバックアップ記録がありません。暗号化して保存してください。";
    }
    notify("backup-alert",note);
  }

  async function refresh() {
    if (!staffAccess.allowed()) return;
    const token = ++serial;
    const active = () => token === serial && staffAccess.allowed();
    let api;
    try { api = navigator.storage; } catch { /* Restricted storage */ }
    const read = async callback => {
      try { return await callback(); } catch { return undefined; }
    };
    const [estimate, persistent, info] = await Promise.all([
      read(() => api?.estimate?.()), read(() => api?.persisted?.()), read(() => trainingDB.overview())
    ]);
    if (!active()) return;
    capacity(estimate);
    if (info) backup(info);
    else {
      clearBackup();
      notify("backup-alert","保存状況を確認できません。再確認してください。");
    }
    request.hidden = persistent === true || typeof api?.persist !== "function";
    if (persistent === false && requested === "永続保存が許可されました。") requested = "";
    const state = persistent === true ? "永続保存は有効です。" :
      requested || (request.hidden ? "この環境では永続保存の申請ができません。" : "永続保存の申請が可能です。");
    get("persist-state").textContent = state + "　永続保存中も手動削除や端末故障に備えてバックアップを保管してください。";
  }

  function clearBackup() {
    for (const id of ["backup-latest","backup-full","backup-verified","storage-count"]) get(id).textContent = "";
    notify("backup-alert","");
  }

  function clear() {
    serial++;
    clearTimeout(timer);
    details.open = false;
    clearBackup();
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(refresh, 100);
  }

  function failure(error) {
    if (error?.name === "QuotaExceededError") quotaError = true;
    schedule();
  }

  request.onclick = async () => {
    if (!staffAccess.allowed() || request.disabled) return;
    request.disabled = true;
    try {
      requested = await navigator.storage.persist() ? "永続保存が許可されました。" : "今回は永続保存が許可されませんでした。";
    } catch {
      requested = "永続保存を申請できませんでした。";
    } finally {
      request.disabled = false;
      refresh();
    }
  };
  get("storage-backup").onclick = () => get("backup-open").click();
  get("storage-refresh").onclick = refresh;
  details.ontoggle = () => { if (details.open) refresh(); };
  window.addEventListener("crt-data-changed", () => {
    quotaError = false;
    schedule();
  });
  window.addEventListener("focus",schedule);
  window.addEventListener("pageshow",schedule);
  return {refresh, clear, failure};
})();
