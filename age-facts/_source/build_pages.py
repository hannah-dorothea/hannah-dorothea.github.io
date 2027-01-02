"""Build the Age Facts pages from the draft documents (markdown exports).

  python3 -I build_pages.py draft3.md draft2.md OUT_DIR [draft_older.md ...]

draft3.md = version 3 (new-style pages). draft2.md = version 2, used for ages
not yet rewritten in version 3, so every page exists while we work.
"""
import html, json, re, sys
from pathlib import Path

v3_path, v2_path, out_dir = sys.argv[1], sys.argv[2], Path(sys.argv[3])
extra_paths = sys.argv[4:]          # more new-style drafts, e.g. the pages from 8 years up

# slug, title as in the drafts, short label, age in months (for the age box)
AGES = [("before-birth", "Before birth", "Before birth", -1),
        ("newborn", "Newborn (0 to 1 month)", "Newborn", 0),
        ("1-month", "1 month", "1 month", 1)]
AGES += [(f"{m}-months", f"{m} months", f"{m} months", m) for m in range(2, 12)]
AGES += [(f"{m}-months", f"{m} months", f"{m} months", m) for m in (12, 15, 18, 21)]
AGES += [("2-years", "2 years", "2 years", 24), ("2-and-a-half-years", "2½ years", "2½ years", 30),
         ("3-years", "3 years", "3 years", 36), ("3-and-a-half-years", "3½ years", "3½ years", 42),
         ("4-years", "4 years", "4 years", 48), ("4-and-a-half-years", "4½ years", "4½ years", 54),
         ("5-years", "5 years", "5 years", 60), ("5-to-7-years", "Older children (5 to 7)", "5 to 7 years", 72)]
OLD_COUNT = len(AGES)               # pages that existed under /childhood-facts/
# Older ages cover a span: (first month, last month) for the age box
SPANS = {"5-to-7-years": (66, 95)}
for slug, title, start, end in [
        ("8-to-10-years", "8 to 10 years", 8, 11), ("11-to-13-years", "11 to 13 years", 11, 14),
        ("14-to-16-years", "14 to 16 years", 14, 17), ("17-to-19-years", "17 to 19 years", 17, 20),
        ("your-20s", "Your 20s", 20, 30), ("your-30s", "Your 30s", 30, 40), ("your-40s", "Your 40s", 40, 50),
        ("your-50s", "Your 50s", 50, 60), ("your-60s", "Your 60s", 60, 70), ("your-70s", "Your 70s", 70, 80),
        ("your-80s", "Your 80s", 80, 90), ("90-and-beyond", "90 and beyond", 90, 200)]:
    AGES.append((slug, title, title, start * 12))
    SPANS[slug] = (start * 12, end * 12 - 1)
OLD_SLUGS = {a[0] for a in AGES[:OLD_COUNT]}
# Pregnancy pages, one every 4 weeks, go just after "Before birth" (only once their draft is given)
WEEKS = {}
if any("pregnan" in Path(x).name for x in extra_paths):
    preg = [(f"{w}-weeks-pregnant", f"{w} weeks pregnant", f"{w} weeks pregnant", -1) for w in range(8, 41, 4)]
    # The week pages replace the old "Before birth" page; its address forwards to 8 weeks
    AGES = [a for a in AGES if a[0] != "before-birth"]
    AGES[0:0] = preg
    WEEKS = {a[0]: int(a[0].split("-")[0]) for a in preg}
MOVED = {"before-birth": "8-weeks-pregnant"} if WEEKS else {}
# Extra words the age box understands
WORDS = {"newborn": "baby", "1-month": "baby", "12-months": "toddler", "15-months": "toddler",
         "18-months": "toddler", "21-months": "toddler", "3-years": "preschool preschooler",
         "4-years": "preschool preschooler", "5-years": "school", "8-to-10-years": "tween", "11-to-13-years": "tween preteen pre-teen", "14-to-16-years": "teen teenager",
         "17-to-19-years": "teen teenager", "your-20s": "twenties adult", "your-30s": "thirties adult",
         "your-40s": "forties adult", "your-50s": "fifties adult", "your-60s": "sixties senior", "your-70s": "seventies senior",
         "your-80s": "eighties", "90-and-beyond": "nineties hundred centenarian"}

