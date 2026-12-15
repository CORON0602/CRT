const scanningTask = (() => {
  "use strict";

  const task = { id: "guided-scan", name: "左右の図形探索" };
  const form = document.getElementById("scan-form");
  const fields = form.elements;
  const guide = document.getElementById("scan-guide");
  const edge = document.getElementById("edge-guide");
  const direction = document.getElementById("direction-guide");
  const cue = document.getElementById("scan-cue");
  const grid = document.getElementById("number-grid");
  const directions = { free: "自由探索", ltr: "左から右 →", rtl: "← 右から左" };
  const strengths = { none: "なし", light: "弱", medium: "中", strong: "強" };
  const balances = { even: "左右均等", left: "左側重点", right: "右側重点" };

  function read() {
    const [side, amount] = fields.pattern.value.split("-").map(Number);
    const balance = fields.balance.value;
    const leftCount = amount * { even: 2, left: 3, right: 1 }[balance] / 4;
    return sessionPurpose.search({
      side, amount, leftCount, balance, symbol: fields.shape.value,
      focusSide: fields.focusSide.value, anchor: fields.anchor.value,
      direction: fields.direction.value, delay: Number(fields.delay.value),
      seconds: Number(fields.duration.value), remaining: fields.scanRemaining.checked,
      feedback: fields.scanFeedback.checked, level: "custom", layout: "regular", size: "normal"
    });
  }

  function distribution(options) {
    return "左 " + options.leftCount + "個・右 " + (options.amount - options.leftCount) + "個";
  }

  function preview() {
    const options = read();
    document.getElementById("scan-summary").textContent =
      "標的「" + options.symbol + "」　" + distribution(options) + "　／　" + directions[options.direction];
  }

  function round(options) {
    const { side, amount, leftCount, symbol } = options;
    const distractors = [..."○△□◇☆"].filter(item => item !== symbol);
    const cells = Array(side ** 2);
    // Shuffle each half independently, keeping its target quota exact.
    for (const half of [0, 1]) {
      const count = half === 0 ? leftCount : amount - leftCount;
      const pool = Array(count).fill(symbol);
      while (pool.length < cells.length / 2) {
        pool.push(distractors[(pool.length - count) % distractors.length]);
      }
      for (let row = 0; row < side; row++) {
        for (let col = 0; col < side / 2; col++) {
          const index = row * side + half * side / 2 + col;
          cells[index] = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
        }
      }
    }
    return { cells, goals: Array(amount).fill(symbol) };
  }

  function guideBoard(options) {
    const left = options.focusSide === "left";
    grid.dataset.edge = options.focusSide;
    grid.dataset.anchor = options.anchor;
    guide.hidden = options.direction === "free" && ["none", "light"].includes(options.anchor);
    direction.textContent = options.direction === "free" ? "" : directions[options.direction];
    edge.textContent = "";
    if (options.anchor === "medium") edge.textContent = left ? "←" : "→";
    if (options.anchor === "strong") edge.textContent = left ? "← 左端" : "右端 →";
    edge.dataset.edge = options.focusSide;
    cue.hidden = !options.delay;
  }

  function remind(options) {
    if (cue.textContent) return;
    const left = options.focusSide === "left";
    const pending = Array.from(grid.children).some((button, index) =>
      !button.disabled && button.textContent === options.symbol &&
      (index % options.side < options.side / 2) === left);
    const guideLeft = pending ? left : !left;
    cue.textContent = (guideLeft ? "← 左側" : "右側 →") + " も探しましょう";
  }

  function clear() {
    delete grid.dataset.edge;
    delete grid.dataset.anchor;
    guide.hidden = true;
    cue.hidden = true;
    cue.textContent = "";
  }

  function conditions(options) {
    return [
      ["無視側", options.focusSide === "left" ? "左" : "右"],
      ["標的の配分", balances[options.balance] + "（" + distribution(options) + "）"],
      ["目印と誘導", strengths[options.anchor]],
      ["探索方向", directions[options.direction]],
      ["無回答時のヒント", options.delay ? options.delay + "秒後" : "なし"]
    ];
  }

  form.addEventListener("change", preview);
  form.addEventListener("reset", () => queueMicrotask(preview));
  preview();
  return { task, form, read, round, guideBoard, remind, clear, conditions, cue };
})();
