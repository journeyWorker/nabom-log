"""python3 tools/perf/profile-report.py <file.cpuprofile> [top]: self and inclusive time by file and function of a V8 CPU profile."""
import bisect, collections, json, re, sys

# the bundle the Worker runs, and its source map: which source file and line a position of the bundle came from
BUNDLE_MAP = "apps/api/dist/nabom_log_dev/index.js.map"
B64 = {c: n for n, c in enumerate("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/")}
def vlq(text):
    out, shift, value = [], 0, 0
    for c in text:
        digit = B64[c]
        value += (digit & 31) << shift
        if digit & 32:
            shift += 5
        else:
            out.append(-(value >> 1) if value & 1 else value >> 1)
            shift, value = 0, 0
    return out
lines, sources = [], []
try:
    sm = json.load(open(BUNDLE_MAP))
    sources = sm["sources"]
    src = line = 0
    for row in sm["mappings"].split(";"):
        col, segs = 0, []
        for seg in filter(None, row.split(",")):
            v = vlq(seg)
            col += v[0]
            if len(v) >= 4:
                src += v[1]; line += v[2]
                segs.append((col, src, line))
        lines.append(segs)
except OSError:
    pass
def origin(line, column):
    if line >= len(lines) or not lines[line]:
        return None
    segs = lines[line]
    at = bisect.bisect_right([c for c, _, _ in segs], column) - 1
    if at < 0:
        return None
    _, s, l = segs[at]
    return f"{re.sub(r'^(\.\./)+', '', sources[s])}:{l + 1}"

d = json.load(open(sys.argv[1]))
top = int(sys.argv[2]) if len(sys.argv) > 2 else 25
nodes = {n["id"]: n for n in d["nodes"]}
self_t = collections.Counter()
for s, t in zip(d["samples"], d["timeDeltas"]):
    self_t[s] += t
total = sum(self_t.values())
parent = {c: n["id"] for n in d["nodes"] for c in n.get("children", [])}
incl = {}
def walk(i):
    t = self_t.get(i, 0)
    for c in nodes[i].get("children", []):
        t += walk(c)
    incl[i] = t
    return t
sys.setrecursionlimit(200000)
walk(d["nodes"][0]["id"])

def where(cf):
    url = cf["url"]
    if url.endswith("/bundle/index.js"):
        found = origin(cf["lineNumber"], cf["columnNumber"])
        if found:
            return re.sub(r"^.*?node_modules/(?:\.bun/)?([^/]+)(?:/node_modules/[^/]+)?", lambda m: "node_modules/" + m.group(1), found.split(":")[0]) if "node_modules" in found else found.split(":")[0]
    m = re.search(r"(node_modules/(?:\.bun/)?(?:@[^/]+/)?[^/@]+|packages/[^/]+/src/[^?]*|apps/[^?]*|tools/[^?]*|[^/]+$)", url)
    return (m.group(1) if m else url) or "(native)"

by_file = collections.Counter()
by_fn = collections.Counter()
for i, t in self_t.items():
    cf = nodes[i]["callFrame"]
    by_file[where(cf)] += t
    at = origin(cf["lineNumber"], cf["columnNumber"]) if cf["url"].endswith("/bundle/index.js") else None
    by_fn[f'{cf["functionName"] or "(anon)"} {at or where(cf)}'] += t
print(f"total {total / 1000:.1f} ms")
print("--- self by file")
for k, v in by_file.most_common(top):
    print(f"{v / 1000:9.1f} ms {100 * v / total:5.1f}% {k}")
print("--- self by function")
for k, v in by_fn.most_common(top):
    print(f"{v / 1000:9.1f} ms {100 * v / total:5.1f}% {k}")
