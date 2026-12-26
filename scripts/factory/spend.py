#!/usr/bin/env python3
"""Where a T3 thread tree's tokens went, or all of this project's sessions.

spend.py <thread id>     the thread and its children
spend.py --all           every Claude Code and Codex session run in this project

"wtd" weighs tokens by API list-price ratios (input 1, cache write 2, cache read 0.1, output 5),
in input-token units. tokens.py counts raw tokens, which are mostly cache reads.
Each request is scored twice: by what it did (action), and by what it was re-reading (context).
Activity is guessed from tool names and shell command text, so treat small rows as rough.
"""
import collections, glob, json, os, re, sqlite3, sys
H=os.path.expanduser("~")
db=sqlite3.connect(f"file:{H}/.t3/userdata/statev2.sqlite?mode=ro",uri=True)
P={t:json.loads(p) for t,p in db.execute("select thread_id,payload_json from orchestration_v2_projection_threads")}
def tree(r):
    ts=[r]
    for t in ts: ts+=[c for c,p in P.items() if p["lineage"].get("parentThreadId")==t and c not in ts]
    return ts
def logs(t):
    ids=[(json.loads(x).get("nativeThreadRef") or {}).get("nativeId") for (x,) in db.execute("select payload_json from orchestration_v2_projection_provider_threads where thread_id=?",(t,))]
    c=[f for n in ids if n for f in glob.glob(f"{H}/.claude/projects/*/{n}.jsonl")]
    c+=[s for f in list(c) for s in glob.glob(f[:-6]+"/subagents/**/*.jsonl",recursive=True)]
    x=[f for n in ids if n for f in glob.glob(f"{H}/.codex/*sessions/**/rollout-*-{n}.jsonl",recursive=True)]
    return c,x
def lines(f):
    for l in open(f,errors="replace"):
        try: yield json.loads(l)
        except ValueError: pass
def size(c):
    """chars of text, plus a count of images, in a content value"""
    if isinstance(c,str): return len(c),0
    n=i=0
    for b in c or []:
        if not isinstance(b,dict): continue
        if b.get("type")=="image": i+=1
        elif b.get("type")=="text": n+=len(b.get("text",""))
        elif b.get("type")=="tool_result": a,d=size(b.get("content")); n+=a;i+=d
    return n,i
def claude(f):
    """requests in order, each with usage, tools issued, and results that arrived since the last one"""
    reqs={};order=[];names={};pending=[]
    for d in lines(f):
        m=d.get("message")
        if not isinstance(m,dict): 
            if d.get("type")=="attachment" and (d.get("attachment") or {}).get("type") not in ("prompt_snapshot","hook_success","deferred_tools_record"): pending.append(("(harness attachment)",{},len(json.dumps(d.get("attachment"))),0))
            continue
        if d.get("type")=="assistant" and m.get("usage") and m.get("model")!="<synthetic>":
            k=(m.get("id"),d.get("requestId"))
            if k not in reqs:
                reqs[k]=dict(ts=d.get("timestamp",""),model=m.get("model"),u=m["usage"],tools=[],new=pending,text=0);pending=[];order.append(k)
            r=reqs[k];r["u"]=m["usage"]
            for b in m.get("content") or []:
                if b.get("type")=="tool_use":
                    names[b["id"]]=(b["name"],b.get("input") or {});r["tools"].append(names[b["id"]])
                elif b.get("type")=="text": r["text"]+=len(b.get("text",""))
        elif d.get("type")=="user":
            c=m.get("content")
            if isinstance(c,list) and any(isinstance(b,dict) and b.get("type")=="tool_result" for b in c):
                for b in c:
                    if isinstance(b,dict) and b.get("type")=="tool_result":
                        n,i=size(b.get("content"));name,inp=names.get(b.get("tool_use_id"),("?",{}));pending.append((name,inp,n,i))
                    else:
                        n,i=size([b]);pending.append(("(injected text)",{},n,i))
            else:
                n,i=size(c);pending.append(("(prompt)",{},n,i))
    return [reqs[k] for k in order]
