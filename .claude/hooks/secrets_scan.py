#!/usr/bin/env python3
"""PreToolUse hook on Bash: before `git commit` or `git push`, scan what is about to leave this machine for secrets.

  git commit  -> the staged diff (added lines only)
  git push    -> the commits not yet on the remote branch (added lines only)

Looks for cloud and API keys, tokens, private keys, JWTs, and `password|secret|token|api_key = <literal>` assignments in
files other than .env.example and docs. A hit blocks the call (exit 2) and names the file and pattern, never the value.
Python 3 standard library only; any error in the hook lets the call through.
"""
import json
import os
import re
import subprocess
import sys

PATTERNS = [
    ("AWS access key", re.compile(r"AKIA[0-9A-Z]{16}")),
    ("GitHub token", re.compile(r"gh[pousr]_[A-Za-z0-9]{30,}")),
    ("API key (sk-)", re.compile(r"\bsk-[A-Za-z0-9_-]{20,}")),
    ("Slack token", re.compile(r"xox[baprs]-[A-Za-z0-9-]{10,}")),
    ("Telegram bot token", re.compile(r"\b\d{8,10}:[A-Za-z0-9_-]{35}\b")),
    ("JWT", re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}")),
    ("Private key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("Hard-coded credential", re.compile(r"""(?i)\b(password|passwd|secret|api[_-]?key|access[_-]?token|client[_-]?secret)\b["']?\s*[:=]\s*["'][^"'\s${}<>]{8,}["']""")),
]
SKIP = re.compile(r"(^|/)(\.env\.example|.*\.md|.*\.lock|pnpm-lock\.yaml|package-lock\.json|realm-export\.json|.*\.(png|jpg|svg|ico|woff2?))$")


def git(args, root):
    return subprocess.run(["git"] + args, cwd=root, capture_output=True, text=True, timeout=30).stdout


def added_lines(diff):
    current = None
    for line in diff.splitlines():
        if line.startswith("+++ b/"):
            current = line[6:]
        elif line.startswith("+") and not line.startswith("+++") and current and not SKIP.search(current):
            yield current, line[1:]


def main():
    try:
        event = json.load(sys.stdin)
        command = (event.get("tool_input") or {}).get("command") or ""
        commit = re.search(r"\bgit\s+commit\b", command)
        push = re.search(r"\bgit\s+push\b", command)
        if not (commit or push):
            return
        root = os.environ.get("CLAUDE_PROJECT_DIR") or event.get("cwd") or os.getcwd()
        diff = git(["diff", "--cached", "-U0"], root) if commit else ""
        if push:
            upstream = git(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"], root).strip() or "origin/main"
            diff += git(["diff", f"{upstream}...HEAD", "-U0"], root)
        hits = {}
        for path, text in added_lines(diff):
            for name, pattern in PATTERNS:
                if pattern.search(text):
                    hits.setdefault((path, name), 0)
                    hits[(path, name)] += 1
        if hits:
            lines = [f"  {path}: {name} (x{count})" for (path, name), count in sorted(hits.items())]
            sys.stderr.write("Blocked by .claude/hooks/secrets_scan.py: possible secrets in what you are about to " + ("commit" if commit else "push") +
                             ":\n" + "\n".join(lines) + "\nMove the value to .env (listed by name in .env.example) and read it from the environment.\n")
            sys.exit(2)
    except SystemExit:
        raise
    except Exception:
        return


if __name__ == "__main__":
    main()
