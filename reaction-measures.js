// Browser time is monotonic. A frame callback is a presentation request, not proof of physical onset.
const reactionMeasures = (() => {
  "use strict";
  function classify(stimulus, elapsed, windowMs) {
    const rt = Number.isFinite(elapsed) && elapsed >= 0 && elapsed < windowMs ? elapsed : null;
    const outcome = stimulus === "●"
      ? (rt === null ? "見逃し" : "正反応")
      : (rt === null ? "正しく抑制" : "誤反応");
    return { stimulus, outcome, rt };
  }

  const mean = values => values.length ? values.reduce((sum,x)=>sum+x,0)/values.length : null;
  const times = rows => rows.filter(r=>r.outcome==="正反応" && Number.isFinite(r.rt)).map(r=>r.rt);
  const recordedEarly = rows => rows.reduce((sum,r)=>sum+r.early,0);

  function summarize(rows, pendingEarly=0) {
    const values = times(rows).sort((a,b)=>a-b);
    const n = values.length;
    const average = mean(values);
    const median = n ? (values[Math.floor((n-1)/2)] + values[Math.floor(n/2)])/2 : null;
    const deviation = n>1 ? Math.sqrt(values.reduce((s,x)=>s+(x-average)**2,0)/(n-1)) : null;
    const half = Math.floor(rows.length/2);
    const firstTimes = times(rows.slice(0,half));
    const lastTimes = times(rows.slice(rows.length-half));
    const first = mean(firstTimes), second = mean(lastTimes);
    const count = label => rows.filter(row=>row.outcome===label).length;
    return {
      average, median, deviation, cv:deviation!==null && average>0 ? 100*deviation/average : null,
      first, second, firstHits:firstTimes.length, secondHits:lastTimes.length,
      halfDifference:first===null || second===null ? null : second-first,
      hits:n, misses:count("見逃し"), errors:count("誤反応"), inhibited:count("正しく抑制"),
      early:recordedEarly(rows)+pendingEarly, pendingEarly
    };
  }

  function fromEntry(entry) {
    if (entry.result.firstHits !== undefined) return entry.result;
    return summarize(entry.records,Math.max(0,entry.result.early-recordedEarly(entry.records)));
  }
  return {classify,summarize,times,fromEntry};
})();
