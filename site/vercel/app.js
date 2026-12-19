{
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const NOW=Math.floor(Date.now()/1000);
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf=new Intl.NumberFormat('en-US');
const fmtBtc=b=>b>=100?nf.format(Math.round(b))+' BTC':b>=1?b.toFixed(2)+' BTC':b>=0.01?b.toFixed(3)+' BTC':nf.format(Math.round(b*1e8))+' sats';
const fmtN=n=>n>=1e9?(n/1e9).toFixed(2)+'B':n>=1e6?(n/1e6).toFixed(2)+'M':n>=1e4?(n/1e3).toFixed(1)+'k':nf.format(Math.round(n));
const sleep=ms=>new Promise(r=>setTimeout(r,RM?Math.min(ms,60):ms));
const TIERCOL=['#a07a52','#9c8160','#c79a62','#d0704a','#ff9b6a'];
const B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz', B32='qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const fakeStr=(seed,len,alpha)=>{const r=RC.rng(RC.hash32(seed));let s='';for(let i=0;i<len;i++)s+=alpha[Math.floor(r()*alpha.length)];return s};
const fakeBtc=seed=>'bc1p'+fakeStr('btc'+seed,58,B32);
const fakeSol=seed=>fakeStr('sol'+seed,44,B58);
const short=a=>a.slice(0,6)+'…'+a.slice(-4);
const year=t=>new Date(t*1000).getUTCFullYear();

/* ---------- Story: 3D or flat ---------- */
const HERO=RC.analyze(RC.sampleUtxos('rings-hero',{firstYear:2013,btc:6.5,count:7,now:NOW}),NOW);
function flatStory(){
  document.documentElement.classList.add('flat');
  $('#flat2d').innerHTML=RC.renderTree(HERO,{seed:'rings-hero',now:NOW,idPrefix:'fh'});
}
function hasGL(){try{const c=document.createElement('canvas');return !!(window.WebGLRenderingContext&&(c.getContext('webgl')||c.getContext('experimental-webgl')))}catch(e){return false}}
const svgImg=svg=>new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)});

