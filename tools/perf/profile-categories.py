"""python3 tools/perf/profile-categories.py <count> <file.cpuprofile>…: the CPU of each profile by cause, in ms per request (the profile's total without idle time divided by `count`). Reads the profile through the bundle's source map (profile-report.py)."""
import collections, importlib.util, os, re, sys

here = os.path.dirname(os.path.abspath(__file__))
count = int(sys.argv[1])
CATEGORIES = [
    ("session (better-auth)", r"better-auth|@better-auth"),
    ("MCP SDK and zod", r"modelcontextprotocol|node_modules/zod|zod@|json-schema"),
    ("Schema (Effect)", r"effect@[^/]*/dist/(Schema|internal/schema)"),
    ("HTTP server (Effect)", r"effect@[^/]*/dist/(http|unstable/http)|FindMyWay"),
    ("Effect runtime", r"effect@[^/]*/dist"),
    ("drizzle", r"drizzle-orm"),
    ("D1 binding and @effect/sql", r"cloudflare-internal:d1|sql-d1|factory-|effect\+sql|dist/sql/"),
    ("date-fns", r"date-fns"),
    ("our code", r"^(packages|apps|src)/|/src/"),
    ("runtime native (fetch, URL, Headers, JSON, GC)", r"\(native\)|node-internal|cloudflare-internal|\(program\)|\(garbage"),
]
rows = {}
for path in sys.argv[2:]:
    sys.argv = ["profile-report.py", path, "100000"]
    import io, contextlib
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        exec(compile(open(os.path.join(here, "profile-report.py")).read(), "profile-report.py", "exec"), {"__name__": "report"})
    by = collections.Counter()
    section = None
    for line in out.getvalue().splitlines():
        if line.startswith("--- self by file"):
            section = "file"; continue
        if line.startswith("--- self by function"):
            section = "function"; continue
        if section == "function" and "(idle)" in line:
            by["runtime native (fetch, URL, Headers, JSON, GC)"] -= float(re.match(r"\s*([\d.]+) ms", line).group(1))
        m = re.match(r"\s*([\d.]+) ms\s+[\d.]+% (.*)", line)
        if section == "file" and m:
            name, ms = m.group(2), float(m.group(1))
            if "(idle)" in name:
                continue
            for label, pattern in CATEGORIES:
                if re.search(pattern, name):
                    by[label] += ms
                    break
            else:
                by["other"] += ms
    rows[os.path.basename(path)] = by
labels = [c[0] for c in CATEGORIES] + ["other"]
names = list(rows)
print(f'{"ms per request":50}' + "".join(f"{n.replace('.cpuprofile','')[-14:]:>15}" for n in names))
for label in labels:
    print(f"{label:50}" + "".join(f"{rows[n][label] / count:15.2f}" for n in names))
print(f'{"total":50}' + "".join(f"{sum(rows[n].values()) / count:15.2f}" for n in names))
