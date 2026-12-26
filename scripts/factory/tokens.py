#!/usr/bin/env python3
"""Total tokens a T3 thread and its child threads used, from Claude Code session logs (cache reads included).

tokens.py <thread id>
Threads with no Claude log (Codex and others) are counted as unmeasured.
"""
import glob, json, os, sqlite3, sys

HOME = os.path.expanduser("~")


def session_tokens(files):
    calls = {}
    for f in files:
        for line in open(f, errors="replace"):
            try:
                d = json.loads(line)
            except ValueError:
                continue
            m = d.get("message")
            if d.get("type") == "assistant" and isinstance(m, dict) and m.get("usage"):
                u = m["usage"]
                calls[(m.get("id"), d.get("requestId"))] = sum(
                    u.get(k, 0) for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")
                )
    return sum(calls.values())


def main(root):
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
        files = [f for n in native.get(t, []) for f in glob.glob(f"{HOME}/.claude/projects/*/{n}.jsonl")]
        if not files:
            unmeasured += 1
            continue
        files += [s for f in list(files) for s in glob.glob(f[:-6] + "/subagents/**/*.jsonl", recursive=True)]
        used = session_tokens(files)
        total += used
        if t == root:
            own = used
    print(f"total {total / 1e6:.1f}M, orchestrator {own / 1e6:.1f}M, threads {len(threads)}, unmeasured {unmeasured}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
