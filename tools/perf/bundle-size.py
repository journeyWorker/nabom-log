"""python3 tools/perf/bundle-size.py: how much of the built Worker (apps/api/dist/nabom_log_dev/index.js) each package accounts for, by its source map."""
import collections, json, re
root = "apps/api/dist/nabom_log_dev/"
sm = json.load(open(root + "index.js.map"))
lines = open(root + "index.js", encoding="utf8").read().split("\n")
B64 = {c: n for n, c in enumerate("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/")}
def vlq(text):
    out, shift, value = [], 0, 0
    for c in text:
        d = B64[c]; value += (d & 31) << shift
        if d & 32: shift += 5
        else: out.append(-(value >> 1) if value & 1 else value >> 1); shift = value = 0
    return out
total = collections.Counter(); src = 0
for number, row in enumerate(sm["mappings"].split(";")):
    col, segs = 0, []
    for seg in filter(None, row.split(",")):
        v = vlq(seg); col += v[0]
        if len(v) >= 4:
            src += v[1]; segs.append((col, src))
    width = len(lines[number].encode()) if number < len(lines) else 0
    for k, (c, s) in enumerate(segs):
        end = segs[k + 1][0] if k + 1 < len(segs) else width
        total[sm["sources"][s]] += max(0, end - c)
def package(path):
    m = re.search(r"node_modules/(?:\.bun/)?(@?[^/@]+(?:/[^/@]+)?)(?:@[^/]*)?(?:/node_modules/(@?[^/]+(?:/[^/]+)?))?", path)
    if "node_modules" in path:
        inner = re.search(r"node_modules/((?:@[^/]+/)?[^/]+)/(?!.*node_modules)", path)
        return inner.group(1) if inner else path
    return "our code (" + ("/".join(path.split("/")[-4:-3]) or path) + ")" if False else "our code"
by = collections.Counter()
for path, n in total.items():
    by[package(path)] += n
size = sum(by.values())
print(f"mapped {size / 1024:.0f} KiB of {len(open(root + 'index.js', 'rb').read()) / 1024:.0f} KiB")
for name, n in by.most_common(16):
    print(f"{n / 1024:8.0f} KiB {100 * n / size:5.1f}%  {name}")
