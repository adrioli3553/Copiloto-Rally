const M=require('../web/motor.js');const pr=M.projector(40.23,-3.34);
function rnd(p){return p.map(q=>pr.ll(q)).map(([a,b])=>[Math.round(a*1e5)/1e5,Math.round(b*1e5)/1e5])}
// recta 200, curva radio R angulo A lado s, recta 200; vértices cada v m
function road(R,A,s,v){let x=0,y=0,h=.3,p=[[0,0]];const go=(L,k)=>{const n=Math.max(1,Math.round(L/v));for(let i=0;i<n;i++){const q=20;for(let j=0;j<q;j++){h+=k*L/n/q;x+=Math.sin(h)*L/n/q;y+=Math.cos(h)*L/n/q}p.push([x,y])}};go(200,0);go(R*A*Math.PI/180,s/R);go(200,0);return p}
let ok=0,n=0;for(const v of [8,15,22])for(const [R,A] of [[14,170],[27,90],[27,160],[47,50],[47,90],[80,40],[80,80],[130,30],[130,60],[200,25],[200,50],[500,15],[500,30],[900,12],[900,25],[1200,12]])for(const s of [1,-1]){const c=M.analyse(rnd(road(R,A,s,v))).curves;const e=M.grade(R);const good=c.length==1&&c[0].side==(s>0?'D':'I')&&c[0].g==e;n++;ok+=good;if(!good)console.log('v',v,'R',R,'A',A,s,'esperado',e,'->',c.map(q=>`${q.side}${q.g} r${q.r} a${q.ang}`).join(' | '))}
console.log(ok+'/'+n);console.log('recta:',M.analyse(rnd([...Array(60)].map((_,i)=>[i*13,i*20]))).curves.length,'curvas falsas')

// rectas con el mapa temblando ±1 m: no debe inventarse curvas
let sd=7;const rn=()=>{sd=(sd*16807)%2147483647;return sd/2147483647*2-1};for(const am of [.5,1])for(const v of [15,30,45,70]){let f=0,km=0;for(let k=0;k<20;k++){const p=[];for(let d=0;d<=3000;d+=v)p.push([d*.6+rn()*am,d*.8+rn()*am]);km+=3;f+=M.analyse(rnd(p)).curves.length}console.log('recta ruido ±'+am+' m, vértices cada '+v+' m:',f,'falsas en',km,'km')}