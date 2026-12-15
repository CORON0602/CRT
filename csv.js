const trainingCSV = (() => {
  "use strict";
  const common = ["patient_id", "session_id", "started_local", "ended_local", "task", "reason", "conditions", "purpose"];
  const session = [
    "level","side","symbol","amount","size","layout","seconds","feedback","remaining",
    "focusSide","balance","leftCount","anchor","direction","delay","count","windowMs",
    "length","rounds","showMs","holdMs","scenario","blockSize",
    "elapsed_ms","correct","errors","missed","responses","detection_pct","accuracy_pct","first_ms","interval_ms",
    "left_targets","left_correct","left_pct","right_targets","right_correct","right_pct",
    "mean_rt_ms","median_rt_ms","sd_ms","cv_pct","first_half_ms","second_half_ms",
    "hits","misses","false_alarms","inhibited","early",
    "completed_trials","correct_trials","correct_pct","item_hits","item_total","item_pct",
    "switch_pct","repeat_pct","purpose_code","task_group","trial_rows",
    "untouched_targets","wrong_only_targets","repeat_responses","repeated_cells",
    ...searchMeasures.regionKeys.flatMap(key=>["_targets","_correct","_pct"].map(suffix=>key+suffix)),
    "first_half_hits","second_half_hits","second_minus_first_ms","pending_early",
    "partial_trials","zero_hit_trials","same_correct","same_incorrect","different_correct","different_incorrect","memory_pauses","switch_trials","switch_correct","repeat_trials","repeat_correct"
  ];
  const trial = ["trial","stimulus","expected","answer","outcome","correct_flag","rt_ms","early",
    "row","column","x_ratio","y_ratio","elapsed_ms","item_hits","item_total","rule_changed","detail","purpose_code","task_group","cell_visit","since_previous_ms",
    "planned_wait_ms","wait_ms","trial_close_ms",
    "show_min_ms","show_max_ms","show_mean_ms","hold_elapsed_ms","trial_pauses","warmup_mean_ms"];

  function timestamp(ms) {
    const date = new Date(ms);
    if (!Number.isFinite(date.getTime())) return "";
    return new Date(ms - date.getTimezoneOffset() * 60000).toISOString().slice(0, 23).replace("T"," ");
  }

  function quote(value) {
    if (value == null || (typeof value === "number" && !Number.isFinite(value))) return "";
    if (typeof value === "boolean") return value ? "1" : "0";
    if (typeof value === "number") return String(value);
    // Keep each record on one physical line. Check invisible prefixes and full-width operators.
    let text = String(value).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/gu, " ");
    if (/^[\s\p{Cf}]*[=+@-]/u.test(text.normalize("NFKC"))) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }

  function summary(entry) {
    const r = entry.result;
    const values = { ...entry.options, trial_rows: (entry.answers ?? entry.records).length };
    if (entry.options.exerciseKind === "switching") values.blockSize = Number(entry.options.blockSize);
    if (entry.cells) {
      Object.assign(values, { elapsed_ms: r.elapsed, correct:r.correct, errors:r.errors, missed:r.missed,
        responses:r.responses, detection_pct:r.detection, accuracy_pct:r.accuracy, first_ms:r.first, interval_ms:r.interval });
      if (entry.name === "数字探索") values.amount = entry.cells.length;
      const counts = searchMeasures.counts(entry.cells);
      Object.assign(values,{untouched_targets:counts.untouched,wrong_only_targets:counts.wrongOnly,
        repeat_responses:counts.repeated,repeated_cells:counts.repeatedCells});
      for (const a of searchMeasures.regions(entry.cells,entry.options.side)) {
        values[a.key+"_targets"] = a.total;
        values[a.key+"_correct"] = a.correct;
        values[a.key+"_pct"] = a.pct;
      }
    } else if (entry.options.kind) {
      const detail = reactionMeasures.fromEntry(entry);
      Object.assign(values, {first_half_hits:detail.firstHits, second_half_hits:detail.secondHits,
        second_minus_first_ms:detail.halfDifference, pending_early:detail.pendingEarly});
      Object.assign(values, { mean_rt_ms:r.average, median_rt_ms:r.median, sd_ms:r.deviation, cv_pct:r.cv,
        first_half_ms:r.first, second_half_ms:r.second, hits:r.hits, misses:r.misses, false_alarms:r.errors,
        inhibited:r.inhibited, early:r.early, completed_trials:entry.records.length });
    } else {
      if (!entry.options.exerciseKind) {
        const m = memoryMeasures.fromEntry(entry);
        Object.assign(values,{partial_trials:m.partial,zero_hit_trials:m.zero,same_correct:m.sameHits,
          same_incorrect:m.sameErrors,different_correct:m.differentHits,different_incorrect:m.differentErrors,memory_pauses:m.pauses});
      }
      values.completed_trials = r.count;
      values.correct_trials = r.correct ?? r.complete;
      values.correct_pct = r.count ? 100 * values.correct_trials / r.count : null;
      values.item_hits = r.hits;
      values.item_total = r.total;
      values.item_pct = r.total ? 100 * r.hits / r.total : null;
      if (entry.options.exerciseKind === "switching") {
        const stats = executiveMeasures.summarize("switching",entry.records);
        for (const key of ["switch","repeat"]) {
          const n = values[key+"_trials"] = stats[key+"_trials"];
          const hits = values[key+"_correct"] = stats[key+"_correct"];
          values[key+"_pct"] = n ? 100*hits/n : null;
        }
      } else delete values.blockSize;
    }
    return values;
  }

  function details(entry) {
    let next = 1;
    const visits = entry.cells ? searchMeasures.collect(entry.cells,entry.answers).visits : null;
    return (entry.answers ?? entry.records).map((item, i) => {
      const row = { trial: i + 1 };
      if (entry.cells) {
        const cell = entry.cells[item.index];
        row.cell_visit = visits[i];
        const previous = entry.answers[i-1]?.elapsed;
        if (Number.isFinite(previous) && Number.isFinite(item.elapsed)) row.since_previous_ms = item.elapsed-previous;
        Object.assign(row, { answer:cell.symbol, expected:entry.name === "数字探索" ? next : entry.options.symbol,
          row:cell.row + 1, column:cell.col + 1, x_ratio:item.x, y_ratio:item.y,
          elapsed_ms:item.elapsed, correct_flag:item.correct, outcome:item.correct ? "正答" : "誤答" });
        if (item.correct) next++;
      } else if (entry.options.kind) {
        Object.assign(row, { stimulus:item.stimulus, outcome:item.outcome, rt_ms:item.rt, early:item.early,
          planned_wait_ms:item.plannedWaitMs, wait_ms:item.waitMs, trial_close_ms:item.closedMs,
          expected:item.stimulus === "●" ? "押す" : "押さない", answer:item.rt == null ? "押さない" : "押す",
          correct_flag:["正反応","正しく抑制"].includes(item.outcome) });
      } else if (entry.options.exerciseKind) {
        Object.assign(row, { stimulus:item.title, answer:item.answer, correct_flag:item.correct,
          item_hits:item.hits, item_total:item.total, rule_changed:i > 0 ? item.changed : null, detail:item.detail });
      } else {
        const mean = a=>a.reduce((x,y)=>x+y,0)/a.length;
        if (item.shownMs?.length) Object.assign(row,{
          show_min_ms:Math.min(...item.shownMs),show_max_ms:Math.max(...item.shownMs),
          show_mean_ms:mean(item.shownMs),hold_elapsed_ms:item.heldMs,trial_pauses:item.pauses,
          warmup_mean_ms:item.warmupMs?.length ? mean(item.warmupMs) : null
        });
        Object.assign(row, { stimulus:item.prompt, expected:item.expected, answer:item.actual,
          item_hits:item.hits, item_total:item.total, correct_flag:item.hits === item.total });
      }
      if (!row.outcome && typeof row.correct_flag === "boolean") row.outcome = row.correct_flag ? "正答" : "誤答";
      return row;
    });
  }

  function build(entries, kind) {
    const fields = kind === "session" ? session : trial;
    const lines = [[...common, ...fields].join(",")];
    for (const entry of entries) {
      const identity = ["CRT-" + String(entry.patient).padStart(6,"0"),entry.id,timestamp(entry.started),
        timestamp(entry.ended),entry.name,entry.reason,trendData.condition(entry),sessionPurpose.label(entry)];
      const rows = kind === "session" ? [summary(entry)] : details(entry);
      const group = entry.cells ? "search" : entry.options.kind ? "reaction" : entry.options.exerciseKind ? "executive" : "memory";
      for (const row of rows) {
        row.task_group = group;
        row.purpose_code = sessionPurpose.key(entry);
        lines.push([...identity,...fields.map(key => row[key])].map(quote).join(","));
      }
    }
    if (lines.length === 1) throw new Error("出力対象の回答・試行がありません。");
    return new Blob(["\uFEFF",lines.join("\r\n"),"\r\n"], { type:"text/csv;charset=utf-8" });
  }
  return { build };
})();
