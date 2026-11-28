import json,sys,re,collections
txt=open(sys.argv[1]).read()
dec=json.JSONDecoder(); i=0; evs=[]
while True:
    m=re.search(r'\S',txt[i:])
    if not m: break
    i+=m.start()
    try: o,j=dec.raw_decode(txt,i)
    except Exception: break
    evs.append(o); i=j
print(len(evs),"events")
g=collections.defaultdict(list)
for e in evs:
    ev=e.get("event") or {}
    req=ev.get("request")
    if req:
        path=re.sub(r'(exp|imp|tok|itm)_[0-9a-f-]+','\\1_*',req["url"].split("workers.dev")[1].split("?")[0])
        path=re.sub(r'/days/[0-9-]+','/days/D',path)
        key=f'{req["method"]} {path} -> {ev.get("response",{}).get("status")}'
    else:
        key=e.get("executionModel","?")+" "+str(list(ev.keys()))
    g[key].append((e.get("cpuTime"),e.get("wallTime")))
for k,v in sorted(g.items()):
    cpu=sorted(x[0] for x in v if x[0] is not None)
    wall=sorted(x[1] for x in v if x[1] is not None)
    print(f"{k:60} n={len(v):3} cpu ms min/med/max {cpu[0]}/{cpu[len(cpu)//2]}/{cpu[-1]}  wall max {wall[-1]}")