ANALYTICS = """  <!-- Cloudflare Web Analytics (cookieless) --><script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "c4aeeeaa9c0b43aea60f724ebf2b6980"}'></script><!-- End Cloudflare Web Analytics -->"""

FOOTER = """    <footer class="cf-footer">
      <p>Everyone is different, so ages here are rough ranges. If you’re worried about your health or a child’s, ask your GP or child health nurse.</p>
      <p>This site was built, researched and written using AI. I suggested, reviewed and discussed the site with Claude, an Anthropic AI, and the results are what you see here. If you see anything to improve or a fun fact to add, please use the <a href="https://docs.google.com/forms/d/e/1FAIpQLScCBcIS5ZM4pGHP1wpFrYk399BYSPVj2jU-VJv3HWZnp8UwdA/viewform" target="_blank" rel="noopener">suggestion form</a>.</p>
      <p>A personal project, made for fun: not medical advice, and not connected to any employer or government agency. Visits are counted without cookies, and nothing you type or choose here is saved or sent. Suggestion form answers are stored by Google Forms, and only I can see them.</p>
    </footer>"""

DRAWINGS_DIR = Path(__file__).parent / "drawings"

# Shown at the bottom of every page. A page can override it with a "**Last reviewed:** <month year>" line in its draft section.
REVIEWED = "January 2027"


def esc(s):
    return html.escape(s, quote=True)


def inline(s):
    """Markdown-lite to HTML: links, bold/italic, escapes. Input is trusted draft text."""
    s = s.replace("\\[", "[").replace("\\]", "]").replace("\\!", "!")
    s = re.sub(r"\s*\*\[Draft:[^\]]*\]\*", "", s)       # notes for Hannah
    s = re.sub(r"\*\[(?:New|Changed)\]\*\s*", "", s)    # change markers (version 2)
    links = []
    def keep(m):
        links.append((m.group(1), m.group(2)))
        return f"\x00{len(links) - 1}\x00"
    s = re.sub(r"\[([^\]]+)\]\(((?:https?://|\.\./)[^)\s]+)\)", keep, s)
    s = esc(s)
    s = re.sub(r"\*\*\*(.+?)\*\*\*", r"<strong><em>\1</em></strong>", s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"\*(.+?)\*", r"<em>\1</em>", s)
    def put(m):
        text, url = links[int(m.group(1))]
        if url.startswith("../"):                      # a link to another Age Facts page
            return f'<a href="{esc(url)}">{inline(text)}</a>'
        return f'<a href="{esc(url)}" target="_blank" rel="noopener">{inline(text)}</a>'
    return re.sub(r"\x00(\d+)\x00", put, s)


class Notes:
    """Numbers a page's footnotes in the order they first appear; same source = same number."""
    def __init__(self, defs):
        self.defs, self.order, self.num = defs, [], {}

    def cite(self, text):
        def rep(m):
            src = self.defs.get(m.group(1), "")
            urls = re.findall(r"\]\((https?://[^)\s]+)\)", src)
            key = urls[0].rstrip("/") if len(urls) == 1 else src.strip()   # same single paper = same number
            if key not in self.num:
                self.order.append(src)
                self.num[key] = len(self.order)
            n = self.num[key]
            return f'<sup class="cite"><a href="#src-{n}" aria-label="Source {n}">{n}</a></sup>'
        return re.sub(r"\[\^(\w+)\]", rep, text)

    def html(self):
        if not self.order:
            return ""
        items = "".join(f'<li id="src-{i + 1}">{inline(s)}</li>' for i, s in enumerate(self.order))
        return f'<h2 class="cf-h">Sources</h2>\n<ol class="cf-sources">{items}</ol>'


