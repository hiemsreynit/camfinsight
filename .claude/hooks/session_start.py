#!/usr/bin/env python3
"""SessionStart hook: tell Claude (and the user) where this session is and the few rules that matter, in a few lines."""
import json
import os
import subprocess
import sys


def git(*args):
    try:
        return subprocess.run(["git", *args], capture_output=True, text=True, timeout=10).stdout.strip()
    except Exception:
        return ""


def main():
    try:
        sys.stdin.read()
    except Exception:
        pass
    branch = git("branch", "--show-current") or "(detached)"
    dirty = len([line for line in git("status", "--short").splitlines() if line.strip()])
    root = os.environ.get("CLAUDE_PROJECT_DIR", ".")
    notes = [f"Repo {os.path.basename(os.path.abspath(root))} on branch {branch}, {dirty} changed file(s).",
             "Read .claude/CLAUDE.md first; docs are in .claude/docs/. Never read or commit .env; changes reach main through a pull request."]
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": " ".join(notes)}}))


if __name__ == "__main__":
    main()
