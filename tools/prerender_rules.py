"""Writes the rules from assets/rules-data.js into rules.html, so search engines see them without running JavaScript.
rules.js redraws the same list in the browser. build_rules.py runs this for you."""
import json
import re
from html import escape
from pathlib import Path

PUBLIC = Path(__file__).resolve().parent.parent / "public"


def severity(punishment: str) -> str:
    p = punishment.lower()
    for word, name in (("ban", "ban"), ("kick", "kick"), ("warn", "warn"), ("mute", "warn")):
        if word in p:
            return name
    return "other"


def prerender() -> int:
    js = (PUBLIC / "assets" / "rules-data.js").read_text(encoding="utf-8")
    data = json.loads(js[js.index("window.RULES_DATA = ") + 20:].strip().rstrip(";"))
    out, number = [], 0
    for cat in data["categories"]:
        out.append(f'<div class="cat"><h2>{escape(cat["label"])}</h2>')
        for r in cat["rules"]:
            number += 1
            out.append(f'<article class="rule"><div class="code">R-{number:02d}</div><div><h3>{escape(r["title"])}</h3>'
                       f'<p>{escape(r["text"])}</p></div><div class="stamp {severity(r["punishment"])}">{escape(r["punishment"])}</div></article>')
        out.append("</div>")
    page = PUBLIC / "rules.html"
    block = '<div id="list">\n<!-- rules:start -->\n' + "\n".join(out) + "\n<!-- rules:end --></div>"
    html, n = re.subn(r'<div id="list">(?:\s*<!-- rules:start -->.*?<!-- rules:end -->)?</div>',
                      lambda m: block, page.read_text(encoding="utf-8"), flags=re.S)
    assert n == 1, "couldn't find the rules list in rules.html"
    page.write_text(html, encoding="utf-8")
    return number


if __name__ == "__main__":
    print(prerender(), "rules written into rules.html")