def render(text, notes):
    """Cite first (turns [^x] into markers), then format. Markers survive formatting."""
    marked, cites = [], []
    def hold(m):
        cites.append(m.group(0)); return f"\x01{len(cites) - 1}\x01"
    t = re.sub(r"\[\^\w+\]", hold, text)
    t = inline(t)
    return re.sub(r"\x01(\d+)\x01", lambda m: notes.cite(cites[int(m.group(1))]), t)


def parse_v3(path):
    text = "\n\n".join(Path(x).read_text(encoding="utf-8") for x in ([path] + extra_paths))
    defs = dict(re.findall(r"^\[\^(\w+)\]:\s*(.+)$", text, flags=re.M))
    pages = {}
    for sec in re.split(r"^## ", text, flags=re.M)[1:]:
        title, _, body = sec.partition("\n")
        title = title.strip()
        if title not in {a[1] for a in AGES}:
            continue
        page = {"intro": "", "caption": "", "parts": []}
        m = re.search(r"^\*\*Intro:\*\*\s*(.+)", body, flags=re.M)
        if m:
            page["intro"] = m.group(1).strip()
        m = re.search(r"\*\*Caption:\*\*\s*(.+)", body)
        if m:
            page["caption"] = m.group(1).strip()
        m = re.search(r"\*\*Caption 2:\*\*\s*(.+)", body)   # optional second drawing: drawings/<slug>-2.svg
        page["caption2"] = m.group(1).strip() if m else ""
        m = re.search(r"^\*\*Drawing goes after:\*\*\s*(.+)", body, flags=re.M)
        page["figure_after"] = m.group(1).strip() if m else None
        m = re.search(r"^\*\*Last reviewed:\*\*\s*(.+)", body, flags=re.M)
        page["reviewed"] = m.group(1).strip() if m else None
        for part in re.split(r"^### ", body, flags=re.M)[1:]:
            name, _, content = part.partition("\n")
            items, paras = [], []
            for line in content.split("\n"):
                if re.match(r"^\[\^\w+\]:", line):
                    continue
                if re.match(r"^- ", line):
                    items.append({"text": line[2:].strip(), "more": []})
                elif re.match(r"^\s{2,}- ", line) and items:
                    items[-1]["more"].append(line.strip()[2:])
                elif line.strip():
                    paras.append(line.strip())
            page["parts"].append({"name": name.strip(), "items": items, "paras": paras})
        pages[title] = page
    return pages, defs


def parse_v2(path):
    text = Path(path).read_text(encoding="utf-8")
    defs = dict(re.findall(r"^\[\^(\w+)\]:\s*(.+)$", text, flags=re.M))
    pages = {}
    for sec in re.split(r"^## ", text, flags=re.M)[1:]:
        title, _, body = sec.partition("\n")
        title = title.strip()
        intro, facts, tries, mode = "", [], [], None
        for line in body.split("\n"):
            s = line.strip()
            if not s or s.startswith("[^"):
                continue
            if s == "**Did you know?**": mode = "f"; continue
            if s == "**Try this**": mode = "t"; continue
            if s.startswith("- "):
                (facts if mode == "f" else tries).append(s[2:])
            elif mode is None and not intro:
                intro = s
        pages[title] = {"intro": intro, "facts": facts, "tries": tries}
    return pages, defs


v3, v3defs = parse_v3(v3_path)
v2, v2defs = parse_v2(v2_path)


def nav(i):
    prev_a = AGES[i - 1] if i > 0 else None
    next_a = AGES[i + 1] if i < len(AGES) - 1 else None
    p = f'<a class="cf-prev" href="../{prev_a[0]}/">← {esc(prev_a[2])}</a>' if prev_a else '<span class="cf-prev"></span>'
    n = f'<a class="cf-next" href="../{next_a[0]}/">{esc(next_a[2])} →</a>' if next_a else '<span class="cf-next"></span>'
    return f'<nav class="cf-nav" aria-label="Ages">{p}<a class="cf-all" href="../ages/">All ages</a>{n}</nav>'


