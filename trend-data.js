const trendData = (() => {
  "use strict";

  const ratio = (hits, total) => total ? 100 * hits / total : null;
  const field = (label, unit, key) => ({ label, unit, read: entry => entry.result[key] });
  const rate = (label, numerator, denominator) => ({
    label, unit: "%", read: entry => ratio(entry.result[numerator], entry.result[denominator])
  });

  function lateral(entry) {
    const areas = searchMeasures.regions(entry.cells,entry.options.side);
    return ["left","right"].map(key=>areas.find(a=>a.key===key).pct);
  }

  function metrics(entry) {
    if (entry.cells) return [
      field("所要時間", "秒", "elapsed"), field("標的検出率", "%", "detection"),
      field("選択正確度", "%", "accuracy"),
      { label: "左右別の標的検出率", unit: "%", read: lateral, series: ["左", "右"] },
      field("正答数", "個", "correct"), field("未正答標的数", "個", "missed"),
      field("誤答数", "回", "errors"), field("初回反応時間", "秒", "first"),
      field("平均回答間隔", "秒", "interval"),
      ...[["反復回答数","回","repeated"],["未回答の標的","個","untouched"],["誤答のみの標的","個","wrongOnly"]]
        .map(([label,unit,key])=>({label,unit,read:entry=>searchMeasures.counts(entry.cells)[key]}))
    ];
    if (entry.options.kind) {
      const list = [
        field("平均反応時間", "ms", "average"), field("中央値", "ms", "median"),
        field("標準偏差", "ms", "deviation"), field("変動係数", "%", "cv"),
        field("前半の平均", "ms", "first"), field("後半の平均", "ms", "second"),
        field("正反応数", "回", "hits"), field("見逃し数", "回", "misses"),
        field("早押し数", "回", "early")
      ];
      if (entry.options.kind !== "simple") list.push(field("誤反応数", "回", "errors"), field("正しい抑制数", "回", "inhibited"));
      return list;
    }
    if (entry.options.exerciseKind) {
      const list = [rate("正答率", "correct", "count"), field("正答数", "問", "correct")];
      if (entry.options.exerciseKind === "switching") {
        for (const changed of [true, false]) {
          list.push({
            label: changed ? "切り替え直後の正答率" : "継続時の正答率", unit: "%",
            read(entry) {
              const subset = entry.records.slice(1).filter(row => row.changed === changed);
              return ratio(subset.filter(row => row.correct).length, subset.length);
            }
          });
        }
      }
      if (entry.options.exerciseKind !== "switching")
        list.push(rate(entry.options.exerciseKind === "steps" ? "位置の一致率" : "条件達成率", "hits", "total"));
      return list;
    }
    if (entry.name === "N-back") return [rate("正答率", "complete", "count"), field("正答数", "回", "complete")];
    return [rate("完全正答率", "complete", "count"), rate("項目別正答率", "hits", "total"),
      field("完全正答数", "回", "complete")];
  }

  function condition(entry) {
    const o = entry.options;
    if (entry.cells) return entry.conditions;
    if (o.kind) return o.count + "試行・回答時間 " + o.windowMs / 1000 + "秒";
    if (o.exerciseKind) {
      if (o.exerciseKind === "switching") return o.scenario + "問・" + o.blockSize + "問ごとに変更";
      return o.scenario === "all" ? "全3場面" : executiveRounds.scenes[o.exerciseKind][Number(o.scenario)].title;
    }
    const mode = memoryRounds.modes.find(item => item.name === entry.name);
    return [mode?.unit + " " + o.length, o.rounds + "回", "提示 " + o.showMs / 1000 + "秒",
      "保持 " + o.holdMs / 1000 + "秒"].join("・");
  }

  function values(entry, metric) {
    const raw = metric.read(entry);
    return [raw].flat().map(value => {
      if (!Number.isFinite(value)) return null;
      return metric.unit === "秒" ? value / 1000 : value;
    });
  }

  function format(value, metric, difference = false) {
    if (value === null) return "—";
    const digits = metric.unit === "秒" ? 2 : metric.unit === "%" ? 1 : 0;
    const text = Number(value.toFixed(digits));
    const unit = difference && metric.unit === "%" ? "ポイント" : metric.unit;
    return (difference && text > 0 ? "+" : "") + text.toFixed(digits) + " " + unit;
  }

  function scale(points, metric) {
    const peak = points.reduce((max, point) => Math.max(max, ...point.values), 0);
    const bounded = metric.unit === "%" && metric.label !== "変動係数";
    const minimum = metric.unit === "秒" ? 0.04 : 4;
    const step = 10 ** Math.floor(Math.log10(Math.max(peak, minimum) / 4));
    return bounded ? 100 : 4 * Math.ceil(Math.max(peak, minimum) / (4 * step)) * step;
  }

  function defaults(entries, previous) {
    const available = previous && entries.some(e =>
      (!previous.reason || e.reason === previous.reason) &&
      (!previous.setting || condition(e) === previous.setting));
    if (available) return previous;
    const target = entries.find(e => e.reason === "完遂") || entries[0];
    return {reason:target.reason, setting:condition(target)};
  }

  function comparable(points) {
    return points.every(p => p.setting === points[0].setting &&
      p.entry.reason === points[0].entry.reason &&
      p.entry.patient === points[0].entry.patient &&
      p.entry.name === points[0].entry.name &&
      sessionPurpose.key(p.entry) === sessionPurpose.key(points[0].entry));
  }

  return { defaults, comparable, metrics, condition, values, format, scale };
})();
