const searchSettings = (() => {
  "use strict";
  const dialog = document.getElementById("settings");
  const form = document.getElementById("options");
  const fields = form.elements;
  const choices = new Map();
  let editing;
  let caption;

  function preset(task, level) {
    const side = { easy: 3, medium: 4, hard: 6 }[level];
    return {
      level, side, symbol: task.target, amount: side,
      size: level === "easy" ? "large" : "normal",
      layout: level === "hard" ? "random" : "regular",
      seconds: 0, feedback: true, remaining: !task.sequence
    };
  }

  function defaults(task) {
    return preset(task, task.sequence ? "easy" : "medium");
  }

  function get(task) {
    return choices.get(task.id) ?? defaults(task);
  }

  function describe(task, options) {
    const instruction = task.sequence
      ? "1から" + options.side ** 2 + "まで順に押す"
      : "「" + options.symbol + "」をすべて押す";
    const time = options.seconds ? options.seconds + "秒" : "時間制限なし";
    return [instruction, options.side + "×" + options.side, time].join(" ・ ");
  }

  function setAmount(value) {
    const maximum = Number(fields.side.value) ** 2 - 1;
    fields.amount.replaceChildren();
    for (let i = 1; i <= maximum; i++) {
      fields.amount.add(new Option(i + "個", i));
    }
    fields.amount.value = Math.min(value, maximum);
  }

  function read() {
    return {
      level: fields.level.value, side: Number(fields.side.value),
      symbol: fields.symbol.value, amount: Number(fields.amount.value),
      layout: fields.layout.value, size: fields.size.value,
      seconds: Number(fields.seconds.value),
      remaining: fields.remaining.checked, feedback: fields.feedback.checked
    };
  }

  function summarize() {
    document.getElementById("summary").textContent = describe(editing, read());
  }

  function fill(options) {
    for (const key of ["level", "side", "symbol", "size", "layout", "seconds"]) {
      fields[key].value = options[key];
    }
    setAmount(options.amount);
    fields.remaining.checked = options.remaining;
    fields.feedback.checked = options.feedback;
    summarize();
  }

  function attach(task, instruction) {
    instruction.textContent = describe(task, get(task));
    const button = document.createElement("button");
    button.textContent = "設定";
    button.setAttribute("aria-label", task.name + "の設定");
    button.addEventListener("click", () => {
      editing = task;
      caption = instruction;
      document.getElementById("settings-title").textContent = task.name + "の設定";
      fields.symbol.parentElement.hidden = !!task.sequence;
      fields.amount.parentElement.hidden = !!task.sequence;
      fields.symbol.replaceChildren();
      if (!task.sequence) {
        const symbols = new Set([task.target, ...task.symbols]);
        for (const symbol of symbols) fields.symbol.add(new Option(symbol, symbol));
      }
      fill(get(task));
      dialog.showModal();
      dialog.scrollTop = 0;
    });
    return button;
  }

  form.addEventListener("change", event => {
    if (event.target === fields.level && fields.level.value !== "custom") {
      fill(preset(editing, fields.level.value));
      return;
    }
    if (event.target === fields.side) setAmount(Number(fields.amount.value));
    fields.level.value = "custom";
    summarize();
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    choices.set(editing.id, read());
    caption.textContent = describe(editing, get(editing));
    dialog.close();
  });
  document.getElementById("cancel-settings").onclick = () => dialog.close();
  document.getElementById("defaults").onclick = () => fill(defaults(editing));
  return { get, attach };
})();