# weights: API list-price ratios, in input-token units
W=dict(inp=1.0,write=2.0,read=0.1,out=5.0)
def cat(name,i):
    n=name.lower(); s=i if isinstance(i,str) else json.dumps(i)
    if re.search(r"playwright|pw-desktop|pw-mobile|claude-in-chrome|preview_|device_|html_preview|computer|view_image",n): return "browser & screenshots"
    if n in("read",) and re.search(r"\.(png|jpe?g|webp|webm)",s): return "browser & screenshots"
    cmd=i.get("command") or i.get("cmd") or "" if isinstance(i,dict) else i
    if isinstance(cmd,list): cmd=" ".join(cmd)
    if n in("bash","shell","exec_command","exec","shell_command"):
        c=re.sub(r"<<-?\s*['\"]?(\w+)['\"]?.*?^\1$"," <<HEREDOC ",cmd,flags=re.S|re.M)
        if re.search(r"(^|[;&|]\s*|flock \S+ )(node\b[^\n;|&]*(shot|play|check|browser|\.mjs)|npm run( -s)? (play|check:)|scripts/demo\.sh|npm run dev)",c,re.M): return "browser & screenshots"
        if re.search(r"vitest|npm (run )?test|\btsc\b|gate\.sh|test:fast|npm run( -s)? build",c): return "tests & typecheck"
        if re.search(r"sed -i|apply_patch|<<HEREDOC|>\s*[\w./$-]+\.(ts|js|mjs|css|html|md|json|py)\b",c): return "writing code & docs"
        if re.search(r"ffmpeg|ffprobe|\bsox\b|freesound|\.(ogg|wav|mp3|flac)\b",c): return "audio & assets"
        if re.search(r"\.png\b|play\.log|localhost:5173",c): return "browser & screenshots"
        if re.search(r"(^|[;&]\s*)sleep \d",c,re.M): return "waiting"
        if re.search(r"lock\.sh|usage\.sh|tokens\.py|\bgh (issue|pr)\b",c): return "bookkeeping (ledger, lock, issues)"
        if re.search(r"\bgit (merge|commit|push|fetch|add|worktree|rebase|checkout|branch|gc|status|log)\b|npm (ci|install)",c): return "git & setup"
        if re.search(r"\b(cat|grep|rg|sed -n|ls|head|tail|find|wc|git (diff|show))\b",c): return "reading code & docs"
        return "other shell"
    if n in("read","grep","glob"): return "reading code & docs"
    if n in("edit","write","apply_patch"): return "writing code & docs"
    if re.search(r"delegate|agent|thread_send|task_|sendmessage",n): return "delegating"
    if re.search(r"wait|wakeup|monitor",n): return "waiting"
    if re.search(r"issue|background",n): return "bookkeeping (ledger, lock, issues)"
    return "other tools"
PRI=["browser & screenshots","audio & assets","tests & typecheck","waiting","delegating","writing code & docs","bookkeeping (ledger, lock, issues)","git & setup","reading code & docs","other shell","other tools"]
def pick(cats): return min(cats,key=PRI.index) if cats else "talking & thinking (no tool)"
def newitem(name,inp,n,i):
    if name=="(prompt)": return "prompts & worker reports",n/3.5+i*1500
    if name in("(injected text)","(harness attachment)"): return "harness reminders",n/3.5+i*1500
    return cat(name,inp),n/3.5+i*1500
def run(reqs):
    """reqs: dicts with ts, model, inp, write, read, out, tools, new, text"""
    out=[];items=collections.Counter();fixed=None;prev=0
    for r in reqs:
        ctx=r["inp"]+r["write"]+r["read"]
        if fixed is None:
            # first request: system prompt, tool schemas, project docs, brief
            fixed=ctx
        elif ctx<prev*0.6: items=collections.Counter(); items["compacted summary"]=max(ctx-fixed,0)
        for name,inp,n,i in r["new"]:
            if out: c,t=newitem(name,inp,n,i); items[c]+=t
        act=pick([cat(n,i) for n,i in r["tools"]])
        icost=r["inp"]*W["inp"]+r["write"]*W["write"]+r["read"]*W["read"]
        var=max(ctx-fixed,0); tot=sum(items.values())
        comp={"fixed prompt (system, tools, project docs)":icost*min(fixed,ctx)/ctx if ctx else 0}
        for k,v in items.items():
            comp[k]=comp.get(k,0)+icost*(var/ctx)*(v/tot) if tot else comp.get(k,0)
        if not tot and ctx: comp["prompts & worker reports"]=icost*var/ctx
        ocost=r["out"]*W["out"]
        comp[act]=comp.get(act,0)+ocost
        out.append(dict(ts=r["ts"],model=r["model"],act=act,ctx=ctx,inp=r["inp"],write=r["write"],read=r["read"],outt=r["out"],cost=icost+ocost,raw=ctx+r["out"],comp=comp,
            img=sum(i for *_,i in r["new"])))
        items[act]+=r["out"]; prev=ctx
    return out