def head(title, desc, depth):
    up = "../" * depth
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{esc(title)} · Hannah Dorothea</title>
  <meta name="description" content="{esc(desc)}">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(desc)}">
  <meta property="og:image" content="https://hannah-dorothea.github.io/age-facts/preview.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:type" content="website">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="{up}style.css">
  <link rel="stylesheet" href="{'../' * (depth - 1)}childhood.css">
  <link rel="icon" href="{up}favicon.svg" type="image/svg+xml">
  <link rel="icon" href="{up}favicon-32.png" type="image/png" sizes="32x32">
  <link rel="apple-touch-icon" href="{up}apple-touch-icon.png">
</head>
<body>
  <main class="page">
"""


def tail(reviewed=None):
    line = f'    <p class="cf-reviewed small">Last reviewed: {esc(reviewed or REVIEWED)}</p>\n'
    return f"{line}{FOOTER}\n  </main>\n{ANALYTICS}\n</body>\n</html>\n"


def age_page(i):
    slug, title, label, _ = AGES[i]
    heading = "Newborn" if title.startswith("Newborn") else ("5 to 7 years" if title.startswith("Older") else title)
    if slug in WEEKS:
        desc = f"Fun, sourced facts about your baby at {heading}: what’s growing, what they can hear and do, plus things to try."
    elif slug in OLD_SLUGS:
        desc = f"Fun, sourced facts about children at {heading.lower()}: the science of what’s going on, plus gentle games to try."
    else:
        when = ("in " if heading.startswith("Your") else "at ") + heading.lower()
        desc = f"Fun, sourced facts about bodies and brains {when}: the science of what’s going on, plus things to try."
    out = [head(f"{heading} · Age Facts", desc, 2)]
    out.append('    <a class="back" href="../">← Age Facts</a>\n    ' + nav(i))
    out.append(f'    <h1>{esc(heading)}</h1>')
    if title in v3:
        p = v3[title]
        notes = Notes(v3defs)
        if p["intro"]:
            out.append(f'    <p class="lead cf-intro">{render(p["intro"], notes)}</p>')
        svg = DRAWINGS_DIR / f"{slug}.svg"
        figure = svg.exists()
        parts = sorted(p["parts"], key=lambda q: q["name"] != "Fun facts")  # cards first
        def fig():
            return f'    <figure class="cf-figure">{svg.read_text(encoding="utf-8")}<figcaption>{render(p["caption"], notes)}</figcaption></figure>'
        _fig1 = fig
        svg2 = DRAWINGS_DIR / f"{slug}-2.svg"
        if svg2.exists() and p.get("caption2"):
            def fig():
                return _fig1() + "\n" + f'    <figure class="cf-figure">{svg2.read_text(encoding="utf-8")}<figcaption>{render(p["caption2"], notes)}</figcaption></figure>'
        for part in parts:
            name = part["name"]
            if name in ("Animal babies", "Animal fact", "Animal facts"):
                name = "Animal fact" if len(part["items"]) == 1 else "Animal facts"
            if name != "Fun facts" and figure and not p["figure_after"]:
                out.append(fig())
                figure = False
            anchor = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
            if name.startswith("Meanwhile"):
                anchor = "meanwhile"
            out.append(f'    <h2 class="cf-h" id="{anchor}">{esc(name)}</h2>')
            for para in part["paras"]:
                out.append(f'    <p>{render(para, notes)}</p>')
            if part["items"]:
                cls = "cf-facts" if name == "Fun facts" else "cf-list"
                lis = []
                for it in part["items"]:
                    li = f'<p>{render(it["text"], notes)}</p>'
                    if it["more"]:
                        more = "".join(f"<p>{render(m, notes)}</p>" for m in it["more"])
                        li += f'<details><summary>More</summary>{more}</details>'
                    lis.append(f"<li>{li}</li>")
                out.append(f'    <ul class="{cls}">' + "".join(lis) + "</ul>")
            if figure and p["figure_after"] == part["name"]:
                out.append(fig())
                figure = False
        if figure:                       # drawing not placed yet
            out.append(fig())
        out.append("    " + notes.html())
    else:
        p = v2.get(title, {"intro": "", "facts": [], "tries": []})
        notes = Notes(v2defs)
        out.append('    <p class="cf-draft">This page is still the older version. The new, fuller version is on its way.</p>')
        if p["intro"]:
            out.append(f'    <p class="lead">{render(p["intro"], notes)}</p>')
        if p["facts"]:
            out.append('    <h2 class="cf-h">Fun facts</h2>\n    <ul class="cf-facts">' + "".join(f"<li><p>{render(f, notes)}</p></li>" for f in p["facts"]) + "</ul>")
        if p["tries"]:
            out.append('    <h2 class="cf-h">Try this</h2>\n    <ul class="cf-list">' + "".join(f"<li><p>{render(t, notes)}</p></li>" for t in p["tries"]) + "</ul>")
        out.append("    " + notes.html())
    out.append("    " + nav(i))
    out.append(tail(p.get("reviewed")))
    d = out_dir / slug
    d.mkdir(parents=True, exist_ok=True)
    (d / "index.html").write_text("\n".join(out), encoding="utf-8")


def directory():
    by = {a[0]: a for a in AGES}
    def pick(*slugs):
        return [by[x] for x in slugs if x in by]
    first_year = ["newborn", "1-month"] + [f"{m}-months" for m in range(2, 12)]
    groups = [("Before birth", pick("before-birth", *WEEKS)), ("First year", pick(*first_year)),
              ("Second year", pick("12-months", "15-months", "18-months", "21-months")),
              ("2 to 7 years", pick("2-years", "2-and-a-half-years", "3-years", "3-and-a-half-years", "4-years",
                                    "4-and-a-half-years", "5-years", "5-to-7-years")),
              ("8 to 19 years", pick("8-to-10-years", "11-to-13-years", "14-to-16-years", "17-to-19-years")),
              ("Adults", [a for a in AGES if a[0].startswith("your-") or a[0] == "90-and-beyond"])]
    out = [head("All ages · Age Facts", "Every age in Age Facts, from 8 weeks pregnant to 90 and beyond.", 2)]
    out.append('    <a class="back" href="../">← Age Facts</a>\n    <h1>All ages</h1>')
    for name, ages in groups:
        lis = "".join(f'<li><a href="../{s}/">{esc(l)}</a>{"" if t in v3 else " <span class=cf-soon>older version</span>"}</li>' for s, t, l, _ in ages)
        out.append(f'    <h2 class="cf-h">{esc(name)}</h2>\n    <ul class="cf-index">{lis}</ul>')
    out.append(tail())
    d = out_dir / "ages"
    d.mkdir(parents=True, exist_ok=True)
    (d / "index.html").write_text("\n".join(out), encoding="utf-8")


def landing():
    data = []
    for s, t, l, m in AGES:
        d = {"slug": s, "label": l, "months": m}
        if s in SPANS:
            d["span"] = SPANS[s]
        if s in WORDS:
            d["words"] = WORDS[s]
        if s in WEEKS:
            d["weeks"] = WEEKS[s]
        data.append(d)
    out = [head("Age Facts", "Fun, sourced facts about every age, from 8 weeks pregnant to 90 and beyond: bones, brains, senses and silly science.", 1).replace('href="childhood.css"', 'href="childhood.css"')]
    out.append("""    <a class="back" href="../">← Hannah Dorothea</a>
    <h1>Age Facts</h1>
    <p class="lead">Our bodies and brains are so amazing. Here are some fun facts about how we grow at every age: from the tiniest embryo, the size of a poppy seed, to a baby’s brain more than doubling in size in the first year, to the explosion of growth in the toddler years, and on through all the stages of growing up and growing older. Whether you need something for a birthday card or just want to understand how your child is growing, I hope you find something here.</p>
    <p class="small">Everyone grows and changes at their own pace, so these are fun facts, not checklists. Every fact links to its source. Pages go from 8 weeks pregnant to 90 and beyond.</p>

    <form class="cf-picker" id="picker" autocomplete="off">
      <label for="age-input">Pick an age</label>
      <p class="small" id="age-help">For example: 7 months, 3 years, 45 or pregnant.</p>
      <div class="cf-combo">
        <input id="age-input" name="cf-age-lookup" type="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-1p-ignore data-lpignore="true" enterkeyhint="go" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="age-list" aria-describedby="age-help" placeholder="Type an age">
        <ul id="age-list" role="listbox" hidden></ul>
      </div>
      <button type="submit" id="age-go" disabled>Go</button>
      <p class="small" id="age-hint" aria-live="polite"></p>
    </form>
    <p><a href="ages/">Or see all ages →</a></p>
    <p class="small">Expecting a baby? The <a href="../tools/due-date-calculator/">due date calculator</a> shows how far along you are, week by week.</p>
