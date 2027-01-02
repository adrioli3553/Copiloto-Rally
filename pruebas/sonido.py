import json,sys,threading,http.server,functools,time,math
from playwright.sync_api import sync_playwright
import os;B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));W=B+'/web';L=json.load(open(B+'/pruebas/villarejo-villamanrique.json'))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8131),functools.partial(H,directory=W));threading.Thread(target=srv.serve_forever,daemon=True).start()
def enc(a):
    s='';x=y=0
    def e(v):
        v=~(v<<1) if v<0 else v<<1;r=''
        while v>=32:r+=chr((32|(v&31))+63);v>>=5
        return r+chr(v+63)
    for la,lo in a:
        A,O=round(la*1e6),round(lo*1e6);s+=e(A-x)+e(O-y);x,y=A,O
    return s
TRIP={'trip':{'legs':[{'shape':enc(L),'maneuvers':[{'type':26,'roundabout_exit_count':2,'begin_shape_index':21,'end_shape_index':24},{'type':10,'begin_shape_index':31}]}],'summary':{'time':900}}}
cum=[0]
def dist(a,b):return math.hypot((a[0]-b[0])*111100,(a[1]-b[1])*85000)
for i in range(1,len(L)):cum.append(cum[-1]+dist(L[i],L[i-1]))
def en(d):
    i=next((i for i in range(1,len(cum)) if cum[i]>=d),len(cum)-1);t=(d-cum[i-1])/((cum[i]-cum[i-1]) or 1);return [L[i-1][k]+(L[i][k]-L[i-1][k])*t for k in(0,1)]
INIT="""
window.CT=[];const N=window.AudioContext;window.AudioContext=class extends N{constructor(...a){super(...a);this.modo='';this.ns=0;CT.push(this)}
 get state(){return this.modo==='cortado'?'interrupted':super.state} get currentTime(){if(this.modo==='zombi')return this.z??=super.currentTime;return super.currentTime}
 resume(){this.ns++;return this.modo==='cortado'||this.modo==='zombi'?Promise.resolve():super.resume()}};
let oc=false;Object.defineProperty(document,'hidden',{get:()=>oc});Object.defineProperty(document,'visibilityState',{get:()=>oc?'hidden':'visible'});window.tapa=v=>{oc=v;document.dispatchEvent(new Event('visibilitychange'))};
window.GPS=null;const geo={watchPosition(ok){window.GPS=ok;return 1},clearWatch(){},getCurrentPosition(){}};Object.defineProperty(navigator,'geolocation',{value:geo});
window.fija=(la,lo,v,h)=>GPS&&GPS({coords:{latitude:la,longitude:lo,accuracy:6,speed:v,heading:h},timestamp:Date.now()});
localStorage['copiloto2.ajustes']=JSON.stringify({lead:6,hard:false,mix:false,sat:false,radio:true,coche:'flecha',vuelta:60,chispa:false});
"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist'])
    c=b.new_context(viewport={'width':393,'height':793},has_touch=True,is_mobile=True,service_workers='block');g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
    g.add_init_script(INIT)
    def ruta(r):
        u=r.request.url
        if u.startswith('http://127.0.0.1'):return r.continue_()
        if 'valhalla1' in u and '/route' in u:return r.fulfill(json=TRIP,headers={'access-control-allow-origin':'*'})
        return r.abort()
    g.route('**/*',ruta);g.goto('http://127.0.0.1:8131/');g.wait_for_timeout(1500)
    V=14
    est={'d':30}
    def anda(s,hz=1):
        for _ in range(int(s*hz)):
            est['d']+=V/hz;a=en(est['d']);q=en(est['d']+12);h=(math.degrees(math.atan2((q[1]-a[1])*85000,(q[0]-a[0])*111100))+360)%360
            g.evaluate('a=>fija(...a)',[a[0],a[1],V,h]);g.wait_for_timeout(int(1000/hz))
    def est_(t):print(f'{t:38}',g.evaluate("({pos:Math.round(C.pos),contextos:CT.length,vivo:CT.at(-1)?.state,cantado:(window.cantado||[]).splice(0).join(','),aviso:document.getElementById('toast').hidden?'':document.getElementById('toast').textContent.slice(0,40),st:document.getElementById('st').textContent})"),'real',round(est['d']))
    a=en(30);g.evaluate('a=>fija(...a)',[a[0],a[1],0,0])
    g.evaluate("location.hash='#t='+btoa(JSON.stringify({v:1,n:'Villamanrique',a:[%d,%d],b:[%d,%d],m:'curvy'})).replace(/=+$/,'')"%(round(L[0][0]*1e5),round(L[0][1]*1e5),round(L[-1][0]*1e5),round(L[-1][1]*1e5)))
    g.wait_for_function("C.R&&!document.getElementById('bGo').disabled",timeout=15000);print('curvas',g.evaluate("C.R.curves.length"))
    g.tap('#bGo');g.wait_for_timeout(1500);anda(20);est_('1 normal')
    # A: cambio de app y vuelve solo
    g.evaluate("CT.at(-1).modo='cortado';tapa(true)");est['d']+=V*12;g.wait_for_timeout(3000);g.evaluate("dicho.length=0;CT.at(-1).modo='';tapa(false)");g.wait_for_timeout(700);est_('2 vuelve de otra app (sin GPS aún)');print('   frases con posición vieja:',g.evaluate('dicho'));anda(12);est_('3 tras volver');print('  ',g.evaluate('dicho.slice(0,3)'))
    # B: se queda cortado
    g.evaluate("CT.at(-1).modo='cortado'");anda(25);est_('4 cortado: canta el móvil');g.screenshot(path='/tmp/corte.png');g.set_viewport_size({'width':793,'height':393});g.wait_for_timeout(1200);g.screenshot(path='corteh.png');g.set_viewport_size({'width':393,'height':793});g.wait_for_timeout(1200)
    g.touchscreen.tap(200,400);g.wait_for_timeout(1200);est_('5 toque');anda(20);est_('6 después del toque')
    # C: dice que suena pero no
    g.evaluate("CT.at(-1).modo='zombi'");g.wait_for_timeout(5500);est_('7 zombi detectado');g.touchscreen.tap(200,400);g.wait_for_timeout(1200);anda(25);est_('8 recuperado')
    n=g.evaluate('CT.length');g.touchscreen.tap(200,400);g.wait_for_timeout(300);print('tocar con todo bien no rehace nada:',g.evaluate('CT.length')==n)
    g.tap('#x');g.wait_for_timeout(500);g.tap('#bSim');g.wait_for_timeout(12000);est_('9 simulación después');g.tap('#x');g.wait_for_timeout(600)
    print('abiertos',g.evaluate("CT.filter(c=>c.state!=='closed').length"),'| errores',errs);g.screenshot(path='/tmp/plan.png');b.close()
