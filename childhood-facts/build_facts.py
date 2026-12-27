"""Turn the 'Pick an age' draft (markdown export) into facts.js for the page.

Usage: python3 -I build_facts.py draft2.md out/facts.js
"""
import json, re, sys

src, out = sys.argv[1], sys.argv[2]
text = open(src, encoding="utf-8").read()

# Footnote definitions: "[^12]: note text"
notes = dict(re.findall(r"^\[\^(\w+)\]:\s*(.+)$", text, flags=re.M))

def clean(s):
    s = s.replace("\\[", "[").replace("\\]", "]")
    s = re.sub(r"\*\[(?:New|Changed)\]\*\s*", "", s)          # change markers
    s = re.sub(r"\s*\*\[Draft:[^\]]*\]\*", "", s)               # notes for Hannah
    return s.strip()

def split_note(item):
    """Return (text, [footnote ids])."""
    ids = re.findall(r"\[\^(\w+)\]", item)
    body = re.sub(r"\[\^\w+\]", "", item)
    return clean(body), ids

sections = re.split(r"^## ", text, flags=re.M)
ages = []
started = False
for sec in sections:
    title, _, body = sec.partition("\n")
    title = title.strip()
    if title == "Before birth":
        started = True
    if title == "Bottom of the page":
        break
    if not started:
        continue
    lines = [l for l in body.split("\n")]
    intro, facts, tries, mode = "", [], [], None
    for l in lines:
        s = l.strip()
        if not s or s.startswith("[^"):
            continue
        if s == "**Did you know?**":
            mode = "facts"; continue
        if s == "**Try this**":
            mode = "tries"; continue
        if s.startswith("- "):
            t, ids = split_note(s[2:])
            entry = {"text": t, "sources": [clean(notes[i]) for i in ids if i in notes]}
            (facts if mode == "facts" else tries).append(entry)
        elif mode is None and not intro:
            intro = clean(s)
    ages.append({"title": title, "intro": intro, "facts": facts, "tries": tries})

with open(out, "w", encoding="utf-8") as f:
    f.write("// Made from the draft text document by build_facts.py. Edit the document, not this file.\n")
    f.write("const AGES = ")
    json.dump(ages, f, ensure_ascii=False, indent=1)
    f.write(";\n")

print(len(ages), "ages,", sum(len(a["facts"]) for a in ages), "facts,", sum(len(a["tries"]) for a in ages), "things to try")
for a in ages:
    print(f'  {a["title"]}: {len(a["facts"])} facts, {len(a["tries"])} tries')