async function story3d(){
  const T=window.THREE, cv=$('#gl');
  const renderer=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(2,devicePixelRatio||1));
  renderer.setClearColor(0x07060a,1);
  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0x07060a,0.028);
  const cam=new T.PerspectiveCamera(42,1,0.05,200);

  const ctex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);return t};
  const dotTex=ctex(64,64,(g,w,h)=>{const r=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.45,'rgba(255,255,255,.85)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,w,h)});
  // sky glow
  const glow=new T.Sprite(new T.SpriteMaterial({map:ctex(256,256,(g,w,h)=>{const r=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);r.addColorStop(0,'rgba(143,208,255,.55)');r.addColorStop(.4,'rgba(80,120,190,.18)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,w,h)}),transparent:true,depthWrite:false,fog:false}));
  glow.scale.set(40,40,1);glow.position.set(0,9,-22);scene.add(glow);
  // stars
  {const n=1600,p=new Float32Array(n*3);const r=RC.rng(7);for(let i=0;i<n;i++){const th=r()*Math.PI*2,ph=Math.acos(r()*1.6-0.6),R=50+r()*40;p[i*3]=R*Math.sin(ph)*Math.cos(th);p[i*3+1]=R*Math.cos(ph);p[i*3+2]=R*Math.sin(ph)*Math.sin(th)}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));scene.add(new T.Points(g,new T.PointsMaterial({color:0xdcebff,size:.22,map:dotTex,transparent:true,opacity:.85,fog:false,depthWrite:false})))}
  // ground
  const ground=new T.Mesh(new T.CircleGeometry(14,64),new T.MeshBasicMaterial({map:ctex(256,256,(g,w,h)=>{const r=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);r.addColorStop(0,'#1c1410');r.addColorStop(.5,'#0d0a0c');r.addColorStop(1,'rgba(7,6,10,0)');g.fillStyle=r;g.fillRect(0,0,w,h);
    // glowing Bitcoin roots spreading from the trunk
    const rr=RC.rng(99);g.lineCap='round';g.shadowColor='#f7931a';
    const root=(x,y,a,len,wd,d)=>{if(d>5||len<4)return;const x2=x+Math.cos(a)*len,y2=y+Math.sin(a)*len;g.strokeStyle='rgba(255,'+(150+d*15)+',60,'+(.85-d*.12)+')';g.shadowBlur=14-d*2;g.lineWidth=wd;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+x2)/2+(rr()-.5)*len*.5,(y+y2)/2+(rr()-.5)*len*.5,x2,y2);g.stroke();
      root(x2,y2,a+(rr()-.5)*.9,len*.72,wd*.68,d+1);if(rr()<.55)root(x2,y2,a+(rr()>.5?1:-1)*(.5+rr()*.6),len*.6,wd*.6,d+1)};
    for(let i=0;i<11;i++){const a=i/11*Math.PI*2+rr()*.3;root(w/2+Math.cos(a)*w*.045,h/2+Math.sin(a)*h*.045,a,w*.07+rr()*w*.05,5,0)}
  }),transparent:true,depthWrite:false}));
  ground.rotation.x=-Math.PI/2;scene.add(ground);
  // bark
  const barkTex=ctex(512,256,(g,w,h)=>{g.fillStyle='#3a2416';g.fillRect(0,0,w,h);const r=RC.rng(3);for(let i=0;i<900;i++){const x=r()*w,l=20+r()*120;g.strokeStyle=r()>.5?'rgba(120,80,50,.55)':'rgba(15,8,4,.6)';g.lineWidth=1+r()*3;g.beginPath();g.moveTo(x,r()*h);g.lineTo(x+(r()-.5)*6,r()*h+l);g.stroke()}});
  barkTex.wrapS=barkTex.wrapT=T.RepeatWrapping;barkTex.repeat.set(3,1);
  const trunk=new T.Group();scene.add(trunk);
  const side=new T.Mesh(new T.CylinderGeometry(1,1.08,1,72,1,true),new T.MeshStandardMaterial({map:barkTex,roughness:.95,metalness:0,transparent:true}));
  side.position.y=.5;trunk.add(side);
  scene.add(new T.AmbientLight(0x6f7fa8,.65));
  const key=new T.DirectionalLight(0xffc489,1.25);key.position.set(-6,9,7);scene.add(key);
  const rim=new T.DirectionalLight(0x8fd0ff,.9);rim.position.set(6,4,-6);scene.add(rim);
  // ring cap textures, one per ring count
  const N=HERO.rings, frames=[];
  for(let k=0;k<=N;k++){
    const img=await svgImg(RC.renderTree(HERO,{seed:'rings-hero',upToRing:k,bare:true,label:false,now:NOW,idPrefix:'c'+k}));
    const c=document.createElement('canvas');c.width=c.height=768;const g=c.getContext('2d');g.drawImage(img,0,0,768,768);
    // measure disc radius along the middle row
    const row=g.getImageData(0,Math.round(768*.468),384,1).data;let x=0;while(x<384&&row[x*4+3]<20)x++;
    const rad=(384-x)/384; const t=new T.CanvasTexture(c);
    t.repeat.set(rad,rad);t.offset.set(.5-.5*rad,.532-.5*rad);
    frames.push({t,rad});
  }
  const capMat=new T.MeshBasicMaterial({map:frames[0].t,transparent:true});
  const cap=new T.Mesh(new T.CircleGeometry(1,96),capMat);cap.rotation.x=-Math.PI/2;trunk.add(cap);
  const capBase=new T.Mesh(new T.CircleGeometry(1,64),new T.MeshBasicMaterial({color:0x2a160c,transparent:true}));capBase.rotation.x=-Math.PI/2;trunk.add(capBase);
  // canopy
  const leafN=1500,lp=new Float32Array(leafN*3),lc=new Float32Array(leafN*3);
  {const r=RC.rng(11),a=new T.Color(0x8fd0ff),b=new T.Color(0xb8f0d8),o=new T.Color(0xffc65a);for(let i=0;i<leafN;i++){const th=r()*Math.PI*2,u=r()*2-1,R=Math.cbrt(r());const s=Math.sqrt(1-u*u);lp[i*3]=3.6*R*s*Math.cos(th);lp[i*3+1]=2.1*R*u;lp[i*3+2]=3.6*R*s*Math.sin(th);const c=r()<.08?o:r()<.6?a:b;lc[i*3]=c.r;lc[i*3+1]=c.g;lc[i*3+2]=c.b}}
  const lg=new T.BufferGeometry();lg.setAttribute('position',new T.BufferAttribute(lp,3));lg.setAttribute('color',new T.BufferAttribute(lc,3));
  const leafMat=new T.PointsMaterial({size:.12,map:dotTex,vertexColors:true,transparent:true,opacity:.5,blending:T.AdditiveBlending,depthWrite:false});
  const canopy=new T.Points(lg,leafMat);scene.add(canopy);
  // rising sparks (sats) around the tree
  const SPK=320,sp=new Float32Array(SPK*3),sv=new Float32Array(SPK);
  {const r=RC.rng(21);for(let i=0;i<SPK;i++){const a=r()*Math.PI*2,d=1.3+r()*5;sp[i*3]=Math.cos(a)*d;sp[i*3+1]=r()*9;sp[i*3+2]=Math.sin(a)*d;sv[i]=.25+r()*.6}}
  const sg=new T.BufferGeometry();sg.setAttribute('position',new T.BufferAttribute(sp,3));
  const sparkMat=new T.PointsMaterial({size:.13,map:dotTex,color:0xffb340,transparent:true,opacity:.95,blending:T.AdditiveBlending,depthWrite:false});
  const sparks=new T.Points(sg,sparkMat);scene.add(sparks);
  // Solana aurora curtains in the sky
  const aurTex=ctex(512,256,(g,w,h)=>{const x=g.createLinearGradient(0,0,w,0);x.addColorStop(0,'rgba(20,241,149,0)');x.addColorStop(.2,'rgba(20,241,149,.9)');x.addColorStop(.5,'rgba(143,208,255,.9)');x.addColorStop(.8,'rgba(153,69,255,.9)');x.addColorStop(1,'rgba(153,69,255,0)');g.fillStyle=x;g.fillRect(0,0,w,h);
    g.globalCompositeOperation='destination-in';const y=g.createLinearGradient(0,0,0,h);y.addColorStop(0,'rgba(0,0,0,0)');y.addColorStop(.35,'rgba(0,0,0,.9)');y.addColorStop(.55,'rgba(0,0,0,.5)');y.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=y;g.fillRect(0,0,w,h);
    g.globalCompositeOperation='destination-out';const r=RC.rng(4);for(let i=0;i<140;i++){g.fillStyle='rgba(0,0,0,'+(r()*.5)+')';g.fillRect(r()*w,0,1+r()*5,h)}});
  const auroras=[];
  for(let i=0;i<3;i++){const m=new T.Mesh(new T.PlaneGeometry(70,20,40,1),new T.MeshBasicMaterial({map:aurTex,transparent:true,opacity:.0,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false}));
    m.position.set(-8+i*9,15+i*2.5,-34-i*6);m.rotation.set(-.15,(i-1)*.35,(i-1)*.06);m.userData.base=m.geometry.attributes.position.array.slice();scene.add(m);auroras.push(m)}
  // time tunnel: one ring per year, 2009..now, going down
  const tunnel=new T.Group();scene.add(tunnel);
  const nowY=new Date().getUTCFullYear(), years=[];for(let y=nowY;y>=2009;y--)years.push(y);
  const HALV={2012:1,2016:1,2020:1,2024:1};
  const label=(txt,col)=>{const t=ctex(256,96,(g,w,h)=>{g.font='600 54px Fraunces, Georgia, serif';g.fillStyle=col;g.textAlign='center';g.textBaseline='middle';g.fillText(txt,w/2,h/2)});const s=new T.Sprite(new T.SpriteMaterial({map:t,transparent:true,depthWrite:false}));s.scale.set(1.5,.56,1);return s};
  const STEP=2.4, TOP=-1.5, ringMeshes=[], labels=[];
  years.forEach((y,i)=>{
    const h=HALV[y], gen=y===2009, py=TOP-i*STEP;
    const col=new T.Color().setHSL(0.08+0.05*(i/years.length),0.95,h?0.62:0.42+0.12*(1-i/years.length));
    const m=new T.Mesh(new T.TorusGeometry(h?2.25:2,h?0.075:0.028,8,120),new T.MeshBasicMaterial({color:gen?0xfff1cf:col,transparent:true,opacity:h?1:.75}));
    m.rotation.x=Math.PI/2;m.position.y=py;tunnel.add(m);ringMeshes.push(m);
    if(h||gen){const gl=new T.Mesh(new T.TorusGeometry(2.25,0.32,8,120),new T.MeshBasicMaterial({color:0xffb340,transparent:true,opacity:.16,blending:T.AdditiveBlending,depthWrite:false}));gl.rotation.x=Math.PI/2;gl.position.y=py;tunnel.add(gl)}
    const s=label(gen?'2009 · genesis':h?y+' · halving':String(y),h||gen?'#ffd27a':'#c8a27a');const an=-0.6+i*1.1;s.position.set(Math.cos(an)*3.1,py,Math.sin(an)*3.1);s.userData.y=py;tunnel.add(s);labels.push(s);
  });
  {const gd=new T.Mesh(new T.CircleGeometry(1.4,64),new T.MeshBasicMaterial({map:ctex(256,256,(g,w,h)=>{const r=g.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);r.addColorStop(0,'#fff6dc');r.addColorStop(.35,'#f7931a');r.addColorStop(1,'rgba(247,147,26,0)');g.fillStyle=r;g.fillRect(0,0,w,h)}),transparent:true,blending:T.AdditiveBlending,depthWrite:false}));gd.rotation.x=-Math.PI/2;gd.position.y=TOP-(years.length-1)*STEP-1.2;tunnel.add(gd)}
  const wall=new T.Mesh(new T.CylinderGeometry(3.4,3.4,years.length*STEP+6,48,1,true),new T.MeshBasicMaterial({map:barkTex,side:T.BackSide,transparent:true,opacity:.0,color:0x7a5030}));
  wall.position.y=TOP-(years.length*STEP)/2;tunnel.add(wall);
  // warp streaks inside the trunk
  {const n=700,pp=new Float32Array(n*6),r=RC.rng(31),len=years.length*STEP;for(let i=0;i<n;i++){const a=r()*Math.PI*2,d=2.4+r()*1.0,y=TOP-r()*len,l=.6+r()*1.8;pp.set([Math.cos(a)*d,y,Math.sin(a)*d,Math.cos(a)*d,y-l,Math.sin(a)*d],i*6)}
   const lg2=new T.BufferGeometry();lg2.setAttribute('position',new T.BufferAttribute(pp,3));tunnel.add(new T.LineSegments(lg2,new T.LineBasicMaterial({color:0xffc070,transparent:true,opacity:.35,blending:T.AdditiveBlending,depthWrite:false})))}
  const bottomY=TOP-(years.length-1)*STEP;
  // bloom (optional: falls back to plain rendering if the add-on scripts didn't load)
  let composer=null,bloom=null;
  try{if(T.EffectComposer&&T.UnrealBloomPass){composer=new T.EffectComposer(renderer);composer.addPass(new T.RenderPass(scene,cam));bloom=new T.UnrealBloomPass(new T.Vector2(512,512),.85,.55,.62);composer.addPass(bloom)}}catch(e){composer=null}

  // camera keyframes [p, pos, look, upZ]
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  const K=[[0,V(0,2.4,10.5),V(0,2.6,0),0],[.24,V(4.6,4.6,8),V(0,3,0),0],[.42,V(.6,11.5,2.2),V(0,4,0),.6],[.52,V(0,9,0.01),V(0,4,0),1],[.62,V(0,4.6,0),V(0,-6,0),1],[1,V(0,bottomY+1.6,0),V(0,bottomY-10,0),1]];
  const ss=t=>t*t*(3-2*t);
  let P=0,target=0,W=1,H=1,running=false,visible=true,t0=performance.now();
  const caps=$$('.cap'), dots=$$('.prog b'), chip=$('#yearchip'), hint=$('#hint');
  const ranges=[[-1,.1],[.13,.3],[.33,.5],[.55,.8],[.84,2]];
  function size(){const r=cv.getBoundingClientRect();W=r.width;H=r.height;renderer.setSize(W,H,false);if(composer){composer.setPixelRatio(Math.min(2,devicePixelRatio||1));composer.setSize(W,H);bloom.resolution.set(W/2,H/2)}cam.aspect=W/H;cam.fov=W<700?56:42;cam.updateProjectionMatrix()}
  function progress(){const s=$('#story'),r=s.getBoundingClientRect();return Math.max(0,Math.min(1,-r.top/(r.height-innerHeight)))}
  let last=performance.now();
  function frame(now){
    const dt=Math.min(.1,(now-last)/1000);last=now;
    P+=(target-P)*(1-Math.exp(-dt*9));if(Math.abs(target-P)<.0005)P=target;
    const p=P, time=(now-t0)/1000;
    // growth
    const g=Math.min(1,p/.3), gi=Math.min(N,Math.floor(g*N+.0001)), f=frames[gi];
    if(capMat.map!==f.t){capMat.map=f.t;capMat.needsUpdate=true}
    const R=0.35+0.85*(f.rad/frames[N].rad), Ht=1.5+2.5*ss(g);
    side.scale.set(R,Ht,R);side.position.y=Ht/2;cap.scale.set(R,R,1);capBase.scale.set(R,R,1);
    cap.position.y=Ht+.002;capBase.position.y=Ht+.001;
    canopy.position.y=Ht+1.5;canopy.scale.setScalar(.35+.65*ss(g));canopy.rotation.y=time*.05;
    const diving=Math.max(0,Math.min(1,(p-.56)/.08));
    leafMat.opacity=.5*(1-Math.min(1,Math.max(0,(p-.28)/.1)));canopy.visible=leafMat.opacity>.01;
    side.material.opacity=1-diving;capMat.opacity=1-diving;capBase.material.opacity=1-diving;ground.material.opacity=1-diving;
    wall.material.opacity=.18*diving;tunnel.visible=p>.5;
    trunk.rotation.y=time*.06*(1-diving);
    {const a=sg.attributes.position.array;for(let k=0;k<SPK;k++){a[k*3+1]+=sv[k]*dt;if(a[k*3+1]>Ht+6)a[k*3+1]=0}sg.attributes.position.needsUpdate=true;sparkMat.opacity=.95*(1-diving);sparks.visible=diving<1}
    auroras.forEach((m,j)=>{const b=m.userData.base,ar=m.geometry.attributes.position.array;for(let k=0;k<ar.length;k+=3){ar[k+2]=b[k+2]+Math.sin(b[k]*.18+time*.5+j)*2.2;ar[k+1]=b[k+1]+Math.sin(b[k]*.1+time*.3+j*2)*.8}m.geometry.attributes.position.needsUpdate=true;
      m.material.opacity=(.45+.2*Math.sin(time*.6+j*2))*(1-Math.min(1,Math.max(0,(p-.36)/.14)))*Math.max(.35,1-diving)});
    // camera
    let i=0;while(i<K.length-2&&p>K[i+1][0])i++;
    const a=K[i],b=K[i+1],t=ss(Math.max(0,Math.min(1,(p-a[0])/(b[0]-a[0]))));
    const pos=a[1].clone().lerp(b[1],t), look=a[2].clone().lerp(b[2],t), uz=a[3]+(b[3]-a[3])*t;
    if(p<.3){pos.x+=Math.sin(time*.2)*.4;}
    if(W/H>1.15&&p<.4){const sh=2.6*Math.min(1,(W/H-1.15)/.5)*(1-Math.max(0,(p-.22)/.18));pos.x-=sh;look.x-=sh}
    if(W/H<.8&&p<.5){const m=1+.55*(1-Math.max(0,(p-.3)/.2));pos.sub(look).multiplyScalar(m).add(look);look.y+=.8}
    cam.position.copy(pos);cam.up.set(0,1-uz,-uz).normalize();cam.lookAt(look);
    // year chip
    const yi=Math.max(0,Math.min(years.length-1,Math.round((TOP-pos.y)/STEP)));
    labels.forEach(l=>{const d=l.userData.y-pos.y;l.material.opacity=d<-.5&&d>-11?Math.min(1,(-d-.5)/1.5)*Math.min(1,(11+d)/4):0});
    if(p>.6)chip.textContent=years[yi]===2009?'2009 · genesis':HALV[years[yi]]?years[yi]+' · halving':String(years[yi]);
    caps.forEach((c,j)=>c.classList.toggle('on',p>=ranges[j][0]&&p<ranges[j][1]));
    dots.forEach((d,j)=>d.classList.toggle('on',p>=ranges[j][0]&&p<ranges[j][1]));
    hint.style.opacity=p>.03?0:1;
    if(composer){bloom.strength=.75+.55*diving;composer.render()}else renderer.render(scene,cam);
    if(visible&&(Math.abs(target-P)>.0005||true))requestAnimationFrame(frame);else running=false;
  }
  function kick(){if(!running&&visible){running=true;requestAnimationFrame(frame)}}
  addEventListener('scroll',()=>{target=progress();kick()},{passive:true});
  const ro=new ResizeObserver(()=>{size();kick()});ro.observe(cv);
  const io=new IntersectionObserver(es=>{visible=es[0].isIntersecting;kick()});io.observe($('#story'));
  size();target=progress();P=target;kick();
}
if(RM||!window.THREE||!hasGL())flatStory();
else story3d().catch(e=>{console.warn('3D failed, using flat story',e);flatStory()});


