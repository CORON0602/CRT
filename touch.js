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
