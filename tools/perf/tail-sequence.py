"""python3 tools/perf/tail-sequence.py <tail.jsonl> [group size]: the requests of a `wrangler tail --format json` capture in the order they arrived, with their CPU, and per kind: the first, and the median/max of the rest."""
import collections, json, re, sys

text = open(sys.argv[1]).read()
decoder, i, events = json.JSONDecoder(), 0, []
while True:
    m = re.search(r"\S", text[i:])
    if not m:
        break
    i += m.start()
    try:
        value, i = decoder.raw_decode(text, i)
    except Exception:
        break
    events.append(value)
events.sort(key=lambda e: e.get("eventTimestamp", 0))
kinds = collections.defaultdict(list)
for e in events:
    request = (e.get("event") or {}).get("request")
    if not request:
        continue
    path = re.sub(r"(exp|imp|tok|itm)_[0-9a-f-]+", r"\1_*", request["url"].split("workers.dev")[1].split("?")[0])
    kinds[f'{request["method"]} {path}'].append(e.get("cpuTime", 0))
for kind, values in kinds.items():
    rest = sorted(values[1:])
    med = rest[len(rest) // 2] if rest else None
    print(f"{kind:28} n={len(values):3} first {values[0]:3} ms | rest median {med} max {rest[-1] if rest else None} | all: {' '.join(map(str, values[:12]))}")
