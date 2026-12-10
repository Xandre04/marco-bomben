// Giochi con le tele: puzzle, "di che tela è?", fai colare. Niente server: i record restano nel browser di chi gioca.
(function(){
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const $=id=>document.getElementById(id);
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const ic=n=>`<svg class="ic" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
const vib=ms=>navigator.vibrate&&navigator.vibrate(ms);
const shuffled=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
// memoria del browser: può non esserci (navigazione privata), il gioco funziona lo stesso
const store={get(k){try{return JSON.parse(localStorage.getItem('mb.'+k))}catch(e){return null}},set(k,v){try{localStorage.setItem('mb.'+k,JSON.stringify(v))}catch(e){}}};
const fmt=ms=>{const s=Math.floor(ms/1000);return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};

// le tele: titolo, formato, quanti dettagli ha
const T=["Opera I","Homework","Opera III","Cornicette disobbedienti","Opera V","Opera VI","Opera VII","Opera VIII","Opera IX","Opera X","Opera XI","Opera XII","Magnum One of One"];
const works=T.map((t,i)=>({n:i+1,t,x:i===3?'webp':'jpg',det:[1,3,5,6].includes(i+1)?3:2}));
const thumb=n=>`img/opera${n}.${works[n-1].x}`,big=n=>`img/opera${n}-grande.${works[n-1].x}`;

// colore più acceso di una tela, per tingere la sezione
function glowOf(img){const c=document.createElement('canvas'),W=60,H=Math.round(60*img.naturalHeight/img.naturalWidth)||60;c.width=W;c.height=H;
 const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,W,H);let d;try{d=x.getImageData(0,0,W,H).data}catch(e){return null}
 let best=null,bs=-1;for(let i=0;i<d.length;i+=4*7){const r=d[i],g=d[i+1],b=d[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b),s=mx?(mx-mn)/mx*(mx/255):0;if(s>bs){bs=s;best=[r,g,b]}}
 return best&&bs>.25?`rgb(${best[0]},${best[1]},${best[2]})`:null}
function tint(sec,src){const im=new Image();im.onload=()=>{const g=glowOf(im);if(g)sec.style.setProperty('--glow',g)};im.src=src}

// schizzi di colore intorno a un riquadro
function splash(el,cols){if(!window.gsap||reduce)return;const r=el.getBoundingClientRect();
 for(let i=0;i<24;i++){const d=document.createElement('i');d.className='splat';const sz=gsap.utils.random(8,24);d.style.setProperty('--d',sz+'px');d.style.background=cols[i%cols.length];document.body.appendChild(d);
  const side=i%4,x0=side<2?r.left+Math.random()*r.width:(side===2?r.left:r.right),y0=side<2?(side?r.bottom:r.top):r.top+Math.random()*r.height,ang=Math.atan2(y0-(r.top+r.height/2),x0-(r.left+r.width/2)),dist=gsap.utils.random(30,110);
  gsap.fromTo(d,{x:x0,y:y0,scale:.3,opacity:1},{x:x0+Math.cos(ang)*dist,y:y0+Math.sin(ang)*dist,scale:1,duration:.55,ease:'power3.out',delay:.1+Math.random()*.15,onComplete:()=>gsap.to(d,{opacity:0,y:'+=14',duration:.35,delay:.25,onComplete:()=>d.remove()})})}}

/* ───────── 1 · il puzzle ───────── */
(function(){const sec=$('puzzle'),board=$('pz-board'),box=$('pz-box'),how=$('pz-how'),HOW=how.textContent,tmEl=$('pz-tm'),mvEl=$('pz-mv'),okEl=$('pz-ok'),recEl=$('pz-rec'),pick=$('pz-pick');
 // solo tele fotografate dritte; cr = quanto togliere ai lati [su,destra,giù,sinistra] per non avere muro o cornice
 const pool=[{n:5,cr:[0,0,.016,0]},{n:6},{n:1,cr:[0,.012,0,0]},{n:7},{n:2,cr:[0,.012,0,0]},{n:3}].map(o=>({...o,cr:o.cr||[0,0,0,0]}));
 let N=3,pi=0,img=null,ratio=1,tiles=[],pos=[],moves=0,sel=null,won=true,t0=0,tick=0,first=true;
 pool.forEach((o,i)=>{const b=document.createElement('button');b.type='button';b.style.setProperty('--th',`url("${thumb(o.n)}")`);b.setAttribute('aria-label',works[o.n-1].t);b.setAttribute('aria-pressed',i===0);b.onclick=()=>{pick.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));load(i)};pick.appendChild(b)});
 function fit(){if(!img)return;const mob=matchMedia('(max-width:900px)').matches,W=box.clientWidth,H=mob?Math.min(innerHeight*.62,W/ratio):box.clientHeight;
  let w=W,h=W/ratio;if(h>H){h=H;w=H*ratio}w=Math.floor(w);h=Math.floor(h);board.style.setProperty('--bw',w+'px');board.style.setProperty('--bh',h+'px');if(mob)box.style.height=h+'px';
  const [ct,cr,cb,cl]=pool[pi].cr,iw=w/(1-cl-cr),ih=h/(1-ct-cb);board.style.setProperty('--iw',iw+'px');board.style.setProperty('--ih',ih+'px');board.style.setProperty('--ox',cl*iw+'px');board.style.setProperty('--oy',ct*ih+'px')}
 const place=(t,cell)=>{t.style.setProperty('--c',cell%N);t.style.setProperty('--r',Math.floor(cell/N))};
 const okCount=()=>pos.filter((c,k)=>c===k).length;
 const recKey=()=>`pz.${pool[pi].n}.${N}`;
 const showRec=()=>{const r=store.get(recKey());recEl.innerHTML=r?`Il tuo record su questa tela, ${N}×${N}: <b>${fmt(r.ms)}</b> in ${r.mv} mosse`:`Nessun record ancora su questa tela, ${N}×${N}.`};
 const stat=()=>{mvEl.textContent=moves;okEl.textContent=`${okCount()}/${N*N}`};
 const stopClock=()=>{cancelAnimationFrame(tick);tick=0};
 const runClock=()=>{tmEl.textContent=fmt(performance.now()-t0);tick=requestAnimationFrame(runClock)};
 // contorno di un pezzo: lato piatto, linguetta in fuori (1) o tacca in dentro (-1)
 const BUMP=[[.40,0,.43,.04,.42,.08],[.40,.14,.33,.25,.50,.25],[.67,.25,.60,.14,.58,.08]];
 function shape(sd){const P=[[25,25],[125,25],[125,125],[25,125]],Nn=[[0,-1],[1,0],[0,1],[-1,0]];let d='M25 25';
  for(let e=0;e<4;e++){const [x0,y0]=P[e],[x1,y1]=P[(e+1)%4],[nx,ny]=Nn[e],s=sd[e],pt=(t,o)=>`${(x0+(x1-x0)*t+nx*o*100*s).toFixed(1)} ${(y0+(y1-y0)*t+ny*o*100*s).toFixed(1)}`;
   if(!s){d+=` L${x1} ${y1}`;continue}d+=` L${pt(.34,0)}`;BUMP.forEach(b=>d+=` C${pt(b[0],b[1])} ${pt(b[2],b[3])} ${pt(b[4],b[5])}`);d+=` C${pt(.57,.04)} ${pt(.60,0)} ${pt(.66,0)} L${x1} ${y1}`}
  return d+'Z'}
 function build(){board.innerHTML='<div class="pz-ghost" aria-hidden="true"></div><div class="pz-sheen" aria-hidden="true"></div>';board.style.setProperty('--n',N);board.classList.remove('won');won=true;sel=null;moves=0;tiles=[];pos=[];stopClock();tmEl.textContent='0:00';how.textContent=HOW;
  const H=[],V=[],flip=()=>Math.random()<.5?1:-1;for(let k=0;k<N*N;k++){H.push(flip());V.push(flip())}
  for(let k=0;k<N*N;k++){const c=k%N,r=Math.floor(k/N),t=document.createElement('button');t.type='button';t.className='pz-t';t.setAttribute('aria-label',`Pezzo ${k+1}`);
   const sides=[r?-H[k-N]:0,c<N-1?V[k]:0,r<N-1?H[k]:0,c?-V[k-1]:0];
   t.innerHTML='<i aria-hidden="true"></i><b aria-hidden="true"></b>';t.style.setProperty('--pc',c);t.style.setProperty('--pr',r);
   t.style.setProperty('--sh',`url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 150 150' preserveAspectRatio='none'><path d='${shape(sides)}'/></svg>`)}")`);place(t,k);pos.push(k);tiles.push(t);board.appendChild(t);bind(t,k)}stat();showRec()}
 function shuffle(){if(!tiles.length)return;const n=N*N;let p;
  do{p=shuffled([...Array(n).keys()])}while(p.filter((c,k)=>c===k).length>Math.floor(n/8));
  board.classList.remove('won');won=false;moves=0;sel&&sel.classList.remove('sel');sel=null;how.textContent=HOW;stopClock();tmEl.textContent='0:00';t0=0;
  tiles.forEach((t,k)=>{t.style.transitionDelay=reduce?'0s':(Math.random()*.25).toFixed(2)+'s';pos[k]=p[k];place(t,p[k])});setTimeout(()=>tiles.forEach(t=>t.style.transitionDelay=''),700);stat()}
 function swapCells(a,b){if(a===b||won)return;if(!t0){t0=performance.now();runClock()}
  const ka=pos.indexOf(a),kb=pos.indexOf(b);pos[ka]=b;pos[kb]=a;place(tiles[ka],b);place(tiles[kb],a);moves++;
  let hit=0;[ka,kb].forEach(k=>{if(pos[k]===k){hit=1;const t=tiles[k];t.classList.remove('ok');void t.offsetWidth;t.classList.add('ok')}});vib(hit?[6,40,10]:6);stat();
  if(okCount()===N*N)setTimeout(win,380)}
 function win(){won=true;const ms=performance.now()-t0;stopClock();tmEl.textContent=fmt(ms);board.classList.add('won');sel=null;vib([10,60,20,60,30]);
  const old=store.get(recKey()),rec=!old||ms<old.ms;if(rec)store.set(recKey(),{ms:Math.round(ms),mv:moves});
  how.textContent=`Fatta in ${fmt(ms)} e ${moves} ${moves===1?'mossa':'mosse'}.${rec&&old?' Nuovo record!':''} Mescola per riprovare, o scegli un’altra tela.`;showRec();
  splash(board,[getComputedStyle(sec).getPropertyValue('--glow').trim()||'#ff2e88','#fff','#ff2e88'])}
 function bind(t,k){let st=null,drag=false,over=null;
  const cellAt=(x,y)=>{const r=board.getBoundingClientRect();if(x<r.left||x>r.right||y<r.top||y>r.bottom)return -1;return Math.min(N-1,Math.floor((y-r.top)/r.height*N))*N+Math.min(N-1,Math.floor((x-r.left)/r.width*N))};
  t.addEventListener('pointerdown',e=>{if(won||e.button>0)return;st={x:e.clientX,y:e.clientY};drag=false;t.setPointerCapture(e.pointerId)});
  t.addEventListener('pointermove',e=>{if(!st)return;const dx=e.clientX-st.x,dy=e.clientY-st.y;if(!drag&&Math.hypot(dx,dy)<7)return;
   if(!drag){drag=true;t.classList.add('drag');sel&&sel.classList.remove('sel');sel=null}
   const tw=board.clientWidth/N,th=board.clientHeight/N,c=pos[k];t.style.transform=`translate(${(c%N-.25)*tw+dx}px,${(Math.floor(c/N)-.25)*th+dy}px) scale(1.06)`;
   const cell=cellAt(e.clientX,e.clientY),o=cell>=0&&cell!==pos[k]?tiles[pos.indexOf(cell)]:null;if(o!==over){over&&over.classList.remove('over');over=o;o&&o.classList.add('over')}});
  const end=e=>{if(!st)return;const wasDrag=drag;st=null;drag=false;over&&over.classList.remove('over');over=null;
   if(wasDrag){const cell=e.type==='pointerup'?cellAt(e.clientX,e.clientY):-1;t.classList.remove('drag');t.style.transform='';if(cell>=0)swapCells(pos[k],cell);return}
   if(e.type==='pointerup')tap()};
  const tap=()=>{if(won)return;if(!sel){sel=t;t.classList.add('sel');vib(4);return}if(sel===t){t.classList.remove('sel');sel=null;return}
   const other=tiles.indexOf(sel);sel.classList.remove('sel');sel=null;swapCells(pos[other],pos[k])};
  t.addEventListener('pointerup',end);t.addEventListener('pointercancel',end);
  t.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tap()}});
  t.addEventListener('click',e=>{if(e.detail===0)return;e.preventDefault()})}
 function load(i){pi=i;const o=pool[pi],src=big(o.n),im=new Image();$('pz-name').textContent=works[o.n-1].t;
  im.onload=()=>{img=im;const [ct,cr,cb,cl]=o.cr;ratio=im.naturalWidth*(1-cl-cr)/(im.naturalHeight*(1-ct-cb));board.style.setProperty('--img',`url("${src}")`);fit();build();board.setAttribute('aria-label',`Puzzle di ${works[o.n-1].t}, ${N*N} pezzi`);
   const g=glowOf(im);if(g)sec.style.setProperty('--glow',g);if(!first)setTimeout(shuffle,reduce?0:650)};im.src=src}
 $('pz-mix').onclick=shuffle;
 sec.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{N=+b.dataset.n;sec.querySelectorAll('.seg button').forEach(x=>x.setAttribute('aria-pressed',x===b));build();setTimeout(shuffle,reduce?0:350)});
 const pk=$('pz-peek'),peek=v=>e=>{e.preventDefault();board.classList.toggle('spia',v)};
 pk.addEventListener('pointerdown',peek(true));['pointerup','pointerleave','pointercancel'].forEach(ev=>pk.addEventListener(ev,peek(false)));
 pk.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter')board.classList.add('spia')});pk.addEventListener('keyup',()=>board.classList.remove('spia'));pk.addEventListener('contextmenu',e=>e.preventDefault());
 addEventListener('resize',()=>requestAnimationFrame(fit));
 load(0);
 // la tela arriva intera e si rompe in pezzi quando la guardi
 new IntersectionObserver((es,io)=>{if(!es[0].isIntersecting)return;io.disconnect();const go=()=>{if(!tiles.length)return setTimeout(go,200);first=false;if(won&&!moves)shuffle()};setTimeout(go,reduce?0:500)},{threshold:.35}).observe(board);
})();