def creqs(f):
    for r in claude(f):
        u=r["u"]
        yield dict(ts=r["ts"],model=r["model"],tools=r["tools"],new=r["new"],inp=u.get("input_tokens",0),write=u.get("cache_creation_input_tokens",0),read=u.get("cache_read_input_tokens",0),out=u.get("output_tokens",0))
def xreqs(f):
    tools=[];new=[];calls={};model="codex";seen=None
    for d in lines(f):
        p=d.get("payload") or {};ty=p.get("type")
        if d.get("type")=="turn_context": model=p.get("model",model)
        if ty in("function_call","custom_tool_call","local_shell_call"):
            raw=p.get("arguments") or p.get("input") or p.get("action") or {}
            try: a=json.loads(raw) if isinstance(raw,str) else raw
            except ValueError: a=raw
            name=p.get("name","shell")
            if isinstance(a,str) and re.search(r"exec_command|shell",a): name="shell"
            calls[p.get("call_id")]=(name,a);tools.append((name,a))
        elif ty in("function_call_output","custom_tool_call_output"):
            o=p.get("output");name,a=calls.get(p.get("call_id"),("?",{}))
            s=json.dumps(o); i=s.count("data:image"); n=len(re.sub(r"data:image[^\"\\]+","",s))
            new.append((name,a,n,i))
        elif ty=="message" and p.get("role")=="user":
            new.append(("(prompt)",{},len(json.dumps(p.get("content"))),0))
        elif ty=="token_count" and p.get("info"):
            total=p["info"]["total_token_usage"]["total_tokens"]
            if total==seen: continue
            seen=total;u=p["info"]["last_token_usage"];cached=u.get("cached_input_tokens",0)
            yield dict(ts=d.get("timestamp",""),model=model,tools=tools,new=new,inp=u.get("input_tokens",0)-cached,write=0,read=cached,out=u.get("output_tokens",0))
            tools=[];new=[]
# every session that ran in this project

def load(files, parse, seen):
    for f in files:
        reqs = []
        for r in parse(f):
            key = (r["ts"], r["inp"], r["read"], r["out"])  # resumed or forked logs repeat requests
            if key not in seen:
                seen.add(key)
                reqs.append(r)
        for r in run(reqs):
            r["file"] = f
            yield r


def codex_cwd(f):
    with open(f, errors="replace") as fh:
        try:
            return (json.loads(fh.readline()).get("payload") or {}).get("cwd", "")
        except ValueError:
            return ""


def table(rows, key, title, top=15):
    groups = collections.defaultdict(list)
    for r in rows:
        groups[key(r)].append(r)
    total = sum(r["cost"] for r in rows)
    print(f"\n## {title}: {sum(r['raw'] for r in rows) / 1e6:.1f}M raw, {total / 1e6:.2f}M wtd")
    for k, g in sorted(groups.items(), key=lambda x: -sum(r["cost"] for r in x[1]))[:top]:
        cost = sum(r["cost"] for r in g)
        print(f"{str(k)[:46]:46} {len(g):5} req {cost / 1e6:7.2f}M {100 * cost / total:3.0f}%  mean context {sum(r['ctx'] for r in g) / len(g) / 1e3:.0f}k")


def composition(rows):
    parts = collections.Counter()
    for r in rows:
        parts.update(r["comp"])
    total = sum(parts.values())
    print("\n## by what was in context")
    for k, v in parts.most_common():
        print(f"{k:46} {v / 1e6:7.2f}M {100 * v / total:3.0f}%")


def main(arg):
    if arg == "--all":
        claude_files = glob.glob(f"{H}/.claude/projects/*mitsein*/**/*.jsonl", recursive=True)
        codex_files = [f for f in glob.glob(f"{H}/.codex/*sessions/**/*.jsonl", recursive=True) if "mitsein" in codex_cwd(f)]
        names = {}
    else:
        if arg not in P:
            sys.exit(f"no such thread: {arg}")
        claude_files, codex_files, names = [], [], {}
        for t in tree(arg):
            c, x = logs(t)
            claude_files += c
            codex_files += x
            names.update({f: P[t]["title"] for f in c + x})
    seen = set()
    rows = list(load(claude_files, creqs, seen)) + list(load(codex_files, xreqs, seen))
    if not rows:
        sys.exit("no logs found")
    if names:
        table(rows, lambda r: names[r["file"]], "by thread", 30)
    else:
        table(rows, lambda r: r["ts"][:10], "by day", 30)
        table(rows, lambda r: r["model"], "by model")
    table(rows, lambda r: r["act"], "by action")
    composition(rows)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
