const searchResults = (() => {
  "use strict";

  function rows(id, pairs) {
    const list = document.getElementById(id);
    list.replaceChildren();
    for (const [label, value] of pairs) {
      const group = document.createElement("div");
      const term = document.createElement("dt");
      const description = document.createElement("dd");
      term.textContent = label;
      description.textContent = value;
      group.append(term, description);
      list.append(group);
    }
  }

  function display(task, options, reason, result) {
    const seconds = ms => ms === null ? "—" : (ms / 1000).toFixed(2) + " 秒";
    const percent = value => value === null ? "—" : value.toFixed(1) + "%";
    const levels = { easy: "初級", medium: "中級", hard: "上級", custom: "個別設定" };
    const sizes = { small: "小", normal: "中", large: "大" };
    const side = options.side;
    document.getElementById("result-task").textContent = task.name + "　／　" + reason;
    rows("metrics", [
      ["所要時間", seconds(result.elapsed)],
      ["標的検出率", percent(result.detection)],
      ["選択正確度", percent(result.accuracy)],
      ["正答数", result.correct + " 個"],
      ["誤答数", result.errors + " 回"],
      ["未正答標的数", result.missed + " 個"],
      ["総回答数", result.responses + " 回"],
      ["初回反応時間", seconds(result.first)],
      ["平均回答間隔", seconds(result.interval)],
      ...searchMeasures.extra(result)
    ]);
    rows("conditions", [
      ["難易度", levels[options.level]],
      ["刺激数", side ** 2 + " 個（" + side + "×" + side + "）"],
      ["標的", task.sequence ? "1〜" + side ** 2 + " の順" : options.symbol + " × " + options.amount + " 個"],
      ["配置", options.layout === "regular" ? "整列" : "不規則"],
      ["刺激サイズ", sizes[options.size]],
      ["制限時間", options.seconds ? options.seconds + " 秒" : "なし"],
      ["残り個数", options.remaining ? "表示" : "非表示"],
      ["正誤フィードバック", options.feedback ? "あり" : "なし"],
      ...(task === scanningTask.task ? scanningTask.conditions(options) : [])
    ]);
  }

  return { display };
})();
