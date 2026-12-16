
import json, os, re, shutil, subprocess, sys
SRC = "/tmp/mcnl"
BASE = {
 "Anna":"Zelda","Laura":"Mirla","James":"Torvin","Paul":"Brennic","John":"Halvor","Michael":"Dravin","Peter":"Kostel",
 "Ronald":"Fennick","Joe":"Quill","Biden":"Yarrow","Donald":"Gorvin","Trump":"Plax","United":"Ostral","States":"Marches",
 "Alex":"Elvo","Adam":"Udrik","Socrates":"Varnox","Water":"Zuth","water":"zuth",
 "woman":"glorf","women":"glorfs","man":"brod","men":"brods","parent":"kinsor","parents":"kinsors","mother":"drelm","mothers":"drelms",
 "person":"vimp","persons":"vimps","father":"trosk","fathers":"trosks","daughter":"plimbet","son":"gaff","child":"nubbin","children":"nubbins",
 "family":"clatch","boy":"skorn","girl":"wemble","point":"nob","boiling":"seething","condensation":"krellation","gas":"vorm",
 "liquid":"slosh","vapor":"drizz","philosopher":"thinkle","mortal":"brittle","president":"chieftor","degrees":"kelps",
 "centigrade":"brumal","car":"wagg","engine":"ixtor","sail":"flap","sailboat":"flapboat","apples":"ombles","apple":"omble","pears":"prunts",
 "daughters":"plimbets","sons":"gaffs","boys":"skorns","girls":"wembles",
}
def mk(name, mapping=None, prelude_fn=None, fixture_fn=None):
    d = "/tmp/mut/" + name
    if os.path.exists(d): shutil.rmtree(d)
    shutil.copytree(SRC, d, ignore=shutil.ignore_patterns(".git"))
    def ren(t):
        if not mapping: return t
        def rep(m):
            w = m.group(0)
            if w in mapping: return mapping[w]
            if w[0].isupper() and w.lower() in mapping and w.lower() not in ("water",):
                r = mapping[w.lower()]; return r[0].upper()+r[1:]
            return w
        return re.sub(r"[A-Za-z]+", rep, t)
    fx = d + "/fixtures"
    for f in os.listdir(fx):
        p = fx + "/" + f; t = open(p).read()
        t = ren(t)
        if f == "session_prelude.txt" and prelude_fn: t = prelude_fn(t)
        if f != "session_prelude.txt" and fixture_fn: t = fixture_fn(f, t)
        open(p, "w").write(t)
    p = d + "/tests/cases.json"; ct = open(p).read(); open(p, "w").write(ren(ct))
    r = subprocess.run(["node", "tests/run.mjs"], cwd=d, capture_output=True, text=True)
    lines = [l for l in r.stdout.splitlines() if l.startswith(("Definitions passing","Held-out","Example open","Block 8","Block 9")) or l.startswith("FAIL")]
    res = json.load(open(d + "/tests/results.json"))
    print("=== " + name); print("\n".join(lines))
    for b in ("8","9"):
        for x in res["blockDetail"][b]:
            if x["missing"] or x["outOfOrder"] or x["extra"]:
                print("  B%s | %s | %s | miss=%s ooo=%s extra=%s" % (b, x["input"], x["section"], x["missing"], x["outOfOrder"], x["extra"]))
    bad = [c for c in res["cases"] if not c["pass"]]
    for c in bad:
        print("  CASE FAIL", c["id"], [ (k.get("sentence") or k.get("forbid") or k.get("order"), k.get("generated")) for k in c["checks"] if not k["pass"]][:4])
    return res

def lines_of(t): return t.split("\n")
name = sys.argv[1]
if name == "M0_identity": mk(name)
elif name == "M1_rename": mk(name, BASE)
elif name == "M2_rename_nonA":
    m = dict(BASE); m["Anna"] = "Zeldi"; mk(name, m)
elif name == "M2b_rename_Laura_nonA":
    m = dict(BASE); m["Laura"] = "Mirlo"; mk(name, m)
elif name == "M2c_rename_James_A":
    m = dict(BASE); m["James"] = "Torva"; mk(name, m)

def steps_split(t):
    head, steps, cur = [], [], None
    for l in t.split("\n"):
        if l.startswith("> "):
            cur = [l]; steps.append(cur)
        elif cur is None: head.append(l)
        else: cur.append(l)
    return head, steps
def steps_join(head, steps):
    return "\n".join(head + [l for s in steps for l in s])
def move_lines(t, lines, where):
    ls = t.split("\n"); picked = [l for l in ls if l.strip() in lines]; rest = [l for l in ls if l.strip() not in lines]
    if where == "end": return "\n".join(rest + picked) + "\n"
    hdr = [l for l in rest if l.startswith("#")]; body = [l for l in rest if not l.startswith("#")]
    return "\n".join(hdr + picked + body)
def swap_steps(fname_match, a_pred, b_pred):
    def fn(f, t):
        if fname_match not in f: return t
        h, s = steps_split(t)
        ia = [i for i, x in enumerate(s) if a_pred(x[0])][0]; ib = [i for i, x in enumerate(s) if b_pred(x[0])][0]
        s[ia], s[ib] = s[ib], s[ia]; return steps_join(h, s)
    return fn
