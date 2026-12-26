#!/usr/bin/env python3
"""Total tokens a T3 thread and its child threads used, cache reads included, from Claude Code and Codex logs.

tokens.py <thread id> [--since 2026-12-26T18:30+05:30]     (--since: the batch's start, with its offset or Z)
Threads with neither log (other providers) are counted as unmeasured.
"""
import glob, json, os, sqlite3, sys
from datetime import datetime, timezone

HOME = os.path.expanduser("~")


def events(files):
    for f in files:
        for line in open(f, errors="replace"):
            try:
                yield f, json.loads(line)
            except ValueError:
                continue


def utc(stamp):
    """Any ISO time as UTC in the logs' own format, so the two compare as strings."""
    when = datetime.fromisoformat(stamp.replace("Z", "+00:00")).astimezone(timezone.utc)
    return when.strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def claude_tokens(files, since):
    calls = {}
    for _, d in events(files):
        m = d.get("message")
        if d.get("type") == "assistant" and isinstance(m, dict) and m.get("usage") and d.get("timestamp", "") >= since:
            u = m["usage"]
            calls[(m.get("id"), d.get("requestId"))] = sum(
                u.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")
            )
    return sum(calls.values())


def codex_tokens(files, since):
    # Codex logs a running total per session, so take what it grew by after `since`.
    before, last = {}, {}
    for f, d in events(files):
        p = d.get("payload") or {}
        if p.get("type") == "token_count" and p.get("info"):
            n = p["info"]["total_token_usage"]["total_tokens"]
            last[f] = n
            if d.get("timestamp", "") < since:
                before[f] = n
    return sum(n - before.get(f, 0) for f, n in last.items())


def main(root, since):
    db = sqlite3.connect(f"file:{HOME}/.t3/userdata/statev2.sqlite?mode=ro", uri=True)
    parent = {
        t: json.loads(p)["lineage"].get("parentThreadId")
        for t, p in db.execute("select thread_id, payload_json from orchestration_v2_projection_threads")
    }
    if root not in parent:
        sys.exit(f"no such thread: {root}")
    threads = [root]
    for t in threads:
        threads += [c for c, p in parent.items() if p == t and c not in threads]
    native = {}
    for t, p in db.execute("select thread_id, payload_json from orchestration_v2_projection_provider_threads"):
        n = (json.loads(p).get("nativeThreadRef") or {}).get("nativeId")
        if n:
            native.setdefault(t, []).append(n)
    total = own = unmeasured = 0
    for t in threads:
        ids = native.get(t, [])
        claude = [f for n in ids for f in glob.glob(f"{HOME}/.claude/projects/*/{n}.jsonl")]
        claude += [s for f in list(claude) for s in glob.glob(f[:-6] + "/subagents/**/*.jsonl", recursive=True)]
        # Codex moves finished sessions from sessions/ to archived_sessions/.
        codex = [f for n in ids for f in glob.glob(f"{HOME}/.codex/*sessions/**/rollout-*-{n}.jsonl", recursive=True)]
        if not claude and not codex:
            unmeasured += 1
            continue
        used = claude_tokens(claude, since) + codex_tokens(codex, since)
        total += used
        if t == root:
            own = used
    print(f"total {total / 1e6:.1f}M, orchestrator {own / 1e6:.1f}M, threads {len(threads)}, unmeasured {unmeasured}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) == 1:
        main(args[0], "")
    elif len(args) == 3 and args[1] == "--since":
        main(args[0], utc(args[2]))
    else:
        sys.exit(__doc__)
