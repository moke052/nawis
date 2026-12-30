import io, json, math, re, subprocess, sys, threading, http.server, functools, os, time
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
HERE=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT="/tmp/www"; os.makedirs(ROOT,exist_ok=True); subprocess.run(["rm","-f",ROOT+"/nawis"]); os.symlink(HERE+"/site",ROOT+"/nawis")
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8123),functools.partial(Q,directory=ROOT)); threading.Thread(target=srv.serve_forever,daemon=True).start()
off=[False]
hits={"terrain":0,"meteo":0,"sat":0}
def terrain(route):
    if off[0]: return route.abort()
   
    z,x,y=map(int,re.search(r"/(\d+)/(\d+)/(\d+)\.png",route.request.url).groups()); hits["terrain"]+=1; n=2**z
    c=(np.arange(256)+.5)/256; X=(x+c)/n; Y=(y+c)/n; lon=X*360-180; lat=np.degrees(np.arctan(np.sinh(np.pi*(1-2*Y))))
    LO,LA=np.meshgrid(lon,lat); e=1300+500*np.sin(LO*60)*np.cos(LA*80)+300*np.sin(LO*190+LA*120)+120*np.sin(LA*500)
    v=e+32768; a=np.dstack([v//256,v%256,(v%1)*256]).astype("uint8"); b=io.BytesIO(); Image.fromarray(a).save(b,"PNG"); route.fulfill(body=b.getvalue(),content_type="image/png",headers={"Access-Control-Allow-Origin":"*"})
def meteo(route):
    if off[0]: return route.abort()
   
    hits["meteo"]+=1; out=subprocess.run(["node","-e","import('"+HERE+"/test/mock.mjs').then(m=>process.stdout.write(JSON.stringify(m.meteo(process.argv[1]))))",route.request.url],capture_output=True,text=True).stdout
    route.fulfill(body=out,content_type="application/json",headers={"Access-Control-Allow-Origin":"*"})
def tile(route):
    if off[0]: return route.abort()
    hits["sat"]+=1; b=io.BytesIO(); Image.new("RGB",(256,256),(96,112,92)).save(b,"PNG"); route.fulfill(body=b.getvalue(),content_type="image/png",headers={"Access-Control-Allow-Origin":"*"})
# A stand-in for the background map: forest, a lake, a road, a town and a summit in every tile. Real letter shapes are used if /tmp/gl has them.
import mapbox_vector_tile as mvt
def ofm(route):
    if off[0]: return route.abort()
    u=route.request.url; hits["base"]=hits.get("base",0)+1; H={"Access-Control-Allow-Origin":"*"}
    if u.endswith("/planet"): return route.fulfill(json={"tiles":["https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf"]},headers=H)
    if "/fonts/" in u:
        f="/tmp/gl/"+u.split("/fonts/")[1].replace("%20"," ").replace("/","-"); return route.fulfill(body=open(f,"rb").read() if os.path.exists(f) else b"",content_type="application/x-protobuf",headers=H)
    F=lambda g,**p:{"geometry":g,"properties":p}
    L=lambda n,*f:{"name":n,"features":list(f)}
    route.fulfill(body=mvt.encode([L("landcover",F("POLYGON((0 0,2600 0,1900 4096,0 4096,0 0))",**{"class":"wood"}),F("POLYGON((2600 0,4096 0,4096 1500,2600 0))",**{"class":"grass"})),L("landuse",F("POLYGON((2500 2300,3400 2300,3400 3100,2500 3100,2500 2300))",**{"class":"residential"})),
      L("water",F("POLYGON((500 500,1300 700,1000 1300,500 1100,500 500))",**{"class":"lake"})),L("waterway",F("LINESTRING(0 3600,1500 3000,4096 3300)",**{"class":"river","name":"Biala"})),
      L("transportation",F("LINESTRING(0 2700,2900 2700,4096 1900)",**{"class":"primary"}),F("LINESTRING(2900 2700,2900 0)",**{"class":"minor"}),F("LINESTRING(3300 4096,3300 0)",**{"class":"motorway"}),F("LINESTRING(200 0,1400 4096)",**{"class":"path"})),
      L("place",F("POINT(2900 2700)",**{"class":"town","name":"Zakopane","name:pl":"Zakopane"}),F("POINT(1500 3500)",**{"class":"village","name":"Kościelisko"})),L("mountain_peak",F("POINT(1700 1700)",name="Świnica",ele=2301,rank=1))],default_options={"y_coord_down":True}),content_type="application/x-protobuf",headers=H)
def geo(route): route.fulfill(json={"results":[{"name":"Livigno <x>","admin1":"Lombardy","country":"Italy","latitude":46.538,"longitude":10.135,"elevation":1816}]},headers={"Access-Control-Allow-Origin":"*"})
bad=0
def ok(name,c,extra=""):
    global bad; bad+=not c; print("PASS" if c else "FAIL",name,extra)
U="http://127.0.0.1:8123/nawis/"
with sync_playwright() as pw:
    b=pw.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    cx=b.new_context(viewport={"width":393,"height":852},device_scale_factor=2,locale="pl-PL",timezone_id="Europe/Warsaw",has_touch=True,is_mobile=True,permissions=["clipboard-read","clipboard-write"])
    cx.route("**/elevation-tiles-prod/**",terrain); cx.route("**/api.open-meteo.com/**",meteo); cx.route("**/geocoding-api**",geo); cx.route(re.compile("opentopomap"),tile); cx.route("**/tiles.openfreemap.org/**",ofm)
    pg=cx.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m:errs.append(m.text) if m.type=="error" else None)
    shot=lambda n:pg.screenshot(path=f"/tmp/s_{n}.png")
    pg.goto(U); pg.wait_for_selector(".place .ch"); pg.wait_for_timeout(1200)
    ok("list in Polish",pg.locator("text=Ośrodki").count()>0); ok("shared file used, no direct weather downloads",hits["meteo"]==0); shot("list")
    ok("no sideways scrolling",pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    pg.click("[data-set='kind:touring']"); pg.click(".place[data-d='t-gasienicowa']"); pg.wait_for_selector("text=Zagrożenie lawinowe"); shot("detail")
    ok("station warning escaped",pg.locator("text=Zawieje <b>i</b>").count()==1)
    ok("detail no sideways scrolling",pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
    pg.click(".acts [data-pack]"); pg.wait_for_selector("#pack .ok",timeout=60000); print("   ",pg.locator("#pack p").inner_text()); 
    v=pg.inner_text("#view"); ok("rescue service and number",pg.locator("a[href='tel:+48601100300']").count()==1 and "TOPR" in v); ok("wind sign names the loaded side","wystawie wschodniej" in v and "To nie jest stopień zagrożenia" in v)
    ok("snow gain and type shown",all(x in v for x in ("Przyrost śniegu","Nowy śnieg wg wysokości","Rodzaj śniegu","Na wierzchu"))); ok("height table agrees with the 72 h total",pg.evaluate("(()=>{const d=[...document.querySelectorAll('.kv div')].find(x=>x.innerText.includes('Następne 72 h')).querySelector('dd').innerText,h=document.querySelector('.ht .hb.next').innerText.trim();return Math.abs(parseInt(d)-parseInt(h))<=1})()")); ok("three heights",pg.locator(".ht>b").count()==3)
    pg.click("[data-lv$=':3']"); ok("entered level shown as mine",pg.locator("#view >> text=Wpisane przez Ciebie").count()==1 and pg.locator(".pin em").count()>=1); pg.locator(".lv").scroll_into_view_if_needed(); shot("level")
    ok("one entry covers all Tatra places",pg.evaluate("JSON.parse(localStorage['sc.levels'])['PL-12'].n")==3)
    pg.evaluate("(()=>{const l=JSON.parse(localStorage['sc.levels']);l['PL-12'].day='2020-01-01';localStorage['sc.levels']=JSON.stringify(l)})()"); pg.reload(); pg.wait_for_selector(".place"); ok("yesterday's entry is gone",pg.locator(".dg").count()<=1); pg.click("[data-set='kind:touring']"); ok("no old level on touring cards",pg.locator(".dg").count()==0); pg.click(".place[data-d='t-gasienicowa']"); pg.wait_for_selector(".where")
    pg.evaluate("Object.defineProperty(navigator,'share',{value:undefined,configurable:true})")
    pg.click(".acts [data-rep]"); pg.click("[data-s=powder]"); pg.fill("#rn","Super <img src=x onerror=alert(1)>"); pg.fill("#rw","Kuba"); pg.click("#rs"); pg.wait_for_timeout(500)
    link=pg.evaluate("navigator.clipboard.readText()"); print("   ",link[:90]); ok("report escaped",pg.locator("text=Super <img").count()==1)
    pg.click(".acts [data-map]"); pg.wait_for_function("window.__map&&__map.loaded()",timeout=60000); pg.wait_for_timeout(2500); shot("map"); ok("background map drawn",pg.evaluate("__map.queryRenderedFeatures({layers:['b-wood','b-major']}).length")>0 and hits["sat"]==0 and "OpenMapTiles" in pg.inner_text(".mcr"))
    pg.click(".ctl [data-a=layers]"); pg.click("[data-l=slope]"); pg.click("[data-b=topo]"); ok("topo credit follows the map","OpenTopoMap" in pg.inner_text(".mcr")); pg.click("[data-b=map]"); shot("layers"); pg.click("[data-a=close]"); pg.wait_for_timeout(3500); shot("map_slope"); ok("slope legend shown",pg.locator(".legend .sl").count()==1)
    # drag the sheet
    cred=pg.evaluate("(()=>{const r=document.querySelector('.mcr').getBoundingClientRect(),q=document.querySelector('#sheet').getBoundingClientRect();return r.bottom<=q.top+1&&r.top>0})()")
    g=pg.locator(".grab").bounding_box(); pg.mouse.move(196,g["y"]+10); pg.mouse.down(); pg.mouse.move(196,g["y"]-200,steps=5); pg.mouse.move(196,120,steps=5); pg.mouse.up(); pg.wait_for_timeout(400); ok("credits visible above the sheet",cred); ok("sheet drags up",pg.locator("#sheet").bounding_box()["height"]>600); shot("sheet")
    pg.wait_for_timeout(300); pg.click(".hd [data-a=back]"); pg.wait_for_selector(".place"); ok("back returns to the list, same sheet height",pg.evaluate("document.querySelector('#sheet').dataset.snap")=="half"); pg.wait_for_timeout(400)
    ok("model range drawn",pg.locator(".pl s").count()>5); ok("two past days, then today",pg.evaluate("[...document.querySelector('.ch').children].slice(0,3).map(x=>x.className).join()")=="was,was,now"); shot("touring")
    pg.click("[data-a=sort]"); pg.click("[data-set='sort:610']"); ok("sorting by later days",pg.locator("text=dni 6–10").count()>3); pg.click("[data-a=sort]"); pg.click("[data-set='sort:5d']")
    pg.locator(".pin").first.dispatch_event("click"); pg.wait_for_selector(".where"); ok("pin opens its place",pg.locator(".pin.sel").count()==1); pg.go_back(); pg.wait_for_selector(".place")
    pg.click(".seg [data-t=outlook]"); pg.wait_for_timeout(400); shot("outlook"); pg.click(".hd [data-t=more]"); pg.wait_for_timeout(300); shot("more")
    pg.click(".hd [data-t=list]"); pg.fill("#q","sniez"); ok("search filters without accents",pg.locator("#view .row[data-d]").count()==2); shot("search"); pg.fill("#q","Livigno"); ok("typing keeps focus",pg.evaluate("document.activeElement.id")=="q"); pg.click("[data-a=geo]"); pg.wait_for_selector("[data-i]"); shot("found"); pg.click("[data-i]"); shot("add"); pg.click("[data-k=resort]"); pg.click("#fe .main"); pg.wait_for_selector("text=Livigno <x>"); pg.wait_for_timeout(2500); ok("own place gets a forecast",pg.locator(".place:has-text('Livigno') .ch").count()==1,f"weather calls {hits['meteo']}")
    cx.grant_permissions(["accelerometer","gyroscope","magnetometer","geolocation","clipboard-read","clipboard-write"]); cx.set_geolocation({"latitude":49.2701,"longitude":19.9812}); pg.evaluate("document.querySelector('#view').scrollTop=0")
    pg.click("[data-a=here]"); pg.wait_for_selector("h1:has-text('Moja lokalizacja')"); pg.wait_for_selector(".strip",timeout=20000); v=pg.inner_text("#view"); ok("my location: forecast, rescue, no guessed level","TOPR" in v and "Okolice: Hala Gąsienicowa" in pg.inner_text("#head") and pg.locator("#view .dgr").count()==0); shot("here")
    ok("position rounded",pg.evaluate("localStorage['sc.here']").count("49.27,")==1); pg.click("[data-a=back]"); pg.click("[data-a=sort]"); pg.click("[data-set='sort:near']"); pg.wait_for_timeout(300); ok("nearest first, with distance","Kasprowy" in pg.locator(".place").first.inner_text() and "4\u00a0km" in pg.locator(".place").first.inner_text()); shot("near")
    # live position
    pg.wait_for_selector(".medot",state="attached"); ok("blue dot after finding you",True); pg.reload(); pg.wait_for_selector(".place"); pg.wait_for_selector(".medot",state="attached",timeout=20000); ok("dot shows by itself next time",pg.locator(".ctl [data-a=locate].on").count()==0)
    pg.click(".ctl [data-a=locate]"); pg.wait_for_timeout(1500); ce=pg.evaluate("(()=>{const r=document.querySelector('.medot').getBoundingClientRect(),q=document.querySelector('#sheet').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,q.top,innerWidth]})()"); ok("arrow brings you into view above the sheet",0<ce[0]<ce[3] and 0<ce[1]<ce[2] and pg.locator(".ctl [data-a=locate].on").count()==1,str(ce))
    pg.evaluate("dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute',{alpha:270,absolute:true}))"); pg.wait_for_timeout(300); t=pg.evaluate("document.querySelector('.meflat').style.transform"); ok("beam points east","(90deg)" in t and not pg.evaluate("document.querySelector('.beam').hidden"),t); shot("me")
    cx.set_geolocation({"latitude":49.2801,"longitude":19.9900,"accuracy":300}); pg.wait_for_timeout(1500); ce=pg.evaluate("(()=>{const r=document.querySelector('.medot').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()"); ok("map follows as you move, ring shows the accuracy",120<ce[0]<230 and 180<ce[1]<300 and pg.locator(".ctl [data-a=locate].on").count()==1 and pg.evaluate("document.querySelector('.ring').offsetWidth")>20,str(ce))
    off[0]=True; cx.set_offline(True); pg.click(".medot"); pg.wait_for_selector(".coord"); v=pg.inner_text("#dlg"); ok("exact coordinates and rescue number with no signal","49.28010, 19.99000" in v and "TOPR" in v and "112" in v,v[:80].replace("\n"," ")); shot("mecard"); pg.click("#dlg [data-a=close]"); off[0]=False; cx.set_offline(False)
    pg.mouse.move(150,250); pg.mouse.down(); pg.mouse.move(230,300,steps=6); pg.mouse.up(); pg.wait_for_timeout(400); ok("dragging the map stops following",pg.locator(".ctl [data-a=locate].on").count()==0)
    ok("exact position never stored","49.2801" not in pg.evaluate("JSON.stringify(localStorage)"))
    pg.click(".hd [data-t=more]"); pg.click("[data-a=forget]"); ok("dot gone after deleting",pg.locator(".medot").count()==0); ok("position can be deleted",pg.evaluate("localStorage['sc.here']")=="null" and "\"here\"" not in pg.evaluate("localStorage['sc.places']")); pg.click(".hd [data-t=list]")
    ok("glass on by default",pg.evaluate("document.documentElement.classList.contains('glass')")); pg.click(".hd [data-t=more]"); pg.click("[data-set='perf:outdoor']"); ok("solid in outdoor mode",not pg.evaluate("document.documentElement.classList.contains('glass')")); pg.click("[data-set='perf:balanced']"); pg.click(".hd [data-t=list]") if pg.locator(".hd [data-t=list]").count() else (pg.click(".hd [data-a=back]") if pg.locator(".hd [data-a=back]").count() else None)
    pg.wait_for_function("navigator.serviceWorker.controller!==null")
    # ---------- no signal ----------
    off[0]=True; cx.set_offline(True); t0=dict(hits); pg.reload(); pg.wait_for_selector(".place .ch"); pg.wait_for_timeout(800)
    ok("opens with no signal",True); ok("shows offline mark",pg.locator("text=Brak zasięgu").count()>0); ok("own place still there",pg.locator(".place:has-text('Livigno') .ch").count()==1)
    pg.click(".ctl [data-a=sun]"); shot("sun_offline")
    pg.click("[data-set='kind:touring']"); pg.click(".place[data-d='t-gasienicowa']"); ok("friend report kept",pg.locator("text=Kuba").count()==1); shot("sun_detail"); pg.click(".acts [data-map]")
    pg.wait_for_function("window.__map&&__map.loaded()",timeout=60000); pg.click("[data-l=slope]") if False else None; pg.wait_for_timeout(3000); shot("map_offline")
    px=pg.evaluate("""()=>new Promise(r=>{__map.once('render',()=>{const c=__map.getCanvas(),d=document.createElement('canvas');d.width=60;d.height=60;const x=d.getContext('2d');x.drawImage(c,0,0,60,60);const a=x.getImageData(0,10,60,25).data,s=new Set();for(let i=0;i<a.length;i+=4)s.add((a[i]>>4)+','+(a[i+1]>>4)+','+(a[i+2]>>4));r(s.size)});__map.triggerRepaint()})""")
    ok("offline map has terrain and snow, not blank",px>12,f"{px} colours"); ok("pistes/trails drawn offline",pg.evaluate("__map.querySourceFeatures('osm').length")>0); ok("peak names offline",pg.locator(".peak").count()>=2); ok("no downloads while offline",hits==t0); ok("background map works with no signal",pg.evaluate("__map.queryRenderedFeatures({layers:['b-wood','b-major']}).length")>0)
    # ---------- avalanche levels: only licensed regions ----------
    off[0]=False; cx.set_offline(False)
    d=json.load(open(HERE+"/site/data/latest.json")); regs={r for v in d["eaws"].values() for r in v}; ok("shared file holds only Tyrol levels",regs and all(r.startswith("AT-07") for r in regs),str(regs))
    pg.click(".hd [data-t=list]") if pg.locator(".hd [data-t=list]").count() else (pg.click(".hd [data-a=back]") if pg.locator(".hd [data-a=back]").count() else None); pg.click("[data-set='kind:touring']"); ok("no level on any Polish touring card",pg.locator(".dg").count()==0 and pg.locator(".chk").count()>=11)
    pg.click(".place[data-d='t-gasienicowa']"); ok("TOPR link shown instead",pg.locator("#view a[href='https://lawiny.topr.pl/']").count()>=1); ok("IMGW wording shown",pg.locator("#view >> text=Źródłem pochodzenia danych jest").count()==1); ok("Open-Meteo credit on page",pg.locator("#view a[href='https://open-meteo.com/']").count()==1); shot("legal")
    pg.click("[data-a=back]"); pg.click("[data-set='kind:resort']"); ok("Tyrol level shown",pg.locator(".dg").count()==1)
    days=sorted(d["eaws"]); del d["eaws"][days[-1]]; d["built"]+=1000
    cx.route("**/data/latest.json*",lambda r:r.fulfill(json=d)); pg.click("#view [data-a=refresh]"); pg.wait_for_selector("text=Stary biuletyn"); pg.click(".place[data-d='stanton']"); ok("old bulletin explained",pg.locator("#view >> text=może być wyższy").count()==1)
    pg.click("[data-a=back]"); pg.click(".hd [data-t=more]"); pg.click("[data-set='lang:en']"); pg.click(".hd [data-t=list]") if pg.locator(".hd [data-t=list]").count() else (pg.click(".hd [data-a=back]") if pg.locator(".hd [data-a=back]").count() else None); txt=pg.inner_text("#view"); ok("English has no Polish leftovers",not re.search(r"śnieg|porywy|Prognoza|dni|lawin",txt))
    # friend opens the link on another phone
    c2=b.new_context(viewport={"width":412,"height":800},locale="en-GB",color_scheme="dark"); c2.route("**/api.open-meteo.com/**",meteo); c2.route("**/elevation-tiles-prod/**",terrain); c2.route(re.compile("opentopomap"),tile); c2.route("**/tiles.openfreemap.org/**",ofm); p2=c2.new_page(); p2.goto(U+link[link.index("#r="):]); p2.wait_for_selector("text=Kuba"); ok("friend's phone shows the report in English",p2.locator("text=Powder, ok").count()==1); p2.click("[data-a=back]") if False else None; p2.screenshot(path="/tmp/s_dark.png"); p2.go_back() if False else p2.click("[data-a=back]"); p2.wait_for_selector(".place"); p2.wait_for_timeout(3000); p2.screenshot(path="/tmp/s_darklist.png")
    p2.goto("about:blank"); p2.goto(U+"#r=eyJwIjoieCJ9"); p2.wait_for_selector(".card"); ok("broken link ignored",True)
    c3=b.new_context(viewport={"width":1280,"height":800},locale="en-GB",color_scheme="dark"); c3.route("**/elevation-tiles-prod/**",terrain); c3.route(re.compile("opentopomap"),tile); c3.route("**/tiles.openfreemap.org/**",ofm); p3=c3.new_page(); p3.goto(U); p3.wait_for_selector(".place"); p3.wait_for_timeout(5000); p3.screenshot(path="/tmp/s_wide.png"); q=p3.locator("#sheet").bounding_box(); ok("side panel on a computer",q["width"]<450 and q["height"]>700)
    print("errors:",[e for e in errs if "ERR_INTERNET" not in e and "ERR_FAILED" not in e][:8]); b.close()
print("FAILED" if bad else "ALL PASSED",bad)