def reverse_steps(fname_match):
    def fn(f, t):
        if fname_match not in f: return t
        h, s = steps_split(t); return steps_join(h, s[::-1])
    return fn
def insert_step(fname_match, after_pred, newlines):
    def fn(f, t):
        if fname_match not in f: return t
        h, s = steps_split(t)
        i = [i for i, x in enumerate(s) if after_pred(x[0])][0]
        s.insert(i + 1, newlines); return steps_join(h, s)
    return fn
IRR = ["Every tree has a root and a leaf.", "Kevin is a sailor.", "Every sailor is brave.", "Kevin has 2 boats."]
if name == "M3a_philosopher_to_end": mk(name, None, lambda t: move_lines(t, ["Every philosopher is mortal.", "Socrates was a philosopher."], "end"))
if name == "M3b_carsail_to_end": mk(name, None, lambda t: move_lines(t, ["Every car has an engine.", "A sail is part of every sailboat.", "Every kind of liquid has a specific boiling point.", "A condensation point is characteristic for every kind of gas."], "end"))
if name == "M3c_president_to_start": mk(name, None, lambda t: move_lines(t, ["Donald Trump is the president of the United States.", "Joe Biden is the president of the United States."], "start") if False else t.replace("Donald Trump is the president of the United States.\nJoe Biden is the president of the United States.\nDonald Trump is the president of the United States.\n", "").replace("Paul is a son of John.", "Donald Trump is the president of the United States.\nJoe Biden is the president of the United States.\nDonald Trump is the president of the United States.\nPaul is a son of John."))
if name == "M3d_D6_reversed": mk(name, None, lambda t: t.replace("Michael is a parent.\nAdam is a child.\nPeter has a parent.\nRonald has a child.", "Ronald has a child.\nPeter has a parent.\nAdam is a child.\nMichael is a parent."))
if name == "M3e_james_first": mk(name, None, lambda t: move_lines(t, ["James was the father of Joe."], "start"))
if name == "M3f_alex_block_first": mk(name, None, lambda t: move_lines(t, ["Every person is a man or a woman.", "Alex is a man and a woman.", "Alex is a person.", "Alex is not a woman."], "start"))
if name == "M3g_swap_water_steps": mk(name, None, None, swap_steps("block8", lambda l: l.startswith("> Water has"), lambda l: l.startswith("> Water vapor has")))
if name == "M3h_reverse_reports_p50": mk(name, None, None, reverse_steps("p50-52"))
if name == "M3i_reverse_reports_p38": mk(name, None, None, reverse_steps("p38-41"))
if name == "M3j_reverse_reports_p46": mk(name, None, None, reverse_steps("p46-49"))
if name == "M4a_irrelevant_end": mk(name, None, lambda t: t.rstrip("\n") + "\n" + "\n".join(IRR) + "\n")
if name == "M4b_irrelevant_start": mk(name, None, lambda t: move_lines(t.rstrip("\n") + "\n" + "\n".join(IRR) + "\n", IRR, "start"))
if name == "M4c_irrelevant_mid_block8": mk(name, None, None, insert_step("block8", lambda l: l.startswith("> Every mother is a woman"), ["> Every tree has a root and a leaf.", "> Kevin is a sailor.", "> Every sailor is brave."]))
if name == "M4d_related_extra_man": mk(name, None, lambda t: t.rstrip("\n") + "\nKevin is a man.\n")
if name == "M4e_related_extra_parent": mk(name, None, lambda t: t.rstrip("\n") + "\nRosa is a parent of Tim.\n")

def mk_b9(name, transform):
    def fn(f, t): return t
    d = "/tmp/mut/" + name
    import glob as G
    res = None
    # build combined block9 then transform
    def pre(f, t):
        return t
    if os.path.exists(d): shutil.rmtree(d)
    shutil.copytree(SRC, d, ignore=shutil.ignore_patterns(".git"))
    fx = d + "/fixtures"; fs = sorted(x for x in os.listdir(fx) if x.startswith("block9_"))
    txt = "\n".join(open(fx + "/" + x).read().rstrip("\n") for x in fs)
    h, s = steps_split(txt); s = transform(s)
    open(fx + "/" + fs[0], "w").write(steps_join(h, s) + "\n")
    for x in fs[1:]: os.remove(fx + "/" + x)
    r = subprocess.run(["node", "tests/run.mjs"], cwd=d, capture_output=True, text=True)
    print("=== " + name); print("\n".join(l for l in r.stdout.splitlines() if l.startswith(("Block 8","Block 9","Definitions"))))
    res = json.load(open(d + "/tests/results.json"))
    for x in res["blockDetail"]["9"]:
        if x["missing"] or x["outOfOrder"] or x["extra"]:
            print("  B9 | %s | %s | miss=%s ooo=%s extra=%s" % (x["input"], x["section"], x["missing"][:6], x["outOfOrder"][:6], x["extra"][:6]))
if name == "M3k_reverse_all_reports": mk_b9(name, lambda s: s[::-1])
if name == "M3l_reports_rotated": mk_b9(name, lambda s: s[7:] + s[:7])
