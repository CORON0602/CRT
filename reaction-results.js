const reactionResults = (() => {
  "use strict";
  const {times, summarize} = reactionMeasures;
  const ms = value => Number.isFinite(value) ? Math.round(value)+" ms" : "—";
  const method = "平均・中央値・標本標準偏差・CVは●への正反応のみ。前半と後半は確定試行を順に二分し、奇数なら中央の1試行を比較から除きます。";
  function extra(stats) {
    return [
      ["前半の正反応", stats.firstHits+" 回"],["後半の正反応",stats.secondHits+" 回"],
      ["後半 − 前半",ms(stats.halfDifference)],["未確定分の早押し",stats.pendingEarly+" 回"]
    ];
  }
  function metrics(entry) {
    if (entry.metrics.some(([key])=>key==="前半の正反応")) return entry.metrics;
    return [...entry.metrics,...extra(reactionMeasures.fromEntry(entry))];
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function plot(rows) {
    const chart = document.getElementById("rt-chart");
    const axis = document.getElementById("rt-axis");
    const log = document.getElementById("rt-log");
    const caption = document.getElementById("rt-caption");
    chart.replaceChildren();
    log.replaceChildren();
    axis.replaceChildren();
    const values = times(rows);
    chart.hidden = axis.hidden = !values.length;
    const max = Math.max(100, Math.ceil(Math.max(...values) / 100) * 100);
    caption.textContent = values.length
      ? "横軸は試行順、縦軸は0〜" + max + " ms。棒は正反応、空白はその他の試行です。"
      : "正反応がないため、グラフは表示されません。";
    axis.append(element("span", "1回目"));
    if (rows.length > 1) axis.append(element("span", rows.length + "回目"));
    rows.forEach((row, i) => {
      const bar = document.createElement("div");
      if (row.outcome === "正反応") {
        bar.style.height = Math.max(1, row.rt / max * 100) + "%";
        bar.title = (i + 1) + "回目 " + ms(row.rt);
      }
      chart.append(bar);
      const line = log.insertRow();
      for (const value of [i + 1, row.stimulus, row.outcome, ms(row.rt), row.early, ms(row.waitMs)]) {
        line.insertCell().textContent = value;
      }
    });
    document.getElementById("rt-detail").open = false;
  }

  function display(settings, rows, stats) {
    document.getElementById("rt-method").textContent = method + " 早押しの総数には未確定分も含みます。待機時間は最後の＋から刺激の描画指示までです。";
    const reason = rows.length === settings.count ? "完遂" : "途中終了";
    document.getElementById("rt-heading").textContent = settings.name + "の結果";
    document.getElementById("rt-context").textContent = reason + "　" + rows.length + " / " +
      settings.count + " 試行　回答時間 " + settings.windowMs / 1000 + " 秒";
    const pairs = [
      ["平均反応時間", ms(stats.average)], ["中央値", ms(stats.median)],
      ["標本標準偏差", ms(stats.deviation)], ["変動係数（CV）", stats.cv === null ? "—" : stats.cv.toFixed(1) + "%"],
      ["前半の平均", ms(stats.first)], ["後半の平均", ms(stats.second)],
      ["正反応", stats.hits + " 回"], ["見逃し", stats.misses + " 回"], ["早押し", stats.early + " 回"]
    ];
    if (settings.kind !== "simple") {
      pairs.push(["誤反応", stats.errors + " 回"], ["正しく抑制", stats.inhibited + " 回"]);
    }
    pairs.push(...extra(stats));
    const values = document.getElementById("rt-values");
    values.replaceChildren();
    for (const [label, value] of pairs) {
      const box = document.createElement("div");
      box.append(element("dt", label), element("dd", value));
      values.append(box);
    }
    plot(rows);
  }
  return { display, summarize, plot, metrics, method };
})();
