"""python3 tools/perf/tail-sequence.py <tail.jsonl>: the requests of a `cf observability tail` capture in the order they arrived, with their CPU, and per kind: the first, and the median/max of the rest."""
import collections, json, re, sys

events = [
    event
    for event in map(json.loads, filter(str.strip, open(sys.argv[1])))
    if "cpuTimeMs" in event.get("$workers", {})
]
events.sort(key=lambda event: event.get("timestamp", 0))
kinds = collections.defaultdict(list)
for event in events:
    call = event["$workers"]
    request = (call.get("event") or {}).get("request")
    if not request:
        continue
    path = re.sub(r"(exp|imp|tok|itm)_[0-9a-f-]+", r"\1_*", request["url"].split("workers.dev")[1].split("?")[0])
    kinds[f'{request["method"]} {path}'].append(call["cpuTimeMs"])
for kind, values in kinds.items():
    rest = sorted(values[1:])
    med = rest[len(rest) // 2] if rest else None
    print(f"{kind:28} n={len(values):3} first {values[0]:3} ms | rest median {med} max {rest[-1] if rest else None} | all: {' '.join(map(str, values[:12]))}")