/* ───────── 2 · di che tela è? ───────── */
(function(){const sec=$('dettaglio'),shot=$('qz-shot'),im=$('qz-img'),opts=$('qz-opts'),nEl=$('qz-n'),scEl=$('qz-sc'),stEl=$('qz-st'),dots=$('qz-dots'),recEl=$('qz-rec'),boxEl=$('qz-box');
 // solo le sette tele fotografate dritte e intere: le altre (muro intorno, foto storte, la bottiglia) si riconoscono male
 const QW=works.slice(0,7),ROUNDS=10;let rounds=[],r=0,score=0,streak=0,best=0;
 const showRec=()=>{const b=store.get('qz.best');recEl.innerHTML=b!=null?`Il tuo record: <b>${b}/${ROUNDS}</b>`:''};
 function start(){rounds=shuffled(QW.flatMap(w=>Array.from({length:w.det},(_,i)=>({n:w.n,k:i+1,res:null})))).slice(0,ROUNDS);r=0;score=0;streak=0;best=0;
  boxEl.innerHTML='';boxEl.append(shot,opts);dots.innerHTML=rounds.map(()=>'<i></i>').join('');scEl.textContent=0;stEl.textContent=0;showRec();show()}
 function show(){const q=rounds[r];nEl.textContent=`${r+1} di ${ROUNDS}`;[...dots.children].forEach((d,i)=>d.classList.toggle('now',i===r));
  im.classList.remove('in');im.style.opacity=0;const src=`img/opera${q.n}-dettaglio${q.k}.jpg`,pre=new Image();
  pre.onload=()=>{im.src=src;im.alt=`Un dettaglio da vicino di una tela di Marco`;void im.offsetWidth;im.style.opacity=1;im.classList.add('in')};pre.src=src;tint(sec,src);
  // la prossima la scarico già
  const nx=rounds[r+1];if(nx)new Image().src=`img/opera${nx.n}-dettaglio${nx.k}.jpg`;
  const choices=shuffled([q.n,...shuffled(QW.filter(w=>w.n!==q.n)).slice(0,3).map(w=>w.n)]);
  opts.removeAttribute('aria-busy');opts.innerHTML='';
  choices.forEach(n=>{const b=document.createElement('button');b.type='button';b.innerHTML=`<img src="${thumb(n)}" alt="" loading="lazy"><span>${works[n-1].t}</span>`;b.onclick=()=>answer(b,n);b.dataset.n=n;opts.appendChild(b)})}
 function answer(b,n){const q=rounds[r];if(q.res!==null)return;const ok=n===q.n;q.res=ok;opts.setAttribute('aria-busy','true');
  if(ok){score++;streak++;best=Math.max(best,streak);b.classList.add('yes');vib([8,40,12]);splash(b,['#fff',getComputedStyle(sec).getPropertyValue('--glow').trim()||'#ff2e88'])}
  else{streak=0;b.classList.add('no');opts.querySelector(`[data-n="${q.n}"]`).classList.add('yes');vib(30)}
  dots.children[r].classList.add(ok?'y':'n');scEl.textContent=score;stEl.textContent=streak;
  im.classList.remove('in');im.style.transform='scale(1)';
  setTimeout(()=>{im.style.transform='';r++;r<ROUNDS?show():end()},ok?1000:1700)}
 function end(){const old=store.get('qz.best'),rec=old==null||score>old;if(rec)store.set('qz.best',score);
  const msg=score===ROUNDS?'Tutte e dieci. Le conosci meglio di Marco.':score>=7?'Occhio allenato: le tele le hai guardate davvero.':score>=4?'Non male. Un giro in più tra le opere e ci arrivi.':'Le tele da vicino ingannano. Riguardale e riprova.';
  boxEl.innerHTML=`<div class="qz-end"><span class="big">${score}/${ROUNDS}</span><p>${msg}${rec&&old!=null?' Nuovo record!':''}</p><div class="acts"><button class="go" type="button" id="qz-again">${ic('rotate')} Gioca ancora</button><a class="pill" href="./#opere" style="color:#fff">Riguarda le opere ${ic('arrow-up-right')}</a></div></div>`;
  $('qz-again').onclick=start;showRec();[...dots.children].forEach(d=>d.classList.remove('now'))}
 start();
})();

