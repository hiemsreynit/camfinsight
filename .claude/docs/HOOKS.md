# Hooks

Registered in `.claude/settings.json`; scripts in `.claude/hooks/` (Python 3, standard library only). Exit code 2
blocks the tool call and shows stderr to Claude. Any error inside a hook lets the call through, so a broken guard
never stops work.

| Hook | Event / matcher | Script | Effect |
|---|---|---|---|
| Session start | `SessionStart` | `session_start.py` | Adds context: repo name, branch, number of changed files, and reminders to read `.claude/CLAUDE.md`, to never read or commit `.env`, and that changes reach main via pull request |
| Guard | `PreToolUse`, `Read\|Edit\|Write\|MultiEdit\|NotebookEdit\|Bash` | `guard.py` | See below |
| Secrets scan | `PreToolUse`, `Bash` | `secrets_scan.py` | See below |

## guard.py blocks
| Case | Rule |
|---|---|
| Read, Edit or Write of a real env file | Path matching `.env` or `.env.<anything>` except `.env.example` (the documented copy stays editable) |
| Bash reading `.env` | `cat`, `less`, `more`, `head`, `tail`, `grep`, `sed`, `awk`, `cp`, `source`, `.` on a `.env` path, unless the command names `.env.example` |
| `git push --force`, `-f`, `--force-with-lease` | Always |
| `git push` to `main` (incl. `HEAD:main`) | Push a branch and open a pull request instead |
| Recursive delete of `/`, `~`, `.git`, `$HOME` | `rm -rf` style commands on exactly those targets |
| Editing a committed Flyway migration | Only for `src/main/resources/db/migration/`, which does not exist in this repo, so inactive here |

`settings.json` also denies `Read(./.env)`, `Read(./.env.*)` and `Edit(pnpm-lock.yaml)`, asks before
`pnpm add|remove|install *`, `git push *` and edits to `docs/data-dictionary/**`, and allows `pnpm lint`,
`pnpm build`, `npx tsc --noEmit`, `pnpm dlx shadcn add *`, `git status`, `git diff *`, `git log *`.

## secrets_scan.py
Runs only when the Bash command contains `git commit` (scans `git diff --cached`) or `git push` (scans
`<upstream>...HEAD`, upstream defaulting to `origin/main`). Looks at added lines only for: AWS access keys,
GitHub tokens, `sk-` API keys, Slack tokens, Telegram bot tokens, JWTs, private key headers, and
`password|secret|api_key|access_token|client_secret = "<8+ chars literal>"`. Skipped files: `.env.example`, `*.md`,
lockfiles, `realm-export.json`, images and fonts. A hit blocks with the file and pattern name, never the value.
Fix: move the value to `.env`, list the name in `.env.example`, read it from `process.env` on the server.

## Test a hook by hand
Run from the repo root. A blocked call prints `Blocked by ...` on stderr and exits 2; an allowed call prints nothing, exit 0.
```
echo '{"tool_name":"Read","tool_input":{"file_path":".env"}}' | python3 .claude/hooks/guard.py; echo "exit $?"
echo '{"tool_name":"Bash","tool_input":{"command":"git push --force origin feature"}}' | python3 .claude/hooks/guard.py; echo "exit $?"
echo '{"tool_name":"Bash","tool_input":{"command":"git push origin main"}}' | python3 .claude/hooks/guard.py; echo "exit $?"
echo '{"tool_name":"Read","tool_input":{"file_path":".env.example"}}' | python3 .claude/hooks/guard.py; echo "exit $?"
echo '{}' | python3 .claude/hooks/session_start.py
```
For the secrets scan, stage a throwaway file containing a fake line such as `const apiKey = "abcdefgh12345678"`
and run `echo '{"tool_input":{"command":"git commit -m x"}}' | python3 .claude/hooks/secrets_scan.py; echo "exit $?"`,
then `git restore --staged <file>` and delete it. The scan uses `CLAUDE_PROJECT_DIR`, falling back to the working directory.
