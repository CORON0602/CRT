const spatialResults = (() => {
  "use strict";

  const panel = document.getElementById("spatial");
  const labels = document.getElementById("map-labels");
  const route = document.getElementById("route");
  const startPoint = document.getElementById("start-point");
  const list = document.getElementById("order-list");
  const regions = document.getElementById("regions");
  const trace = document.getElementById("trace-mode");
  const heat = document.getElementById("heat-mode");

  function position(grid, button, event) {
    const board = grid.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    // Keyboard activation has no pointer location.
    const x = event?.detail ? event.clientX : rect.left + rect.width / 2;
    const y = event?.detail ? event.clientY : rect.top + rect.height / 2;
    return { x: (x - board.left) / board.width, y: (y - board.top) / board.height };
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function mode(isHeat) {
    panel.classList.toggle("heat", isHeat);
    trace.setAttribute("aria-pressed", String(!isHeat));
    heat.setAttribute("aria-pressed", String(isHeat));
    document.getElementById("map-key").textContent = isHeat
      ? "マスごとの回答回数。0回は白、1回は薄橙、2回は橙、3回以上は濃い赤です。"
      : "青い点は初回回答位置。小さい番号は各マスの初回回答順。＋は複数回答。✓ 正答　× 誤答あり　未 未正答の標的";
  }

  function clear() {
    panel.open = false;
    document.getElementById("order-info").open = false;
    labels.replaceChildren();
    list.replaceChildren();
    regions.replaceChildren();
    route.removeAttribute("points");
    startPoint.style.display = "none";
    document.getElementById("first-location").textContent = "";
  }

  function table(title, groups) {
    const output = document.createElement("table");
    output.append(element("caption", title));
    const header = output.createTHead().insertRow();
    for (const name of ["領域", "標的", "正答", "未正答", "検出率"]) {
      header.append(element("th", name));
    }
    const body = output.createTBody();
    for (const {name,total,correct,missed,pct} of groups) {
      const row = body.insertRow();
      row.append(element("th",name));
      for (const value of [total,correct,missed,searchMeasures.rate(pct)]) row.insertCell().textContent = value;
    }
    regions.append(output);
  }

  function showRegions(side, cells) {
    const areas = searchMeasures.regions(cells,side);
    const split = side%2 ? 3 : 2;
    table("左右別", areas.slice(0,split));
    table("四分割", areas.slice(split));
    document.getElementById("axes").textContent =
      "刺激の行・列で集計します。標的がない領域は「—」です。" +
      (side % 2 ? "四分割の中央軸は中央行と中央列を合わせ、交点は1回だけ数えます。" : "");
  }

  function display(grid, task, options, answers) {
    clear();
    mode(false);
    const side = options.side;
    const board = Array.from(grid.children, (button, index) => ({
      symbol: button.textContent,
      target: task.sequence || button.textContent === options.symbol,
      row: Math.floor(index / side),
      col: index % side,
      center: position(grid, button)
    }));
    const {cells,visits} = searchMeasures.collect(board,answers);
    render(cells,side,answers,visits);
    return cells;
  }

  function replay(saved, side, answers) {
    clear();
    mode(false);
    const {cells,visits} = searchMeasures.collect(saved,answers);
    render(cells,side,answers,visits);
    panel.open = true;
  }

  function render(cells, side, answers, visits) {
    const points = [];
    answers.forEach((answer, i) => {
      const cell = cells[answer.index];
      points.push(answer.x * 1000 + "," + answer.y * 1000);
      const location = (cell.row + 1) + "行" + (cell.col + 1) + "列　「" + cell.symbol + "」";
      const when = Number.isFinite(answer.elapsed) ? "　"+(answer.elapsed/1000).toFixed(2)+" 秒" : "";
      const repeat = visits[i]>1 ? "　同じマス "+visits[i]+"回目" : "";
      const text = location + (answer.correct ? " 正答" : " 誤答") + when + repeat;
      if (i === 0) document.getElementById("first-location").textContent = "初回回答　" + text;
      list.append(element("li", text));
    });
    if (!answers.length) {
      document.getElementById("first-location").textContent = "回答はありません";
    } else {
      startPoint.style.display = "";
      startPoint.setAttribute("cx", answers[0].x * 1000);
      startPoint.setAttribute("cy", answers[0].y * 1000);
    }
    document.getElementById("order-info").hidden = !answers.length;
    route.setAttribute("points", points.join(" "));
    labels.style.setProperty("--side", side);
    for (const cell of cells) {
      const node = document.createElement("div");
      node.style.left = cell.center.x * 100 + "%";
      node.style.top = cell.center.y * 100 + "%";
      node.dataset.heat = Math.min(3, cell.count);
      const status = cell.correct ? "✓" : cell.target ? "未" : "";
      const order = cell.first ? cell.first + (cell.count > 1 ? "+" : "") : "";
      node.classList.toggle("hit", cell.correct);
      node.classList.toggle("miss", !!cell.target && !cell.correct);
      node.classList.toggle("error", cell.error);
      node.classList.toggle("first", cell.first === 1);
      node.append(element("small", order), element("b", cell.symbol),
        element("span", (cell.error ? "×" : "") + status), element("strong", cell.count));
      labels.append(node);
    }
    showRegions(side, cells);
  }

  trace.onclick = () => mode(false);
  heat.onclick = () => mode(true);
  return { display, replay, clear, position };
})();
