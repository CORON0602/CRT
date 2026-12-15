const executiveRounds = (() => {
  "use strict";

  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  const steps = [
    { title: "トーストを作る", items: ["袋から食パンを出す", "パンをトースターに入れる", "パンを焼く", "焼けたパンを皿に移す", "皿の上のパンにジャムを塗る"] },
    { title: "シャツを着る", items: ["ボタンの留まったシャツのボタンを外す", "片方の袖に腕を通す", "もう片方の袖に腕を通す", "前のボタンを留める", "ボタンの掛け違いがないか確認する"] },
    { title: "バスで出かける", items: ["時刻表で乗るバスを決める", "決めた時刻に合わせて家を出る", "バス停に着く", "目的のバスに乗る", "目的地のバス停で降りる"] }
  ];

  const plan = [
    { title: "午前の用事", hour: 9, items: ["図書館で本を借りる", "借りた本を読む", "郵便局に行く", "友人に電話する"],
      rules: ["友人への電話は10時", "本を借りた後に読む"], check: p => [p[3] === 1, p[0] < p[1]] },
    { title: "午後の家事", hour: 13, items: ["洗濯機を回す", "洗濯物を干す", "宅配便を受け取る", "机を片づける"],
      rules: ["宅配便の受け取りは15時", "洗濯機を回した後に干す"], check: p => [p[2] === 2, p[1] > p[0]] },
    { title: "来客の準備", hour: 10, items: ["材料を買う", "昼食を作る", "客と昼食をとる", "部屋を掃除する"],
      rules: ["昼食は13時", "買い物の後に調理する", "掃除は調理より前"], check: p => [p[2] === 3, p[0] < p[1], p[3] < p[1]] }
  ];

  const shop = [
    { title: "朝食を買う", budget: 500, groups: ["主食", "飲み物", "果物"],
      items: [["食パン",180],["おにぎり",140],["牛乳",160],["お茶",110],["りんご",210],["バナナ",120]] },
    { title: "夕食を買う", budget: 800, groups: ["主菜", "野菜", "主食"],
      items: [["焼き魚",420],["豆腐",150],["サラダ",260],["トマト",180],["ご飯",200],["うどん",120]] },
    { title: "日用品を買う", budget: 900, groups: ["洗剤", "紙製品", "歯みがき用品"],
      items: [["洗濯洗剤",480],["食器用洗剤",230],["ティッシュ",250],["キッチンペーパー",330],["歯ブラシ",150],["歯みがき粉",280]] }
  ];

  const scenes = { steps, plan, shop };
  const traits = [["赤","青","緑"], ["●","▲","■"], ["1","2","3"]];
  const ruleNames = ["色","形","数字"];

  function switching(count, block) {
    const order = shuffle([0, 1, 2]);
    return Array.from({ length: count }, (_, index) => {
      const rule = order[Math.floor(index / block) % 3];
      const values = traits.map(shuffle);
      const sample = values.map(group => group[0]).join(" ");
      // Each option matches exactly one attribute of the example.
      const items = [0, 1, 2].map(i =>
        values.map((group, j) => group[(i - j + 3) % 3]).join(" "));
      return { title: ruleNames[rule] + "を合わせる", sample, items, rule,
        changed: index > 0 && index % block === 0 };
    });
  }

  function generate(kind, scenario, block) {
    const problems = kind === "switching" ? switching(Number(scenario), block)
      : scenario === "all" ? scenes[kind] : [scenes[kind][Number(scenario)]];
    return problems.map(problem => {
      const order = shuffle(problem.items.map((_, i) => i));
      if (kind === "steps" && order.every((v,i) => v === i)) order.push(order.shift());
      return { ...problem, order };
    });
  }

  function label(kind, problem, index) {
    if (kind !== "shop") return problem.items[index];
    const [name, price] = problem.items[index];
    return name + " " + price + "円（" + problem.groups[Math.floor(index / 2)] + "）";
  }

  function cost(problem, selected) {
    return selected.reduce((sum, index) => sum + problem.items[index][1], 0);
  }

  function instruction(kind, problem) {
    if (kind === "steps") return "最初に行うことから順番に押してください。";
    if (kind === "switching") return "見本と同じ「" + ruleNames[problem.rule] + "」を選んでください。";
    if (kind === "plan") return problem.hour + "時から1時間に1つずつ。早い順に押してください。 " + problem.rules.join("。") + "。";
    return "予算" + problem.budget + "円以内で、" + problem.groups.join("・") + "を各1点ずつ選んでください。";
  }

  function grade(kind, problem, selected) {
    const needed = kind === "switching" ? 1 : kind === "shop" ? 3 : problem.items.length;
    if (selected.length !== needed || new Set(selected).size !== needed || selected.some(i => !Number.isInteger(i) || i < 0 || i >= problem.items.length)) throw new RangeError("回答が未完成です");
    const positions = problem.items.map((_, i) => selected.indexOf(i));
    if (kind === "steps") {
      const hits = positions.filter((p,i) => p === i).length;
      return { hits, total: positions.length, correct: hits === positions.length, detail: "位置の一致 " + hits + " / " + positions.length + "。正しい順番　" + problem.items.join(" → ") };
    }
    if (kind === "switching") {
      return { correct: selected[0] === problem.rule, detail: "見本 " + problem.sample + "　正解 " + problem.items[problem.rule] };
    }
    const checks = kind === "plan" ? problem.check(positions) :
      [...problem.groups.map((_, i) => selected.filter(v => Math.floor(v / 2) === i).length === 1),
       cost(problem, selected) <= problem.budget];
    const rules = kind === "plan" ? problem.rules :
      [...problem.groups.map(name => name + "1点"), "予算" + problem.budget + "円以内（合計" + cost(problem, selected) + "円）"];
    return { hits: checks.filter(Boolean).length, total: checks.length, correct: checks.every(Boolean), detail: rules.map((rule, i) => (checks[i] ? "○ " : "× ") + rule).join("　") };
  }
  return { scenes, generate, instruction, grade, label, cost };
})();
