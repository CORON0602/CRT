// Only protect navigation. Do not filter answers, including rapid repeated digits.
(() => {
  "use strict";
  const controls = [
    "practice-start","practice-unlock","retry","return","mem-again","mem-return",
    "exec-retry","exec-return","rt-again","rt-return","stop","quit","resume",
    "mem-stop","mem-end","mem-resume","exec-stop","exec-end","exec-resume",
    "rt-stop","rt-end","rt-resume","mem-submit","exec-confirm"
  ];
  const guarded = new Set(controls);
  let last;
  document.addEventListener("click", event => {
    if (!event.isTrusted || event.detail === 0 || event.button !== 0) return;
    const button = event.target.closest("button");
    if (!button) return;
    const now = performance.now();
    if (guarded.has(button.id) && last && now - last.time < 350 &&
        Math.hypot(event.clientX - last.x, event.clientY - last.y) < 28) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    last = {time:now, x:event.clientX, y:event.clientY};
  },true);
})();

// Lock the document only while a task's play panel is visible.
// Result panels share .in-task, so the body class alone is insufficient.
(() => {
  const root = document.documentElement;
  const main = document.getElementById("main");
  const panels = ["playing","rt-play","mem-play","exec-play"].map(id => document.getElementById(id));
  let active;
  function fit() {
    if (!active) return;
    const css = getComputedStyle(main);
    const available = main.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    const natural = Math.max(active.scrollHeight, active.offsetHeight);
    const factor = Math.min(1, (available - 2) / Math.max(1, natural));
    active.style.transform = factor > 0 && factor < 1 ? "scale(" + factor + ")" : "";
  }
  function sync() {
    const next = document.body.classList.contains("in-task") ?
      panels.find(panel => !panel.closest("[hidden]")) : undefined;
    if (active === next) return;
    if (active) active.style.transform = "";
    active = next;
    root.classList.toggle("task-fixed", !!active);
    if (active) {
      window.scrollTo(0,0);
      main.scrollTop = 0;
      fit();
    }
  }
  const observer = new MutationObserver(sync);
  observer.observe(document.body, {attributes:true, attributeFilter:["class"]});
  for (const panel of panels) {
    for (const node of [panel, panel.parentElement])
      observer.observe(node, {attributes:true, attributeFilter:["hidden"]});
  }
  const sizes = new ResizeObserver(fit);
  for (const node of [main,...panels]) sizes.observe(node);
  window.addEventListener("resize",fit);
  window.addEventListener("pageshow",sync);
  // Older iPadOS can still rubber-band a fixed page. Keep modal scrolling and zoom.
  document.addEventListener("touchmove", event => {
    if (active && event.cancelable && event.touches.length === 1 &&
        !event.target.closest("dialog[open]")) event.preventDefault();
  }, {passive:false, capture:true});
  sync();
})();
