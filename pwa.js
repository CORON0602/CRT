(() => {
  "use strict";
  const status = document.getElementById("offline-status");
  const check = document.getElementById("offline-check");
  const show = value => { status.textContent = value; };
  if (location.protocol === "file:") {
    show("ファイルから起動中 ・ ホーム画面への追加には HTTPS 配信をご利用ください。");
    return;
  }
  if (!window.isSecureContext || !("serviceWorker" in navigator)) {
    show("オフライン起動は未設定です。HTTPS 対応のブラウザで開いてください。");
    return;
  }
  const failed = "オフライン準備未完了 ・ 接続と空き容量を確認し、訓練終了後に開き直してください。";
  show("オフライン起動を準備中…");
  navigator.serviceWorker.register("./sw.js", {scope:"./", updateViaCache:"none"}).then(reg => {
    let serial = 0;
    function refresh(repair = false) {
      const ticket = ++serial;
      check.hidden = true;
      if (reg.waiting && reg.active) {
        show("更新準備完了 ・ 訓練を保存後、CRT の全画面とタブを閉じて開き直してください。");
        return;
      }
      if (!reg.active || reg.active.state !== "activated") {
        show(reg.installing || reg.active || reg.waiting ? "オフライン起動を準備中…" : failed);
        return;
      }
      check.hidden = false;
      check.disabled = true;
      show(repair ? "オフライン用ファイルを確認・再取得中…" : "オフライン用ファイルを確認中…");
      const channel = new MessageChannel();
      function finish(result) {
        clearTimeout(timer);
        channel.port1.close();
        if (ticket !== serial) return;
        check.disabled = false;
        if (!result || !Number.isInteger(result.missing) || !result.total) return show(failed);
        show(result.missing ?
          "準備未完了（"+result.total+"件中"+result.missing+"件が不足または不一致）。接続と空き容量を確認し、再確認を押してください。" :
          "オフライン起動の準備完了（"+result.total+"件確認済み）");
      }
      const timer = setTimeout(() => finish(false), repair ? 45000 : 15000);
      channel.port1.onmessage = event => finish(event.data);
      try {
        reg.active.postMessage(repair ? "crt-repair" : "crt-verify", [channel.port2]);
      } catch { finish(false); }
    }
    check.onclick = () => {
      if (check.disabled || !staffAccess.allowed() || document.body.classList.contains("in-task")) return;
      refresh(true);
    };
    const watched = new WeakSet();
    function watch() {
      for (const worker of [reg.installing,reg.waiting,reg.active]) {
        if (!worker || watched.has(worker)) continue;
        watched.add(worker);
        worker.addEventListener("statechange", watch);
      }
      refresh();
    }
    reg.addEventListener("updatefound", watch);
    navigator.serviceWorker.addEventListener("controllerchange", watch);
    window.addEventListener("pageshow", watch);
    watch();
  }).catch(() => show(failed));
})();