/* ---------- Share helpers: PNG tree card, X intent, links ---------- */
const SITE='https://rings-psi.vercel.app';
const xHref=(text,url)=>'https://x.com/intent/post?text='+encodeURIComponent(text)+'&url='+encodeURIComponent(url||SITE);
const shareText=a=>`My Bitcoin is ${a.rings} ${a.rings===1?'ring':'rings'} old. ${a.tierName} tree, ${a.halvingsSurvived.length} ${a.halvingsSurvived.length===1?'halving':'halvings'} survived. How old is yours?`;
async function treeCard(a,seed,sub){
  const W=1080,H=1350,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
  const bg=g.createLinearGradient(0,0,0,H);bg.addColorStop(0,'#0d1020');bg.addColorStop(.6,'#07060a');bg.addColorStop(1,'#120a05');g.fillStyle=bg;g.fillRect(0,0,W,H);
  const layer=(w,h,fn)=>{const c2=document.createElement('canvas');c2.width=w;c2.height=h;fn(c2.getContext('2d'));return c2};
  g.drawImage(layer(W,520,x=>{const au=x.createLinearGradient(0,0,W,0);au.addColorStop(0,'rgba(20,241,149,.45)');au.addColorStop(.5,'rgba(143,208,255,.3)');au.addColorStop(1,'rgba(153,69,255,.5)');x.fillStyle=au;x.fillRect(0,0,W,520);
    x.globalCompositeOperation='destination-in';const f=x.createLinearGradient(0,0,0,520);f.addColorStop(0,'#000');f.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=f;x.fillRect(0,0,W,520)}),0,0);
  const img=await svgImg(RC.renderTree(a,{seed,now:NOW,label:false,idPrefix:'card'})),S=W-60;
  g.drawImage(layer(S,S,x=>{x.drawImage(img,0,0,S,S);x.globalCompositeOperation='destination-in';const rg=x.createRadialGradient(S/2,S*.468,S*.3,S/2,S*.468,S*.5);rg.addColorStop(0,'#000');rg.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=rg;x.fillRect(0,0,S,S)}),30,40);
  try{await Promise.all([document.fonts.load('700 96px Fraunces'),document.fonts.load('500 30px Inter'),document.fonts.load('500 26px "JetBrains Mono"')])}catch(e){}
  g.textAlign='center';
  g.font='500 26px "JetBrains Mono", monospace';g.fillStyle='#ffc65a';g.fillText('R I N G S',W/2,1080);
  const fire=g.createLinearGradient(W*.2,0,W*.8,0);fire.addColorStop(0,'#fff1c9');fire.addColorStop(.35,'#ffc65a');fire.addColorStop(.7,'#f7931a');fire.addColorStop(1,'#d9480f');
  g.font='700 92px Fraunces, Georgia, serif';g.fillStyle=fire;g.fillText(`${a.tierName} · ${a.rings} ${a.rings===1?'ring':'rings'}`,W/2,1180);
  g.font='500 32px Inter, system-ui, sans-serif';g.fillStyle='#cfe9ff';g.fillText(sub,W/2,1240);
  g.font='500 26px Inter, system-ui, sans-serif';g.fillStyle='#8a8498';g.fillText('How old is your Bitcoin?  ·  '+SITE.replace('https://',''),W/2,1306);
  return await new Promise(r=>c.toBlob(r,'image/png'));
}
async function deliver(blob,name,btn){
  const f=new File([blob],name,{type:'image/png'});
  try{if(navigator.canShare&&matchMedia('(pointer:coarse)').matches&&navigator.canShare({files:[f]})){await navigator.share({files:[f],title:'My RINGS tree'});return}}catch(e){if(e&&e.name==='AbortError')return}
  const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
  if(btn){const o=btn.textContent;btn.textContent='Saved';setTimeout(()=>btn.textContent=o,1600)}
}
const subLine=a=>`${a.halvingsSurvived.length} ${a.halvingsSurvived.length===1?'halving':'halvings'} survived${a.oldestTime?' · holding since '+year(a.oldestTime):''}`;
async function downloadTree(a,seed,btn){const o=btn.textContent;btn.textContent='Drawing…';btn.disabled=true;try{await deliver(await treeCard(a,seed,subLine(a)),`rings-${a.tierName.toLowerCase()}-${a.rings}-rings.png`,null);btn.textContent='Saved'}catch(e){btn.textContent='Try again'}btn.disabled=false;setTimeout(()=>btn.textContent=o,1800)}

