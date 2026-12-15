const searchTasks = [
  {
    id: "number-search",
    name: "数字探索",
    sequence: true
  },
  { id: "kana-search", name: "ひらがな探索", target: "あ", symbols: "おめぬわほねよさむのすな" },
  { id: "digit-cancel", name: "数字抹消", target: "3", symbols: "125678904285" },
  { id: "shape-search", name: "図形探索", target: "○", symbols: "△□◇☆□◇△☆◇△☆□" }
];

function createSearchRound(task, options) {
  const total = options.side ** 2;
  const goals = task.sequence
    ? Array.from({ length: total }, (_, index) => String(index + 1))
    : Array(options.amount).fill(options.symbol);
  const cells = [...goals];
  if (!task.sequence) {
    const distractors = [...task.symbols, task.target].filter(symbol => symbol !== options.symbol);
    while (cells.length < total) {
      cells.push(distractors[(cells.length - goals.length) % distractors.length]);
    }
  }
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  return { goals, cells };
}
