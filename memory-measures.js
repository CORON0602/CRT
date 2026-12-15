// Only confirmed trials contribute to scores. Do not rewrite historical records.
const memoryMeasures = (() => {
  "use strict";
  function summarize(rows, nback) {
    const s = {count:rows.length,complete:0,hits:0,total:0};
    if (nback) Object.assign(s,{sameHits:0,sameErrors:0,differentHits:0,differentErrors:0});
    else Object.assign(s,{partial:0,zero:0});
    for (const row of rows) {
      s.hits += row.hits;
      s.total += row.total;
      const correct = row.hits === row.total;
      if (correct) s.complete++;
      if (nback) {
        const group = row.expected === "同じ" ? "same" : "different";
        s[group + (correct ? "Hits" : "Errors")]++;
      } else if (!correct) {
        if (row.hits) s.partial++;
        else s.zero++;
      }
    }
    return s;
  }
  function extra(s) {
    const rows = s.sameHits !== undefined ? [
      ["一致時の正答",s.sameHits+" 回"],["一致時の誤答",s.sameErrors+" 回"],
      ["不一致時の正答",s.differentHits+" 回"],["不一致時の誤答",s.differentErrors+" 回"]
    ] : [["一部正答",s.partial+" 回"],["正答項目なし",s.zero+" 回"]];
    if (Number.isInteger(s.pauses)) rows.push(["一時停止",s.pauses+" 回"]);
    return rows;
  }
  function fromEntry(entry) {
    const nback = entry.name==="N-back";
    if ((nback ? entry.result.sameHits : entry.result.partial) !== undefined) return entry.result;
    return summarize(entry.records,nback);
  }
  function metrics(entry) {
    if (entry.cells) return searchMeasures.metrics(entry);
    if (entry.options.kind) return reactionResults.metrics(entry);
    if (entry.options.exerciseKind || entry.metrics.some(([name])=>name==="一部正答" || name==="一致時の正答")) return entry.metrics;
    return [...entry.metrics,...extra(fromEntry(entry))];
  }
  return {summarize,extra,fromEntry,metrics};
})();
