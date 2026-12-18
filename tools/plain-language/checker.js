// Plain-language checker.
// Part 1 (analyse) looks at the text and finds problems.
// Part 2 (at the bottom) shows the results on the page.

// Stuffy words and phrases, with plainer alternatives. Add your own pet hates here.
const WORDY = {
  "in order to": "to", "utilise": "use", "utilize": "use", "utilisation": "use",
  "commence": "start", "commencement": "start", "terminate": "end", "facilitate": "help",
  "endeavour": "try", "endeavor": "try", "ascertain": "find out", "in respect of": "about",
  "with regard to": "about", "with respect to": "about", "in relation to": "about",
  "prior to": "before", "subsequent to": "after", "in the event that": "if",
  "at this point in time": "now", "at the present time": "now", "due to the fact that": "because",
  "owing to the fact that": "because", "in light of the fact that": "because",
  "a number of": "some", "the majority of": "most", "in excess of": "more than",
  "sufficient": "enough", "numerous": "many", "approximately": "about", "additional": "more",
  "assistance": "help", "purchase": "buy", "require": "need", "requirement": "need",
  "regarding": "about", "concerning": "about", "demonstrate": "show", "indicate": "show",
  "implement": "carry out", "leverage": "use", "optimise": "improve", "optimize": "improve",
  "stakeholders": "people involved", "in accordance with": "under", "on behalf of": "for",
  "accordingly": "so", "consequently": "so", "nevertheless": "but", "furthermore": "also",
  "per annum": "a year", "obtain": "get", "advise": "tell", "inform": "tell",
  "ensure": "make sure", "anticipate": "expect", "remuneration": "pay",
  "comply with": "follow", "in addition": "also", "possess": "have", "reside": "live",
  "dwelling": "home", "going forward": "from now on", "in a timely manner": "soon",
  "is able to": "can", "are able to": "can", "has the ability to": "can",
  "make a decision": "decide", "give consideration to": "consider", "provide assistance": "help",
  "notwithstanding": "despite", "henceforth": "from now on", "hereby": "(leave out)",
  "utilised": "used", "utilising": "using", "utilises": "uses", "commenced": "started",
  "facilitated": "helped", "facilitates": "helps", "required": "needed", "requires": "needs",
  "ensured": "made sure", "ensures": "makes sure", "obtained": "got", "purchased": "bought",
  "demonstrated": "showed", "demonstrates": "shows", "terminated": "ended", "implemented": "carried out",
  "aforementioned": "this", "therein": "in it", "whilst": "while", "pursuant to": "under",
};

// Irregular past participles, for spotting the passive voice ("was written").
const IRREGULAR = "known|made|done|given|taken|seen|found|held|kept|left|built|sent|paid|told|sold|" +
  "brought|bought|thought|caught|taught|written|chosen|shown|set|put|cut|run|won|lost|met|led|read|" +
  "said|spent|begun|broken|driven|eaten|fallen|forgotten|forgiven|frozen|hidden|ridden|risen|spoken|" +
  "stolen|sworn|thrown|woken|worn|drawn|grown|blown|understood|hit|hurt|shut|spread|meant|heard";
const PASSIVE = new RegExp(
  "\\b(am|is|are|was|were|be|been|being)\\s+(?:\\w+ly\\s+)?(\\w+ed|" + IRREGULAR + ")\\b", "gi");

