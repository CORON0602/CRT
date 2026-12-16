const reports = (() => {
  "use strict";
  const date = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "medium" });
  const patient = entry => "CRT-" + String(entry.patient).padStart(6, "0");
  const message = document.getElementById("export-message");

  function download(blob, filename) {
    if (!staffAccess.allowed()) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    message.textContent = filename + " を作成しました。";
  }

  function maps(page,entry) {
    page.section("探索軌跡とヒートマップ");
    const top = page.space(390);
    const {ctx,text} = page;
    const size = 300, y = top+26;
    const radius = size / entry.options.side * 0.355;
    for (const [index,left] of [53,391].entries()) {
      text(index ? "回答回数" : "回答順と正誤",left,top+2,15,"#175848",true);
      ctx.save();
      ctx.fillStyle = "#f6f9f9";
      ctx.fillRect(left,y,size,size);
      ctx.strokeStyle = "#a7beb9";
      ctx.strokeRect(left,y,size,size);
      ctx.beginPath();
      ctx.rect(left,y,size,size);
      ctx.clip();
      const cells = entry.cells.map(c=>({c,x:left+size*c.center.x,cy:y+size*c.center.y}));
      for (const {c,x,cy} of cells) {
        ctx.fillStyle = index ? ["#e5eceb","#ffdda1","#ff9550","#982f1d"][Math.min(3,c.count)]
          : c.correct ? "#c4eada" : c.target ? "#ffebb0" : "#e5eceb";
        ctx.fillRect(x-radius,cy-radius,2*radius,2*radius);
      }
      if (!index && entry.answers.length) {
        ctx.strokeStyle = "#284cafbb";
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const a of entry.answers) ctx.lineTo(left+a.x*size,y+a.y*size);
        ctx.stroke();
      }
      for (const {c,x,cy} of cells) {
        ctx.textAlign = "center";
        if (!index) {
          ctx.fillStyle = "#ffffffef";
          ctx.fillRect(x-11,cy-8,22,18);
        }
        text(index ? c.count : c.symbol,x,cy-8,16,index && c.count>=3 ? "white" : "#143a37",true,index ? radius*1.8 : 21);
        ctx.textAlign = "left";
        if (!index && c.first) {
          const tag = c.first + (c.count>1 ? "+" : "");
          const w = Math.min(radius*2,tag.length*7+6);
          const tagY = Math.max(y,cy-radius-3);
          ctx.fillStyle = c.first===1 ? "#193c91" : "#e5efff";
          ctx.fillRect(x-radius,tagY,w,13);
          text(tag,x-radius+2,tagY,11,c.first===1 ? "white" : "#193c91",true,w-4);
        }
        if (!index && c.error) text("×",x+radius-10,cy+radius-12,13,"#93190e",true);
      }
      ctx.restore();
    }
    text("左図　青い番号は各マスに初めて回答した順番、線は回答経路。＋は複数回、×は誤答あり。",46,top+333,13);
    text("　　　緑は正答、黄は未正答の標的。回答位置の記録であり、視線の軌跡ではありません。",46,top+351,13);
    text("右図　マス内の数字は回答回数。灰色は0回、薄橙は1回、橙は2回、赤は3回以上。",46,top+369,13);
  }

  function individual(entry) {
    const page = reportPage(entry.cells ? "探索結果" : "個別結果",
      patient(entry) + "　" + date.format(entry.started) + "　" + entry.name + "　" + entry.reason,sessionPurpose.label(entry));
    page.section("実施条件");
    page.paragraph(entry.conditions);
    page.section("実施結果");
    page.metrics(memoryMeasures.metrics(entry));
    if (entry.options.kind) page.paragraph(reactionResults.method+" 早押しは未確定分を含みます。",13);
    if (entry.cells) page.paragraph("未正答は未回答と誤答のみの標的の合計。反復回答は同じマスへの2回目以降の回答です。",13);
    if (entry.name==="N-back") page.paragraph("一致・不一致は提示数字と比較対象の関係です。準備刺激は採点に含みません。",13);
    else if (!entry.cells && !entry.options.kind && !entry.options.exerciseKind)
      page.paragraph(entry.name==="図形記憶" ? "順番を問わず、正しく選んだ図形を数えます。" : "正解と同じ順番で一致した項目を数えます。",13);
    if (entry.cells) maps(page,entry);
    if (entry.lines.length) {
      page.section("回答の詳細",Math.min(3,entry.lines.length)*30);
      entry.lines.forEach((line,i) => page.row(i+1,line));
    } else {
      page.section("回答の詳細");
      page.paragraph("記録された回答・確定試行はありません。");
    }
    return page.finish();
  }

  function progress(points, metric, labels) {
    const entry = points[0].entry;
    const page = reportPage("経過報告",patient(entry) + "　" + entry.name + "　" + metric.label,sessionPurpose.label(entry));
    const { ctx, text } = page;
    page.paragraph("表示範囲　" + date.format(entry.started) + " 〜 " + date.format(points[points.length-1].entry.started) +
      "　計 " + points.length + "件");
    const settings = [...new Set(points.map(p => p.setting))];
    page.paragraph("終了理由　" + [...new Set(points.map(p => p.entry.reason))].join("・") +
      "　条件　" + (settings.length === 1 ? settings[0] : "複数条件（各回の記録を参照）"));
    const comparable = trendData.comparable(points);
    if (comparable) page.section("算出可能な記録の比較");
    else page.paragraph("実施条件または終了理由が異なるため、変化量は表示しません。");
    const colors = ["#006459","#a83f14"];
    if (comparable) labels.forEach((label,k) => {
      const valid = points.filter(p => p.values[k] !== null);
      const write = text => page.paragraph(text,14,colors[k],true);
      if (!valid.length) {
        write(label + "　有効な記録なし");
        return;
      }
      const first = valid[0];
      const last = valid[valid.length-1];
      const describe = p => date.format(p.entry.started) + "　" + trendData.format(p.values[k],metric);
      write(label + "　表示範囲内の最初の有効値　" + describe(first));
      if (valid.length === 1) {
        write("有効な記録が1件のため、変化量は算出できません。");
        return;
      }
      write("表示範囲内の最新の有効値　" + describe(last) +
        "　変化量 " + trendData.format(last.values[k]-first.values[k],metric,true));
    });
    page.section("実施順の推移（" + metric.unit + "）");
    const top = page.space(300);
    const limit = trendData.scale(points,metric);
    const x = i => points.length === 1 ? 384 : 110 + 566*i/(points.length-1);
    const y = v => top + 220 - 205*v/limit;
    for (let i=0;i<=4;i++) {
      const value = i*limit/4;
      ctx.fillStyle = "#c6d7d1";
      ctx.fillRect(103,y(value),588,1);
      text(+value.toFixed(2),45,y(value)-7,12,"#173734",false,54);
    }
    labels.forEach((label,k) => {
      ctx.save();
      ctx.strokeStyle = colors[k];
      ctx.lineWidth = 2.5;
      if (k) ctx.setLineDash([7,4]);
      ctx.beginPath();
      points.forEach((p,i) => {
        const value = p.values[k];
        if (value === null) return;
        if (i && points[i-1].values[k] !== null) ctx.lineTo(x(i),y(value));
        else ctx.moveTo(x(i),y(value));
      });
      ctx.stroke();
      ctx.fillStyle = colors[k];
      points.forEach((p,i) => {
        const value = p.values[k];
        if (value === null) return;
        if (k) ctx.fillRect(x(i)-3,y(value)-3,6,6);
        else {
          ctx.beginPath();
          ctx.arc(x(i),y(value),4,0,2*Math.PI);
          ctx.fill();
        }
      });
      ctx.restore();
    });
    const ticks = Math.min(10,points.length);
    ctx.textAlign = "center";
    for (let i=0;i<ticks;i++) {
      const n = ticks===1 ? 0 : Math.round(i*(points.length-1)/(ticks-1));
      text(n+1,x(n),top+230,12);
    }
    ctx.textAlign = "left";
    text(labels.length>1 ? "左は緑の実線と丸、右は橙の破線と四角。中央列は除外。" : "横軸は実施順、縦軸は測定値です。",46,top+253,13);
    text("空白は算出不可。変化量 ＝ 表示範囲内の最新の有効値 − 表示範囲内の最初の有効値。",46,top+273,13);
    page.section("各回の記録",Math.min(3,points.length)*30);
    points.forEach((p,i) => {
      const values = p.values.map((value,j) => labels[j] + " " + trendData.format(value,metric)).join("　");
      page.row(i+1,date.format(p.entry.started) + "　" + p.entry.reason + "　" + values +
        (settings.length > 1 ? "　" + p.setting : ""));
    });
    return page.finish();
  }

  function canSharePDF() {
    try {
      return !!navigator.share && !!navigator.canShare?.({files:[new File(["%PDF-1.4"],"CRT.pdf",{type:"application/pdf"})]});
    } catch { return false; }
  }
  async function savePDF(build,filename,share) {
    if (!staffAccess.allowed()) return;
    const history = document.getElementById("history-dialog");
    const show = value => {
      if (staffAccess.allowed() && history.open) message.textContent = value;
    };
    try {
      const blob = build();
      if (!staffAccess.allowed() || !history.open) return;
      if (!share) {
        download(blob,filename);
        show(filename+" の保存を開始しました。保存先を確認してください。");
        return;
      }
      const files = [new File([blob],filename,{type:"application/pdf"})];
      if (!navigator.canShare({files})) throw new Error("Unsupported file");
      await navigator.share({files});
      show("共有画面を閉じました。ファイルの保存先を確認してください。");
    } catch (error) {
      show(error.name==="AbortError" ? "共有を取り消しました。" : share ?
        "共有画面を開けませんでした。「PDFを保存」をお試しください。" :
        "PDFを作成できませんでした。対象期間を短くして再試行してください。");
    }
  }
  function selected(entry) {
    return staffAccess.allowed() && document.getElementById("history-dialog").open &&
      Number.isSafeInteger(entry?.patient) && entry.patient > 0 &&
      entry.patient === Number(document.getElementById("history-patient").value);
  }
  function trend(points,metric,labels,share=false) {
    const first = points[0]?.entry;
    if (!selected(first) || points.some(({entry})=>entry.patient !== first.patient ||
        entry.name !== first.name || sessionPurpose.key(entry) !== sessionPurpose.key(first))) {
      message.textContent = "患者・課題・実施目的を確認してから再度出力してください。";
      return;
    }
    return savePDF(()=>progress(points,metric,labels),patient(points[0].entry)+"_経過_"+metric.label+".pdf",share);
  }
  function single(entry,share=false) {
    if (!selected(entry)) {
      message.textContent = "選択中の患者と記録を確認してください。";
      return;
    }
    return savePDF(()=>individual(entry),patient(entry)+"_訓練_"+entry.id+".pdf",share);
  }
  return { download, single, trend, canSharePDF };
})();
