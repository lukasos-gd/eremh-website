"""Prints the value for the STAFF_ROLE_IDS setting, built from the bot's config.py (all staff, moderator and host roles).

    python3 tools/print_staff_roles.py path/to/eremh-bot/config.py
"""
import re
import sys
from pathlib import Path

src = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent.parent / "eremh-bot" / "config.py").read_text(encoding="utf-8")
ids: list[str] = []
for name in ["STAFF_HIERARCHY_ROLE_IDS", "STAFF_ROLE_IDS", "MODERATE_ROLE_IDS", "SESSION_HOST_ROLE_IDS", "WARN_ROLE_IDS", "OWNER_ROLE_IDS"]:
    m = re.search(rf"^{name}\s*=\s*\[(.*?)\]", src, re.S | re.M)
    if m:
        for n in re.findall(r"\b\d{15,22}\b", re.sub(r"#.*", "", m.group(1))):
            if n not in ids:
                ids.append(n)
# lists built from other lists (e.g. SESSION_HOST_ROLE_IDS = [MANAGEMENT_ROLE_ID, 123]) - pick up the named roles too
for name in ["MANAGEMENT_ROLE_ID"]:
    m = re.search(rf"^{name}\s*=\s*(\d+)", src, re.M)
    if m and m.group(1) not in ids:
        ids.append(m.group(1))
print(",".join(ids))