/* ---------- Demo ---------- */
const PERSONAS=[
  {id:'og',name:'Early OG',firstYear:2013,btc:4.2,count:6},
  {id:'cycle',name:'Cycle survivor',firstYear:2017,btc:.62,count:5},
  {id:'dca',name:'Weekly stacker',firstYear:2021,btc:.085,count:9},
  {id:'new',name:'New pleb',firstYear:2025,btc:.006,count:2},
  {id:'whale',name:'Quiet whale',firstYear:2014,btc:38,count:7},
];
let S;
const st={persona:PERSONAS[0]};
function resetDemo(){
  S={step:0,btcWallet:null,solWallet:null,btc:fakeBtc(st.persona.id),sol:fakeSol(st.persona.id),utxos:[],extra:0,moved:false,a:null,shown:0,anim:0};
  $$('.step').forEach((el,i)=>{el.className='step '+(i===0?'active':'locked');$('.st',el).textContent=''});
  $('#demoTree').innerHTML='<div class="empty">Connect a wallet to plant your seed.</div>';
  $('#demoStats').innerHTML='';$('#utxos').innerHTML='';$('#badgeOut').innerHTML='';$('#signPrompt').innerHTML='';$('#growNote').textContent='';
  $('#signBtn').disabled=false;$('#mintBtn').disabled=false;
}
function go(step,status){
  const el=$$('.step')[S.step];el.className='step done';$('.st',el).textContent=status;
  S.step=step;const nx=$$('.step')[step];if(nx)nx.className='step active';
}
function renderPersonas(){
  $('#personas').innerHTML=PERSONAS.map(p=>`<button class="chip" data-p="${p.id}" aria-pressed="${p===st.persona}">${esc(p.name)}</button>`).join('');
}
$('#personas').addEventListener('click',e=>{const b=e.target.closest('[data-p]');if(!b)return;st.persona=PERSONAS.find(p=>p.id===b.dataset.p);renderPersonas();resetDemo()});
function stats(el,a){
  el.innerHTML=[['Stack, BTC',a?(a.btc>=100?nf.format(Math.round(a.btc)):a.btc>=1?a.btc.toFixed(2):a.btc.toFixed(a.btc<.01?5:3)):'–'],['Coin-days',a?fmtN(a.coinDays):'–'],['Rings',a?a.rings:'–'],['Tier',a?a.tierName:'–'],['Halvings',a?a.halvingsSurvived.length:'–']].map(([k,v])=>`<div><small>${k}</small><b>${esc(v)}</b></div>`).join('');
}
function drawDemo(opts={}){
  $('#demoTree').innerHTML=RC.renderTree(S.a,Object.assign({seed:'demo-'+st.persona.id+S.extra,now:NOW,idPrefix:'dm'},opts));
}
function compute(){
  let u=RC.sampleUtxos(st.persona.id,{firstYear:st.persona.firstYear,btc:st.persona.btc,count:st.persona.count,now:NOW});
  for(let i=1;i<=S.extra;i++)u=u.concat(RC.sampleUtxos(st.persona.id+'-extra'+i,{btc:st.persona.btc*.4,count:3,now:NOW}));
  if(S.moved){u=u.slice().sort((a,b)=>a.blockTime-b.blockTime);u=u.slice(Math.ceil(u.length*.6))}
  S.utxos=u;S.a=RC.analyze(u,NOW);
}
async function grow(){
  const id=++S.anim;
  compute();
  const list=$('#utxos');list.innerHTML='';
  const sorted=S.utxos.slice().sort((a,b)=>a.blockTime-b.blockTime);
  for(const u of sorted){if(id!==S.anim)return;list.insertAdjacentHTML('beforeend',`<div class="utxo"><span>${esc(u.txid.slice(0,14))}…:${u.vout}</span><span>${esc(fmtBtc(u.value/1e8))}</span><span>since ${new Date(u.blockTime*1000).toISOString().slice(0,7)}</span></div>`);await sleep(110)}
  for(let k=0;k<=S.a.rings;k++){if(id!==S.anim)return;drawDemo({upToRing:k});stats($('#demoStats'),Object.assign({},S.a,{rings:k}));await sleep(170)}
  drawDemo();stats($('#demoStats'),S.a);
}
$('#steps').addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.btc&&S.step===0){b.disabled=true;$('.st',$$('.step')[0]).textContent='Waiting for '+b.dataset.btc+'…';await sleep(650);S.btcWallet=b.dataset.btc;go(1,short(S.btc)+' · sample');b.disabled=false;
    $('#demoTree').innerHTML='<div class="empty">Seed planted. Now link your Solana wallet.</div>'}
  if(b.dataset.sol&&S.step===1){b.disabled=true;await sleep(500);S.solWallet=b.dataset.sol;go(2,short(S.sol)+' · sample');b.disabled=false;
    $('#msg').textContent=RC.buildMessage({btcAddress:S.btc,solanaWallet:S.sol,nonce:fakeStr('n'+S.btc,16,'0123456789abcdef'),issuedAt:new Date().toISOString()})}
});
$('#signBtn').addEventListener('click',()=>{
  $('#signBtn').disabled=true;
  $('#signPrompt').innerHTML=`<div class="prompt"><b>${esc(S.btcWallet)} (simulated)</b><p class="note" style="margin-top:4px">Sign message? This does not send any bitcoin. Network fee: none.</p><div class="row" style="display:flex;gap:8px;margin-top:10px"><button class="btn pri sm" id="approve">Sign</button><button class="btn sm" id="cancelSign">Cancel</button></div></div>`;
  $('#cancelSign').onclick=()=>{$('#signPrompt').innerHTML='';$('#signBtn').disabled=false};
  $('#approve').onclick=async()=>{$('#signPrompt').innerHTML='<p class="note">Checking signature…</p>';await sleep(700);
    $('#signPrompt').innerHTML='<p class="note ok">Signature checked (BIP-322). Nothing moved. Fee: 0.</p>';await sleep(400);go(3,'Signed, 0 sats moved');grow()};
});
$('#replay').onclick=()=>grow();
$('#merge').onclick=()=>{if(S.extra>=3){$('#growNote').textContent='Demo limit: 3 extra addresses (the real limit is 20).';return}S.extra++;$('#growNote').textContent='Merged address #'+(S.extra+1)+'. Same tree, more coins. Each address can only grow one tree.';grow()};
$('#move').onclick=async()=>{
  if(S.moved){S.moved=false;$('#move').textContent='Move some coins';$('#growNote').textContent='Coins back. Tree restored.';grow();return}
  const before=S.a;S.moved=true;S.anim++;compute();const after=S.a;S.a=before;
  for(let k=10;k>=0;k--){const keep=(after.leaves+(before.leaves-after.leaves)*k/10)/Math.max(1,before.leaves);$('#demoTree').innerHTML=RC.renderTree(before,{seed:'demo-'+st.persona.id+S.extra,now:NOW,idPrefix:'dm',leafKeep:keep});await sleep(70)}
  S.a=after;drawDemo();stats($('#demoStats'),after);
  $('#utxos').innerHTML=S.utxos.slice().sort((a,b)=>a.blockTime-b.blockTime).map(u=>`<div class="utxo"><span>${esc(u.txid.slice(0,14))}…:${u.vout}</span><span>${esc(fmtBtc(u.value/1e8))}</span><span>since ${new Date(u.blockTime*1000).toISOString().slice(0,7)}</span></div>`).join('');
  $('#move').textContent='Undo the move';
  $('#growNote').textContent=`You spent your oldest coins. On refresh the tree drops from ${before.rings} to ${after.rings} rings and loses ${Math.max(0,before.leaves-after.leaves)} leaves. Honest trees only.`;
};
$('#toMint').onclick=()=>{if(S.step===3){go(4,`${S.a.tierName} · ${S.a.rings} rings`)}};
$('#mintBtn').onclick=async()=>{
  $('#mintBtn').disabled=true;$('#badgeOut').innerHTML='<p class="note">Sending to Solana (simulated)…</p>';await sleep(900);
  const a=S.a, tx=fakeStr('tx'+S.sol+a.rings,64,B58);
  const share=`My Bitcoin is ${a.rings} ${a.rings===1?'ring':'rings'} old. ${a.tierName} tree, ${a.halvingsSurvived.length} halvings survived. Grow yours at RINGS.`;
  $('#badgeOut').innerHTML=`<div class="badge"><div class="mini">${RC.renderTree(a,{seed:'demo-'+st.persona.id+S.extra,now:NOW,idPrefix:'bd',label:false})}</div><div><b>${esc(a.tierName)} · ${a.rings} rings</b><p class="note" style="margin-top:2px">Soulbound to ${esc(short(S.sol))} · tx ${esc(tx.slice(0,8))}… · simulated</p></div></div>
  <div class="share"><input id="shareTxt" readonly value="${esc(share)}" aria-label="Share text"><button class="btn sm" id="copyShare">Copy</button></div>
  <div class="acts"><button class="btn pri sm" id="mDl" type="button">Download my tree</button><a class="btn sm" href="${xHref(shareText(a)+' (demo)')}" target="_blank" rel="noopener">Share on X</a></div>`;
  $('#copyShare').onclick=()=>copy($('#shareTxt').value,$('#copyShare'));
  {const seed='demo-'+st.persona.id+S.extra;$('#mDl').onclick=e=>downloadTree(a,seed,e.currentTarget)}
  go(5,'Minted');$$('.step')[4].classList.add('open');
};
$('#reset').onclick=resetDemo;
function copy(text,btn){const done=m=>{const o=btn.textContent;btn.textContent=m;setTimeout(()=>btn.textContent=o,1600)};try{navigator.clipboard.writeText(text).then(()=>done('Copied'),()=>done('Select and copy'))}catch(e){done('Select and copy')}}
renderPersonas();resetDemo();

