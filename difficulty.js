// Convenience settings only. Existing forms remain the source of saved conditions.
(() => {
  "use strict";
  const labels = ["やさしい", "標準", "難しい"];
  for (const id of ["mem-form", "rt-form"]) {
    const form = document.getElementById(id);
    const memory = id === "mem-form";
    const names = memory ? ["lengthSetting","showMs","holdMs","rounds"] : ["trials","windowMs"];
    const fields = names.map(name => form.elements.namedItem(name));
    function levels() {
      if (!memory) return [[10,3000],[10,2000],[20,1000]];
      if (form.elements.mode.value === "nback") return [[1,2000,0,10],[1,1000,1000,10],[2,1000,1000,20]];
      return [[2,2000,0,3],[3,1000,1000,3],[5,1000,3000,5]];
    }
    const box = document.createElement("fieldset");
    box.className = "difficulty";
    box.innerHTML = "<legend>難易度をまとめて設定</legend><div></div><p role='status'></p>";
    form.querySelector(".fields").before(box);
    const buttons = labels.map((label,i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.onclick = () => {
        const values = levels()[i];
        fields.forEach((field,j) => {field.value = String(values[j]);});
        fields[0].dispatchEvent(new Event("change",{bubbles:true}));
      };
      box.querySelector("div").append(button);
      return button;
    });
    function update() {
      if (form.hidden || fields.some(field => !field.value)) return;
      const index = levels().findIndex(row => row.every((v,j) => v === Number(fields[j].value)));
      buttons.forEach((button,i) => button.setAttribute("aria-pressed",String(index === i)));
      const [a,b,c,n] = fields.map(field => Number(field.value));
      const summary = memory ? document.getElementById("mem-unit").textContent+" "+a+" ・ 提示 "+b/1000+"秒 ・ 保持 "+c/1000+"秒 ・ "+n+"回" :
        a+"回 ・ 回答 "+b/1000+"秒";
      box.querySelector("p").textContent = (labels[index] ?? "個別設定")+"　"+summary;
    }
    form.addEventListener("change",update);
    new MutationObserver(update).observe(form,{attributes:true,attributeFilter:["hidden"]});
    if (memory) new MutationObserver(update).observe(fields[0],{childList:true});
    update();
  }
})();
