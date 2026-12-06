#!/usr/bin/env python3
"""Check that every playground entry's README carries the "who opens it / AI assets" section.

Rule (AGENTS.md section 7): each entry has README.md (English) and README_CN.md
(Chinese), and each ends with a section under a fixed heading:

    README.md     ->  ## Who it's for, AI assets
    README_CN.md  ->  ## 谁会点开、AI 素材

The section must have at least one non-empty line under the heading.
Run from anywhere:  python3 tools/check-readme-ai.py
Exit code 0 = all good, 1 = something missing (each gap is printed).
Standard library only.
"""
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))

HEADINGS = {
    "README.md": "Who it's for, AI assets",
    "README_CN.md": "谁会点开、AI 素材",
}

# Whole directories that are not playground entries, so need no README pair.
SKIP_DIRS = {
    "tools": "repo tooling (checkers, plot-square helper), not a playable entry",
    "covers": "only the cover images for the index page, no page of its own",
    "shadow-gong-flow": "a single index.html copy of shadow-gong with a different hero; "
                        "its README and AI-assets section live in shadow-gong/",
}

# Single files that are exempt or accept another heading, with the reason.
SKIP_FILES = {
    "shanhe-scroll/README_CN.md": "the entry has only one README, written in Chinese; "
                                  "no English/Chinese pair exists",
}
HEADING_OVERRIDE = {
    "shanhe-scroll/README.md": ("谁会点开、AI 素材",
                                "this README is Chinese-only, so it carries the Chinese heading"),
}


def section_ok(path, heading):
    """Return None if fine, else a short reason."""
    with open(path, encoding="utf-8") as f:
        lines = f.read().splitlines()
    pat = re.compile(r"^##\s+" + re.escape(heading) + r"\s*$")
    for i, line in enumerate(lines):
        if pat.match(line):
            for nxt in lines[i + 1:]:
                if re.match(r"^#{1,6}\s", nxt):
                    break
                if nxt.strip():
                    return None
            return "heading present but section is empty"
    return "no '## %s' section" % heading


def main():
    problems = []
    checked = 0
    for name in sorted(os.listdir(ROOT)):
        d = os.path.join(ROOT, name)
        if name.startswith(".") or not os.path.isdir(d) or name in SKIP_DIRS:
            continue
        if not any(files for _, _, files in os.walk(d)):
            continue  # empty scaffold directory, nothing published yet
        for fname, heading in HEADINGS.items():
            rel = "%s/%s" % (name, fname)
            if rel in SKIP_FILES:
                continue
            heading = HEADING_OVERRIDE.get(rel, (heading,))[0]
            path = os.path.join(d, fname)
            if not os.path.isfile(path):
                problems.append("%s: file missing" % rel)
                continue
            checked += 1
            reason = section_ok(path, heading)
            if reason:
                problems.append("%s: %s" % (rel, reason))
    for p in problems:
        print("MISSING  " + p)
    if problems:
        print("\n%d problem(s) in %d README files checked." % (len(problems), checked))
        return 1
    print("OK: %d README files checked, all have the AI-assets section." % checked)
    return 0


if __name__ == "__main__":
    sys.exit(main())
