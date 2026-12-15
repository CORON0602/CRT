const reactionTask = (() => {
  "use strict";
  const form = document.getElementById("rt-form");
  const fields = form.elements;
  const panel = document.getElementById("reaction");
  const play = document.getElementById("rt-play");
  const result = document.getElementById("rt-result");
  const dialog = document.getElementById("rt-dialog");
  const pad = document.getElementById("rt-pad");
  const symbol = document.getElementById("rt-symbol");
  const message = document.getElementById("rt-message");
  const rules = {
    simple: { share: 1, text: "● が出たら押す" },
    select: { share: 0.3, text: "● だけ押す。▲ と ■ は待つ" },
    inhibit: { share: 0.8, text: "● は押す。× は待つ" }
  };
  let settings;
  let phase = "idle";
  let queue;
  let records;
  let early;
  let onset, waitMs, plannedWaitMs;
  let generation = 0;
  let timeout;
  let frame;

  function buildTrials(kind, count) {
    const targets = Math.round(count * rules[kind].share);
    const trials = Array.from({ length: count }, (_, i) => {
      if (i < targets) return "●";
      if (kind === "inhibit") return "×";
      return i % 2 ? "▲" : "■";
    });
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [trials[i], trials[j]] = [trials[j], trials[i]];
    }
    return trials;
  }

  function cancel() {
    generation++;
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
  }

  function finish() {
    cancel();
    phase = "done";
    play.hidden = true;
    result.hidden = false;
    const stats = reactionMeasures.summarize(records, early);
    reactionResults.display(settings, records, stats);
    trainingHistory.finish(result, {
      name: settings.name, reason: records.length === settings.count ? "完遂" : "途中終了",
      options: settings, records, result: stats,
      metrics: trainingHistory.pairs("rt-values"),
      conditions: document.getElementById("rt-context").textContent,
      lines: records.map(row => [row.stimulus, row.outcome, row.rt === null ? "—" : Math.round(row.rt) + " ms",
        "早押し " + row.early + "回", "待機 " + Math.round(row.waitMs) + " ms"].join("　"))
    });
    document.getElementById("rt-heading").focus();
    window.scrollTo(0, 0);
  }

  function record(elapsed) {
    if (phase !== "visible") return;
    cancel();
    const scored = reactionMeasures.classify(queue[records.length],elapsed,settings.windowMs);
    records.push({ ...scored, early, waitMs, plannedWaitMs, closedMs:elapsed });
    early = 0;
    if (records.length === queue.length) finish();
    else waitForStimulus();
  }

  // A timer can run before the fractional deadline or late under load.
  function checkDeadline(token) {
    if (phase !== "visible" || token !== generation) return;
    const elapsed = performance.now()-onset;
    if (elapsed >= settings.windowMs) record(elapsed);
    else timeout = setTimeout(()=>checkDeadline(token), Math.ceil(settings.windowMs-elapsed));
  }

  function waitForStimulus() {
    cancel();
    phase = "waiting";
    symbol.textContent = "＋";
    message.textContent = "";
    document.getElementById("rt-progress").textContent = (records.length + 1) + " / " + queue.length;
    const token = generation;
    const waitingSince = performance.now();
    plannedWaitMs = 1000 + Math.random()*1500;
    function prepare() {
      if (phase !== "waiting" || token !== generation) return;
      if (document.hidden) return pause();
      const left = plannedWaitMs-(performance.now()-waitingSince);
      if (left>0) {
        timeout = setTimeout(prepare,Math.ceil(left));
        return;
      }
      frame = requestAnimationFrame(()=>{
        if (phase !== "waiting" || token !== generation) return;
        if (document.hidden) return pause();
        message.textContent = "";
        symbol.textContent = queue[records.length];
        onset = performance.now();
        waitMs = onset-waitingSince;
        phase = "visible";
        timeout = setTimeout(()=>checkDeadline(token),settings.windowMs);
      });
    }
    timeout = setTimeout(prepare,Math.ceil(plannedWaitMs));
  }

  function respond() {
    if (document.hidden) return pause();
    if (phase === "waiting") {
      early++;
      waitForStimulus();
      message.textContent = sessionPurpose.evaluating() ? "" : "図形が出るまで待ちましょう";
    } else if (phase === "visible") {
      record(performance.now()-onset);
    }
  }

  function pause() {
    if (phase !== "waiting" && phase !== "visible") return;
    if (phase === "visible") {
      const elapsed = performance.now()-onset;
      if (elapsed >= settings.windowMs) record(elapsed);
      if (phase === "done") return;
    }
    cancel();
    phase = "paused";
    symbol.textContent = "＋";
    dialog.showModal();
  }

  function resume() {
    if (phase !== "paused" || document.hidden) return;
    dialog.close();
    pad.focus();
    waitForStimulus();
  }

  function start() {
    if (!practiceMode.prepare(form)) return;
    trainingHistory.begin();
    const kind = fields.kind.value;
    settings = {
      kind, name: fields.kind.selectedOptions[0].textContent,
      count: Number(fields.trials.value), windowMs: Number(fields.windowMs.value)
    };
    records = [];
    early = 0;
    queue = buildTrials(kind, settings.count);
    panel.hidden = false;
    play.hidden = false;
    result.hidden = true;
    document.body.classList.add("in-task");
    document.getElementById("rt-name").textContent = settings.name;
    document.getElementById("rt-instruction").textContent = rules[kind].text;
    pad.focus();
    window.scrollTo(0, 0);
    waitForStimulus();
    if (document.hidden) pause();
  }

  function close() {
    cancel();
    phase = "idle";
    if (dialog.open) dialog.close();
    panel.hidden = true;
    document.body.classList.remove("in-task");
    records = [];
  }

  function describe() {
    const rule = rules[fields.kind.value];
    document.getElementById("rt-rule").textContent = rule.text + "（● の割合 " + rule.share * 100 + "%）";
  }

  form.addEventListener("change", describe);
  describe();
  pad.addEventListener("pointerdown", event => {
    if (event.isPrimary && event.button === 0) respond();
  });
  pad.addEventListener("keydown", event => {
    if (event.code === "Space" || event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) respond();
    }
  });
  pad.addEventListener("click", event => {
    if (event.detail === 0) respond();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  document.getElementById("rt-stop").onclick = pause;
  dialog.oncancel = event => {
    event.preventDefault();
    resume();
  };
  document.getElementById("rt-resume").onclick = resume;
  document.getElementById("rt-end").onclick = () => {
    if (phase !== "paused") return;
    dialog.close();
    finish();
  };
  document.getElementById("rt-again").onclick = start;
  document.getElementById("rt-return").onclick = () => {
    if (history.state?.fromCategory) history.back();
    else location.replace("#processing-speed");
  };
  return { form, start, close };
})();
