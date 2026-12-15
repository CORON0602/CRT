const searchExercise = (() => {
  "use strict";

  const exercise = document.getElementById("exercise");
  const playing = document.getElementById("playing");
  const finished = document.getElementById("finished");
  const grid = document.getElementById("number-grid");
  const target = document.getElementById("target");
  const hint = document.getElementById("hint");
  const dialog = document.getElementById("confirm-stop");
  let currentTask;
  let goals;
  let found;
  let options;
  const timer = document.getElementById("timer");
  let interval;
  let startedAt;
  let answers;
  let active = false;
  let last;
  let pausedAt;
  let limit;

  function finish(reason, elapsed) {
    if (!active) return;
    active = false;
    clearInterval(interval);
    const cells = spatialResults.display(grid, currentTask, options, answers);
    playing.hidden = true;
    finished.hidden = false;
    const result = searchMeasures.summarize(cells, answers, elapsed);
    searchResults.display(currentTask, options, reason, result);
    const regions = searchMeasures.regionRows(cells,options.side);
    trainingHistory.finish(finished, {
      name: currentTask.name, reason, options, result, answers,
      cells,
      metrics: [...trainingHistory.pairs("metrics"), ...regions],
      conditions: trainingHistory.pairs("conditions").map(pair => pair.join(" ")).join("　"),
      lines: Array.from(document.querySelectorAll("#order-list li"), item => item.textContent)
    });
    document.getElementById("result-info").open = false;
    const title = document.getElementById("complete");
    title.textContent = reason === "完遂" ? "課題が終わりました" :
      reason === "時間切れ" ? "時間になりました" : "課題を中止しました";
    title.focus();
    window.scrollTo(0, 0);
  }

  function tick() {
    if (!active || dialog.open) return;
    const elapsed = performance.now() - startedAt;
    const remaining = limit - elapsed;
    if (remaining <= 0) {
      finish("時間切れ", limit);
      return;
    }
    if (options.seconds) timer.textContent = "残り " + Math.ceil(remaining / 1000) + " 秒";
    if (options.delay && elapsed - (last ?? 0) >= options.delay * 1000) {
      hint.textContent = "";
      scanningTask.remind(options);
    }
  }

  function runTimer() {
    if (!options.seconds && !options.delay) return;
    interval = setInterval(tick, 200);
    tick();
  }

  function updatePrompt() {
    target.textContent = goals[found];
    document.getElementById("lead").textContent = currentTask.sequence ? "次は" : "";
    document.getElementById("action").textContent = currentTask.sequence
      ? "を押してください"
      : "をすべて押す";
    if (options.remaining) {
      document.getElementById("action").textContent += "（残り" + (goals.length - found) + "個）";
    }
  }

  function choose(button, symbol, index, event) {
    if (!active || playing.hidden || dialog.open || button.disabled) return;
    const elapsed = performance.now() - startedAt;
    if (elapsed >= limit) {
      finish("時間切れ", limit);
      return;
    }
    const position = spatialResults.position(grid, button, event);
    answers.push({ index, elapsed, ...position, correct: symbol === goals[found] });
    last = elapsed;
    if (options.delay) scanningTask.cue.textContent = "";
    if (symbol !== goals[found]) {
      if (!options.feedback) return;
      hint.textContent = goals[found] + " を探してみましょう";
      return;
    }
    found++;
    hint.textContent = "";
    button.disabled = true;
    if (options.feedback) button.setAttribute("aria-label", symbol + " 選択済み");
    if (found === goals.length) {
      finish("完遂", elapsed);
      return;
    }
    updatePrompt();
  }

  function start(task, settings) {
    if (!practiceMode.allowSearch(task)) return;
    clearInterval(interval);
    trainingHistory.begin();
    options = sessionPurpose.search(settings);
    limit = options.seconds ? options.seconds * 1000 : Infinity;
    answers = [];
    spatialResults.clear();
    active = true;
    last = null;
    timer.hidden = !options.seconds;
    currentTask = task;
    scanningTask.clear();
    const scanning = task === scanningTask.task;
    if (scanning) scanningTask.guideBoard(options);
    document.getElementById("return").textContent = scanning ? "半側空間無視に戻る" : "注意機能に戻る";
    const round = scanning ? scanningTask.round(options) : createSearchRound(task, options);
    goals = round.goals;
    found = 0;
    exercise.setAttribute("aria-label", task.name);
    grid.style.setProperty("--side", options.side);
    grid.dataset.size = options.size;
    grid.classList.toggle("quiet", !options.feedback);
    grid.classList.toggle("sequence", !!task.sequence);
    grid.replaceChildren();
    for (const [index, symbol] of round.cells.entries()) {
      const button = document.createElement("button");
      const label = document.createElement("span");
      label.textContent = symbol;
      button.append(label);
      if (options.layout === "random") {
        // Keep the whole hit area inside its cell, even on narrow screens.
        const offset = () => (Math.random() * 2 - 1).toFixed(3);
        button.style.setProperty("--dx", offset());
        button.style.setProperty("--dy", offset());
        button.className = "scattered";
      }
      button.addEventListener("click", event => choose(button, symbol, index, event));
      grid.append(button);
    }
    updatePrompt();
    hint.textContent = "";
    exercise.hidden = false;
    playing.hidden = false;
    finished.hidden = true;
    document.body.classList.add("in-task");
    document.getElementById("prompt").focus();
    window.scrollTo(0, 0);
    startedAt = performance.now();
    if (document.hidden) pause();
    else runTimer();
  }

  function close() {
    active = false;
    clearInterval(interval);
    if (dialog.open) dialog.close();
    scanningTask.clear();
    answers = [];
    spatialResults.clear();
    exercise.hidden = true;
    document.body.classList.remove("in-task");
    grid.replaceChildren();
  }

  function returnToCategory() {
    if (window.history.state?.fromCategory) {
      window.history.back();
    } else {
      window.location.replace(currentTask === scanningTask.task ? "#spatial-neglect" : "#attention");
    }
  }

  function pause() {
    if (!active || dialog.open) return;
    clearInterval(interval);
    pausedAt = performance.now();
    if (pausedAt - startedAt >= limit) {
      finish("時間切れ", limit);
      return;
    }
    dialog.showModal();
  }
  document.getElementById("stop").addEventListener("click", pause);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

  function resume() {
    if (!active || !dialog.open) return;
    startedAt += performance.now() - pausedAt;
    dialog.close();
    runTimer();
  }

  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    resume();
  });
  document.getElementById("resume").addEventListener("click", resume);
  document.getElementById("quit").addEventListener("click", () => {
    dialog.close();
    finish("途中終了", pausedAt - startedAt);
  });
  document.getElementById("return").addEventListener("click", returnToCategory);
  document.getElementById("retry").addEventListener("click", () => start(currentTask, options));
  return { start, close };
})();
