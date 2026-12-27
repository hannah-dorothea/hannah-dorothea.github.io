// The age box on the front page. Type an age in months (or words like
// "newborn"); suggestions appear underneath, and only a real page can be chosen.
// Ages that fall between pages go to the nearest page. CF_AGES comes from index.html.
(function () {
  const input = document.getElementById("age-input");
  const list = document.getElementById("age-list");
  const go = document.getElementById("age-go");
  const hint = document.getElementById("age-hint");
  const form = document.getElementById("picker");
  const pages = CF_AGES.filter(a => a.months >= 0);   // pages with an age in months
  let options = [], active = -1, chosen = null;

  function nearest(m) {
    let best = pages[0];
    for (const p of pages) if (Math.abs(p.months - m) < Math.abs(best.months - m)) best = p;
    return best;
  }

  function suggest(text) {
    const t = text.trim().toLowerCase();
    if (!t) return [];
    const out = [];
    const add = (age, why) => { if (!out.some(o => o.age === age)) out.push({ age, why }); };
    const num = t.match(/^(\d+(?:\.\d+)?)\s*(m|mo|mos|month|months)?$/);
    const yrs = t.match(/^(\d+(?:\.\d+)?)\s*(y|yr|yrs|year|years)$/);
    if (num || yrs) {
      const m = yrs ? parseFloat(yrs[1]) * 12 : parseFloat(num[1]);
      const exact = pages.find(p => p.months === m);
      if (exact) add(exact, "");
      else if (m > 84) add(pages[pages.length - 1], "these pages go up to 7 years");
      else if (m > 60) add(pages[pages.length - 1], "");
      else add(nearest(m), `nearest page to ${m} months`);
      // Also offer pages that start with the same digits, e.g. "1" → 10, 11, 12, 15, 18 months
      if (num && !num[2]) for (const p of pages) if (p.months < 24 && String(p.months).startsWith(num[1])) add(p, "");
    }
    if (!num && !yrs) for (const a of CF_AGES) {
      const words = (a.label + " " + a.slug.replace(/-/g, " ")).toLowerCase();
      if (words.includes(t)) add(a, "");
    }
    return out.slice(0, 7);
  }

  function choose(o) {
    chosen = o.age;
    input.value = o.age.label;
    go.disabled = false;
    hint.textContent = o.why ? `Going to ${o.age.label} (${o.why}).` : "";
    close();
  }

  function close() { list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); }

  function render() {
    list.innerHTML = "";
    options.forEach((o, i) => {
      const li = document.createElement("li");
      li.id = "age-opt-" + i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === active ? "true" : "false");
      li.textContent = o.age.label;
      if (o.why) { const s = document.createElement("span"); s.className = "cf-why"; s.textContent = " · " + o.why; li.appendChild(s); }
      li.addEventListener("mousedown", e => { e.preventDefault(); choose(o); });
      list.appendChild(li);
    });
    const open = options.length > 0;
    list.hidden = !open;
    input.setAttribute("aria-expanded", open ? "true" : "false");
    if (active >= 0) input.setAttribute("aria-activedescendant", "age-opt-" + active);
    else input.removeAttribute("aria-activedescendant");
  }

  input.addEventListener("input", () => {
    chosen = null; go.disabled = true;
    options = suggest(input.value);
    active = options.length ? 0 : -1;
    hint.textContent = input.value.trim() && !options.length ? "Please use a number followed by months or years, like 7 months, not seven." : "";
    render();
  });

  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" && options.length) { active = (active + 1) % options.length; render(); e.preventDefault(); }
    else if (e.key === "ArrowUp" && options.length) { active = (active - 1 + options.length) % options.length; render(); e.preventDefault(); }
    else if (e.key === "Escape") close();
    else if (e.key === "Enter" && !list.hidden && active >= 0) { e.preventDefault(); choose(options[active]); }
  });

  input.addEventListener("blur", close);

  form.addEventListener("submit", e => {
    e.preventDefault();
    if (chosen) window.location.href = chosen.slug + "/";
  });
})();
