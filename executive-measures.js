const executiveMeasures = (() => {
  "use strict";
  function summarize(kind, rows) {
    const result = {count:rows.length, correct:rows.filter(r=>r.correct).length};
    if (kind === "switching") {
      for (const [key, changed] of [["switch",true],["repeat",false]]) {
        const subset = rows.slice(1).filter(r=>r.changed === changed);
        result[key+"_trials"] = subset.length;
        result[key+"_correct"] = subset.filter(r=>r.correct).length;
      }
    } else if (rows.length && rows.every(r=>Number.isInteger(r.hits) && r.total>0)) {
      result.hits = rows.reduce((n,r)=>n+r.hits,0);
      result.total = rows.reduce((n,r)=>n+r.total,0);
    }
    return result;
  }
  function extra(kind, result) {
    if (!result.total) return [];
    return [[kind === "steps" ? "位置の一致" : "条件の達成", result.hits+" / "+result.total+"（"+(100*result.hits/result.total).toFixed(1)+"%）"]];
  }
  return {summarize, extra};
})();
