// Pure calculations for live results, stored trials, reports and CSV.
const searchMeasures = (() => {
  "use strict";
  const regionKeys = ["center_column","upper_left","upper_right","lower_left","lower_right","center_axis"];
  function regions(cells,side) {
    const m = (side-1)/2;
    const groups = [
      ["left","左",c=>c.col<m], ["right","右",c=>c.col>m],
      ["upper_left","左上",c=>c.row<m && c.col<m], ["upper_right","右上",c=>c.row<m && c.col>m],
      ["lower_left","左下",c=>c.row>m && c.col<m], ["lower_right","右下",c=>c.row>m && c.col>m]
    ];
    if (side%2) {
      groups.splice(1,0,["center_column","中央列",c=>c.col===m]);
      groups.push(["center_axis","中央軸",c=>c.col===m || c.row===m]);
    }
    return groups.map(([key,name,includes])=>{
      const targets = cells.filter(c=>c.target && includes(c));
      const total = targets.length;
      const correct = targets.filter(c=>c.correct).length;
      return {key,name,total,correct,missed:total-correct,pct:total ? 100*correct/total : null};
    });
  }

  function collect(board,answers) {
    const cells = board.map(({symbol,target,row,col,center})=>
      ({symbol,target,row,col,center,count:0,correct:false,error:false}));
    const visits = answers.map((answer,i)=>{
      const cell = cells[answer.index];
      cell.first ??= i+1;
      if (answer.correct) cell.correct = true;
      else cell.error = true;
      return ++cell.count;
    });
    return {cells,visits};
  }

  function counts(cells) {
    const untouched = cells.filter(c=>c.target && !c.count).length;
    const wrongOnly = cells.filter(c=>c.target && c.count && !c.correct).length;
    const repeated = cells.reduce((n,c)=>n+Math.max(0,c.count-1),0);
    const repeatedCells = cells.filter(c=>c.count>1).length;
    return {untouched,wrongOnly,repeated,repeatedCells};
  }

  function summarize(cells,answers,elapsed) {
    const total = cells.filter(c=>c.target).length;
    const correct = cells.filter(c=>c.correct).length;
    const responses = answers.length;
    const first = answers[0]?.elapsed ?? null;
    const last = answers[responses-1]?.elapsed;
    return {
      elapsed, correct, responses, first, errors:responses-correct, missed:total-correct,
      detection:total ? 100*correct/total : null,
      accuracy:responses ? 100*correct/responses : null,
      interval:responses>1 ? (last-first)/(responses-1) : null,
      ...counts(cells)
    };
  }

  function extra(r) {
    return [["未回答の標的",r.untouched+" 個"],["誤答のみの標的",r.wrongOnly+" 個"],
      ["反復回答数",r.repeated+" 回"],["複数回答したマス",r.repeatedCells+" 個"]];
  }
  // Never modify the encrypted record when opening an older result.
  function metrics(entry) {
    if (!entry.cells) return entry.metrics;
    const rows = entry.metrics.map(([label,v])=>[label==="未選択標的数" ? "未正答標的数" : label,v]);
    if (!rows.some(([label])=>label==="反復回答数")) rows.push(...extra(counts(entry.cells)));
    return rows;
  }
  function rate(pct) { return pct===null ? "—" : pct.toFixed(1)+"%"; }
  function regionRows(cells,side) {
    return regions(cells,side).map(r=>[r.name+"の検出率",rate(r.pct)+"（"+r.correct+"/"+r.total+"）"]);
  }
  return { collect,summarize,regions,counts,extra,metrics,regionRows,regionKeys,rate };
})();