/* ---------- Preview any address ---------- */
const ADDR_RE=/^(bc1q[02-9ac-hj-np-z]{38}|bc1q[02-9ac-hj-np-z]{58}|bc1p[02-9ac-hj-np-z]{58}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/;
let PV=null;
async function preview(addr,forceSample,verified){
  const note=$('#pnote'),src=$('#psrc');
  if(!forceSample&&!ADDR_RE.test(addr)){note.innerHTML='<span class="toast">That doesn\'t look like a Bitcoin address. Try one starting with bc1, 1 or 3.</span>';return}
  note.textContent='Reading coins…';src.hidden=true;$('#pActs').hidden=true;
  let utxos=null,live=false;
  if(!forceSample){try{const ac=new AbortController();const to=setTimeout(()=>ac.abort(),7000);const r=await fetch('https://mempool.space/api/address/'+encodeURIComponent(addr)+'/utxo',{signal:ac.signal});clearTimeout(to);
    if(r.ok){const rows=await r.json();if(Array.isArray(rows)){utxos=rows.map(x=>({txid:String(x.txid),vout:+x.vout,value:+x.value,blockTime:x.status&&x.status.confirmed?+x.status.block_time:null}));live=true}}}catch(e){}}
  if(!utxos)utxos=RC.sampleUtxos('preview:'+addr,{now:NOW});
  const a=RC.analyze(utxos,NOW);
  $('#ptree').innerHTML=a.sats>0?RC.renderTree(a,{seed:'preview:'+addr,now:NOW,idPrefix:'pv'}):'<div class="empty">This address holds no coins right now, so there\'s nothing to grow.</div>';
  stats($('#pstats'),a);
  src.hidden=false;src.className='src'+(live?' live':'');
  src.textContent=live?(verified?'Verified with '+verified+' · live from mempool.space · '+a.utxoCount+' coins':'Live from mempool.space · '+a.utxoCount+' coins'):'Sample tree · live data unavailable here';
  if(verified&&live)src.className='src ver';
  PV={a,seed:'preview:'+addr,addr,live,forceSample};$('#pActs').hidden=!(a.sats>0);
  $('#pX').href=xHref((live?shareText(a):shareText(a)+' (sample)'),live&&!forceSample?SITE+'/#tree='+addr:SITE);
  $('#pLink').hidden=!(live&&!forceSample);
  note.textContent=live?'This is what that address would grow. Only its owner can mint it.':(forceSample?'A sample tree from made-up coins.':'Couldn\'t reach mempool.space from this page, so this is a sample tree seeded from the address. On the live site, real coins are read.');
}
$('#pform').addEventListener('submit',e=>{e.preventDefault();preview($('#addr').value.trim())});
$('#pDl').onclick=e=>{if(PV)downloadTree(PV.a,PV.seed,e.currentTarget)};
$('#pLink').onclick=e=>{if(PV)copy(SITE+'/#tree='+PV.addr,e.currentTarget)};
function fromHash(){const m=location.hash.match(/^#tree=([A-Za-z0-9]{25,90})$/);if(!m)return;$('#addr').value=m[1];preview(m[1]);setTimeout(()=>$('#preview').scrollIntoView({behavior:RM?'auto':'smooth'}),300)}
addEventListener('hashchange',fromHash);fromHash();

/* ---------- Prove it's yours: real Bitcoin wallets ---------- */
{
  const unwrap=r=>{if(r&&r.status==='error')throw new Error((r.error&&r.error.message)||'The wallet said no.');return r&&r.result!==undefined?r.result:r};
  const W=[
    {id:'xverse',name:'Xverse',has:()=>!!(window.XverseProviders&&window.XverseProviders.BitcoinProvider),url:'https://www.xverse.app/download',
      async connect(){const r=unwrap(await window.XverseProviders.BitcoinProvider.request('getAccounts',{purposes:['payment','ordinals'],message:'RINGS reads your address to grow your tree.'}));const acc=Array.isArray(r)?r:(r.addresses||[]);const pay=acc.find(x=>x.purpose==='payment')||acc[0];return pay.address},
      async sign(addr,msg){return unwrap(await window.XverseProviders.BitcoinProvider.request('signMessage',{address:addr,message:msg,protocol:'BIP322'})).signature}},
    {id:'unisat',name:'Unisat',has:()=>!!window.unisat,url:'https://unisat.io/download',
      async connect(){return (await window.unisat.requestAccounts())[0]},async sign(addr,msg){return await window.unisat.signMessage(msg,'bip322-simple')}},
    {id:'leather',name:'Leather',has:()=>!!window.LeatherProvider,url:'https://leather.io/install-extension',
      async connect(){const r=unwrap(await window.LeatherProvider.request('getAddresses'));const l=r.addresses||[];return (l.find(x=>x.type==='p2wpkh')||l.find(x=>x.symbol==='BTC')).address},
      async sign(addr,msg){return unwrap(await window.LeatherProvider.request('signMessage',{message:msg,paymentType:'p2wpkh'})).signature}},
    {id:'okx',name:'OKX Wallet',has:()=>!!(window.okxwallet&&window.okxwallet.bitcoin),url:'https://www.okx.com/web3',
      async connect(){return (await window.okxwallet.bitcoin.connect()).address},async sign(addr,msg){return await window.okxwallet.bitcoin.signMessage(msg,'bip322-simple')}},
  ];
  const box=$('#ownWallets'),out=$('#ownOut');
  const draw=()=>{box.innerHTML=W.map(w=>w.has()?`<button class="btn sm wbtn" type="button" data-w="${w.id}">${w.name}</button>`:`<a class="btn sm wbtn" href="${w.url}" target="_blank" rel="noopener">${w.name} <small>install</small></a>`).join('')};
  draw();setTimeout(draw,1200);
  let checker=null;
  const loadChecker=()=>checker||(checker=new Promise((res,rej)=>{if(window.RV)return res(window.RV);const sc=document.createElement('script');sc.src='verify.js';sc.onload=()=>window.RV?res(window.RV):rej(new Error('checker missing'));sc.onerror=()=>{checker=null;rej(new Error('Could not load the signature checker.'))};document.head.appendChild(sc)}));
  const say=(html,bad)=>{out.innerHTML=`<div class="vok${bad?' bad':''}">${html}</div>`};
  box.addEventListener('click',async e=>{
    const b=e.target.closest('button[data-w]');if(!b)return;const w=W.find(x=>x.id===b.dataset.w);
    $$('button',box).forEach(x=>x.disabled=true);
    try{
      say('<span>Asking '+esc(w.name)+' for your address…</span>');
      const addr=await w.connect();if(!addr)throw new Error('No address came back.');
      loadChecker().catch(()=>{});
      const msg=RC.buildMessage({btcAddress:addr,solanaWallet:'linked at launch (preview proof)',nonce:Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join(''),issuedAt:new Date().toISOString()});
      say('<span>Check the message in '+esc(w.name)+' and sign it. It is not a transaction.</span>');
      const sig=await w.sign(addr,msg);if(!sig)throw new Error('No signature came back.');
      say('<span>Checking the signature in your browser…</span>');
      const RV=await loadChecker();
      if(!RV.verify(addr,msg,sig)){say('<span><b>That signature did not check out.</b>Your wallet may have signed with a different address. Try again, or paste the address above to preview it.</span>',true);return}
      say(`<span><b>Verified: you control ${esc(short(addr))}.</b>Checked with BIP-322 right here in your browser. Nothing moved, no fee, nothing sent to RINGS.</span>`);
      $('#addr').value=addr;await preview(addr,false,w.name);
    }catch(err){say('<span><b>Stopped.</b>'+esc((err&&err.message)||'The wallet closed the request.')+'</span>',true)}
    finally{$$('button',box).forEach(x=>x.disabled=false)}
  });
}
$('#psample').onclick=()=>{$('#addr').value='';preview('sample-'+Math.floor(Math.random()*1e6),true)};

/* ---------- Forest + leaderboard ---------- */
const POP=[];
{const r=RC.rng(42);for(let i=0;i<360;i++){const fy=2011+Math.floor(Math.pow(r(),.7)*15);const btc=Math.pow(10,r()*4.2-2.6);const u=RC.sampleUtxos('tree'+i,{firstYear:fy,btc,count:2+Math.floor(r()*6),now:NOW});POP.push({id:i+1,a:RC.analyze(u,NOW)})}}
const forestPick=POP.filter((t,i)=>i%3===0).slice(0,60);
let tierFilter=-1;
function renderForest(){
  $('#filters').innerHTML=[['All',-1]].concat(RC.TIERS.map(t=>[t.name,t.id])).map(([n,v])=>`<button class="chip" data-t="${v}" aria-pressed="${v===tierFilter}">${n}</button>`).join('');
  const list=[];for(const t of forestPick){if(tierFilter===-1||t.a.tier===tierFilter)list.push(t);if(list.length>=12)break}
  $('#forestGrid').innerHTML=list.map(t=>`<div class="card tree"><div class="art">${RC.renderTree(t.a,{seed:'tree'+t.id,now:NOW,label:false,idPrefix:'f'+t.id})}</div><div class="meta"><b>Tree #${String(t.id).padStart(4,'0')}</b><span>${t.a.tierName} · ${t.a.rings} rings</span></div></div>`).join('')||'<p class="note">No sample trees in this tier yet.</p>';
}
$('#filters').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;tierFilter=+b.dataset.t;renderForest()});
renderForest();
{
  const top=POP.slice().sort((x,y)=>y.a.rings-x.a.rings||y.a.weight-x.a.weight).slice(0,10);
  $('#board tbody').innerHTML=top.map((t,i)=>`<tr class="${i===0?'rank1':''}"><td>${i+1}</td><td>Tree #${String(t.id).padStart(4,'0')}</td><td><span class="ring" style="background:${TIERCOL[t.a.tier]}"></span>${t.a.tierName}</td><td class="num">${t.a.rings}</td><td class="num">${t.a.halvingsSurvived.length}</td><td class="num">${year(t.a.oldestTime)}</td><td class="num">${t.a.weight}</td></tr>`).join('');
}
{const hd=[...$$('#board thead th')].map(t=>t.textContent);$$('#board tbody tr').forEach(tr=>[...tr.cells].forEach((c,i)=>c.dataset.l=hd[i]))}
$('#finalTree').innerHTML=RC.renderTree(POP.slice().sort((x,y)=>y.a.rings-x.a.rings)[0].a,{seed:'final',now:NOW,label:false,idPrefix:'fin'});



/* ---------- Live Bitcoin pulse ---------- */
{
  const H4=840000,H5=1050000,T4=1713571767;
  const getJ=async u=>{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),8000);try{const r=await fetch(u,{signal:ac.signal});if(!r.ok)throw new Error(r.status);return await r.json()}finally{clearTimeout(t)}};
  const ago=t=>{const m=Math.max(0,Math.round((Date.now()/1000-t)/60));return m<1?'just now':m===1?'1 min ago':m<60?m+' min ago':Math.round(m/60)+' h ago'};
  let lastTop=0,timer=null;
  async function tick(){
    let blocks=null;try{blocks=await getJ('https://mempool.space/api/v1/blocks')}catch(e){}
    const live=Array.isArray(blocks)&&blocks.length>0;
    const h=live?blocks[0].height:Math.floor(H4+(Date.now()/1000-T4)/600);
    const left=H5-h,when=new Date(Date.now()+left*600*1000);
    $('#pH').textContent=nf.format(h);$('#pLeft').textContent=nf.format(left);
    $('#pD').textContent=when.toLocaleDateString('en-US',{month:'short',year:'numeric'});
    $('#pBar').style.width=Math.min(100,(h-H4)/(H5-H4)*100).toFixed(2)+'%';
    $('#pPct').textContent=((h-H4)/(H5-H4)*100).toFixed(1)+'% of the way · about '+nf.format(Math.round(left*10/60/24))+' days to go';
    $('#pLive').className='live'+(live?'':' est');
    $('#pSrc').textContent=live?'Live from mempool.space':'Estimated from the clock · live data unavailable here';
    if(live){
      const isNew=lastTop&&blocks[0].height>lastTop;
      $('#pBlocks').innerHTML=blocks.slice(0,8).map((b,i)=>`<div class="blk${isNew&&i===0?' new':''}"><b>${nf.format(b.height)}</b><span>${ago(b.timestamp)}</span><span>${nf.format(b.tx_count)} tx</span>${b.extras&&b.extras.pool?`<span>${esc(b.extras.pool.name)}</span>`:''}</div>`).join('');
      lastTop=blocks[0].height;
    } else $('#pBlocks').innerHTML='';
  }
  const io=new IntersectionObserver(es=>{if(es[0].isIntersecting){tick();clearInterval(timer);timer=setInterval(tick,60000)}else{clearInterval(timer);timer=null}});
  io.observe($('#pulse'));
}