/* ───────── 3 · fai colare ───────── */
(function(){const sec=$('colare'),box=$('dr-box'),cv=$('dr'),hint=$('dr-hint'),sw=$('dr-sw');
 const COLS=['#ff2e88','#2f7cff','#ffcc1f','#18c08a','#ff6a1f','#8a3cff','#0a0a0a','#ffffff'];
 let col=COLS[0],size=22,dpr=1,ctx=null,drips=[],down=null,raf=0,last=0,painted=false;
 COLS.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.style.setProperty('--c',c);b.setAttribute('aria-label',['Rosa','Blu','Giallo','Verde','Arancio','Viola','Nero','Bianco'][i]);b.setAttribute('aria-pressed',i===0);
  b.onclick=()=>{col=c;sw.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));if(c!=='#ffffff'&&c!=='#0a0a0a')sec.style.setProperty('--glow',c)};sw.appendChild(b)});
 $('dr-size').querySelectorAll('button').forEach(b=>b.onclick=()=>{size=+b.dataset.s;$('dr-size').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b))});
 function size2(){const r=box.getBoundingClientRect(),nd=Math.min(devicePixelRatio||1,2),w=Math.round(r.width*nd),h=Math.round(r.height*nd);if(cv.width===w&&cv.height===h)return;
  let keep=null;if(ctx&&cv.width){keep=document.createElement('canvas');keep.width=cv.width;keep.height=cv.height;keep.getContext('2d').drawImage(cv,0,0)}
  cv.width=w;cv.height=h;dpr=nd;ctx=cv.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);if(keep)ctx.drawImage(keep,0,0,w,h);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.lineCap='round';ctx.lineJoin='round'}
 const pt=e=>{const r=cv.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
 // spruzzo intorno al tratto, come la bomboletta
 function spray(x,y,w){ctx.fillStyle=col;for(let i=0;i<Math.ceil(w/3);i++){const a=Math.random()*Math.PI*2,d=w*.5+Math.random()*w*.9,s=Math.random()*1.6+.3;ctx.globalAlpha=.25+Math.random()*.4;ctx.beginPath();ctx.arc(x+Math.cos(a)*d,y+Math.sin(a)*d,s,0,Math.PI*2);ctx.fill()}ctx.globalAlpha=1}
 function stroke(a,b,w){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();spray(b.x,b.y,w)}
 const drip=(x,y,w)=>{if(drips.length>80)return;drips.push({x:x+(Math.random()-.5)*w*.4,y,w:Math.max(2.5,w*(.28+Math.random()*.3)),v:60+Math.random()*90,left:40+Math.random()*Math.min(260,w*9),col});loop()};
 function step(t){const dt=Math.min(.05,(t-(last||t))/1000);last=t;
  // colore fermo sotto il dito: si carica e poi parte una goccia grossa
  if(down){down.load+=dt*(1-clamp(down.speed/600));down.speed*=.85;if(down.load>.45){down.load=0;drip(down.p.x,down.p.y+size*.3,size*1.5)}}
  drips=drips.filter(d=>{const dy=Math.min(d.left,d.v*dt);if(dy>0){ctx.strokeStyle=d.col;ctx.lineWidth=d.w;ctx.beginPath();ctx.moveTo(d.x,d.y);ctx.lineTo(d.x,d.y+dy);ctx.stroke();d.y+=dy;d.left-=dy;d.v*=Math.pow(.55,dt);d.w*=Math.pow(.9,dt)}
   if(d.left<=0||d.v<6){ctx.fillStyle=d.col;ctx.beginPath();ctx.ellipse(d.x,d.y,d.w*.72,d.w*.9,0,0,Math.PI*2);ctx.fill();return false}return true});
  raf=down||drips.length?requestAnimationFrame(step):0;if(!raf)last=0}
 const loop=()=>{if(!raf)raf=requestAnimationFrame(step)};
 cv.addEventListener('pointerdown',e=>{if(e.button>0)return;e.preventDefault();cv.setPointerCapture(e.pointerId);size2();const p=pt(e),w=size*(e.pressure&&e.pointerType==='pen'?.5+e.pressure:1);
  down={p,w,load:0,speed:0};stroke(p,p,w);if(!painted){painted=true;hint.classList.add('off')}loop()});
 cv.addEventListener('pointermove',e=>{if(!down)return;const p=pt(e),dist=Math.hypot(p.x-down.p.x,p.y-down.p.y),w=size*(e.pressure&&e.pointerType==='pen'?.5+e.pressure:1);
  stroke(down.p,p,w);down.speed=Math.max(down.speed,dist*60);if(Math.random()<dist*w/2600)drip(p.x,p.y+w*.3,w);down.p=p;down.w=w});
 const up=()=>{if(!down)return;if(Math.random()<.6)drip(down.p.x,down.p.y+down.w*.3,down.w);down=null};
 cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
 $('dr-new').onclick=()=>{drips=[];ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#fff';ctx.fillRect(0,0,cv.width,cv.height);ctx.restore();painted=false;hint.classList.remove('off')};
 $('dr-save').onclick=()=>cv.toBlob(b=>{if(!b)return;const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='la-mia-colatura.png';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000)},'image/png');
 addEventListener('resize',()=>requestAnimationFrame(size2));size2();
})();
})();