""")
    out.append(f"    <script>const CF_AGES = {json.dumps(data, ensure_ascii=False)};</script>\n    <script src=\"picker.js\"></script>")
    out.append(tail())
    (out_dir / "index.html").write_text("\n".join(out), encoding="utf-8")


out_dir.mkdir(parents=True, exist_ok=True)
for i in range(len(AGES)):
    age_page(i)
directory()
landing()


def redirects():
    """Old /childhood-facts/ addresses forward to the same page under /age-facts/."""
    old = out_dir.resolve().parent / "childhood-facts"
    for sub in [""] + ["ages/"] + [f"{s}/" for s in sorted(OLD_SLUGS) if s in MOVED or any(a[0] == s for a in AGES)]:
        d = old / sub
        d.mkdir(parents=True, exist_ok=True)
        target = f"{MOVED[sub[:-1]]}/" if sub[:-1] in MOVED else sub
        new_rel = ("../" * (sub.count("/") + 1)) + "age-facts/" + target
        new_abs = "https://hannah-dorothea.github.io/age-facts/" + target
        (d / "index.html").write_text(f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>This page has moved · Age Facts</title>
  <link rel="canonical" href="{new_abs}">
  <meta name="robots" content="noindex">
  <meta http-equiv="refresh" content="0; url={new_rel}">
  <script>location.replace("{new_rel}" + location.hash);</script>
</head>
<body>
  <p>Childhood facts is now Age Facts. <a href="{new_rel}">Go to the new page</a>.</p>
{ANALYTICS}
</body>
</html>
""", encoding="utf-8")


redirects()
print("built", len(AGES), "age pages; new-style:", ", ".join(v3) or "none")


def moved_pages():
    """Pages that were merged into others forward to their new home."""
    for old_slug, new_slug in MOVED.items():
        d = out_dir / old_slug
        d.mkdir(parents=True, exist_ok=True)
        (d / "index.html").write_text(f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>This page has moved · Age Facts</title>
  <link rel="canonical" href="https://hannah-dorothea.github.io/age-facts/{new_slug}/">
  <meta name="robots" content="noindex">
  <meta http-equiv="refresh" content="0; url=../{new_slug}/">
  <script>location.replace("../{new_slug}/" + location.hash);</script>
</head>
<body>
  <p>The facts from this page are now on the pregnancy pages. <a href="../{new_slug}/">Go to 8 weeks pregnant</a>.</p>
{ANALYTICS}
</body>
</html>
""", encoding="utf-8")


moved_pages()