/* ---------- Film: the Bitcoin years ---------- */
{
  const T0=Date.UTC(2009,0,9)/1000, Y=y=>Date.UTC(y,0,20)/1000;
  const FU=[{txid:'film0',vout:0,value:12e8,blockTime:T0},{txid:'film1',vout:0,value:3e8,blockTime:Y(2012)+200*86400},{txid:'film2',vout:0,value:2e8,blockTime:Y(2014)+60*86400},{txid:'film3',vout:0,value:1.5e8,blockTime:Y(2017)+90*86400},{txid:'film4',vout:0,value:1e8,blockTime:Y(2020)+40*86400},{txid:'film5',vout:0,value:.6e8,blockTime:Y(2023)+100*86400}];
  const A=RC.analyze(FU,NOW), MAXK=A.rings;
  const EV={2009:'Genesis. Block 0 is mined on 3 January.',2010:'Pizza Day. 10,000 BTC buys two pizzas.',2011:'One bitcoin is worth one dollar for the first time.',2012:'First halving. The block reward drops from 50 to 25 BTC.',2013:'Bitcoin crosses $1,000 for the first time.',2014:'Mt. Gox collapses. Self-custody becomes a creed.',2015:'Quiet years. The rings grow anyway.',2016:'Second halving. 25 down to 12.5 BTC.',2017:'SegWit activates. Bitcoin nears $20,000.',2018:'A long winter. Holders hold.',2019:'The thaw. Still holding.',2020:'Third halving. 12.5 down to 6.25 BTC.',2021:'Taproot activates in November.',2022:'Another winter. The patient keep growing.',2023:'Ordinals put art on Bitcoin.',2024:'Fourth halving. Runes launch at block 840,000.',2025:'Rings keep stacking.'};
  const scr=$('#screen'),scrub=$('#fScrub'),play=$('#fPlay');
  scrub.max=MAXK;$('#fEnd').textContent=String(2009+MAXK);
  $('#fTrack').insertAdjacentHTML('beforeend',[2012,2016,2020,2024].filter(y=>y-2009<=MAXK).map(y=>`<i class="mk" style="left:calc(${(y-2009)/MAXK*100}% - 1px)"></i>`).join(''));
  let k=0,timer=null,last=-1;
  function show(n){k=n;scrub.value=n;const yr=2009+n;$('#fYear').textContent=yr;
    $('#fEvent').textContent=n>=MAXK?'Today. How many rings is yours?':(EV[yr]||'Another ring.');
    const ring=A.ringList[n-1];$('#fHeld').textContent=n?`${n} ${n===1?'ring':'rings'} · holding ${(ring?ring.heldSats:0)/1e8} BTC`:'The first coins land.';
    const nxt=A.ringList[n],h=!!(nxt&&nxt.halving);$('#fHalv').classList.toggle('on',h);
    if(h&&n!==last){scr.classList.add('flash');setTimeout(()=>scr.classList.remove('flash'),160)}last=n;
    $('#filmTree').innerHTML=RC.renderTree(A,{seed:'film-genesis',upToRing:n,now:NOW,label:false,idPrefix:'fm'});}
  function stop(){clearInterval(timer);timer=null;play.textContent='\u25b6';play.setAttribute('aria-label','Play')}
  function start(){if(timer)return;if(k>=MAXK)show(0);play.textContent='\u275a\u275a';play.setAttribute('aria-label','Pause');timer=setInterval(()=>{if(k>=MAXK){stop();setTimeout(()=>{if(inView&&!RM&&!userPaused){show(0);start()}},3500);return}show(k+1)},950)}
  let inView=false,userPaused=false;
  play.onclick=()=>{if(timer){userPaused=true;stop()}else{userPaused=false;start()}};
  scrub.addEventListener('input',()=>{userPaused=true;stop();show(+scrub.value)});
  new IntersectionObserver(es=>{inView=es[0].isIntersecting;if(inView&&!RM&&!userPaused)start();else if(!inView)stop()},{threshold:.35}).observe(scr);
  show(RM?MAXK:0);
}

