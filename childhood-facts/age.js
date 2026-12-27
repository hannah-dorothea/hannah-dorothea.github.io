// Pick an age: builds the age buttons and the fact card.
// The facts themselves live in facts.js (made from the draft document).
// Nothing is saved or sent: the chosen age only lives in this page while it is open.

(function () {
  const picker = document.getElementById("picker");
  const card = document.getElementById("card");

  // How the buttons are grouped, and the short label on each button.
  // Each title must match a heading in facts.js.
  const GROUPS = [
    { name: "Before and just after birth", items: [["Before birth", "Before birth"], ["Newborn (0 to 1 month)", "Newborn"]] },
    { name: "First year (months)", items: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11"].map(n => [n + (n === "1" ? " month" : " months"), n]) },
    { name: "Second year (months)", items: ["12", "15", "18", "21"].map(n => [n + " months", n]) },
    { name: "Years", items: [["2 years", "2"], ["2½ years", "2½"], ["3 years", "3"], ["3½ years", "3½"], ["4 years", "4"], ["4½ years", "4½"], ["5 years", "5"], ["Older children (5 to 7)", "5 to 7"]] },
  ];

  const byTitle = {};
  AGES.forEach(a => { byTitle[a.title] = a; });

  // Safe little formatter: escapes everything, then allows *italics* and [links](https://…).
  function format(s) {
    const esc = s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    return esc
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");
  }

  let current = null;   // the age on screen
  let shown = 1;        // how many facts are showing

  function buildPicker() {
    GROUPS.forEach(g => {
      const row = document.createElement("div");
      row.className = "age-group";
      const label = document.createElement("span");
      label.className = "age-group-name";
      label.textContent = g.name;
      row.appendChild(label);
      const buttons = document.createElement("div");
      buttons.className = "age-buttons";
      g.items.forEach(([title, short]) => {
        if (!byTitle[title]) return;              // skip anything not in the draft
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = short;
        b.dataset.title = title;
        b.setAttribute("aria-label", title);
        b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", () => choose(title));
        buttons.appendChild(b);
      });
      row.appendChild(buttons);
      picker.appendChild(row);
    });
  }

  function choose(title) {
    current = byTitle[title];
    shown = 1;                                       // every age starts fresh with one fact
    picker.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.title === title)));
    render(false);
    card.hidden = false;
    card.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function render(justAdded) {
    const a = current;
    const facts = a.facts.slice(0, shown);
    // Sources are numbered in the order things appear: the facts showing, then the things to try.
    const sources = [];
    const cite = item => {
      const nums = item.sources.map(s => { sources.push(s); return sources.length; });
      return nums.map(n => `<sup><a href="#src-${n}" class="cite">${n}</a></sup>`).join("");
    };

    let html = `<h2>${format(a.title)}</h2>`;
    if (a.intro) html += `<p class="age-intro">${format(a.intro)}</p>`;

    if (a.facts.length) {
      html += `<h3>Did you know?</h3><ul class="facts">`;
      facts.forEach((f, i) => {
        const isNew = justAdded && i === facts.length - 1;
        html += `<li${isNew ? ' class="new" tabindex="-1"' : ""}>${format(f.text)}${cite(f)}</li>`;
      });
      html += `</ul>`;
      if (shown < a.facts.length) {
        html += `<button type="button" id="more" class="more">Show me another fact <span class="count">(${shown} of ${a.facts.length})</span></button>`;
      } else if (a.facts.length > 1) {
        html += `<p class="all-done">That’s all for ${format(shortName(a.title))}! Try another age.</p>`;
      }
    }

    if (a.tries.length) {
      html += `<h3>Try this</h3><ul class="tries">`;
      a.tries.forEach(t => { html += `<li>${format(t.text)}${cite(t)}</li>`; });
      html += `</ul>`;
    }

    if (sources.length) {
      html += `<ol class="sources">`;
      sources.forEach((s, i) => { html += `<li id="src-${i + 1}">${format(s)}</li>`; });
      html += `</ol>`;
    }

    card.innerHTML = html;
    const more = document.getElementById("more");
    if (more) more.addEventListener("click", () => { shown++; render(true); });
    if (justAdded) {
      const added = card.querySelector("li.new");
      if (added) added.focus({ preventScroll: true });
      const next = document.getElementById("more");
      if (next) next.focus({ preventScroll: true });
    }
  }

  function shortName(title) {
    if (title.startsWith("Newborn")) return "newborns";
    if (title.startsWith("Older")) return "older children";
    if (title === "Before birth") return "before birth";
    return title;
  }

  buildPicker();
})();
