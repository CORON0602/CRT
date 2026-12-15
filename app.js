(() => {
  "use strict";

  const home = document.getElementById("home");
  const detail = document.getElementById("detail");
  const list = document.getElementById("categories");
  const back = document.getElementById("back");
  const title = document.getElementById("detail-title");
  const description = document.getElementById("detail-description");
  const intro = document.getElementById("number-intro");
  const status = detail.querySelector(".status");
  const categories = new Map(CRT_CATEGORIES.map((category) => [category.id, category]));
  const buttons = new Map();
  let activeCategoryId;

  for (const category of categories.values()) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "category";
    const name = document.createElement("span");
    name.className = "category-name";
    name.textContent = category.name;
    const arrow = document.createElement("span");
    arrow.className = "arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";
    const summary = document.createElement("span");
    summary.className = "category-description";
    summary.textContent = category.description;
    button.append(name, arrow, summary);
    item.append(button);
    list.append(item);
    buttons.set(category.id, button);
    button.addEventListener("click", () => {
      window.history.pushState({ fromCategoryList: true }, "", "#" + category.id);
      render();
    });
  }

  let taskRoute;
  function render() {
    if (!staffAccess.allowed()) return;
    taskRoute = {url:location.href, state:history.state};
    executiveTask.close();
    memoryTask.close();
    reactionTask.close();
    if (window.location.hash === "#executive-task") {
      searchExercise.close();
      home.hidden = true;
      detail.hidden = true;
      document.title = "遂行機能 | CRT";
      executiveTask.start();
      return;
    }
    const memoryMode = memoryRounds.modes.find(mode => window.location.hash === "#recall-" + mode.id);
    if (memoryMode) {
      searchExercise.close();
      home.hidden = true;
      detail.hidden = true;
      document.title = memoryMode.name + " | CRT";
      memoryTask.start(memoryMode);
      return;
    }
    if (window.location.hash === "#reaction-task") {
      searchExercise.close();
      home.hidden = true;
      detail.hidden = true;
      document.title = "反応時間・持続性注意 | CRT";
      reactionTask.start();
      return;
    }
    const scanning = window.location.hash === "#" + scanningTask.task.id;
    const task = scanning ? scanningTask.task : searchTasks.find(item => "#" + item.id === window.location.hash);
    if (task) {
      home.hidden = true;
      detail.hidden = true;
      document.title = task.name + " | CRT";
      searchExercise.start(task, scanning ? scanningTask.read() : searchSettings.get(task));
      return;
    }
    searchExercise.close();
    const category = categories.get(window.location.hash.slice(1));
    if (category) {
      title.textContent = category.name;
      description.textContent = category.description;
      intro.hidden = category.task !== "search";
      scanningTask.form.hidden = category.id !== "spatial-neglect";
      reactionTask.form.hidden = category.id !== "processing-speed";
      memoryTask.configure(category.id);
      executiveTask.form.hidden = category.id !== "executive";
      practiceMode.category(category.id);
      status.hidden = !executiveTask.form.hidden || !intro.hidden || !scanningTask.form.hidden || !reactionTask.form.hidden || !memoryTask.form.hidden;
      detail.hidden = false;
      home.hidden = true;
      activeCategoryId = category.id;
      document.title = `${category.name} | CRT`;
      title.focus();
      return;
    }

    home.hidden = false;
    detail.hidden = true;
    document.title = "訓練カテゴリ | CRT";
    buttons.get(activeCategoryId)?.focus();
    activeCategoryId = undefined;
  }

  executiveTask.form.addEventListener("submit", event => {
    event.preventDefault();
    window.history.pushState({ fromCategory: true }, "", "#executive-task");
    render();
  });

  memoryTask.form.addEventListener("submit", event => {
    event.preventDefault();
    window.history.pushState({ fromCategory: true }, "", "#recall-" + memoryTask.form.elements.mode.value);
    render();
  });

  reactionTask.form.addEventListener("submit", event => {
    event.preventDefault();
    window.history.pushState({ fromCategory: true }, "", "#reaction-task");
    render();
  });

  scanningTask.form.addEventListener("submit", event => {
    event.preventDefault();
    window.history.pushState({ fromCategory: true }, "", "#" + scanningTask.task.id);
    render();
  });

  const taskList = document.getElementById("task-list");
  for (const task of searchTasks) {
    const button = document.createElement("button");
    button.id = task.sequence ? "start" : "start-" + task.id;
    const name = document.createElement("strong");
    name.textContent = task.name;
    const instruction = document.createElement("span");
    const settingsButton = searchSettings.attach(task, instruction);
    button.append(name, instruction);
    button.addEventListener("click", () => {
      window.history.pushState({ fromCategory: true }, "", "#" + task.id);
      render();
    });
    const card = document.createElement("div");
    card.className = "task-card";
    card.append(button, settingsButton);
    taskList.append(card);
  }
  back.addEventListener("click", () => {
    if (window.history.state?.fromCategoryList) {
      window.history.back();
      return;
    }
    window.history.replaceState(null, "", window.location.href.split("#")[0]);
    render();
  });
  let rendered = false;
  practiceMode.init(() => {
    rendered = false;
    staffAccess.lock();
  });
  staffAccess.init(() => {
    storageStatus.refresh();
    if (!rendered) {
      trainingHistory.refresh().catch(() => {
        document.getElementById("patient-info").textContent = "端末内保存を利用できません。";
      });
      rendered = true;
      render();
    }
  });
  window.addEventListener("hashchange", () => {
    if (practiceMode.locked()) return;
    if (taskRoute && document.body.classList.contains("in-task")) {
      const stop = ["stop","rt-stop","mem-stop","exec-stop"]
        .map(id => document.getElementById(id)).find(button => button.getClientRects().length);
      if (stop) {
        if (location.href !== taskRoute.url) history.pushState(taskRoute.state,"",taskRoute.url);
        if (staffAccess.allowed() && !document.querySelector("dialog[open]")) stop.click();
        return;
      }
    }
    if (staffAccess.allowed()) render();
    else if (!document.body.classList.contains("in-task")) rendered = false;
  });
})();