function escapeRegex(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
// Longest phrases first, so "with regard to" wins over "regarding"-style overlaps.
const WORDY_RE = new RegExp("\\b(" + Object.keys(WORDY).sort((a, b) => b.length - a.length)
  .map(escapeRegex).join("|") + ")\\b", "gi");

function countWords(s) { return (s.match(/[A-Za-z0-9'’-]+/g) || []).length; }

function countSyllables(word) {
  word = word.toLowerCase().replace(/[^a-z]/g, "");
  if (word.length <= 3) return 1;
  word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = word.match(/[aeiouy]{1,2}/g);
  return groups ? groups.length : 1;
}

// Splits text into sentences, keeping every character (spaces and new lines too),
// so the highlighted copy looks exactly like the original.
function splitSentences(text) {
  return text.match(/[^.!?\n]*(?:[.!?]+["'”’)\]]*|\n|$)\s*/g).filter(s => s.length > 0);
}

function analyse(text) {
  const sentences = splitSentences(text).map(s => {
    const words = countWords(s);
    const marks = [];
    for (const m of s.matchAll(PASSIVE)) marks.push({ start: m.index, end: m.index + m[0].length, kind: "passive", text: m[0] });
    for (const m of s.matchAll(WORDY_RE)) marks.push({ start: m.index, end: m.index + m[0].length, kind: "wordy", text: m[0], better: WORDY[m[0].toLowerCase()] });
    // Keep marks in order and drop any that overlap an earlier one.
    marks.sort((a, b) => a.start - b.start);
    const clean = [];
    for (const mk of marks) if (!clean.length || mk.start >= clean[clean.length - 1].end) clean.push(mk);
    // Style Manual: no sentence should be more than 25 words.
    return { text: s, words, marks: clean, length: words > 25 ? "long" : "" };
  });

  const real = sentences.filter(s => s.words > 0);
  const wordList = text.match(/[A-Za-z]+/g) || [];
  const words = countWords(text);
  const syllables = wordList.reduce((n, w) => n + countSyllables(w), 0);
  const avg = real.length ? words / real.length : 0;
  // Flesch reading ease: 206.835 − 1.015 × (words per sentence) − 84.6 × (syllables per word)
  const ease = words ? 206.835 - 1.015 * avg - 84.6 * (syllables / Math.max(wordList.length, 1)) : null;

  return { sentences, words, sentenceCount: real.length, avg, ease };
}

// Edited version: swaps complicated words for simpler ones, keeping a capital
// letter at the start. Each swapped word is wrapped in two invisible marker
// characters (START and END) so the page can underline it afterwards.
const START = "\u0001", END = "\u0002";
function rewriteMarked(text) {
  const out = text.replace(WORDY_RE, word => {
    let better = WORDY[word.toLowerCase()];
    if (better.startsWith("(")) return "";                   // e.g. "hereby": just leave it out
    if (/^[A-Z]/.test(word)) better = better[0].toUpperCase() + better.slice(1);
    return START + better + END;
  });
  // Tidy up spaces left behind when a word is removed.
  return out.replace(/ {2,}/g, " ").replace(/ +([.,;:!?])/g, "$1");
}
function rewrite(text) { return rewriteMarked(text).split(START).join("").split(END).join(""); }

function easeLabel(e) {
  if (e === null) return "reading ease (0–100, higher is easier)";
  if (e >= 70) return "reading ease: easy";
  if (e >= 50) return "reading ease: fairly plain";
  if (e >= 30) return "reading ease: hard";
  return "reading ease: very hard";
}

// ---- Part 2: the page ----
if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  const input = $("input");

  const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  function render() {
    const r = analyse(input.value);
    $("s-words").textContent = r.words;
    $("s-sentences").textContent = r.sentenceCount;
    $("s-avg").textContent = r.sentenceCount ? r.avg.toFixed(1) : "–";
    $("s-ease").textContent = r.ease === null ? "–" : Math.round(Math.max(0, Math.min(100, r.ease)));
    $("s-ease-label").textContent = easeLabel(r.ease);

    let html = "";
    let long = 0, passive = 0;
    const wordy = new Map();
    for (const s of r.sentences) {
      let inner = "", pos = 0;
      for (const m of s.marks) {
        inner += esc(s.text.slice(pos, m.start));
        const tip = m.kind === "wordy" ? `Try “${m.better}”` : "Possible passive voice: who is doing it?";
        inner += `<mark class="${m.kind}" title="${esc(tip)}">${esc(s.text.slice(m.start, m.end))}</mark>`;
        pos = m.end;
        if (m.kind === "passive") passive++;
        else wordy.set(m.text.toLowerCase(), m.better);
      }
      inner += esc(s.text.slice(pos));
      if (s.length) long++;
      html += s.length ? `<span class="${s.length}" title="${s.words} words">${inner}</span>` : inner;
    }
    $("output").innerHTML = input.value.trim() ? html : "";

    // Edited version: swap words, then mark sentences that are still over 25 words.
    let ehtml = "";
    for (const sent of splitSentences(rewriteMarked(input.value))) {
      const words = countWords(sent);
      const inner = esc(sent).split(START).join('<u class="changed">').split(END).join("</u>");
      ehtml += words > 25 ? `<span class="long" title="${words} words: split it">${inner}</span>` : inner;
    }
    $("edited").innerHTML = input.value.trim() ? ehtml : "";

    const tips = [];
    if (long) tips.push(`${long} sentence${long > 1 ? "s" : ""} over 25 words. Split ${long > 1 ? "them" : "it"} in two: try breaking at “and”, “but”, “which” or a semicolon.`);
    if (r.sentenceCount && r.avg > 15) tips.push(`Your sentences average ${r.avg.toFixed(1)} words. The Style Manual suggests about 15.`);
    if (passive) tips.push(`${passive} possible passive${passive > 1 ? "s" : ""}. Active voice shows who is doing what: “The team approved the plan” rather than “The plan was approved”.`);
    for (const [w, b] of wordy) tips.push(`“${w}” → “${b}”`);
    if (!tips.length && r.words) tips.push("Nothing flagged. Nice and plain!");
    $("tips").innerHTML = tips.length ? tips.map(t => `<li>${esc(t)}</li>`).join("") : '<li class="small">Paste some text to see suggestions.</li>';
  }

  input.addEventListener("input", render);
  $("copy").addEventListener("click", async () => {
    await navigator.clipboard.writeText(rewrite(input.value));
    $("copy").textContent = "Copied!";
    setTimeout(() => { $("copy").textContent = "Copy edited text"; }, 1500);
  });
  $("clear").addEventListener("click", () => { input.value = ""; render(); input.focus(); });
  $("example").addEventListener("click", () => {
    input.value = "In order to facilitate the commencement of the project, it has been decided by the steering group that a number of additional stakeholders will be consulted prior to the implementation phase, and that their feedback, which is expected to be received in a timely manner, will be utilised to optimise the final requirements document.\n\nWe will email you before the meeting. Please bring your notes.";
    render();
  });
  render();
}
