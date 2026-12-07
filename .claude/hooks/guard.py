#!/usr/bin/env python3
"""PreToolUse guard for this repo (stdin: the hook's JSON event; exit 2 blocks the call and shows stderr to Claude).

What it refuses, and why:
  * Reading or writing a real .env file: secrets live in .env, which is never committed or shown to the model
    (.env.example is the documented, secret-free copy and stays editable).
  * Editing a Flyway migration that is already committed: an applied migration must never change; add the next V<n+1>
    (only active when the repo has src/main/resources/db/migration).
  * git push --force / -f, and pushing straight to main: changes reach main through a pull request.
  * Deleting the .git directory or the whole repo.
Python 3 standard library only. Any error in the hook itself lets the call through (a broken guard must not stop work).
"""
import json
import os
import re
import subprocess
import sys

ENV_FILE = re.compile(r"(^|/)\.env(\.(?!example$)[^/]*)?$")
MIGRATIONS = "src/main/resources/db/migration/"


def block(reason):
    sys.stderr.write("Blocked by .claude/hooks/guard.py: " + reason + "\n")
    sys.exit(2)


def relative(path, root):
    try:
        return os.path.relpath(os.path.abspath(path), root).replace(os.sep, "/")
    except ValueError:
        return path


def tracked(root, rel):
    try:
        out = subprocess.run(["git", "ls-files", "--error-unmatch", rel], cwd=root, capture_output=True, text=True, timeout=10)
        return out.returncode == 0
    except Exception:
        return False


def check_file(tool, path, root):
    rel = relative(path, root)
    if ENV_FILE.search(rel):
        block(f"{rel} is a real env file. Values belong in .env (never read or edited by Claude); document names in .env.example.")
    if tool in ("Edit", "Write", "MultiEdit", "NotebookEdit") and rel.startswith(MIGRATIONS) and tracked(root, rel):
        block(f"{rel} is an applied Flyway migration. Never edit it: add a new V<n+1>__description.sql instead.")


def check_command(command):
    if re.search(r"\bgit\s+push\b[^|;&]*(\s--force\b|\s-f\b|\s--force-with-lease\b)", command):
        block("force-pushing is not allowed here.")
    if re.search(r"\bgit\s+push\b[^|;&]*\b(origin\s+)?(HEAD:)?(refs/heads/)?main\b", command) and not re.search(r"\bgit\s+push\b[^|;&]*:(?!main\b)", command):
        block("do not push straight to main: push a branch and open a pull request.")
    if re.search(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f?[a-zA-Z]*\s+(/|~|\.git|\$HOME)(\s|$)", command):
        block("refusing a recursive delete of the repo, .git or the home directory.")
    if re.search(r"\b(cat|less|more|head|tail|grep|sed|awk|cp|source|\.)\s+[^|;&]*\.env(\s|$|\.(?!example))", command):
        if not re.search(r"\.env\.example", command):
            block("do not read .env: it holds secrets. Use .env.example to see which variables exist.")


def main():
    try:
        event = json.load(sys.stdin)
    except Exception:
        return
    root = os.environ.get("CLAUDE_PROJECT_DIR") or event.get("cwd") or os.getcwd()
    tool = event.get("tool_name", "")
    data = event.get("tool_input") or {}
    try:
        if tool in ("Read", "Edit", "Write", "MultiEdit", "NotebookEdit"):
            check_file(tool, data.get("file_path") or data.get("notebook_path") or "", root)
        elif tool == "Bash":
            check_command(data.get("command") or "")
    except SystemExit:
        raise
    except Exception:
        return


if __name__ == "__main__":
    main()
