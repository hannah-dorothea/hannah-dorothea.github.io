// Due date calculator. Everything happens in the browser; nothing is sent anywhere.
// Dates are saved in this browser (localStorage) only if the person ticks "Remember my dates".
// Dates are handled as whole days in UTC so daylight saving never shifts them.
(function () {
  const DAY = 86400000;
  const $ = (id) => document.getElementById(id);

  // Fruit comparisons from Pregnancy, Birth and Baby's "How big is your baby?" guide
  const FRUIT = { 4: "a poppy seed", 5: "a sesame seed", 6: "a lentil", 7: "a blueberry", 8: "a raspberry",
    9: "a grape", 10: "a date", 11: "a lime", 12: "a plum", 13: "a kiwi fruit", 14: "a peach", 15: "a pear",
    16: "an avocado", 17: "a navel orange", 18: "a pomegranate", 19: "a grapefruit", 20: "a mango", 21: "a rockmelon" };
  const fruitFor = (w) => w < 4 ? "" : FRUIT[w] || (w >= 22 && w <= 24 ? "an eggplant" : w <= 28 ? "a papaya" : w <= 32 ? "a pumpkin"
    : w <= 36 ? "a honeydew melon" : w <= 40 ? "a watermelon" : "");

  // Milestones, each linking to the Age Facts page that has the fact and its sources
  const AF = "../../age-facts/";
  const MILESTONES = {
    4: [["About 2 mm long", null]],
    8: [["Heart speeding up, soon 2 to 3 times as fast as yours", "8-weeks-pregnant"]],
    12: [["Heartbeat may be heard on a handheld monitor (12 to 14 weeks)", "12-weeks-pregnant"]],
    13: [["Second trimester begins", null]],
    16: [["First movements usually felt between 16 and 24 weeks", "16-weeks-pregnant"]],
    19: [["First response to sound, in one study", "20-weeks-pregnant"]],
    20: [["Halfway! Fingerprints", "20-weeks-pregnant"]],
    24: [["You might feel hiccups", "24-weeks-pregnant"]],
    28: [["Third trimester begins", null], ["Eyes can open", "28-weeks-pregnant"]],
    32: [["Eyes can focus", "32-weeks-pregnant"]],
    36: [["Head may drop down: “lightening”", "36-weeks-pregnant"]],
    37: [["Full term begins", "40-weeks-pregnant"]],
    40: [["Due date", "40-weeks-pregnant"]],
    42: [["Full term ends", "40-weeks-pregnant"]],
  };
  const PAGES = [8, 12, 16, 20, 24, 28, 32, 36, 40];

  const fmt = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const dayMonth = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", timeZone: "UTC" });
  const short = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const parse = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; };
  let today = 0;
  const setToday = () => { const n = new Date(); today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()); };
  setToday();
  const plus = (t, days) => t + days * DAY;
  const weeksDays = (d) => `${Math.floor(d / 7)} week${Math.floor(d / 7) === 1 ? "" : "s"}` + (d % 7 ? ` and ${d % 7} day${d % 7 === 1 ? "" : "s"}` : "");
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const labels = { lmp: "First day of your last period", conception: "Conception date", due: "Your due date" };

  function update() {
    const from = document.querySelector('input[name="from"]:checked').value;
    $("dd-date-label").textContent = labels[from];
    $("dd-cycle-row").hidden = from !== "lmp";
    const t = parse($("dd-date").value);
    const msg = $("dd-message");
    if (t === null) { $("dd-results").hidden = true; msg.textContent = ""; return; }

    // Work everything out from "day 0": the start of week 0, counted like a 28-day cycle
    let cycle = parseInt($("dd-cycle").value, 10);
    let note = "";
    if (from === "lmp" && !(cycle >= 20 && cycle <= 45)) { cycle = 28; note = "Cycle length needs to be between 20 and 45 days, so this uses 28."; }
    let start;
    if (from === "lmp") start = plus(t, cycle - 28);
    else if (from === "conception") start = plus(t, -14);
    else start = plus(t, -280);
    const due = plus(start, 280);

    const since = Math.round((today - start) / DAY);
    if (from !== "due" && t > today) { msg.textContent = "That date is in the future. Check the date and try again."; $("dd-results").hidden = true; return; }
    if (from === "due" && t > plus(today, 280)) { msg.textContent = "That due date is more than 40 weeks away. Check the date and try again."; $("dd-results").hidden = true; return; }
    msg.textContent = note;
    $("dd-results").hidden = false;

    $("dd-due").textContent = fmt.format(due);
    const left = Math.round((due - today) / DAY);
    $("dd-due-note").textContent = left > 0 ? `${left} day${left === 1 ? "" : "s"} to go` : left === 0 ? "That’s today!" : "This due date has passed.";

    // Today
    const td = $("dd-today");
    if (since >= 0 && since <= 42 * 7 + 6) {
      const w = Math.floor(since / 7);
      const tri = w < 13 ? "first" : w < 28 ? "second" : "third";
      const fruit = fruitFor(w);
      let page = PAGES.reduce((a, b) => Math.abs(b - w) < Math.abs(a - w) ? b : a);
      td.innerHTML = `<p>Today you’re <b>${weeksDays(since)}</b> pregnant, in the ${tri} trimester.` +
        (fruit ? ` Your baby is about the size of ${fruit}.` : " Weeks are counted from the first day of your last period, and conception usually happens about 2 weeks after that.") + `</p>` +
        (fruit && window.FRUIT_SVG && FRUIT_SVG[fruit.replace(/^an? /, "")] ? `<figure class="dd-fruit" aria-hidden="true">${FRUIT_SVG[fruit.replace(/^an? /, "")]}</figure>` : "") +
        `<p><a href="${AF}${page}-weeks-pregnant/">Fun facts about your baby at ${page} weeks →</a></p>`;
      td.hidden = false;
      const m = $("dd-marker");
      m.style.left = `calc(${Math.min(since / 7, 43)} / 43 * 100%)`;
      m.hidden = false;
    } else { td.hidden = true; $("dd-marker").hidden = true; }

    // Arrival window
    $("dd-term").textContent = `${short.format(plus(start, 259))} to ${short.format(plus(start, 294))}`;
    $("dd-week").textContent = `${short.format(plus(due, -7))} to ${short.format(plus(due, 7))}`;
    $("dd-mode").textContent = fmt.format(plus(start, 283));

    // Week-by-week calendar
    const nowWeek = since >= 0 ? Math.floor(since / 7) : -1;
    let rows = "", lastYear = null;
    for (let w = 4; w <= 42; w++) {
      const d = plus(start, w * 7), y = new Date(d).getUTCFullYear();
      const when = y !== lastYear ? short.format(d) : dayMonth.format(d);
      lastYear = y;
      const ms = (MILESTONES[w] || []).map(([text, slug]) => slug ? `<a href="${AF}${slug}/">${esc(text)}</a>` : esc(text)).join("<br>");
      rows += `<tr class="${w === nowWeek ? "now" : ""}${MILESTONES[w] ? " has-ms" : ""}"><th scope="row">${w}${w === nowWeek ? ' <span class="dd-now">now</span>' : ""}</th>` +
        `<td>${when}</td><td>${esc(fruitFor(w).replace(/^an? /, ""))}</td><td>${ms}</td></tr>`;
    }
    $("dd-weeks").innerHTML = rows;
  }

  // "Remember my dates": saved only in this browser, and only when ticked
  const KEY = "dd-saved";
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} },
    clear() { try { localStorage.removeItem(KEY); } catch (e) {} } };
  const save = () => {
    if (!$("dd-remember").checked) return;
    store.set({ from: document.querySelector('input[name="from"]:checked').value, date: $("dd-date").value, cycle: $("dd-cycle").value });
  };
  const saved = store.get();
  if (saved && saved.date && labels[saved.from]) {
    document.querySelector(`input[name="from"][value="${saved.from}"]`).checked = true;
    $("dd-date").value = saved.date;
    if (saved.cycle) $("dd-cycle").value = saved.cycle;
    $("dd-remember").checked = true;
  }
  $("dd-remember").addEventListener("change", () => { if ($("dd-remember").checked) save(); else store.clear(); });
  $("dd-form").addEventListener("input", save);
  $("dd-form").addEventListener("change", save);

  document.querySelectorAll('input[name="from"]').forEach((r) => r.addEventListener("change", update));
  $("dd-date").addEventListener("input", update);
  $("dd-date").addEventListener("change", update);
  $("dd-cycle").addEventListener("input", update);
  // A page left open past midnight catches up when you come back to it
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { const before = today; setToday(); if (today !== before) update(); } });
  update();
})();
