const executiveTask = (() => {
  "use strict";

  const get = name => document.getElementById("exec-" + name);
  const form = get("form");
  const fields = form.elements;
  const dialog = get("dialog");
  const options = get("options");
  const data = executiveRounds;
  let kind;
  let problems;
  let current;
  let selected;
  let records;

  function configure() {
    const value = fields.exerciseKind.value;
    const switching = value === "switching";
    get("block").hidden = !switching;
    get("label").textContent = switching ? "問題数" : "場面";
    const entries = switching ? [6, 12, 18].map(n => new Option(n + "問", n)) :
      [new Option("全3場面", "all"), ...data.scenes[value].map((item,i) => new Option(item.title, i))];
    fields.scenario.replaceChildren(...entries);
    get("help").textContent = {
      steps: "カードを行う順に押して、生活行為の手順を組み立てます。",
      switching: "色・形・数字のうち、指定された特徴だけを見本に合わせます。",
      plan: "時間と順序の条件に合わせて、4つの予定を組み立てます。",
      shop: "予算を守りながら、指定された種類の商品を各1点選びます。"
    }[value];
  }

  function describe() {
    return selected.map((index, i) => {
      const prefix = kind === "plan" ? (current.hour + i) + "時 " : "";
      return prefix + data.label(kind, current, index);
    }).join(kind === "shop" ? "、" : " → ");
  }

  function update() {
    const needed = kind === "switching" ? 1 : kind === "shop" ? 3 : current.items.length;
    const full = selected.length === needed;
    for (const button of options.children) {
      const position = selected.indexOf(Number(button.value));
      button.setAttribute("aria-pressed", String(position >= 0));
      button.disabled = full && position < 0 && kind !== "switching";
      const badge = button.querySelector("small");
      if (position < 0) badge.textContent = "";
      else if (kind === "plan") badge.textContent = current.hour + position + "時";
      else badge.textContent = kind === "steps" ? String(position + 1) : "✓";
    }
    get("confirm").disabled = !full;
    get("undo").disabled = !selected.length;
    let text = selected.length ? describe() : "カードを選んでください";
    if (kind === "shop" && !sessionPurpose.evaluating()) {
      const cost = data.cost(current, selected);
      const diff = current.budget - cost;
      text = "合計 " + cost + "円　" + (diff >= 0 ? "残り " + diff + "円" : Math.abs(diff) + "円超過") +
        "　" + selected.length + " / 3点";
    }
    get("response").textContent = text;
  }

  function choose(index) {
    if (selected.includes(index)) selected = selected.filter(value => value !== index);
    else if (kind === "switching") selected = [index];
    else selected.push(index);
    update();
  }

  function card(text) {
    const label = document.createElement("span");
    label.textContent = text;
    if (kind === "switching") label.dataset.color = text[0];
    return label;
  }

  function present() {
    current = problems[records.length];
    selected = [];
    get("progress").textContent = (records.length + 1) + " / " + problems.length;
    get("topic").textContent = current.title;
    get("rule").textContent = data.instruction(kind, current);
    get("sample").hidden = !current.sample;
    if (current.sample) get("sample").replaceChildren("見本　", card(current.sample));
    options.dataset.kind = kind;
    options.replaceChildren();
    for (const index of current.order) {
      const button = document.createElement("button");
      button.value = index;
      button.append(document.createElement("small"), card(data.label(kind, current, index)));
      button.onclick = () => choose(index);
      options.append(button);
    }
    update();
    get("title").focus();
    window.scrollTo(0, 0);
  }

  function start() {
    if (!practiceMode.prepare(form)) return;
    trainingHistory.begin();
    kind = fields.exerciseKind.value;
    problems = data.generate(kind, fields.scenario.value, Number(fields.blockSize.value));
    records = [];
    get("panel").hidden = false;
    get("play").hidden = false;
    get("results").hidden = true;
    get("title").textContent = fields.exerciseKind.selectedOptions[0].textContent;
    document.body.classList.add("in-task");
    present();
  }

  function score(rows) {
    const correct = rows.filter(row => row.correct).length;
    return rows.length ? correct + " / " + rows.length + "（" + (100 * correct / rows.length).toFixed(1) + "%）" : "—";
  }

  function finish() {
    get("play").hidden = true;
    get("results").hidden = false;
    get("heading").textContent = get("title").textContent + "の結果";
    const result = executiveMeasures.summarize(kind, records);
    const extra = executiveMeasures.extra(kind,result);
    const reason = records.length === problems.length ? "完遂" : "途中終了";
    get("summary").textContent = reason + "　確定 " + records.length + " / " + problems.length + "問　正答 " + score(records) + (extra.length ? "　"+extra[0].join(" ") : "");
    get("breakdown").textContent = kind === "switching"
      ? fields.blockSize.value + "問ごとに変更　切り替え直後 " + score(records.filter(row => row.changed)) +
        "　同じルールの継続時 " + score(records.filter((row,i) => i > 0 && !row.changed)) + "（初問は内訳から除外）"
      : "全手順または全条件が一致した問題を正答として集計します。";
    const log = get("log");
    log.replaceChildren();
    if (!records.length) log.textContent = "確定した回答はありません。";
    records.forEach((record,i) => {
      const item = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = (i+1) + "　" + record.title + "　" + (record.correct ? "正答" : "誤答");
      const response = document.createElement("p");
      response.textContent = "回答　" + record.answer;
      const detail = document.createElement("p");
      detail.textContent = record.detail;
      item.append(summary, response, detail);
      log.append(item);
    });
    const conditions = fields.scenario.selectedOptions[0].textContent;
    trainingHistory.finish(get("results"), {
      name: get("title").textContent, reason, records, options: Object.fromEntries(new FormData(form)),
      result,
      conditions: conditions + "　" + get("breakdown").textContent,
      metrics: [["確定", records.length + " / " + problems.length], ["正答", score(records)], ...extra],
      lines: records.map(row => [row.title, row.correct ? "正答" : "誤答", "回答 " + row.answer, row.detail].join("　"))
    });
    get("heading").focus();
    window.scrollTo(0, 0);
  }

  function close() {
    if (dialog.open) dialog.close();
    get("panel").hidden = true;
    document.body.classList.remove("in-task");
  }

  fields.exerciseKind.onchange = configure;
  get("undo").onclick = () => { selected.pop(); update(); };
  get("confirm").onclick = () => {
    if (get("confirm").disabled || get("play").hidden || dialog.open) return;
    get("confirm").disabled = true;
    records.push({ title: current.title, changed: current.changed, answer: describe(), ...data.grade(kind, current, selected) });
    if (records.length === problems.length) finish();
    else present();
  };
  get("stop").onclick = () => dialog.showModal();
  get("resume").onclick = () => dialog.close();
  get("end").onclick = () => { dialog.close(); finish(); };
  get("retry").onclick = start;
  get("return").onclick = () => {
    if (history.state?.fromCategory) history.back();
    else location.replace("#executive");
  };
  configure();
  return { form, start, close };
})();
