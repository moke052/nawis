# The app in WebKit, the engine Safari uses: updates between versions, pins, gestures, no signal.
# Needs Linux with `apt-get install webkit2gtk-driver xvfb dbus-x11`; run it with: xvfb-run -a dbus-run-session -- python3 test/webkit.py
import base64, hashlib, http.server, json, os, shutil, signal, socket, subprocess, sys, tempfile, threading, time, urllib.request, urllib.error
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from fake import terrain, meteo, geo, ofm, HERE, np, Image
os.environ.update(WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS="1",LIBGL_ALWAYS_SOFTWARE="1",no_proxy="127.0.0.1,localhost")
for k in list(os.environ):
    if k.lower() in ("http_proxy","https_proxy","all_proxy"): del os.environ[k]
OUT={"mh":("https://tiles.mapterhorn.com",terrain),"ofm":("https://tiles.openfreemap.org",ofm),"api":("https://api.open-meteo.com",meteo),"geo":("https://geocoding-api.open-meteo.com",geo)}
TMP=tempfile.mkdtemp(); SITE=8200; EXT=8201; NOW={"dir":None,"down":False}; bad=[]
CT={"js":"application/javascript","css":"text/css","html":"text/html; charset=utf-8","json":"application/json","png":"image/png","webmanifest":"application/manifest+json"}
def ok(n,c,x=""): print("PASS" if c else "FAIL",n,x if not c else "",flush=True); c or bad.append(n)
class Base(http.server.BaseHTTPRequestHandler):
    protocol_version="HTTP/1.1"
    def log_message(s,*a): pass
    def send(s,code,body=b"",**h):
        s.send_response(code); [s.send_header(k.replace("_","-"),v) for k,v in h.items()]; s.send_header("Content-Length",str(len(body))); s.end_headers(); s.wfile.write(body)
class Site(Base): # like GitHub Pages: ETag, and ten minutes of caching
    def do_GET(s):
        if NOW["down"]: return s.connection.close()
        p=s.path.split("?")[0]; f=NOW["dir"]+(p if p!="/" else "/index.html")
        if not os.path.isfile(f): return s.send(404,b"no")
        b=open(f,"rb").read(); t='"'+hashlib.md5(b).hexdigest()+'"'; s.send(304,ETag=t) if s.headers.get("If-None-Match")==t else s.send(200,b,ETag=t,Cache_Control="max-age=600",Content_Type=CT.get(f.split(".")[-1],"application/octet-stream"))
class Out(Base): # every outside service
    def do_GET(s):
        class R: pass
        if NOW["down"]: return s.connection.close()
        k=s.path.split("/")[1]; r=R(); r.request=R(); r.request.url=OUT[k][0]+s.path[len(k)+1:]
        def ful(body=b"",content_type="application/json",headers=0,json=None,status=200):
            if json is not None: body=globals()["json"].dumps(json).replace(OUT["ofm"][0],f"http://localhost:{EXT}/ofm")
            try: s.send(status,body.encode() if isinstance(body,str) else body,Content_Type=content_type,Access_Control_Allow_Origin="*")
            except OSError: pass # the page moved on
        r.fulfill=ful; r.abort=lambda *a:ful(status=404); OUT[k][1](r)
for p,h in ((SITE,Site),(EXT,Out)): threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1",p),h).serve_forever,daemon=True).start()
def release(n,src=HERE+"/site"):
    d=f"{TMP}/{n}"; shutil.copytree(src,d)
    for f in [f"{d}/js/{x}" for x in os.listdir(d+"/js")]+[d+"/index.html"]:
        t=open(f).read()
        for k,(a,_) in OUT.items(): t=t.replace(a,f"http://localhost:{EXT}/{k}")
        open(f,"w").write(t+("\n// "+n if f.endswith(".js") else ""))
    subprocess.run(["node",HERE+"/scripts/stamp.mjs",d,n],check=True,stdout=subprocess.DEVNULL); return d