/* ---------- Holo badge + tier ladder ---------- */
{
  const TS=[{btc:.004,fy:2023},{btc:.05,fy:2020},{btc:.4,fy:2017},{btc:3,fy:2015},{btc:25,fy:2013}];
  const BK=['#6e5136','#5c4630','#4a3423','#6a2a1a','#5a1f16'], TH=['under 0.01 BTC','0.01 BTC +','0.1 BTC +','1 BTC +','10 BTC +'];
  const trees=TS.map((t,i)=>RC.analyze(RC.sampleUtxos('holo-tier'+i,{firstYear:t.fy,btc:t.btc,count:5,now:NOW}),NOW));
  let cur=2;
  function pick(i){cur=i;const a=trees[i];$('#holoArt').innerHTML=RC.renderTree(a,{seed:'holo-tier'+i,now:NOW,label:false,idPrefix:'ho'});
    $('#holoTitle').textContent=`${a.tierName} · ${a.rings} rings`;$('#holoSub').textContent=`${a.halvingsSurvived.length} halvings survived · soulbound to one wallet`;
    $$('#ladder .rung').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));$('#hX').href=xHref(`A ${a.tierName} tree on RINGS: ${a.rings} rings of Bitcoin held, proven on Solana without moving a sat.`)}
  $('#ladder').innerHTML=RC.TIERS.map((t,i)=>`<button class="rung" data-i="${i}" aria-pressed="false"><span class="disc" style="--bk:${BK[i]};width:${26+i*8}px;height:${26+i*8}px"></span><span><b>${t.name}</b><small>${['A first seed planted','Taking root','Standing strong','Towering','The giants of the forest'][i]}</small></span><em>${TH[i]}</em></button>`).join('');
  $('#ladder').addEventListener('click',e=>{const b=e.target.closest('.rung');if(b)pick(+b.dataset.i)});
  $('#hDl').onclick=e=>downloadTree(trees[cur],'holo-tier'+cur,e.currentTarget);
  pick(cur);
  const card=$('#holoIn'),wrap=$('#holo');
  if(!RM){wrap.addEventListener('pointermove',e=>{const r=wrap.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
      card.style.setProperty('--ry',((x-.5)*18)+'deg');card.style.setProperty('--rx',((.5-y)*14)+'deg');card.style.setProperty('--mx',(x*100)+'%');card.style.setProperty('--my',(y*100)+'%')});
    wrap.addEventListener('pointerleave',()=>{card.style.setProperty('--rx','0deg');card.style.setProperty('--ry','0deg')})}
}

