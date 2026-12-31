# Tries to break the app: hostile links, damaged storage, moving between regions, weak signal, full storage,
# odd screens, random tapping. Run after fetch-data (see docs/HOSTING.md): python3 test/stress.py [seed ...]
from fake import *
import base64, random
seeds=[int(x) for x in sys.argv[1:]] or [1,2,3,4,5,6]
enc=lambda o:base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip("=")
GPS={"latitude":49.2701,"longitude":19.9812,"accuracy":15}
with sync_playwright() as pw:
    b=pw.chromium.launch(args=GL)
    def new(w=393,h=852,geo_at=None,storage=None,scheme="dark",**k):
        cx=b.new_context(viewport={"width":w,"height":h},locale="pl-PL",timezone_id="Europe/Warsaw",color_scheme=scheme,has_touch=True,permissions=["clipboard-read","clipboard-write"]+(["geolocation"] if geo_at else []),**({"geolocation":geo_at} if geo_at else {}),**k); wire(cx)
        if storage: cx.add_init_script("if(!sessionStorage.x){sessionStorage.x=1;const s=%s;for(const k in s)localStorage.setItem(k,s[k])}"%json.dumps(storage))
        pg=cx.new_page(); pg.errs=[]; pg.on("pageerror",lambda e:pg.errs.append(str(e).split("\n")[0])); pg.on("console",lambda m:pg.errs.append(m.text) if m.type=="error" and "ERR_" not in m.text and "status of" not in m.text else None); return cx,pg
    def serve(body,r): r.fulfill(body=body,content_type="application/json")
    alive=lambda pg:pg.locator("#head .hd").count()==1 and len(pg.inner_text("#view"))>40
    ready=lambda pg:pg.wait_for_selector(".place .ch",timeout=15000)
    print("--- hostile and broken input")
    now=int(time.time()*1000)
    for name,r in {"surface = constructor":{"p":"kasprowy","s":"constructor","q":1,"t":now},"rating = length":{"p":"kasprowy","s":"powder","q":"length","t":now},"surface = __proto__":{"p":"kasprowy","s":"__proto__","q":1,"t":now},"odd time":{"p":"kasprowy","s":"powder","q":1,"t":[now]},"objects as text":{"p":"kasprowy","s":"powder","q":1,"t":now,"n":{"a":1},"w":["<b>x"]}}.items():
        cx,pg=new(); pg.goto(U+"#r="+enc(r)); pg.wait_for_timeout(1500); a=alive(pg); pg.goto("about:blank"); pg.goto(U); pg.wait_for_timeout(1500); ok("report link, "+name,a and alive(pg) and not pg.errs,str(pg.errs[:1])); cx.close()
    junk={"numbers":"5","null":"null","text":'"x"',"list":"[1,null,{}]","object":'{"a":1}',"not JSON":"{oops"}
    for n,v in junk.items():
        cx,pg=new(storage={"sc."+k:v for k in ("prefs","places","reports","levels","packs","here","pause","ofm")}); pg.goto(U)
        try: ready(pg); a=alive(pg)
        except Exception: a=False
        if a:
            pg.click(".hd [data-t=more]"); pg.wait_for_timeout(200); a=alive(pg)
        ok("damaged settings, "+n,a and not pg.errs,str(pg.errs[:1])); cx.close()
    for n,body in {"web page instead of data":"<html>Sign in to Wi-Fi</html>","empty object":"{}","half a file":'{"v":1,"built":9e15,"spots":{"kasprowy":{"at":1}}}',"empty places":'{"v":1,"built":9e15,"spots":{}}'}.items():
        cx,pg=new(); cx.route("**/data/latest.json*",functools.partial(serve,body)); pg.goto(U)
        try: ready(pg); a=alive(pg)
        except Exception: a=False
        ok("bad data file, "+n,a and not pg.errs,str(pg.errs[:1])); cx.close()
    cx,pg=new(); pg.goto(U); ready(pg); pg.evaluate("location.hash='#r=%s'"%enc({"p":"kasprowy","s":"powder","q":2,"t":now,"w":"Ola"})); pg.wait_for_timeout(600); ok("report link opened while the app is already open",pg.locator("text=Ola").count()==1); pg.go_back(); pg.wait_for_timeout(500); ok("Back leaves the report",pg.locator(".where").count()==0 and pg.locator(".place").count()>3); cx.close()
    print("--- moving around")
    cx,pg=new(geo_at=GPS); pg.goto(U); ready(pg); pg.click("[data-a=here]"); pg.wait_for_selector(".where"); pg.wait_for_selector(".strip",timeout=20000); pg.wait_for_timeout(1500); pg.click("[data-lv$=':4']"); pg.wait_for_timeout(300); mine=pg.locator("#view .dgr").count(); one=pg.evaluate("caches.open('sc-data').then(c=>c.match('own')).then(r=>r.json()).then(j=>JSON.stringify([j.here.spot.at,j.here.hat]))")
    pg.click(".acts [data-pack]"); pg.wait_for_selector("#pack .ok",timeout=60000)
    pg.click("[data-a=back]"); cx.set_geolocation({"latitude":47.145,"longitude":10.245,"accuracy":15}); pg.wait_for_timeout(800); pg.click("[data-a=here]"); pg.wait_for_selector(".where:has-text('Anton')",timeout=20000); pg.wait_for_timeout(2500)
    ok("a tapped level doesn't travel to another region",mine==1 and pg.locator("#view .dgr").count()==0); two=pg.evaluate("caches.open('sc-data').then(c=>c.match('own')).then(r=>r.json()).then(j=>JSON.stringify([j.here.spot.at,j.here.hat]))"); a,c=json.loads(one),json.loads(two); ok("new forecast and snow history after moving",c[0]>a[0] and c[1]>a[1],one+two); ok("the old saved area isn't shown as this one",pg.locator("#pack .ok").count()==0)
    pg.click("[data-a=back]"); pg.click(".hd [data-t=more]"); pg.click("[data-a=forget]"); pg.wait_for_timeout(800); left=pg.evaluate("caches.open('sc-data').then(c=>c.match('own')).then(r=>r?r.json():{}).then(j=>'here' in j)"); ok("deleting the position deletes its forecast and saved map",not left and "here" not in pg.evaluate("localStorage['sc.packs']")); ok("no errors while moving",not pg.errs,str(pg.errs[:2])); cx.close()
    cx,pg=new(geo_at=GPS); pg.goto(U); ready(pg); pg.wait_for_selector(".medot",state="attached",timeout=20000); pg.evaluate("window.__n=0;new MutationObserver(()=>window.__n++).observe(document.querySelector('#view'),{childList:true})")
    for i in range(12): cx.set_geolocation({"latitude":49.275+(0.0002 if i%2 else -0.0002),"longitude":19.9812,"accuracy":15}); pg.wait_for_timeout(150)
    ok("GPS jitter doesn't redraw the list",pg.evaluate("window.__n")<=3,str(pg.evaluate("window.__n"))); cx.close()
    print("--- weak signal")
    slow=lambda r:None  # never answers
    cx,pg=new(geo_at=GPS); pg.goto(U); ready(pg); pg.wait_for_selector(".medot",state="attached",timeout=20000); pg.click(".ctl [data-a=locate]"); pg.wait_for_timeout(1200); cx.route("**/tiles.mapterhorn.com/**",slow); cx.set_geolocation({"latitude":46.9,"longitude":11.3,"accuracy":15}); pg.wait_for_timeout(1500); t=time.time()
    try: pg.click(".medot",timeout=5000); pg.wait_for_selector(".coord",timeout=3000); d=time.time()-t
    except Exception: d=99
    ok("coordinates open at once on a dead connection",d<2,f"{d:.1f} s")
    if d<90: pg.click("#dlg [data-a=close]")
    pg.click("[data-a=here]"); 
    try: pg.wait_for_selector("text=Szukam Cię",state="detached",timeout=15000); f=True
    except Exception: f=False
    ok("My location gives up waiting",f); cx.close()
    cx,pg=new(); pg.goto(U); ready(pg); cx.route("**/geocoding-api**",slow); pg.fill("#q","Livigno")
    try: pg.wait_for_selector("text=nie powiodło się",timeout=17000); f=True
    except Exception: f=False
    ok("search gives up waiting",f); cx.close()
    cx,pg=new(); cx.route("**/geocoding-api**",lambda r:r.fulfill(status=429,json={"error":True,"reason":"Minutely API request limit exceeded"},headers={"Access-Control-Allow-Origin":"*"})); pg.goto(U); ready(pg); pg.fill("#q","Livigno"); pg.wait_for_timeout(1300); ok("busy search isn't reported as nothing found",pg.locator("text=Nic nie znaleziono").count()==0); cx.close()
    cx,pg=new(geo_at=GPS); gate=[]; cx.route("**/data/latest.json*",lambda r:gate.append(r)); pg.goto(U); pg.wait_for_timeout(2500); pg.click("[data-a=here]"); pg.wait_for_selector(".where"); pg.wait_for_timeout(1500); [r.continue_() for r in gate]; cx.unroute("**/data/latest.json*")
    try: pg.wait_for_selector(".strip",timeout=9000); f=True
    except Exception: f=False
    ok("My location loads even if an update was running",f); cx.close()
    print("--- search")
    big={"at":1,"rows":[[f"Resort {i} Górka","","Dolina %d"%(i%300),"PL",45+i%50*.1,6+i%90*.2,500,1000+i%900,5+i%40] for i in range(5000)]+[["Zimowa Polana","","Jurgów","PL",49.38,20.13,705,942,22]]}
    cx,pg=new(geo_at=GPS); cx.route("**/data/resorts.json*",lambda r:r.fulfill(json=big)); pg.goto(U); ready(pg); pg.click("#q"); pg.wait_for_timeout(1500)
    t=pg.evaluate("""()=>{const q=document.querySelector('#q');let m=0;for(const w of ['b','bi','bia','bial','bialk','bialka t','resort 49','r','górka dolina']){const t=performance.now();q.value=w;q.dispatchEvent(new Event('input',{bubbles:true}));m=Math.max(m,performance.now()-t)}return m}"""); ok("typing stays quick with 5,000 resorts",t<120,f"{t:.0f} ms at worst")
    n0=hits.get("geo",0)
    for i in range(1,12): pg.fill("#q","zakopane!!!!"[:i]); pg.wait_for_timeout(40)
    pg.wait_for_timeout(1200); ok("fast typing asks the server once or twice, not every letter",hits.get("geo",0)-n0<=2,str(hits.get("geo",0)-n0)); ok("last thing typed wins",pg.locator("#view .row:has-text('Zakopane')").count()>=1)
    off[0]=True; cx.set_offline(True); pg.fill("#q","zimowa"); pg.wait_for_timeout(900); ok("resort names work with no signal",pg.locator("[data-r]:has-text('Zimowa')").count()==1); pg.click("[data-r]:has-text('Zimowa')"); pg.wait_for_timeout(800); ok("opening one with no signal explains itself",alive(pg) and "Brak ważnej prognozy" in pg.inner_text("#view") and not pg.errs,str(pg.errs[:1])); off[0]=False; cx.set_offline(False); pg.wait_for_selector(".strip",timeout=20000); ok("and fills in when signal returns",True); cx.close()
    cx,pg=new(); cx.route("**/data/resorts.json*",lambda r:r.fulfill(body="<html>",content_type="text/html")); pg.goto(U); ready(pg); pg.fill("#q","rysy"); pg.wait_for_timeout(1200); ok("peaks still found when the resort list is broken",pg.locator("[data-i]:has-text('2499')").count()==1 and not pg.errs,str(pg.errs[:1])); cx.close()
    print("--- offline areas")
    cx,pg=new(); n=[0]
    def flaky(r):
        n[0]+=1; r.abort() if n[0]%3==0 else ofm(r)
    cx.route("**/tiles.openfreemap.org/**",flaky); pg.goto(U); ready(pg); pg.click(".place[data-d=kasprowy]"); pg.click(".acts [data-pack]"); pg.wait_for_selector("#pack .ok",timeout=60000); ok("half-saved map says so",pg.locator("#pack >> text=stuknij Aktualizuj").count()==1); cx.route("**/tiles.openfreemap.org/**",ofm); pg.click("#pack [data-pack]"); pg.wait_for_timeout(500); pg.wait_for_selector("#pack .ok",timeout=60000); ok("saving again completes it",pg.locator("#pack >> text=stuknij Aktualizuj").count()==0); cx.close()
    cx,pg=new(); pg.add_init_script("const p=Cache.prototype.put;Cache.prototype.put=function(k,...a){return String(k.url||k).includes('mapterhorn')?Promise.reject(new DOMException('full','QuotaExceededError')):p.call(this,k,...a)}"); pg.goto(U); ready(pg); pg.click(".place[data-d=kasprowy]"); pg.click(".acts [data-pack]"); pg.wait_for_selector("#toast:not([hidden])",timeout=60000); ok("full storage is reported",("miejsca" in pg.inner_text("#toast")) and pg.locator("#pack .ok").count()==0 and not pg.errs,pg.inner_text("#toast")); cx.close()
    cx,pg=new(); far={"id":"c1","name":"Ny-Ålesund","region":"Svalbard","lat":78.92,"lon":11.93,"elev":500,"season":["12-10","04-10"],"eaws":[],"teryt":[],"kind":"resort","group":"custom"}; edge={**far,"id":"c2","name":"Fiji","lat":-16.8,"lon":179.99}
    pg.goto(U); ready(pg); q=pg.evaluate("async ps=>{const S=await import('./js/store.js');return ps.map(p=>{const k=S.basePack?S.basePack(p):S.packTiles(p,5,14);return [k.length,k.every(t=>{const [z,x,y]=t.split('/').map(Number);return x>=0&&y>=0&&x<2**z&&y<2**z})]})}",[far,edge]); ok("map saving stays inside the provider's 3,000-tile limit",all(x[0]<=3000 for x in q),str(q)); ok("no impossible tiles near the date line",all(x[1] for x in q)); cx.close()
    cx,pg=new(storage={"sc.places":json.dumps({"hidden":[],"over":{},"custom":[{**far,"id":"c5","name":"Livigno","lat":46.538,"lon":10.135,"elev":2300}]})}); pg.goto(U); ready(pg); pg.click(".place[data-d=c5]"); pg.wait_for_selector(".strip",timeout=20000); pg.click(".acts [data-pack]"); pg.wait_for_selector("#pack .ok",timeout=60000)
    G=json.load(open(HERE+"/site/data/grid.json")); G["at"]+=3600000; cx.route("**/data/grid.json*",lambda r:r.fulfill(json=G)); pg.reload(); ready(pg); pg.wait_for_function("window.__map&&__map.loaded()",timeout=30000); pg.wait_for_timeout(1500); k=pg.evaluate("async()=>{const S=await import('./js/store.js'),K=await import('./js/core.js');return K.gridKeysFor({lat:46.538,lon:10.135}).filter(k=>S.grid.pts[k]).length}"); ok("snow map of a saved own place survives an update",k==25,str(k)); cx.close()
    print("--- speed and cache")
    cx,pg=new(); hits["terrain"]=0; pg.goto(U); ready(pg); pg.click(".place[data-d=valthorens]"); pg.wait_for_timeout(1500); pg.wait_for_function("__map.areTilesLoaded()&&__map.queryRenderedFeatures({layers:['s-run']}).length>0",timeout=30000); n1=hits["terrain"]; pg.wait_for_timeout(3500); ok("few height tiles for a new area",n1<=20,str(n1)); ok("snow is drawn in the worker",len(pg.workers)>=1,str(len(pg.workers)))
    pg.close(); hits["terrain"]=hits["base"]=0; pg=cx.new_page(); pg.errs=[]; pg.goto(U); ready(pg); pg.click(".place[data-d=valthorens]"); pg.wait_for_timeout(1500); pg.wait_for_function("__map.areTilesLoaded()",timeout=30000); ok("coming back downloads no map again",hits["terrain"]==0 and hits["base"]<=8,f"{hits['terrain']} height, {hits['base']} map"); pg.close()
    off[0]=True; cx.set_offline(True); pg=cx.new_page(); pg.errs=[]; pg.goto(U); ready(pg); pg.click(".place[data-d=valthorens]"); pg.wait_for_timeout(2500); ok("a place you looked at works with no signal, without saving it",pg.evaluate("[__map.queryRenderedFeatures({layers:['s-run']}).length,__map.queryRenderedFeatures({layers:['b-wood','b-major']}).length].every(n=>n>0)")); off[0]=False; cx.set_offline(False); cx.close()
    cx,pg=new(); pg.add_init_script("window.OffscreenCanvas=undefined;const W=Worker;window.Worker=class extends W{constructor(u,o){if(String(u).includes('worker.js'))throw new Error('no');super(u,o)}}"); pg.goto(U); ready(pg); pg.click(".place[data-d=kasprowy]"); pg.wait_for_timeout(1500); pg.wait_for_function("__map.areTilesLoaded()",timeout=40000); pg.wait_for_timeout(500)
    px=pg.evaluate("""()=>new Promise(r=>{__map.once('render',()=>{const c=__map.getCanvas(),d=document.createElement('canvas');d.width=d.height=60;const x=d.getContext('2d');x.drawImage(c,0,0,60,60);const a=x.getImageData(0,5,60,20).data,s=new Set();for(let i=0;i<a.length;i+=4)s.add((a[i]>>4)+','+(a[i+1]>>4)+','+(a[i+2]>>4));r(s.size)});__map.triggerRepaint()})"""); ok("snow drawn on the page when the worker can't",px>12 and not pg.errs,f"{px} colours {pg.errs[:1]}"); cx.close()
    cx,pg=new(); cx.route("**/data/ski/**",lambda r:r.fulfill(status=404,body="")); pg.goto(U); ready(pg); pg.wait_for_function("window.__map&&__map.isStyleLoaded()",timeout=40000); pg.click(".place[data-d=kasprowy]"); pg.wait_for_timeout(2500); ok("no ski tiles: the map still works",alive(pg) and not pg.errs,str(pg.errs[:1])); cx.close()
    print("--- screens")
    for w,h,z in ((320,568,1),(360,640,1),(412,915,1),(844,390,1),(932,430,1),(768,1024,1),(1920,1080,1),(393,852,1.35)):
        for lang in ("pl","en"):
            cx,pg=new(w,h,storage={"sc.prefs":json.dumps({"lang":lang,"v":1,"sun":z>1})}); pg.goto(U); ready(pg); badp=[]
            if z>1: pg.add_style_tag(content="html{font-size:135%!important}body{font-size:1.35em!important}")
            def chk(where):
                pg.wait_for_timeout(150); q=pg.evaluate("""()=>{const o=[];if(document.documentElement.scrollWidth>innerWidth+1)o.push('page wider than screen');const v=document.querySelector('#view');if(v.scrollWidth>v.clientWidth+1)o.push('content wider than sheet');
                  document.querySelectorAll('#sheet button,#sheet a,#sheet b,#sheet h1,#sheet h2,#sheet .st,#sheet dd,dialog[open] *').forEach(e=>{if(e.closest('.hourly,.opts,.ch,svg'))return;const r=e.getBoundingClientRect();if(r.width&&(r.right>innerWidth+1||r.left<-1))o.push('off screen: '+e.textContent.slice(0,30))});
                  document.querySelectorAll('button:not(.pin):not(.medot)').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&r.height&&r.height<28&&!e.closest('.legend'))o.push('tiny button: '+(e.ariaLabel||e.textContent).slice(0,20)+' '+Math.round(r.height))});return [...new Set(o)].slice(0,3)}"""); badp.extend(where+": "+x for x in q)
                if where=="place":
                    q=pg.evaluate("""()=>{const h=document.querySelector('.hs');h.scrollLeft=170;const n=document.querySelector('.hl').getBoundingClientRect(),s=h.getBoundingClientRect(),w=[...document.querySelectorAll('.hl span')].some(e=>e.scrollWidth>e.clientWidth+1);return [s.left>=n.right-1,!w,h.scrollLeft>0]}""")
                    if not all(q): badp.append("hourly names overlap the numbers "+str(q))
            chk("list"); pg.click("[data-a=sort]"); chk("sort"); pg.click("#dlg [data-a=close]"); pg.click(".seg [data-t=outlook]"); chk("outlook"); pg.click(".hd [data-t=more]"); chk("settings"); pg.click(".hd [data-t=list]"); pg.click(".seg [data-set='kind:touring']"); pg.click(".place[data-d=t-babia]"); chk("place"); pg.click(".acts [data-rep]"); chk("report"); pg.click("#dlg [data-a=close]")
            if pg.locator(".ctl [data-a=layers]").count() and pg.locator(".ctl [data-a=layers]").is_visible(): pg.click(".ctl [data-a=layers]"); chk("layers"); pg.click("#dlg [data-a=close]")
            ok(f"{w}x{h} {lang}{' big text' if z>1 else ''}",not badp and not pg.errs,"; ".join(badp[:4]+pg.errs[:1])); cx.close()
    print("--- new versions")
    import shutil; D=ROOT+"/up"
    def release(n):
        t=open(HERE+"/site/sw.js").read(); open(D+"/sw.js","w").write(re.sub(r"sc-shell-[0-9a-z]+",f"sc-shell-{n}",t)); h=open(HERE+"/site/index.html").read(); open(D+"/index.html","w").write(h.replace("<body",f"<body data-rel='{n}'",1))
    shutil.rmtree(D,ignore_errors=True); shutil.copytree(HERE+"/site",D); release(1); V=U.replace("/nawis/","/up/"); rel=lambda pg:pg.evaluate("document.body.dataset.rel")
    cx,pg=new(); pg.goto(V); ready(pg); pg.wait_for_function("navigator.serviceWorker.controller!==null"); pg.wait_for_timeout(1500); ok("first visit doesn't reload or nag",rel(pg)=="1" and pg.locator("#fresh").is_hidden())
    release(2); pg.reload(); pg.wait_for_function("document.body&&document.body.dataset.rel==='2'",timeout=15000); ready(pg); pg.wait_for_timeout(2500); ok("a new version takes over by itself, once",rel(pg)=="2" and pg.locator("#fresh").is_hidden())
    release(3); pg.reload(); pg.wait_for_selector(".place"); pg.fill("#q","rysy"); pg.wait_for_selector("#fresh:not([hidden])",timeout=15000); ok("not in the middle of a search: it offers instead",rel(pg)=="2" and pg.input_value("#q")=="rysy"); pg.screenshot(path="/tmp/s_fresh.png"); pg.click("#fresh"); pg.wait_for_function("document.body&&document.body.dataset.rel==='3'",timeout=15000); ok("tapping it updates",not pg.errs,str(pg.errs[:1]))
    off[0]=True; cx.set_offline(True); pg.reload(); ready(pg); ok("still opens with no signal after updating",rel(pg)=="3"); off[0]=False; cx.close()
    print("--- endurance")
    cx,pg=new(); pg.goto(U); ready(pg); pg.wait_for_function("window.__map&&__map.loaded()",timeout=60000); cd=cx.new_cdp_session(pg); mem=lambda:(cd.send("HeapProfiler.collectGarbage"),pg.evaluate("performance.memory.usedJSHeapSize/1e6"),pg.evaluate("document.querySelectorAll('*').length"))[1:]
    pg.evaluate("document.querySelector('[data-set=\"kind:resort\"]').click()"); m0=mem()
    pg.evaluate("""async()=>{const w=t=>new Promise(r=>setTimeout(r,t));for(let i=0;i<120;i++){const p=[...document.querySelectorAll('#view .place[data-d]')];p[i%p.length].click();await w(40);history.back();await w(40)}}"""); m1=mem(); ok("opening 120 places doesn't pile up memory",m1[0]<m0[0]*1.8+15 and m1[1]<m0[1]*1.5,f"{m0} -> {m1}")
    pg.evaluate("""async()=>{const w=t=>new Promise(r=>setTimeout(r,t));document.querySelector('[data-t=more]').click();await w(200);for(let i=0;i<14;i++){document.querySelector(`[data-set='perf:${i%2?'balanced':'max'}']`).click();await w(350)}}"""); pg.wait_for_timeout(1500); ok("restarting the map 14 times",pg.locator("canvas.maplibregl-canvas").count()==1 and not pg.errs,str(pg.errs[:2])); cx.close()
    many=[{**far,"id":f"c{i}","name":f"Miejsce {i} z bardzo długą nazwą własną","region":"Gdzieś","lat":45+i%9*.5,"lon":6+i%40*.4,"elev":1000+i*20} for i in range(80)]
    cx,pg=new(storage={"sc.places":json.dumps({"hidden":[],"over":{},"custom":many})}); pg.goto(U); pg.wait_for_function("document.querySelectorAll('.place .ch').length>80",timeout=40000); t=pg.evaluate("(()=>{const t=performance.now();document.querySelector('[data-set=\"kind:touring\"]').click();document.querySelector('[data-set=\"kind:resort\"]').click();return performance.now()-t})()"); ok("86 resorts stay quick",t<900 and not pg.errs,f"{t:.0f} ms for two redraws"); cx.close()
    print("--- random tapping")
    for sd in seeds:
        rnd=random.Random(sd); cx,pg=new(*rnd.choice([(393,852),(360,640),(844,390),(1280,800)]),geo_at=GPS,scheme=rnd.choice(["dark","light"])); pg.on("dialog",lambda d:d.dismiss()); pg.goto(U); ready(pg); log=[]; dead=None; seen=0
        for i in range(260):
            a=rnd.random()
            try:
                if pg.url.split("?")[0].split("#")[0]!=U: log.append("left the app"); pg.goto(U); ready(pg)
                if a<.8:
                    q=pg.evaluate("""k=>{const box=document.querySelector('dialog[open]')||document,l=[...box.querySelectorAll('button:not([disabled])')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&getComputedStyle(e).visibility!='hidden'});if(!l.length)return null;/* our own buttons only, nothing that leaves the app */const e=l[Math.floor(k*l.length)],n=JSON.stringify(e.dataset)+(e.id||'')+(e.className||'').slice(0,12);e.click();return n}""",rnd.random()); log.append(q)
                elif a<.84: pg.evaluate("history.back()"); log.append("back"); pg.wait_for_timeout(120); pg.wait_for_load_state()
                elif a<.88: off[0]=not off[0]; cx.set_offline(off[0]); log.append("offline" if off[0] else "online")
                elif a<.91: w,h=rnd.choice([(393,852),(320,568),(844,390),(1280,800)]); pg.set_viewport_size({"width":w,"height":h}); log.append(f"{w}x{h}")
                elif a<.94: cx.set_geolocation({"latitude":49+rnd.random(),"longitude":19+rnd.random(),"accuracy":rnd.choice([5,80,2500])}); log.append("moved")
                elif a<.97 and pg.locator("#q").count() and not pg.locator("dialog[open]").count(): pg.fill("#q",rnd.choice(["","Bab","zzz","<b>","ł","\\","rysy","livigno","szcz"])); log.append("typed")
                else: y=rnd.randint(100,500); pg.mouse.move(180,y); pg.mouse.down(); pg.mouse.move(180+rnd.randint(-90,90),max(5,y+rnd.randint(-250,250)),steps=3); pg.mouse.up(); log.append("drag")
                if i%5==0: pg.wait_for_timeout(rnd.randint(0,150))
                if pg.errs or not (pg.locator("#head .hd").count()==1 and pg.inner_text("#view").strip()): dead=i; break
            except Exception as e:
                if "context was destroyed" in str(e): pg.wait_for_timeout(400); continue
                dead=f"{i}: {str(e)[:120]}"; break
        off[0]=False; ok(f"seed {sd}, {len(log)} actions",dead is None,"" if dead is None else f"{dead} {pg.errs[:2]} after {log[-6:]}"); cx.close()
    b.close()
print("FAILED" if bad else "ALL PASSED",len(bad)); [print("  -",x) for x in bad]
