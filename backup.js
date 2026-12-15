(() => {
  "use strict";
  const format = "CRT-Training";
  const object = x => x !== null && typeof x === "object" && !Array.isArray(x);
  const string = x => typeof x === "string";
  const id = x => Number.isSafeInteger(x) && x > 0 && x < Number.MAX_SAFE_INTEGER;
  const time = x => id(x) && x <= 8640000000000000;
  const count = x => Number.isSafeInteger(x) && x >= 0;
  const point = x => object(x) && Number.isFinite(x.x) && Number.isFinite(x.y);
  const bool = x => typeof x === "boolean";
  const list = (xs, valid) => Array.isArray(xs) && xs.every(valid);
  const options = selector => new Map(Array.from(document.querySelector(selector).options,
    item => [item.textContent, item.value]));
  const reaction = options('#rt-form [name="kind"]');
  const executive = options('#exec-form [name="exerciseKind"]');
  const search = new Set([...searchTasks, scanningTask.task].map(task => task.name));
  const memory = new Set(memoryRounds.modes.map(task => task.name));

  function check(valid) {
    if (!valid) throw new Error("invalid CRT backup");
  }

  function validateSession(s) {
    check(object(s) && id(s.id) && id(s.patient) && s.version === 1 &&
      string(s.attempt) && /^\d{1,10}(-\d{1,10}){3}$/.test(s.attempt) &&
      time(s.started) && time(s.ended) && s.ended >= s.started &&
      [undefined,"training","evaluation"].includes(s.purpose) &&
      ["完遂","途中終了","時間切れ"].includes(s.reason) && string(s.conditions) &&
      list(s.lines,string) && list(s.metrics,pair => list(pair,string) && pair.length === 2) &&
      s.metrics.length && object(s.options) && object(s.result));
    const { options:o, result:r, records, cells, answers } = s;
    check(Object.values(o).every(v => v === undefined || string(v) || bool(v) || Number.isFinite(v) || v === null));
    check(Object.values(r).every(v => v === null || Number.isFinite(v)));
    if (search.has(s.name)) {
      check(!("records" in s) && !o.kind && !o.exerciseKind && [3,4,5,6].includes(o.side) &&
        list(cells, (c,i) => object(c) && string(c.symbol) && bool(c.target) &&
          c.row === Math.floor(i/o.side) && c.col === i%o.side && point(c.center) &&
          count(c.count) && bool(c.correct) && bool(c.error)) && cells.length === o.side ** 2 &&
        list(answers, a => point(a) && count(a.index) && a.index < cells.length && bool(a.correct) &&
          (a.elapsed === undefined || Number.isFinite(a.elapsed))) &&
        r.responses === answers.length && r.correct === answers.filter(a => a.correct).length &&
        r.errors === r.responses-r.correct && Number.isFinite(r.elapsed) &&
        r.missed === cells.filter(c => c.target).length - r.correct &&
        Number.isFinite(r.detection) && (r.accuracy === null || Number.isFinite(r.accuracy)));
      return;
    }
    check(!("cells" in s) && !("answers" in s) && list(records,object));
    if (reaction.has(s.name)) {
      check(o.kind === reaction.get(s.name) && !o.exerciseKind && id(o.count) && id(o.windowMs) &&
        records.every(a => string(a.stimulus) && string(a.outcome) && count(a.early) &&
          (a.rt === null || Number.isFinite(a.rt))) && count(r.early) &&
        [r.hits,r.misses,r.errors,r.inhibited].every(count) &&
        r.hits+r.misses+r.errors+r.inhibited === records.length);
    } else if (executive.has(s.name)) {
      check(!o.kind && o.exerciseKind === executive.get(s.name) &&
        records.every(a => string(a.title) && string(a.answer) && bool(a.correct) && string(a.detail)) &&
        r.count === records.length && r.correct === records.filter(a => a.correct).length);
    } else {
      check(memory.has(s.name) && !o.kind && !o.exerciseKind && id(o.length) && id(o.rounds) &&
        records.every(a => string(a.prompt) && string(a.expected) && string(a.actual) &&
          count(a.hits) && id(a.total)) && r.count === records.length && count(r.hits) &&
        r.total === records.reduce((sum,a) => sum+a.total,0) &&
        r.hits === records.reduce((sum,a) => sum+a.hits,0) &&
        r.complete === records.filter(a => a.hits === a.total).length);
    }
  }

  function validate(data) {
    check(object(data) && data.format === format && data.version === 1 && time(data.created) &&
      ["all","one"].includes(data.scope) && Array.isArray(data.patients) && data.patients.length &&
      (data.scope === "all" || data.patients.length === 1) && Array.isArray(data.sessions));
    const patients = new Set(), sessions = new Set(), attempts = new Set();
    for (const p of data.patients) {
      check(object(p) && id(p.id) && time(p.created) && Object.keys(p).length === 2 && !patients.has(p.id));
      patients.add(p.id);
    }
    for (const s of data.sessions) {
      validateSession(s);
      check(patients.has(s.patient) && !sessions.has(s.id) && !attempts.has(s.attempt));
      sessions.add(s.id);
      attempts.add(s.attempt);
    }
  }

  async function digest(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,"0")).join("");
  }

  async function encode(patient, password) {
    const {data:rows, change} = await trainingDB.readSnapshot(patient);
    const data = {format, version:1, created:Date.now(), scope:patient ? "one" : "all", ...rows};
    validate(data);
    const blob = await backupCrypto.seal({data, sha256:await digest(data)}, password);
    return {blob, event:{created:data.created, scope:data.scope, change}};
  }

  async function decode(file, password) {
    const bytes = password === undefined
      ? new Uint8Array(await file.arrayBuffer())
      : await backupCrypto.open(file, password);
    let text;
    try {
      text = new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    } finally {
      bytes.fill(0);
    }
    const envelope = JSON.parse(text, (key,value) => {
      check(!["__proto__","constructor","prototype"].includes(key));
      return value;
    });
    check(object(envelope) && Object.keys(envelope).length === 2 && string(envelope.sha256));
    validate(envelope.data);
    check(await digest(envelope.data) === envelope.sha256);
    return envelope.data;
  }

  // Preserve patient/session IDs used in CSV and reports. Never merge on a
  // local serial number alone, even if the matching patient has no history.
  function plan(data, current) {
    const people = new Map(current.patients.map(p => [p.id,p.created]));
    const rows = new Map(current.sessions.map(s => [s.id,s]));
    const attempts = new Set(current.sessions.map(s => s.attempt));
    const patients = [], sessions = [];
    let conflicts = 0;
    for (const p of data.patients) {
      if (!people.has(p.id)) patients.push(p);
      else if (people.get(p.id) !== p.created) conflicts++;
    }
    for (const s of data.sessions) {
      const old = rows.get(s.id);
      if (!old && !attempts.has(s.attempt)) sessions.push(s);
      else if (!old || JSON.stringify(old) !== JSON.stringify(s)) conflicts++;
    }
    return {patients,sessions,conflicts};
  }

  const get = id => document.getElementById("backup-"+id);
  const dialog = get("dialog"), file = get("file"), target = get("target");
  const apply = get("apply"), reset = get("reset"), save = get("save"), close = get("close");
  const status = get("status"), preview = get("preview");
  const password = get("password"), repeat = get("repeat"), secret = get("secret");
  const unlock = get("unlock"), decrypt = get("decrypt"), saveStatus = get("save-status");
  const totals = data => "患者 " + data.patients.length + "人・履歴 " + data.sessions.length + "件";
  const allowed = () => staffAccess.allowed() && !document.body.classList.contains("in-task");
  let ticket = 0, pending, writing = false;
  const active = token => token === ticket && dialog.open && allowed();

  function message(text,error=false) {
    status.textContent = text;
    status.classList.toggle("error",error);
  }
  function clearPasswords() {
    password.value = repeat.value = secret.value = "";
  }

  function clear(keepFile = false) {
    ticket++;
    pending = null;
    clearPasswords();
    unlock.hidden = true;
    decrypt.disabled = false;
    save.disabled = !target.value;
    saveStatus.textContent = "";
    preview.textContent = "";
    if (!keepFile) file.value = "";
    apply.disabled = reset.disabled = true;
    message("");
  }

  function populate() {
    const select = document.getElementById("patient-select");
    const people = Array.from(select.options).filter(o => o.value);
    target.replaceChildren(new Option("対象を選択",""), new Option("全患者","all"),
      ...people.map(o => new Option(o.textContent,o.value)));
    target.value = select.value;
    target.disabled = !people.length;
    save.disabled = !target.value;
  }

  get("open").onclick = () => {
    if (!allowed() || writing) return;
    clear();
    populate();
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  close.onclick = () => { clear(); dialog.close(); };
  dialog.onclose = () => { if (!dialog.open) clear(); };
  dialog.oncancel = e => { if (writing) e.preventDefault(); };
  reset.onclick = () => clear();
  target.onchange = () => clear();
  window.addEventListener("pagehide", () => {
    if (dialog.open && !writing) clear();
  });

  function saved(text, error = false) {
    saveStatus.classList.toggle("error", error);
    saveStatus.textContent = text;
  }

  save.onclick = async () => {
    if (!active(ticket) || !target.value || writing || save.disabled) return;
    const pass = password.value.normalize("NFC");
    if (Array.from(pass.trim()).length < 12) {
      saved("前後の空白を除いて12文字以上にしてください。", true);
      password.focus();
      return;
    }
    if (repeat.value.normalize("NFC") !== pass) {
      saved("パスワードが一致しません。もう一度入力してください。", true);
      repeat.value = "";
      repeat.focus();
      return;
    }
    clear();
    const token = ticket;
    const patient = target.value === "all" ? undefined : Number(target.value);
    save.disabled = true;
    saved("暗号化しています…");
    try {
      const {blob, event} = await encode(patient, pass);
      if (!active(token)) return;
      const stamp = new Date().toISOString().replace(/[:.]/g,"-");
      reports.download(blob, "CRT_backup_" + stamp + ".crtbackup");
      saved("暗号化ファイルを作成しました。保存先を確認してください。");
      try {
        await trainingDB.noteBackup(event);
      } catch (error) {
        storageStatus.failure(error);
        if (active(token)) saved("ファイルを作成しましたが、作成日時を記録できません。保存先を確認してください。", true);
      }
    } catch {
      if (active(token)) saved("暗号化に失敗しました。対象データとブラウザの暗号化機能を確認してください。", true);
    } finally {
      if (active(token)) save.disabled = !target.value;
    }
  };

  file.onchange = async () => {
    const selected = file.files[0];
    clear(true);
    if (!selected || !active(ticket) || writing) return;
    const token = ticket;
    reset.disabled = false;
    message("ファイルを確認中…");
    try {
      const sealed = await backupCrypto.encrypted(selected);
      if (!active(token)) return;
      if (sealed) {
        unlock.hidden = false;
        message("保存時のパスワードを入力してください。");
        secret.focus();
      } else {
        if (!/\.json$/i.test(selected.name)) throw new Error("Unknown format");
        await inspect(selected, token);
      }
    } catch {
      if (active(token)) message("ファイルを読み取れません。CRTのバックアップを選び直してください。",true);
    }
  };

  decrypt.onclick = async () => {
    if (!active(ticket) || writing || unlock.hidden || decrypt.disabled) return;
    if (!secret.value) {
      message("保存時のパスワードを入力してください。", true);
      secret.focus();
      return;
    }
    const pass = secret.value;
    clearPasswords();
    decrypt.disabled = true;
    const token = ticket;
    message("復号しています…");
    await inspect(file.files[0], token, pass);
    if (active(token)) decrypt.disabled = false;
  };

  async function inspect(selected, token, pass) {
    try {
      const data = await decode(selected, pass);
      if (!active(token)) return;
      let existing, change;
      try {
        ({data:existing, change} = await trainingDB.readSnapshot());
      } catch {
        if (active(token)) message("端末内の記録を照合できません。復元を中止しました。保存環境を確認してください。", true);
        return;
      }
      const additions = plan(data,existing);
      if (!active(token)) return;
      const scope = data.scope === "one" ? trainingHistory.code(data.patients[0].id) : "全患者";
      unlock.hidden = true;
      preview.textContent = (pass ? "暗号化済み" : "第17回の平文JSON") + "　" + scope + "　" + new Date(data.created).toLocaleString("ja-JP") +
        "\nファイル内　" + totals(data);
      if (additions.conflicts) {
        message("IDまたは試行の競合が " + additions.conflicts + "件あります。復元できません。保存済みデータは変更していません。",true);
        return;
      }
      preview.textContent += "\n追加予定　" + totals(additions) +
        "\n登録済み（除外）　患者 " + (data.patients.length-additions.patients.length) +
        "人・履歴 " + (data.sessions.length-additions.sessions.length) + "件";
      if (!additions.patients.length && !additions.sessions.length) {
        const complete = pass && data.scope === "all" && data.patients.length === existing.patients.length &&
          data.sessions.length === existing.sessions.length;
        if (complete) {
          try {
            await trainingDB.noteBackup({created:data.created, change, verified:Date.now()});
            if (active(token)) message("すべて登録済みです。全患者の記録との一致を確認しました。");
          } catch {
            if (active(token)) message("照合結果を記録できませんでした。保存状況を確認して再度お試しください。",true);
          }
        } else message("すべて登録済みです。追加はありません。");
        return;
      }
      pending = {data,additions};
      apply.disabled = false;
      message("対象と件数を確認してから復元してください。");
    } catch {
      if (!active(token)) return;
      message(pass ? "復号できません。パスワードまたはファイルを確認してください。" :
        "第17回のJSON形式とファイルの破損を確認してください。",true);
      if (pass) secret.focus();
    }
  }

  apply.onclick = async () => {
    if (!pending || !active(ticket) || writing) return;
    const {data,additions} = pending;
    clear();
    const token = ticket;
    writing = file.disabled = close.disabled = save.disabled = target.disabled = true;
    message("復元中…");
    try {
      await trainingDB.snapshot(undefined,current => {
        const next = plan(data,current);
        check(active(token) && !next.conflicts && JSON.stringify(next) === JSON.stringify(additions));
        return next;
      });
      if (active(token)) message("復元しました。追加したのは " + totals(additions) + "です。");
      try { await trainingHistory.refresh(); }
      catch { if (active(token)) message("復元済みです。一覧を更新できません。再読み込みしてください。",true); }
    } catch (error) {
      storageStatus.failure(error);
      if (active(token)) message("復元を中止しました。追加はありません。登録状況と空き容量を確認し、ファイルを選び直してください。",true);
    } finally {
      writing = file.disabled = close.disabled = false;
      populate();
    }
  };
})();