/* ---------- Forest ticker (sample activity) ---------- */
{
  const acts=['grew ring','merged an address','refreshed','was planted','survived the halving'];
  const r=RC.rng(77);
  const items=POP.slice(0,16).map(t=>{const a=t.a,act=acts[Math.floor(r()*acts.length)];
    const what=act==='grew ring'?`grew ring ${a.rings}`:act==='survived the halving'?(a.halvingsSurvived.length?`held through ${a.halvingsSurvived[a.halvingsSurvived.length-1]}`:'took root'):act;
    return `<div class="tk">${RC.renderTree(a,{seed:'tree'+t.id,now:NOW,label:false,bare:true,idPrefix:'tk'+t.id})}<b>Tree #${String(t.id).padStart(4,'0')}</b><span>${what}</span><span class="h">${a.tierName}</span></div>`}).join('');
  $('#track').innerHTML=items+items.replace(/id="tk/g,'id="tk2').replace(/url\(#tk/g,'url(#tk2');
}

/* ---------- Airdrop builder ---------- */
const CROWD=[];
{const r=RC.rng(2026);const H=[2012.91,2016.52,2020.36,2024.3];const nowYf=1970+NOW/31556952;
 for(let i=0;i<40000;i++){const x=r();const tier=x<.46?0:x<.76?1:x<.92?2:x<.985?3:4;
  const age=Math.max(0,Math.min(16.5,Math.pow(r(),1.6)*14*(1+tier*.08)));const start=nowYf-age;
  const rings=Math.floor(age);const halv=H.filter(h=>h>start&&h<nowYf).length;CROWD.push({tier,rings,halv,w:RC.airdropWeight(rings,tier,halv)})}}
const rule={tier:1,rings:3,halv:1};
$('#segTier').innerHTML=RC.TIERS.map(t=>`<button data-t="${t.id}" aria-pressed="${t.id===rule.tier}">${t.name}+</button>`).join('');
$('#segTier').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(!b)return;rule.tier=+b.dataset.t;$$('#segTier button').forEach(x=>x.setAttribute('aria-pressed',x===b));calc()});
['minRings','minHalv','pool','split'].forEach(id=>$('#'+id).addEventListener('input',calc));
let tab='ts';
function calc(){
  rule.rings=+$('#minRings').value;rule.halv=+$('#minHalv').value;
  $('#minRingsV').textContent=rule.rings+(rule.rings===1?' ring':' rings');$('#minHalvV').textContent=rule.halv?'at least '+rule.halv:'any';
  const pool=Math.max(0,+$('#pool').value||0),mode=$('#split').value;
  const q=CROWD.filter(c=>c.tier>=rule.tier&&c.rings>=rule.rings&&c.halv>=rule.halv);
  $('#qN').textContent=nf.format(q.length);$('#qP').textContent=`trees qualify, ${(q.length/CROWD.length*100).toFixed(1)}% of the forest`;
  const by=[0,0,0,0,0];q.forEach(c=>by[c.tier]++);const mx=Math.max(1,...by);
  $('#qBars').innerHTML=RC.TIERS.map(t=>`<div class="bar"><span>${t.name}</span><span class="t"><i style="width:${by[t.id]/mx*100}%"></i></span><span>${fmtN(by[t.id])}</span></div>`).join('');
  let med=0,max=0;
  if(q.length){if(mode==='equal'){med=max=pool/q.length}else{const W=q.reduce((s,c)=>s+c.w,0);const ws=q.map(c=>c.w).sort((a,b)=>a-b);med=pool*ws[Math.floor(ws.length/2)]/W;max=pool*ws[ws.length-1]/W}}
  $('#qMed').textContent=fmtN(med);$('#qMax').textContent=fmtN(max);
  const fee=q.length?Math.max(2500,q.length):0;$('#qFee').textContent=fmtN(fee);
  $('#qFeeNote').textContent=q.length?`Of that fee: ${fmtN(fee*.5)} burned, ${fmtN(fee*.4)} to tree holders, ${fmtN(fee*.1)} to the treasury.`:'Nobody qualifies. Loosen a rule.';
  snippet();
}
function snippet(){
  const tn=RC.TIERS[rule.tier].name;
  const ts=`<span class="k">import</span> { RingsClient } <span class="k">from</span> <span class="s">"@rings/sdk"</span>;

<span class="k">const</span> rings = <span class="k">new</span> RingsClient({ getAccountData });  <span class="c">// any Solana RPC</span>

<span class="k">const</span> isRealBitcoiner = <span class="k">await</span> rings.check(wallet, {
  minTier: <span class="s">"${tn}"</span>,
  minRings: ${rule.rings},
  minHalvings: ${rule.halv},
});
<span class="c">// true only for a live, unrevoked RINGS tree. No BTC address ever involved.</span>`;
  const rs=`<span class="c">// In your Anchor program: gate a claim on a RINGS tree</span>
<span class="k">let</span> ok = rings::cpi::check(
    CpiContext::new(ctx.accounts.rings_program.to_account_info(),
        rings::cpi::accounts::Check {
            wallet: ctx.accounts.claimer.to_account_info(),
            badge:  ctx.accounts.rings_badge.to_account_info(), <span class="c">// PDA ["badge", claimer]</span>
        }),
    ${rule.tier},  <span class="c">// min tier: ${tn}</span>
    ${rule.rings},  <span class="c">// min rings</span>
    ${rule.halv},  <span class="c">// min halvings</span>
)?.get();
require!(ok, MyError::NotABitcoiner);`;
  $('#snip').innerHTML=tab==='ts'?ts:rs;
}
$$('.tabs [role=tab]').forEach(b=>b.addEventListener('click',()=>{tab=b.dataset.tab;$$('.tabs [role=tab]').forEach(x=>x.setAttribute('aria-selected',x===b));snippet()}));
$('#copySnip').onclick=()=>copy($('#snip').textContent,$('#copySnip'));
calc();

/* ---------- Token + privacy ---------- */
const ALLOC=[['Fair launch on Solana',50,'Bonding curve and open liquidity. No presale.','#f7931a'],['Grow rewards',25,'Paid to tree holders by ring weight over 4 years.','#ffc65a'],['Treasury',12,'Verifiers, audits, grants. 3-year vest, multisig.','#8fd0ff'],['Team',10,'1-year cliff, then 3-year vest.','#b8f0d8'],['Verifier security',3,'Staked by v2 verifiers, lost if they lie.','#d0704a']];
$('#alloc').innerHTML=ALLOC.map(([n,p,s,c])=>`<div class="row"><span>${n}</span><b>${p}%</b><span class="t"><i style="width:${p*2}%;background:${c}"></i></span><small>${s}</small></div>`).join('');
$('#privMsg').textContent=RC.buildMessage({btcAddress:'bc1p… (your address)',solanaWallet:'(your Solana wallet)',nonce:'8f41c2a09be37d15',issuedAt:'2026-12-18T16:00:00Z'});
}
