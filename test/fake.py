# Shared by browser.py and stress.py: a local copy of the site, plus stand-ins for every outside service.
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
DEM={}
def terrain(route):
    if off[0]: return route.abort()
    z,x,y=map(int,re.search(r"/(\d+)/(\d+)/(\d+)\.webp",route.request.url).groups()); hits["terrain"]+=1; key=(z,x,y)
    if key not in DEM:
        n=2**z; c=(np.arange(512)+.5)/512; X=(x+c)/n; Y=(y+c)/n; lon=X*360-180; lat=np.degrees(np.arctan(np.sinh(np.pi*(1-2*Y))))
        LO,LA=np.meshgrid(lon,lat); e=1300+500*np.sin(LO*60)*np.cos(LA*80)+300*np.sin(LO*190+LA*120)+120*np.sin(LA*500)
        v=e+32768; a=np.dstack([v//256,v%256,(v%1)*256]).astype("uint8"); b=io.BytesIO(); Image.fromarray(a).save(b,"WEBP",lossless=True,quality=0,method=0); DEM[key]=b.getvalue()
    route.fulfill(body=DEM[key],content_type="image/webp",headers={"Access-Control-Allow-Origin":"*"})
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
PLACES_FOUND=[("Livigno <x>","PPLA3","Lombardy","Włochy","IT",46.538,10.135,1816),("Rysy","MT","Małopolskie","Polska","PL",49.17907,20.08842,2499),("Rysykari","ISL","Turku","Finlandia","FI",60.87,21.26,-9999),("Zakopane","PPLA3","Małopolskie","Polska","PL",49.299,19.9489,838),("Diablak","PK","Małopolskie","Polska","PL",49.57316,19.52961,1725),("Gerlachovský štít","PK","Prešov","Słowacja","SK",49.1641,20.134,2655)]
def geo(route):
    if off[0]: return route.abort()
    import urllib.parse; q=urllib.parse.parse_qs(urllib.parse.urlparse(route.request.url).query)["name"][0].lower(); hits["geo"]=hits.get("geo",0)+1
    route.fulfill(json={"results":[dict(name=n,feature_code=f,admin1=a,country=c,country_code=cc,latitude=la,longitude=lo,elevation=e) for n,f,a,c,cc,la,lo,e in PLACES_FOUND if q[:4] in n.lower() or (n=="Diablak" and q.startswith("babia"))]},headers={"Access-Control-Allow-Origin":"*"})
bad=[]
def ok(name,c,extra=""):
    if not c: bad.append(name)
    print("PASS" if c else "FAIL",name,extra)
U="http://127.0.0.1:8123/nawis/"

def wire(cx):
    """Send every outside request to the stand-ins above."""
    cx.route("**/tiles.mapterhorn.com/**",terrain); cx.route("**/api.open-meteo.com/**",meteo); cx.route("**/geocoding-api**",geo); cx.route(re.compile("opentopomap"),tile); cx.route("**/tiles.openfreemap.org/**",ofm)
GL=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"]
