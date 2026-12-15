const memoryRounds = (() => {
  "use strict";
  const digits = [..."0123456789"];
  const shapes = [..."○△□◇☆＋×◎"];
  const locations = [..."123456789"];
  const modes = [
    { id: "digits", name: "数字記憶", category: "memory", pool: digits, unit: "桁数", max: 8, rule: "数字を出た順に押してください。" },
    { id: "location", name: "空間記憶", category: "memory", pool: locations, unit: "位置の数", max: 8, rule: "●が出た場所を同じ順に押してください。" },
    { id: "shape", name: "図形記憶", category: "memory", pool: shapes, unit: "図形の数", max: 5, rule: "出た図形をすべて選んでください。順番は自由です。" },
    { id: "reverse", name: "数字逆唱", category: "working-memory", pool: digits, unit: "桁数", max: 8, rule: "数字を最後から逆の順に押してください。" },
    { id: "nback", name: "N-back", category: "working-memory", pool: digits, unit: "何個前と比べるか", max: 3 }
  ];

  function pick(pool) {
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function generate(mode, length, rounds) {
    if (mode.id === "nback") {
      const sequence = Array.from({ length }, () => pick(digits));
      const flags = Array.from({ length: rounds }, (_, i) => i % 2 === 0);
      while (flags.length) {
        const match = flags.splice(Math.floor(Math.random() * flags.length), 1)[0];
        const previous = sequence[sequence.length - length];
        sequence.push(match ? previous : pick(digits.filter(value => value !== previous)));
      }
      return sequence;
    }
    const available = [...mode.pool];
    return Array.from({ length }, () => {
      const value = pick(available);
      if (mode.id === "shape" || mode.id === "location") available.splice(available.indexOf(value), 1);
      return value;
    });
  }

  function grade(mode, sequence, answer, length, index) {
    let expected = sequence;
    let prompt = sequence.join(" ");
    if (mode.id === "reverse") expected = [...sequence].reverse();
    if (mode.id === "nback") {
      const previous = sequence[index - length];
      const current = sequence[index];
      expected = [previous === current ? "同じ" : "違う"];
      prompt = length + "個前「" + previous + "」・今回「" + current + "」";
    }
    const hits = answer.filter((value, i) =>
      mode.id === "shape" ? expected.includes(value) && answer.indexOf(value) === i : value === expected[i]
    ).length;
    return { prompt, expected: expected.join(" "), actual: answer.join(" "), hits, total: expected.length };
  }

  return { modes, generate, grade };
})();
