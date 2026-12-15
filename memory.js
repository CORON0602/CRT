const memoryTask = (() => {
  "use strict";
  const get = id => document.getElementById("mem-" + id);
  const form = get("form");
  const fields = form.elements;
  const stage = get("stage");
  const dialog = get("dialog");
  const saved = new Map();
  let mode;
  let length;
  let rounds;
  let showMs;
  let holdMs;
  let nback;
  let sequence;
  let index;
  let answer;
  let records;
  let timeout;
  let generation = 0, frame, segmentStart, accumulated;
  let active = false, paused = false, answering = false;
  let pauses, timing;
  let remaining;
  let pending;


  function choices(select, values, selected) {
    select.replaceChildren(...values.map(value => new Option(value, value)));
    select.value = selected;
  }

  function describe() {
    const selected = memoryRounds.modes.find(item => item.id === fields.mode.value);
    const n = fields.lengthSetting.value;
    get("rule").textContent = selected.rule ??
      "最初の" + n + "個は覚えるだけです。その後は、今の数字が" + n + "個前と同じか答えてください。回答後に次の数字が出ます。";
  }

  function loadMode() {
    const selected = memoryRounds.modes.find(item => item.id === fields.mode.value);
    const back = selected.id === "nback";
    const previous = saved.get(selected.id);
    const min = back ? 1 : 2;
    get("unit").textContent = selected.unit;
    get("count-label").textContent = back ? "判断回数" : "試行数";
    choices(fields.lengthSetting, Array.from({ length: selected.max - min + 1 }, (_, i) => min + i),
      previous?.lengthSetting ?? (back ? 1 : 3));
    choices(fields.rounds, back ? [10, 20, 30] : [1, 3, 5, 10], previous?.rounds ?? (back ? 10 : 3));
    fields.showMs.value = previous?.showMs ?? 1000;
    fields.holdMs.value = previous?.holdMs ?? 1000;
    describe();
  }

  function configure(category, id) {
    const options = memoryRounds.modes.filter(item => item.category === category);
    form.hidden = !options.length;
    if (form.hidden) return;
    const selected = id ?? saved.get(category);
    fields.mode.replaceChildren(...options.map(item => new Option(item.name, item.id)));
    if (selected) fields.mode.value = selected;
    loadMode();
  }

  form.addEventListener("change", event => {
    if (event.target === fields.mode) loadMode();
    else {
      saved.set(fields.mode.value, Object.fromEntries(new FormData(form)));
      describe();
    }
    const selected = memoryRounds.modes.find(item => item.id === fields.mode.value);
    saved.set(selected.category, selected.id);
  });

  function cancelTimers() {
    generation++;
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
  }

  // Advance only on a frame after the requested active interval.
  function arm() {
    const token = generation;
    const current = () => token===generation && active && !paused && pending;
    function check() {
      if (!current()) return;
      if (document.hidden) return pause();
      const left = remaining-(performance.now()-segmentStart);
      if (left>0) timeout = setTimeout(check,Math.ceil(left));
      else frame = requestAnimationFrame(()=>{
        if (!current()) return;
        if (document.hidden) return pause();
        const callback = pending;
        pending = null;
        callback(accumulated + (performance.now()-segmentStart));
      });
    }
    segmentStart = performance.now();
    timeout = setTimeout(check,Math.ceil(remaining));
  }

  function schedule(ms, callback) {
    cancelTimers();
    pending = callback;
    remaining = ms;
    accumulated = 0;
    arm();
  }

  function newTrial() {
    timing = {shownMs:[],heldMs:0,pauses:0};
  }

  function canAnswer() {
    return active && answering && !paused && !document.hidden && !dialog.open;
  }

  function resetStage(layout, text) {
    stage.className = layout;
    stage.replaceChildren();
    get("prompt").textContent = text;
    get("actions").hidden = true;
  }

  function present() {
    const warmup = nback && index < length;
    get("progress").textContent = warmup ? "準備 " + (index + 1) + " / " + length :
      (records.length + 1) + " / " + rounds;
    const location = mode.id === "location";
    resetStage(location ? "positions" : "single", warmup ? "覚えてください" :
      nback ? length + "個前と比べてください" : "覚えてください　" + (index + 1) + " / " + length);
    if (location) {
      for (const value of mode.pool) {
        const cell = document.createElement("span");
        if (value === sequence[index]) cell.textContent = "●";
        stage.append(cell);
      }
    } else {
      stage.textContent = sequence[index];
    }
    schedule(showMs, elapsed => {
      if (warmup) (timing.warmupMs ??= []).push(elapsed);
      else timing.shownMs.push(elapsed);
      if (warmup || (!nback && index + 1 < length)) {
        index++;
        resetStage("single", "次の刺激を待ってください");
        schedule(300, present);
      } else if (holdMs) {
        resetStage("single", "そのまま覚えていてください");
        schedule(holdMs, elapsed => { timing.heldMs = elapsed; requestAnswer(); });
      } else requestAnswer();
    });
  }

  function updateInput() {
    get("answer").textContent = "回答　" + (answer.join("　") || "—") + "　（" + answer.length + " / " + length + "）";
    get("undo").disabled = !answer.length;
    get("submit").disabled = answer.length !== length;
    for (const button of stage.children) {
      const selected = (mode.id === "shape" || mode.id === "location") && answer.includes(button.value);
      button.disabled = selected || answer.length === length;
      button.classList.toggle("chosen", selected);
    }
  }

  function requestAnswer() {
    answering = true;
    answer = [];
    resetStage(nback ? "match" : mode.id, mode.rule ?? length + "個前と同じですか？");
    const values = nback ? ["同じ", "違う"] : mode.pool;
    for (const value of values) {
      const button = document.createElement("button");
      button.value = value;
      button.textContent = value;
      button.onclick = () => {
        if (!canAnswer() || button.disabled || button.parentNode!==stage) return;
        answer.push(value);
        if (nback) commit();
        else updateInput();
      };
      stage.append(button);
    }
    get("actions").hidden = nback;
    if (!nback) updateInput();
    get("prompt").focus({ preventScroll: true });
  }

  function commit() {
    if (!canAnswer() || answer.length!==(nback ? 1 : length)) return;
    answering = false;
    records.push({...memoryRounds.grade(mode, sequence, answer, length, index),...timing});
    if (records.length === rounds) {
      finish();
      return;
    }
    newTrial();
    if (nback) index++;
    else {
      sequence = memoryRounds.generate(mode, length, rounds);
      index = 0;
    }
    resetStage("single", "次の刺激を待ってください");
    window.scrollTo(0, 0);
    schedule(600, present);
  }

  function start(selected) {
    if (!practiceMode.locked() && !staffAccess.allowed()) return;
    active = true;
    answering = paused = false;
    mask(false);
    pauses = 0;
    newTrial();
    mode = selected;
    configure(mode.category, mode.id);
    if (!practiceMode.prepare(form)) { active = false; return; }
    trainingHistory.begin();
    saved.set(mode.category, mode.id);
    length = Number(fields.lengthSetting.value);
    rounds = Number(fields.rounds.value);
    showMs = Number(fields.showMs.value);
    holdMs = Number(fields.holdMs.value);
    nback = mode.id === "nback";
    records = [];
    index = 0;
    sequence = memoryRounds.generate(mode, length, rounds);
    get("panel").hidden = false;
    get("play").hidden = false;
    get("result").hidden = true;
    get("name").textContent = mode.name;
    document.body.classList.add("in-task");
    resetStage("single", "まもなく始まります");
    get("prompt").focus();
    window.scrollTo(0, 0);
    schedule(1000, present);
    if (document.hidden) pause();
  }

  function finish() {
    if (!active) return;
    active = answering = paused = false;
    cancelTimers();
    pending = null;
    get("play").hidden = true;
    get("result").hidden = false;
    const result = {...memoryMeasures.summarize(records,nback),pauses};
    const {complete,hits,total} = result;
    const rate = (x, y) => y ? (100 * x / y).toFixed(1) + "%" : "—";
    get("title").textContent = mode.name + "の結果";
    const reason = records.length === rounds ? "完遂" : "途中終了";
    get("context").textContent = [reason, mode.unit + " " + length, "提示 " + showMs / 1000 +
      "秒", "保持 " + holdMs / 1000 + "秒", "確定 " + records.length + " / " + rounds + " 回"].join("　");
    const metrics = get("metrics");
    metrics.replaceChildren();
    const pairs = nback
      ? [["正答数", complete], ["誤答数", records.length - complete], ["正答率", rate(complete, records.length)]]
      : [["完全正答", complete + " / " + records.length], ["完全正答率", rate(complete, records.length)],
         ["項目別正答", hits + " / " + total], ["項目別正答率", rate(hits, total)]];
    pairs.push(...memoryMeasures.extra(result));
    for (const [label, value] of pairs) {
      const group = document.createElement("div");
      const term = document.createElement("dt");
      term.textContent = label;
      const data = document.createElement("dd");
      data.textContent = value;
      group.append(term, data);
      metrics.append(group);
    }
    get("note").textContent = nback ? "一致・不一致は提示数字と比較対象の関係です。準備中の刺激は採点に含みません。" :
      mode.id === "shape" ? "選んだ図形がすべて一致すれば完全正答です。順番は問いません。" :
      "正しい順番で一致した項目を数えます。" + (mode.id === "location" ? "位置は左上から右下へ、行ごとに1〜9で表します。" : "");
    get("record").open = false;
    get("record").hidden = !records.length;
    get("log").replaceChildren();
    for (const row of records) {
      const item = document.createElement("li");
      item.textContent = "提示 " + row.prompt + "　正解 " + row.expected + "　回答 " + row.actual +
        "　（" + row.hits + " / " + row.total + "）" +
        (row.pauses ? "　一時停止 "+row.pauses+"回" : "");
      get("log").append(item);
    }
    trainingHistory.finish(get("result"), {
      name: mode.name, reason, records, options: { length, rounds, showMs, holdMs },
      result,
      metrics: trainingHistory.pairs("mem-metrics"),
      conditions: get("context").textContent,
      lines: Array.from(get("log").children, item => item.textContent)
    });
    get("title").focus();
    window.scrollTo(0, 0);
  }

  function mask(hidden) {
    stage.style.visibility = get("actions").style.visibility = hidden ? "hidden" : "";
  }

  function pause() {
    if (!active || paused) return;
    paused = true;
    pauses++;
    timing.pauses++;
    if (pending) {
      const used = Math.max(0,performance.now()-segmentStart);
      accumulated += used;
      remaining = Math.max(0,remaining-used);
    }
    cancelTimers();
    mask(true);
    dialog.showModal();
  }

  function resume() {
    if (!active || !paused || document.hidden || !dialog.open) return;
    dialog.close();
    const token = generation;
    frame = requestAnimationFrame(()=>{
      if (token!==generation || !active) return;
      if (document.hidden) { dialog.showModal(); return; }
      paused = false;
      mask(false);
      if (pending && remaining<=0) {
        const callback = pending;
        pending = null;
        callback(accumulated);
      } else if (pending) arm();
    });
  }

  function close() {
    active = answering = paused = false;
    cancelTimers();
    pending = null;
    if (dialog.open) dialog.close();
    mask(false);
    get("panel").hidden = true;
    document.body.classList.remove("in-task");
  }

  get("undo").onclick = () => { if (canAnswer() && !nback) { answer.pop(); updateInput(); } };
  get("submit").onclick = commit;
  get("stop").onclick = pause;
  get("resume").onclick = resume;
  dialog.oncancel = event => { event.preventDefault(); resume(); };
  get("end").onclick = () => {
    if (!paused || !dialog.open) return;
    dialog.close();
    mask(false);
    finish();
  };
  get("again").onclick = () => start(mode);
  get("return").onclick = () => {
    if (history.state?.fromCategory) history.back();
    else location.replace("#" + mode.category);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  return { form, configure, start, close };
})();