class Safari:
    def __init__(s,port):
        s.p=subprocess.Popen(["WebKitWebDriver",f"--port={port}"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True); s.u=f"http://127.0.0.1:{port}"
        for _ in range(80):
            try: socket.create_connection(("127.0.0.1",port),1).close(); break
            except OSError: time.sleep(.1)
        import glob; mb=(glob.glob("/usr/lib/*/webkit2gtk-4.1/MiniBrowser")+glob.glob("/usr/lib*/webkit2gtk-4.*/MiniBrowser"))[0]
        ua="Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1"
        s.s="/session/"+s.rq("/session",{"capabilities":{"alwaysMatch":{"webkitgtk:browserOptions":{"binary":mb,"args":["--automation","--user-agent="+ua]}}}})["sessionId"]; s.rq(s.s+"/window/rect",{"width":393,"height":850}); s.rq(s.s+"/timeouts",{"script":60000})
    def rq(s,p,b=None):
        q=urllib.request.Request(s.u+p,data=None if b is None else json.dumps(b).encode(),headers={"Content-Type":"application/json"})
        try: return json.load(urllib.request.urlopen(q,timeout=70))["value"]
        except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    def get(s,u): s.rq(s.s+"/url",{"url":u})
    def js(s,x): return s.rq(s.s+"/execute/async",{"script":"const cb=arguments[0];(async()=>{"+x+"})().then(cb,e=>cb('ERR '+e))","args":[]})
    def until(s,x,t=20):
        end=time.time()+t
        while time.time()<end:
            try:
                if s.js(f"return !!({x})") is True: return True
            except RuntimeError: pass
            time.sleep(.25)
        return False
    def shot(s,f): open(f,"wb").write(base64.b64decode(s.rq(s.s+"/screenshot")))
    def quit(s):
        try: os.killpg(s.p.pid,signal.SIGTERM); s.p.wait(5)
        except Exception: pass
U=f"http://localhost:{SITE}/"; UP="document.querySelector('.pin')&&window.__map&&__map.isStyleLoaded()"
RELS="const n=performance.getEntriesByType('resource').map(r=>r.name).filter(n=>/\\/(js|style)[^?]*\\?v=|\\/js\\//.test(n)&&!n.includes('/data/')).map(n=>n.split('?v=')[1]||'none');return [...new Set(n)].join()"
def open_new(d,rel): d.get("about:blank"); d.get(U); return d.until(f"document.querySelector('script[src*=\"{rel}\"]')&&{UP}",25)
def look(d): # the map as a picture, once everything has loaded
    d.until("__map.areTilesLoaded()"); time.sleep(1.8); d.shot("/tmp/s_wkmap.png"); return np.asarray(Image.open("/tmp/s_wkmap.png").convert("RGB")).astype(int)[4:300,4:380]
try:
    A,B,C=release("aaaa1111"),release("bbbb2222"),release("cccc3333"); open(C+"/js/map.js","a").write("\n// damaged on the way")
    d=Safari(4461); NOW["dir"]=A; d.get(U); ok("starts",d.until(UP,40)); ok("one release",d.js(RELS)=="aaaa1111",d.js(RELS))
    ok("an update brings every file along",(NOW.update(dir=B) or open_new(d,"bbbb2222")) and d.js(RELS)=="bbbb2222",d.js(RELS)); time.sleep(3)
    ok("status bar has the map's colour",str(d.js("return document.documentElement.style.getPropertyValue('--sky')")).startswith("rgb"))
    ok("the map handles pinching, not the page",d.js("return getComputedStyle(document.querySelector('.maplibregl-canvas')).touchAction")=="none")
    where="const p=[...document.querySelectorAll('.pin')].filter(e=>e.style.visibility!=='hidden'),g=__map.getCanvas().getBoundingClientRect(),s=JSON.parse(localStorage['sc.places']||'{}');const K=await import('./js/core.js?v=bbbb2222');let worst=0,n=0;for(const e of p){const q=K.PLACES.find(x=>e.textContent.endsWith(x.name));if(!q)continue;n++;const a=__map.project([q.lon,q.lat]),r=e.getBoundingClientRect();worst=Math.max(worst,Math.hypot(r.x+r.width/2-g.x-a.x,r.y+r.height/2-g.y-a.y))}return JSON.stringify([n,Math.round(worst*10)/10])"
    for z in (8,10.3,9): d.js(f"__map.jumpTo({{center:[19.9,49.4],zoom:{z}}});await new Promise(r=>setTimeout(r,700))"); n,w=json.loads(d.js(where)); ok(f"pins are where they belong at zoom {z}",n>1 and w<1.5,f"{n} pins, {w} px off")
    NOW["dir"]=C; d.get("about:blank"); d.get(U); d.until(UP); time.sleep(4); ok("a damaged update is refused, the app keeps working",d.js(RELS)=="bbbb2222" and d.js("return (await caches.keys()).filter(k=>k.startsWith('sc-shell')).includes('sc-shell-cccc3333')") is False)
    # snow tiles come from a worker; damaged on the way they show rubbish or holes, different every time
    seen=[]
    for _ in range(5): d.get("about:blank"); d.get(U); d.until(UP); seen.append(look(d))
    odd=[round(float((np.abs(x-np.median(seen,axis=0)).max(axis=2)>40).mean()),3) for x in seen]; ok("the map looks the same every time",max(odd)<.02,str(odd)); print("   ",odd)
    d.js("document.querySelector('.place[data-d]').click()"); ok("a place opens",d.until("document.querySelector('.strip')&&document.querySelector('h1')")); d.js("history.back()"); ok("and closes",d.until("document.querySelector('.place[data-d]')"))
    NOW["down"]=True; d.get("about:blank"); d.get(U); ok("opens with no signal",d.until(UP) and d.js("return document.querySelectorAll('.place .ch').length>3")); d.shot("/tmp/s_webkit.png")
finally:
    try: d.quit()
    except NameError: pass
    shutil.rmtree(TMP,ignore_errors=True)
print("ALL PASSED" if not bad else "FAILED "+str(len(bad))); sys.exit(bool(bad))
