"""python3 tools/perf/tail-report.py <tail.jsonl>: the CPU and wall time of each kind of request in a `cf observability tail` capture. One event a line; the invocation's own is the one with its CPU time (the others are what it logged)."""
import collections, json, re, sys

calls = [
    event["$workers"]
    for event in map(json.loads, filter(str.strip, open(sys.argv[1])))
    if "cpuTimeMs" in event.get("$workers", {})
]
print(len(calls), "invocations")
kinds = collections.defaultdict(list)
for call in calls:
    event = call.get("event") or {}
    request = event.get("request")
    if request:
        path = re.sub(r"(exp|imp|tok|itm)_[0-9a-f-]+", r"\1_*", request["url"].split("workers.dev")[1].split("?")[0])
        path = re.sub(r"/days/[0-9-]+", "/days/D", path)
        kind = f'{request["method"]} {path} -> {(event.get("response") or {}).get("status")}'
    else:
        kind = f'{call.get("executionModel", "?")} {call.get("eventType", "?")}'
    kinds[kind].append((call["cpuTimeMs"], call["wallTimeMs"]))
for kind, times in sorted(kinds.items()):
    cpu = sorted(time[0] for time in times)
    print(f"{kind:60} n={len(times):3} cpu ms min/med/max {cpu[0]}/{cpu[len(cpu) // 2]}/{cpu[-1]}  wall max {max(time[1] for time in times)}")
