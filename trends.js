const trainingTrends = (() => {
  "use strict";
  const get = id => document.getElementById("trend-" + id);
  const metricSelect = get("metric");
  const reason = get("reason");
  const condition = get("condition");
  const stamp = new Intl.DateTimeFormat("ja-JP", { dateStyle: "short", timeStyle: "medium" });
  const colors = ["#006459", "#a83f14"];
  let rows = [];
  let metrics = [];
  let group;

  function node(tag, text) {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  }

  function graphic(tag, attrs, text) {
    const item = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, value);
    if (text !== undefined) item.textContent = text;
    return item;
  }

  function plot(points, metric, labels) {
    const svg = graphic("svg", { viewBox: "0 0 600 260", role: "img",
      "aria-label": metric.label + "の推移。数値は下の一覧で確認できます。" });
    const limit = trendData.scale(points, metric);
    const x = i => points.length === 1 ? 320 : 78 + i * 492 / (points.length - 1);
    const y = value => 216 - 190 * value / limit;
    for (let i = 0; i <= 4; i++) {
      const value = i * limit / 4;
      svg.append(graphic("line", { x1: 70, x2: 580, y1: y(value), y2: y(value), stroke: "#c6d7d1" }));
      svg.append(graphic("text", { x: 61, y: y(value) + 5, "text-anchor": "end" }, +value.toFixed(2)));
    }
    const stride = Math.max(1, Math.ceil((points.length - 1) / 6));
    points.forEach((point, i) => {
      if (i === points.length - 1 || (i % stride === 0 && points.length - 1 - i >= stride / 2)) {
        svg.append(graphic("text", { x: x(i), y: 244, "text-anchor": "middle" }, i + 1));
      }
    });
    labels.forEach((label, index) => {
      let previous;
      points.forEach((point, i) => {
        const value = point.values[index];
        if (value !== null) {
          if (previous != null) {
            svg.append(graphic("line", {
              x1: x(i - 1), y1: y(previous), x2: x(i), y2: y(value),
              stroke: colors[index], "stroke-width": 3, "stroke-dasharray": index ? "8 5" : "none"
            }));
          }
          const dot = index ? graphic("rect", { x: x(i) - 4, y: y(value) - 4, width: 8, height: 8 })
            : graphic("circle", { cx: x(i), cy: y(value), r: 6 });
          dot.setAttribute("fill", colors[index]);
          dot.append(graphic("title", {}, stamp.format(point.entry.started) + " " + label + " " + trendData.format(value, metric)));
          svg.append(dot);
        }
        previous = value;
      });
    });
    const cursor = graphic("line", {y1:12,y2:220,stroke:"#485a63","stroke-width":2,"stroke-dasharray":"3 4"});
    svg.prepend(cursor);
    let selected;
    function select(i) {
      selected = Math.max(0,Math.min(points.length-1,i));
      cursor.setAttribute("x1",x(selected));
      cursor.setAttribute("x2",x(selected));
      const p = points[selected];
      get("value").textContent = (selected+1)+" / "+points.length+"回　"+stamp.format(p.entry.started)+"　"+
        labels.map((label,j)=>label+" "+trendData.format(p.values[j],metric)).join("　")+"　"+p.entry.reason+"　"+p.setting;
      get("prev").disabled = selected === 0;
      get("next").disabled = selected === points.length-1;
    }
    get("prev").onclick = () => select(selected-1);
    get("next").onclick = () => select(selected+1);
    svg.onclick = event => {
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const p = new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      select(Math.round((p.x-78)*(points.length-1)/492));
    };
    get("plot").replaceChildren(svg);
    select(points.length-1);
  }

  function compare(points, labels, metric) {
    const box = get("comparison");
    box.replaceChildren();
    labels.forEach((label, index) => {
      const valid = points.filter(p => p.values[index] !== null);
      const first = valid[0];
      const last = valid[valid.length - 1];
      const line = node("div", "");
      line.append(node("strong", (index ? "■ " : "● ") + label + "（" + valid.length + "件）"));
      if (first) {
        const start = first.values[index];
        const end = last.values[index];
        const value = (p, n) => stamp.format(p.entry.started) + "　" + trendData.format(n, metric);
        line.append(node("p", "範囲内の初回　" + value(first, start)));
        if (valid.length > 1) {
          line.append(node("p", "最新の有効値　" + value(last, end)));
          line.append(node("b", "初回との差　" + trendData.format(end - start, metric, true)));
          const prev = points[points.length-2].values[index];
          const latest = points[points.length-1].values[index];
          line.append(node("p", "前回との差　"+(prev === null || latest === null ? "算出不可" : trendData.format(latest-prev,metric,true))));
        } else line.append(node("p", "2件以上で変化量を表示します。"));
      } else line.append(node("p", "算出できる記録がありません。"));
      box.append(line);
    });
  }

  function table(points, labels, metric) {
    const table = get("table");
    table.replaceChildren();
    const header = table.createTHead().insertRow();
    for (const label of ["回", "開始日時", ...labels, "終了理由", "実施条件"]) header.append(node("th", label));
    const body = table.createTBody();
    points.forEach(({ entry, values, setting }, i) => {
      const row = body.insertRow();
      for (const text of [i + 1, stamp.format(entry.started), ...values.map(v => trendData.format(v, metric)), entry.reason, setting]) {
        row.insertCell().textContent = text;
      }
    });
  }

  function draw() {
    if (!rows.length) return;
    const metric = metrics[metricSelect.selectedIndex];
    const labels = metric.series ?? [metric.label];
    const filtered = rows.filter(({ entry, setting }) =>
      (!reason.value || reason.value === entry.reason) && (!condition.value || condition.value === setting)
    ).map(({ entry, setting }) => ({ entry, setting, values: trendData.values(entry, metric) }));
    const points = filtered.slice(-Number(get("limit").value));
    const mixed = new Set(points.map(p => p.setting)).size > 1;
    const reasons = new Set(points.map(p => p.entry.reason)).size > 1;
    get("setting").textContent = condition.value || "全条件";
    get("info").textContent = points.length ? "該当 " + filtered.length + "件中、最新の " + points.length + "件を表示。グラフをタップして各回を確認できます。" +
      (mixed ? "異なる実施条件を含みます。" : "") + (reasons ? "複数の終了理由を含みます。" : "")
      : "該当する記録がありません。条件または終了理由を変更してください。";
    get("output").hidden = !points.length;
    get("share").hidden = !points.length || !reports.canSharePDF();
    get("share").onclick = points.length ? () => reports.trend(points,metric,labels,true) : null;
    get("pdf").onclick = points.length ? () => reports.trend(points, metric, labels) : null;
    if (!points.length) {
      get("prev").onclick = get("next").onclick = null;
      for (const id of ["plot","value","comparison","table","key"]) get(id).replaceChildren();
      return;
    }
    const comparable = trendData.comparable(points);
    if (comparable) compare(points, labels, metric);
    else get("comparison").textContent = "変化量を確認するには実施条件と終了理由をそれぞれ1つに絞ってください。";
    plot(points, metric, labels);
    table(points, labels, metric);
    get("key").textContent = "横軸は実施順、縦軸は" + metric.label + "（" + metric.unit + "）。" +
      (metric.series ? "● 左、■ 右。中央列は除外します。" : "") +
      "算出できない回は空白です。" + (comparable ? "初回との差は表示範囲の有効値で比較。前回との差は末尾2件で比較。" : "");
  }

  function clear() {
    rows = [];
    get("prev").onclick = get("next").onclick = null;
    get("value").textContent = "";
    get("limit").value = "0";
    get("share").onclick = null;
    get("share").hidden = true;
    get("pdf").onclick = null;
    group = "";
    get("body").hidden = true;
    get("empty").textContent = "患者と課題を選択してください。";
    for (const id of ["plot", "table", "comparison", "condition", "metric", "reason", "title", "setting", "info"]) {
      get(id).replaceChildren();
    }
  }

  function update(entries, task, patient) {
    if (!entries.length || !task) {
      clear();
      get("empty").textContent = entries.length ? "上の「課題」で比較する課題を1つ選んでください。" : "対象の記録がありません。";
      return;
    }
    if (entries.some(e=>e.patient !== entries[0].patient || e.name !== task)) {
      clear();
      get("empty").textContent = "患者と課題を1つずつ選んでください。";
      return;
    }
    if (new Set(entries.map(sessionPurpose.key)).size > 1) {
      clear();
      get("empty").textContent = "実施目的が異なる記録があります。上の「実施目的」で1区分を選んでください。";
      return;
    }
    patient += "　" + sessionPurpose.label(entries[0]);
    const same = group === patient + task;
    if (!same) get("limit").value = "0";
    const oldMetric = same ? metricSelect.selectedIndex : 0;
    const oldCondition = same ? condition.value : null;
    const oldReason = same ? reason.value : "";
    group = patient + task;
    get("body").hidden = false;
    get("empty").textContent = "";
    get("title").textContent = patient + "　" + task;
    metrics = trendData.metrics(entries[0]);
    metricSelect.replaceChildren(...metrics.map(m => new Option(m.label)));
    metricSelect.selectedIndex = oldMetric;
    const settings = [...new Set(entries.map(trendData.condition))];
    const reasons = [...new Set(entries.map(entry => entry.reason))];
    condition.replaceChildren(...settings.map(s => new Option(s)), new Option("全条件をまとめて表示", ""));
    const initial = trendData.defaults(entries, same ? {setting:oldCondition, reason:oldReason} : null);
    condition.value = initial.setting;
    reason.replaceChildren(new Option("すべて", ""), ...reasons.map(s => new Option(s)));
    reason.value = initial.reason;
    rows = entries.map(entry => ({ entry, setting: trendData.condition(entry) })).reverse();
    draw();
  }

  for (const select of [metricSelect, reason, condition, get("limit")]) select.onchange = draw;
  return { update, clear };
})();
