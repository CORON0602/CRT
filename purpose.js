// Independent from the therapist/patient display lock. Never rewrite legacy rows.
const sessionPurpose = (() => {
  "use strict";
  const select = document.getElementById("purpose");
  const note = document.getElementById("purpose-note");
  const labels = { training:"訓練", evaluation:"補助評価", legacy:"過去記録（区分なし）" };
  const key = row => ["training","evaluation"].includes(row.purpose) ? row.purpose : "legacy";
  const label = row => labels[key(row)];
  let current = "training";
  const evaluating = () => current === "evaluation";
  function search(options) {
    if (!evaluating()) return options;
    const copy = { ...options, feedback:false, remaining:false };
    if (options.focusSide) Object.assign(copy, {anchor:"none", direction:"free", delay:0});
    return copy;
  }
  function render() {
    select.value = current;
    document.body.classList.toggle("evaluating", evaluating());
    note.textContent = evaluating()
      ? "補助評価では探索の印・残数・誘導、早押しの助言、買い物の自動計算を表示しません。標準化検査ではありません。"
      : "課題ごとの設定で練習します。補助評価の記録とは分けて比較できます。";
    document.getElementById("scan-form").dispatchEvent(new Event("change"));
  }
  select.onchange = () => {
    if (!practiceMode.locked() && !document.body.classList.contains("in-task")) {
      current = select.value === "evaluation" ? "evaluation" : "training";
    }
    render();
  };
  render();
  return { evaluating, search, key, label, current: () => current, title: () => labels[current] };
})();
