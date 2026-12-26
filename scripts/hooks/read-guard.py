#!/usr/bin/env python3
"""Claude Code PreToolUse hook: stops reads that would put a whole large file into the conversation.

Everything read is sent again on every later request, so a big read is paid for many times over.
Exit 2 blocks the call and shows the message to the agent. Any trouble lets the call through.
"""
import json, os, re, shlex, sys

LIMIT = 400  # lines
HELP = (" Find the part first: `npm run outline -- <file>` lists what is on which lines, or `grep -n`. "
        "Then read that range.")


def lines(path, cwd):
    try:
        with open(os.path.join(cwd, os.path.expanduser(path)), "rb") as f:
            return sum(1 for _ in f)
    except OSError:
        return 0


def check(tool, inp, cwd):
    if tool == "Read":
        path = inp.get("file_path", "")
        if inp.get("limit") or inp.get("pages") or path.endswith((".png", ".jpg", ".webp", ".pdf")):
            return None
        if "/tool-results/" in path:
            return "That is saved command output. `grep` it, or Read it with a limit."
        n = lines(path, cwd)
        return f"{path} has {n} lines.{HELP}" if n > LIMIT else None
    command = inp.get("command", "")
    # sed -n ranges, added up across the command.
    ranged = sum(int(b) - int(a) + 1 for a, b in re.findall(r"(\d+),(\d+)p\b", command) if "sed " in command)
    if ranged > LIMIT:
        return f"Those sed ranges add up to {ranged} lines.{HELP}"
    # A cat whose output goes straight back: no pipe, redirect or heredoc.
    total = 0
    for part in re.split(r"&&|\|\||;|\n", command):
        if re.search(r"[|<>]", part):
            continue
        try:
            words = shlex.split(part)
        except ValueError:
            continue
        while words and words[0] in ("rtk", "proxy"):
            words = words[1:]
        if words and words[0] == "cat":
            total += sum(lines(w, cwd) for w in words[1:] if not w.startswith("-"))
        elif words and words[0] == "cd" and len(words) > 1:
            cwd = os.path.join(cwd, os.path.expanduser(words[1]))
    return f"That cat prints {total} lines.{HELP}" if total > LIMIT else None


try:
    call = json.load(sys.stdin)
    message = check(call["tool_name"], call["tool_input"], call.get("cwd", "."))
except Exception:
    sys.exit(0)
if message:
    print(message, file=sys.stderr)
    sys.exit(2)
