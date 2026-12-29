// The age box on the front page. Type an age ("7 months", "3 years old", "3y6m",
// "6 weeks", "45", "pregnant"); suggestions appear underneath, and only a real page can be
// chosen. Ages that fall between pages go to the nearest page. Go (or Enter) takes the
// highlighted suggestion, so nobody has to tap a suggestion first.
// CF_AGES comes from index.html.
(function () {
  const input = document.getElementById("age-input");
  const list = document.getElementById("age-list");
  const go = document.getElementById("age-go");
  const hint = document.getElementById("age-hint");
  const form = document.getElementById("picker");
  const pages = CF_AGES.filter(a => a.months >= 0);   // pages with an age in months
  const beforeBirth = CF_AGES.find(a => a.months < 0);
  const last = pages[pages.length - 1];
  let options = [], active = -1, chosen = null;

  function nearest(m) {
    let best = pages[0];
    for (const p of pages) if (Math.abs(p.months - m) < Math.abs(best.months - m)) best = p;
    return best;
  }

  // A suggestion for an age in months (m), with a short note when it isn't exact.
  function forMonths(m, add) {
    if (m > last.months) return add(last, "");
    const exact = pages.find(p => p.months === m);
    if (exact) return add(exact, "");
    // Older pages cover a span of years, e.g. 45 years → Your 40s
    const within = pages.find(p => p.span && m >= p.span[0] && m <= p.span[1]);
    if (within) return add(within, "");
    const p = nearest(m);
    add(p, p === last ? "" : "nearest page");
  }

  // Turn what someone typed into plain pieces, e.g. "3 yrs 6 mths old" → "3 y 6 m".
  function tidy(t) {
    return t.toLowerCase()
      .replace(/½/g, ".5").replace(/\band a half\b/g, ".5").replace(/\s+\.5/g, ".5")
      .replace(/\b(old|aged?|about|around|nearly|almost|just|turning|approx\.?|my|baby|child|kid|is|the)\b/g, " ")
      .replace(/(\d)\s*(years?|yrs?|yo|y)(?![a-z])/g, "$1 y ")
      .replace(/(\d)\s*(months?|mths?|mnths?|mos?|m)(?![a-z])/g, "$1 m ")
      .replace(/(\d)\s*(weeks?|wks?|w)(?![a-z])/g, "$1 w ")
      .replace(/(\d)\s*(days?|d)(?![a-z])/g, "$1 d ")
      .replace(/[,;!?]/g, " ").replace(/\s+/g, " ").trim();
  }

  function suggest(text) {
    const raw = text.trim().toLowerCase();
    if (!raw) return [];
    const out = [];
    const add = (age, why) => { if (age && !out.some(o => o.age === age)) out.push({ age, why }); };

    // Pregnancy, whichever way it's typed
    if (/pregnan|\bbump\b|unborn|before birth|trimester|expecting|\bweeks? pregnant/.test(raw)) {
      const weekPages = CF_AGES.filter(a => a.weeks);
      const n = raw.match(/(\d+)/);
      if (n && weekPages.length) {
        // "20 weeks pregnant" → the nearest pregnancy page
        const w = parseInt(n[1], 10);
        let best = weekPages[0];
        for (const p of weekPages) if (Math.abs(p.weeks - w) < Math.abs(best.weeks - w)) best = p;
        add(best, best.weeks === w ? "" : "nearest page");
      } else {
        add(beforeBirth, "");
        weekPages.forEach(p => add(p, ""));
      }
      return out.slice(0, 7);
    }

    const t = tidy(raw);
    const parts = [...t.matchAll(/(\d+(?:\.\d+)?) ?([ymwd])?/g)];
    const onlyNumbers = parts.length && t.replace(/(\d+(?:\.\d+)?) ?([ymwd])?/g, "").trim() === "";

    if (onlyNumbers) {
      const bare = parts.length === 1 && !parts[0][2];
      if (bare) {
        // A number on its own: offer months, and years too for small numbers
        const n = parseFloat(parts[0][1]);
        const half = n % 1 !== 0;               // "2.5" most likely means years
        const monthPage = pages.some(p => p.months === n);
        if (half && n <= 7) forMonths(n * 12, add);
        // "45" or "16" most likely means years, unless there's a page for that many months
        if (!half && n >= 8 && !monthPage) forMonths(n * 12, add);
        if (!half && n <= 36) forMonths(n, add);
        if (!half && n >= 1 && (n <= 7 || monthPage)) forMonths(n * 12, add);
        for (const p of pages) if (p.months < 24 && String(p.months).startsWith(parts[0][1])) add(p, "");
      } else {
        let m = 0;
        for (const [, num, unit] of parts) {
          const v = parseFloat(num);
          m += unit === "y" ? v * 12 : unit === "w" ? v / 4.345 : unit === "d" ? v / 30.4 : v;
        }
        if (m < 1) add(pages[0], "");          // days and the first few weeks → newborn
        else forMonths(Math.round(m * 2) / 2, add);
      }
    }

    // Words, e.g. "newborn", "toddler", "before"
    const asWords = raw.replace(/^(in )?(my|your|our|their) /, "").replace("+", " and beyond").trim();
    if (!out.length) for (const a of CF_AGES) {
      const words = (a.label + " " + a.slug.replace(/-/g, " ") + " " + (a.words || "")).toLowerCase();
      if (words.includes(asWords) || words.split(" ").includes(asWords.replace(/s$/, ""))) add(a, "");
    }
    return out.slice(0, 7);
  }

  function goTo(age) { window.location.href = age.slug + "/"; }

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
    chosen = null;
    options = suggest(input.value);
    active = options.length ? 0 : -1;
    go.disabled = !options.length;
    hint.textContent = input.value.trim() && !options.length ? "Try something like 7 months, 3 years, 6 weeks or pregnant." : "";
    render();
  });

  input.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" && options.length) { active = (active + 1) % options.length; render(); e.preventDefault(); }
    else if (e.key === "ArrowUp" && options.length) { active = (active - 1 + options.length) % options.length; render(); e.preventDefault(); }
    else if (e.key === "Escape") close();
  });

  input.addEventListener("blur", close);

  // Go or Enter: the chosen page, or else the highlighted suggestion
  form.addEventListener("submit", e => {
    e.preventDefault();
    const age = chosen || (options[active] || options[0] || {}).age;
    if (age) goTo(age);
  });
})();
