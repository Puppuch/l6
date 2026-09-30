(() => {
  'use strict';
  const SOURCES=["assets/cars/01_frontal.webp","assets/cars/02_frontal_izquierda.webp","assets/cars/03_lateral_izquierdo.webp","assets/cars/04_trasera_izquierda.webp","assets/cars/05_trasera.webp","assets/cars/06_trasera_derecha.webp","assets/cars/07_lateral_derecho.webp","assets/cars/08_frontal_derecha.webp"];
  const STITCH_SRC='assets/characters/stitch.webp';
  const LAIA_SRC='assets/characters/laia-v45.png';
  const LAIA_RUN_SRC='assets/characters/laia-run-v45.png';
  const LAIA_BUST_SRC='assets/characters/laia-bust-v45.png';
  const CAT_SRC='assets/characters/gato.webp';
  const $=s=>document.querySelector(s), canvas=$('#road'), ctx=canvas.getContext('2d');
  let sprites=SOURCES.map(src=>Object.assign(new Image(),{src}));
  let stitchImg=Object.assign(new Image(),{src:STITCH_SRC}),laiaImg=Object.assign(new Image(),{src:LAIA_SRC}),laiaRunImg=Object.assign(new Image(),{src:LAIA_RUN_SRC}),laiaBustImg=Object.assign(new Image(),{src:LAIA_BUST_SRC}),catImg=Object.assign(new Image(),{src:CAT_SRC}),heroSources=[];
  const ui={start:$('#start'),finish:$('#finish'),hud:$('.hud'),tires:$('#tireHud'),zone:$('#zone'),repair:$('#repair'),repairCount:$('#repairCount'),time:$('#time'),stitches:$('#stitches'),score:$('#score'),count:$('#countdown'),toast:$('#toast'),nudge:$('#nudge'),laia:$('#laiaPop'),laiaText:$('#laiaText'),laiaCanvas:$('#laiaCanvas')};
  let W=0,H=0,running=false,last=0,startAt=0,lastSpawn=0,carX=.5,targetX=.5,steer=0,score=0,stitches=0,hits=0,wheels=4,repair=0,combo=0,maxCombo=0,nearMisses=0,objects=[],roadOffset=0,shake=0,slowUntil=0,gameElapsed=0,roadCurve=0,lastZone=-1,dangerSaid=false,specialSpawned=false,laiaTimer=0;
  let audio=null,muted=false,musicTimer=0,arrivalStarted=false;

  function resize(){
    const r=canvas.getBoundingClientRect(); W=480;H=Math.max(640,Math.round(480*r.height/r.width));
    canvas.width=W;canvas.height=H;ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=false;
  }
  addEventListener('resize',resize,{passive:true}); resize();

  function loaded(img){if(img.complete&&img.naturalWidth)return Promise.resolve();return new Promise(resolve=>{const done=()=>resolve();img.onload=done;img.onerror=done;setTimeout(done,1800)})}
  heroSources=SOURCES;$('#heroCar').src=heroSources[2];
  const assetPromise=Promise.all([...sprites,stitchImg,laiaImg,laiaRunImg,laiaBustImg,catImg].map(loaded));
  function updateTires(){document.querySelectorAll('.tire').forEach((el,i)=>el.classList.toggle('lost',i>=wheels))}
  function updateRepair(){ui.repair.hidden=wheels===4;ui.repairCount.textContent=`${repair}/8`}
  function showLaia(row,text,duration=1500){
    if(!laiaBustImg.naturalWidth)return;clearInterval(laiaTimer);ui.laia.hidden=false;ui.laiaText.textContent=text;const lc=ui.laiaCanvas.getContext('2d');lc.imageSmoothingEnabled=false;let frame=0;
    const draw=()=>{const cw=ui.laiaCanvas.width,ch=ui.laiaCanvas.height;lc.clearRect(0,0,cw,ch);const bounce=row===3?Math.sin(frame*.9)*2:0,wobble=row===2?Math.sin(frame*1.7)*2:0;lc.save();lc.translate(Math.round(wobble),Math.round(-bounce));lc.drawImage(laiaBustImg,2,2,cw-4,ch-4);lc.restore();frame++};draw();laiaTimer=setInterval(draw,145);setTimeout(()=>{clearInterval(laiaTimer);ui.laia.hidden=true},duration);
  }
  let catFrame=0;
  function drawCatCanvas(c,staticPose=false){if(!c)return;const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.clearRect(0,0,c.width,c.height);if(!catImg.naturalWidth)return;const bounce=staticPose?0:Math.sin(catFrame*.8)*2,h=108,w=h*catImg.naturalWidth/catImg.naturalHeight;g.drawImage(catImg,(c.width-w)/2,2+Math.round(bounce),w,h)}
  function drawCatIntro(){drawCatCanvas($('#catIntro'));catFrame++}
  function drawCatFinish(){drawCatCanvas($('#catFinish'),true)}
  let laiaIntroFrame=0;
  function drawLaiaIntro(){const c=$('#laiaIntro'),g=c.getContext('2d');g.imageSmoothingEnabled=false;g.clearRect(0,0,c.width,c.height);if(!laiaImg.naturalWidth)return;const h=108,w=h*laiaImg.naturalWidth/laiaImg.naturalHeight;g.drawImage(laiaImg,(c.width-w)/2,2+Math.sin(laiaIntroFrame*.8)*2,w,h);laiaIntroFrame++}
  catImg.addEventListener('load',()=>{drawCatIntro();drawCatFinish()});laiaImg.addEventListener('load',drawLaiaIntro);setInterval(drawCatIntro,360);setInterval(drawLaiaIntro,420);

  function initAudio(){
    if(audio||muted)return; audio=new (window.AudioContext||window.webkitAudioContext)();
  }
  function tone(freq=.04,dur=.08,type='square',gain=.045,delay=0){
    if(!audio||muted)return; const t=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g).connect(audio.destination);o.start(t);o.stop(t+dur);
  }
  function collectSound(){tone(660,.08,'square',.04);tone(990,.12,'square',.035,.07)}
  function hitSound(){tone(95,.25,'sawtooth',.07);tone(62,.32,'square',.05,.04)}
  function startMusic(){
    clearInterval(musicTimer);let i=0;const notes=[262,330,392,523,392,330];
    musicTimer=setInterval(()=>{if(running){const note=notes[i++%notes.length];tone(note,.065,'triangle',.014);if(i%3===1)tone(note/2,.055,'sine',.004)}},420);
  }

  function zoneIndex(t){return t<12?0:t<27?1:t<43?2:t<55?3:4}
  function curveFor(t){if(t<8)return 0;if(t<18)return Math.sin((t-8)*.48)*.48;if(t<31)return Math.sin((t-18)*.36+1.4)*.72;if(t<47)return Math.sin((t-31)*.52)*.9;if(t<55)return Math.sin((t-47)*.62+2)*.62;return 0}
  function roadEdges(y){const p=Math.max(0,Math.min(1,y/H)),half=W*(.155+.215*p),bend=(1-p)*roadCurve*W*.18,center=W/2+bend;return [center-half,center+half]}
  function roadPoint(xn,y){const [l,r]=roadEdges(y);return l+(r-l)*xn}
// Pixel-art roadside sprites are drawn once, then reused at perspective-scaled sizes.
const sceneryCache=new Map();
function px(g,x,y,w,h,color){g.fillStyle=color;g.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h))}
function poly(g,points,color){g.fillStyle=color;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()}
function caption(g,s,x,y,size=8,color='#fff1c7'){g.fillStyle=color;g.font=`bold ${size}px Courier New`;g.textAlign='center';g.fillText(s,Math.round(x),Math.round(y))}
function pixelTree(g,x,y,scale=1){g.save();g.translate(x,y);g.scale(scale,scale);px(g,-5,-4,9,37,'#765342');px(g,-1,0,3,27,'#b38250');px(g,-13,-10,13,7,'#765342');px(g,1,-19,15,7,'#765342');const foliage=[[-22,-50,37,31,'#285d55'],[-32,-35,34,29,'#285d55'],[-7,-39,35,34,'#285d55'],[-20,-56,28,34,'#3c8963'],[-29,-34,28,21,'#51a16c'],[-5,-42,27,26,'#458d60'],[-17,-57,17,17,'#88ba69'],[-27,-32,16,10,'#80b96c'],[1,-39,13,12,'#6fb16c'],[-12,-19,14,9,'#69a968']];for(const r of foliage)px(g,...r);g.restore()}
function windowDetail(g,x,y,w,h){px(g,x-2,y-2,w+4,h+5,'#805b4e');px(g,x,y,w,h,'#254f63');px(g,x+2,y+2,w-4,h*.45,'#518d9e');poly(g,[[x+2,y+2],[x+w-3,y+2],[x+2,y+h-5]],'#85b5b4');px(g,x+w/2,y,2,h,'#f3d8ad');px(g,x,y+h*.55,w,2,'#e8cba3');px(g,x-3,y+h+1,w+6,3,'#fae5b6')}
function sceneryTile(kind,variant){const key=kind+':'+variant;if(sceneryCache.has(key))return sceneryCache.get(key);const tile=document.createElement('canvas');tile.width=140;tile.height=190;const g=tile.getContext('2d');g.imageSmoothingEnabled=false;
poly(g,[[11,170],[114,164],[139,182],[40,187]],'#203f4238');px(g,8,167,116,10,'#d8b184');px(g,8,175,116,3,'#967763');
if(kind==='urban'){
const colors=[['#ebb675','#c57c57','#a94f46'],['#df9872','#a96557','#854954'],['#86bab0','#578c8b','#476977'],['#d8c290','#ad9774','#7d7970']][variant%4];
poly(g,[[105,38],[125,48],[125,165],[105,170]],colors[2]);px(g,13,37,93,133,colors[0]);px(g,16,42,5,123,'#f5d2a0');px(g,98,39,5,128,colors[1]);
poly(g,[[8,37],[29,17],[107,17],[128,38],[104,46]],colors[2]);poly(g,[[8,37],[29,17],[103,17],[105,37]],'#c66c4f');for(let yy=23;yy<38;yy+=5)for(let xx=18;xx<102;xx+=11)px(g,xx+(yy%2)*4,yy,9,2,'#ed9971');px(g,10,37,100,5,'#ffe0a4');px(g,86,11,10,17,'#af7058');px(g,83,9,16,4,'#e5b086');
for(const wy of[54,91])for(const wx of[26,65]){windowDetail(g,wx,wy,23,24);if(variant%2===1){px(g,wx-4,wy+20,31,3,'#3c5360');for(let j=0;j<5;j++)px(g,wx-2+j*6,wy+20,1,9,'#3c5360');px(g,wx-5,wy+28,32,3,'#3c5360')}else{px(g,wx-4,wy+27,30,4,'#945841');for(let j=0;j<4;j++){px(g,wx+j*6,wy+24,4,5,'#3e7955');px(g,wx+j*6,wy+23,3,2,j%2?'#ffe398':'#c85270')}}}
px(g,22,132,35,36,'#2c5260');px(g,26,136,27,22,'#71a7aa');poly(g,[[27,137],[52,137],[27,151]],'#a6c8b7');px(g,29,151,7,6,'#eec47c');px(g,42,147,7,10,'#e8d7af');px(g,64,130,27,39,'#345767');px(g,68,135,19,23,'#78a9a9');px(g,81,158,3,3,'#f8d799');px(g,19,161,40,7,colors[1]);
const awning=variant%2?'#2f8b8f':'#bd4e66';poly(g,[[18,128],[93,128],[103,141],[10,141]],awning);for(let j=0;j<7;j++)poly(g,[[20+j*11,129],[25+j*11,129],[24+j*12,140],[16+j*12,140]],'#fff0ca');px(g,10,140,94,4,awning);px(g,20,118,75,10,'#294d59');caption(g,variant%2?'PAN Y CAFÉ':'CINCO MINUTITOS',57,126,7);px(g,111,61,9,19,'#3c5f69');px(g,111,96,9,19,'#3c5f69');
}else{
poly(g,[[108,70],[132,89],[132,166],[108,171]],'#456b76');px(g,12,72,97,99,'#6e979a');for(let j=0;j<12;j++)px(g,15+j*8,76,2,88,'#a1bab0');poly(g,[[7,74],[34,52],[115,52],[136,77],[109,84]],'#38566b');for(let j=0;j<9;j++)poly(g,[[14+j*11,72],[39+j*9,55],[44+j*9,55],[21+j*11,75]],'#5c7b86');px(g,8,74,102,6,'#c8d7c1');
px(g,24,119,65,52,'#294552');px(g,28,123,57,47,'#5f7e81');for(let j=0;j<7;j++)px(g,28,125+j*6,57,2,'#9eb5ad');px(g,24,169,66,6,'#dba34d');for(let j=0;j<7;j++)poly(g,[[25+j*9,169],[30+j*9,169],[26+j*9,175],[21+j*9,175]],'#3a4d51');
px(g,22,95,70,16,'#e9d5a4');caption(g,variant%2?'TORNILLOS PACO':'ALMACÉN 08',57,106,8,'#365564');px(g,96,129,10,42,'#315567');px(g,97,133,7,11,'#8ab2b3');px(g,109,93,17,9,'#214856');px(g,110,94,7,4,'#91b8b4');
if(variant%2){px(g,104,35,9,34,'#a26753');px(g,102,32,13,5,'#dcb788');px(g,105,44,7,4,'#d6ac8b')}else{px(g,102,155,14,17,'#315f70');px(g,100,154,18,3,'#81a5aa');px(g,101,167,16,2,'#81a5aa');px(g,3,154,18,20,'#ad7c4e');px(g,4,156,16,3,'#d6ad72');px(g,11,158,2,15,'#705b44')}
}
sceneryCache.set(key,tile);return tile}
function yard(g,x,y,s){g.save();g.translate(x,y);g.scale(s,s);poly(g,[[-54,-23],[20,-23],[37,-10],[-37,-10]],'#416879');px(g,-54,-22,74,28,'#517e83');for(let i=0;i<10;i++)px(g,-50+i*7,-18,2,21,'#83a8a5');px(g,-47,-48,54,26,'#ae7252');for(let i=0;i<7;i++)px(g,-42+i*7,-44,2,20,'#d7a67a');px(g,-54,5,74,3,'#314c5d');for(let i=0;i<6;i++)px(g,-52+i*15,5,2,24,'#718a89');px(g,-53,10,78,2,'#d1d6bc');px(g,-53,24,78,2,'#d1d6bc');for(let i=0;i<10;i++)poly(g,[[-51+i*8,12],[-49+i*8,12],[-36+i*8,24],[-38+i*8,24]],'#8ba09a');g.restore()}
function drawEnvironment(z){
const industrial=z>=2,horizon=Math.min(145,H*.18),progress=Math.min(1,gameElapsed/60),ground=['#aa9c86','#9e9685','#829093','#77878b','#6c7d82'][z];
const sky=['#173b58','#22516a','#347083','#57939b','#79adb0'];
for(let i=0;i<5;i++)px(ctx,0,i*horizon/5,W,Math.ceil(horizon/5)+1,sky[Math.min(4,i+(progress>.72?1:0))]);
px(ctx,0,horizon,W,H,ground);
for(let y=horizon;y<H;y+=22){const[l,r]=roadEdges(y);px(ctx,0,y,l,1,'#cbbb9f');px(ctx,r,y,W-r,1,'#cbbb9f');for(let xx=(Math.floor(y/22)%2)*16;xx<W;xx+=34)if(xx<l||xx>r)px(ctx,xx,y,1,22,'#cbbb9f')}
// Continuous pavement defines a street instead of isolated buildings on grass.
const[tl,tr]=roadEdges(horizon),[bl,br]=roadEdges(H);poly(ctx,[[tl-23,horizon],[bl-31,H],[bl,H],[tl,horizon]],'#dec69f');poly(ctx,[[tr,horizon],[br,H],[br+31,H],[tr+23,horizon]],'#dec69f');
// Stable perspective placement: each sprite is anchored to its pavement edge.
for(let side=0;side<2;side++)for(let i=0;i<8;i++){
const phase=((i*149+sceneryScroll*(side?1.01:1))%(H+280))-100,y=horizon+phase,p=Math.max(0,(y-horizon)/(H-horizon));if(y<horizon-50||y>H+220)continue;const[l,r]=roadEdges(y),scale=.46+p*.66,bw=140*scale,bh=190*scale,edge=side?r+17:l-17;
px(ctx,side?r+4:0,y-8,side?W-r-4:l-4,21,'#e0c49a');px(ctx,side?r+4:0,y+12,side?W-r-4:l-4,3,'#b29578');
if(i%4===3){if(industrial){yard(ctx,side?edge+36:edge-30,y-20,scale);px(ctx,side?edge+10:edge-27,y+12,19,9,'#d1b786')}else{px(ctx,side?edge+3:edge-47,y-33,45,38,'#748e65');px(ctx,side?edge+3:edge-47,y+4,45,3,'#e5ca9e');pixelTree(ctx,side?edge+24:edge-24,y-10,scale*1.05);px(ctx,side?edge+12:edge-34,y+15,22,4,'#987054');px(ctx,side?edge+15:edge-31,y+8,3,9,'#3b5963');px(ctx,side?edge+31:edge-15,y+8,3,9,'#3b5963')}}else{ctx.drawImage(sceneryTile(industrial?'industrial':'urban',(i+side)%4),Math.round(side?edge:edge-bw),Math.round(y-bh),Math.round(bw),Math.round(bh))}
if(i%3===0){const tx=side?r+11:l-11;px(ctx,tx,y-48*scale,3,49*scale,'#375963');px(ctx,tx-6,y-49*scale,13,4,'#f5df9a');px(ctx,tx-5,y-45*scale,11,3,'#6f9295')}
}
 // Distant skyline, dawn glow and industrial silhouettes establish each district.
 px(ctx,0,horizon-58,W,58,industrial?'#73969a':'#789da5');for(let i=0;i<12;i++){const xx=i*45-8,hh=24+(i*19)%53;px(ctx,xx,horizon-hh,37,hh,industrial?'#456b76':'#597e89');for(let wy=horizon-hh+7;wy<horizon-3;wy+=10)for(let wx=xx+5;wx<xx+34;wx+=10)px(ctx,wx,wy,4,5,(i+wy)%3?'#9bb9b5':'#f2cf82')}
 px(ctx,35,43,25,19,'#ffd37d');px(ctx,40,38,15,29,'#ffd37d');for(const [xx,yy]of[[90,51],[350,31]]){px(ctx,xx,yy,48,8,'#b9d0c7');px(ctx,xx+9,yy-5,24,7,'#b9d0c7')}
 if(industrial){for(let i=0;i<4;i++){const x=34+i*132;px(ctx,x,horizon-82-(i%2)*12,10,84+(i%2)*12,'#3b5b68');px(ctx,x-3,horizon-87-(i%2)*12,16,6,'#b4795f');px(ctx,x+18,horizon-48,46,48,'#527681')}}
 for(let i=0;i<9;i++)pixelTree(ctx,i*65-13,horizon+5,.4+(i%3)*.07);
 // District-specific street furniture breaks repetition and communicates progress without text.
 for(let i=0;i<4;i++){
   const y=horizon+((i*191+sceneryScroll*1.18)%(H-horizon+190)),p=Math.max(0,(y-horizon)/(H-horizon)),scale=.38+p*.72,[l,r]=roadEdges(y),side=i%2,x=side?r+18:l-18;
   ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(side?scale:-scale,scale);
   if(z===0){px(ctx,3,-27,20,25,'#315b66');px(ctx,6,-23,14,5,'#83b3b0');px(ctx,9,-15,8,11,'#183945');px(ctx,28,-15,9,15,'#b95858');px(ctx,30,-12,5,3,'#f0d795')}
   else if(z===1){px(ctx,5,-58,5,58,'#304c59');px(ctx,1,-59,24,6,'#f0cc72');px(ctx,4,-54,18,18,'#173946');px(ctx,9,-50,8,10,'#70d2d6');px(ctx,31,-36,34,4,'#d8c99d');px(ctx,34,-32,4,32,'#3a5962');px(ctx,59,-32,4,32,'#3a5962')}
   else if(z===2){px(ctx,3,-25,37,25,'#385965');for(let j=0;j<5;j++)px(ctx,6+j*7,-22,2,20,'#7fa19d');px(ctx,45,-17,15,17,'#b66f4f');px(ctx,47,-14,11,4,'#e7c687')}
   else if(z===3){for(let j=0;j<3;j++){px(ctx,5+j*18,-10-j*7,16,10,'#b37b48');px(ctx,7+j*18,-8-j*7,12,2,'#e0ae64')}poly(ctx,[[58,0],[65,-21],[72,0]],'#ef9c57');px(ctx,62,-14,7,4,'#fff0ba')}
   else{px(ctx,5,-40,5,40,'#314e59');px(ctx,0,-43,30,15,'#f3d487');caption(ctx,'P',15,-32,10,'#173946');px(ctx,41,-18,26,18,'#4d7478');px(ctx,45,-14,18,4,'#a8c3bc')}
   ctx.restore();
 }
}
let sceneryScroll=0;
function drawWorkGate(){const y=-30+Math.max(0,Math.min(1,(gameElapsed-55)/5))*H*.46,[l,r]=roadEdges(y+30);px(ctx,l-9,y,5,63,'#385764');px(ctx,r+4,y,5,63,'#385764');px(ctx,l-9,y,r-l+18,28,'#f6d994');px(ctx,l-5,y+4,r-l+10,20,'#327d80');caption(ctx,'TRABAJO · 06:00',W/2,y+18,12)}
function drawBackground(dt){
sceneryScroll+=dt*(performance.now()<slowUntil?85:160);const z=zoneIndex(gameElapsed);drawEnvironment(z);const horizon=Math.min(145,H*.18),[lt,rt]=roadEdges(horizon),[lb,rb]=roadEdges(H);
 poly(ctx,[[lt,horizon],[lb,H],[rb,H],[rt,horizon]],'#2a3b45');
 // Road depth and wear use sparse, deterministic pixel marks, not full-screen noise.
 poly(ctx,[[lt+4,horizon],[lb+10,H],[lb+29,H],[lt+13,horizon]],'#344954');poly(ctx,[[rt-14,horizon],[rb-29,H],[rb-10,H],[rt-4,horizon]],'#344954');
 ctx.strokeStyle='#e8d7a8';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(lt,horizon);ctx.lineTo(lb,H);ctx.moveTo(rt,horizon);ctx.lineTo(rb,H);ctx.stroke();
roadOffset=(roadOffset+dt*(performance.now()<slowUntil?180:290))%86;
for(let lane=1;lane<3;lane++)for(let y=horizon-85+roadOffset;y<H+50;y+=86){if(y<horizon)continue;const p=y/H;ctx.strokeStyle='#d6d9be';ctx.lineWidth=2+p*3;ctx.beginPath();ctx.moveTo(roadPoint(lane/3,y),y);ctx.lineTo(roadPoint(lane/3,y+27),y+27);ctx.stroke()}
for(let i=0;i<14;i++){const y=horizon+((i*57+sceneryScroll*1.6)%(H-horizon)),u=.12+((i*37)%73)/100;px(ctx,roadPoint(u,y),y,3+(i%3)*3,1,'#47606a')}
if(z===4)drawWorkGate();
}

// Encounter times describe when items reach the car, not when they spawn.
let itinerary=[],routeIndex=0,routeClock=0,graceUntil=0,visualSteer=0,turnView=0,feedback=[],goldCollected=0,paused=false,starting=false,keys=new Set(),quipsDone=new Set();
function createItinerary(mirror=false){
  const rows=[],flip=x=>mirror?1-x:x;
  const row=(at,safe,hazards=[],kind='stitch',section='barrio')=>{
    rows.push({at,x:flip(safe),kind,section,safe:flip(safe),variant:0});
    // Hazards cross slightly BEFORE their reward, so collecting marks a clear exit.
    hazards.forEach((x,i)=>rows.push({at:at-.24-i*.035,x:flip(x),kind:'nail',section,safe:flip(safe),variant:(Math.floor(at)+i)%3}));
  };
  let lastGap=.5;
  const gate=(at,safe,section)=>{
    const choices=[.22,.5,.78].filter(x=>x!==lastGap);
    safe=choices[Math.floor(Math.random()*choices.length)];lastGap=safe;
    const hazards=[.22,.5,.78].filter(x=>Math.abs(x-safe)>.01).map(x=>x+Math.sign(safe-x)*.035);
    row(at,safe,hazards,'stitch',section);
  };
  // Learn the line; no cross-road demands at the start.
  [4.5,5.6,6.7].forEach(at=>row(at,.5,at===5.6?[.2]:[]));
  [7.6,8.6,9.6,10.6,11.6,12.6].forEach(at=>gate(at,0,'barrio'));
  // A readable breath with collectibles still flowing, not an empty road.
  [14.2,15.4,16.6].forEach(at=>row(at,.5,[.82],'stitch','avenida'));
  [17.8,18.65,19.5,20.35,21.2,22.05].forEach(at=>gate(at,0,'curvas'));
  // Safe left lane throughout. The right-hand chain is optional, for the gold.
  [24,25.2,26.4].forEach(at=>row(at,.22,[.52],'stitch','desvio'));
  rows.push({at:24.1,x:flip(.8),kind:'stitch',safe:flip(.22),section:'desvio',variant:0});
  rows.push({at:25.3,x:flip(.8),kind:'gold',safe:flip(.22),section:'desvio',variant:0});
  rows.push({at:26.5,x:flip(.8),kind:'stitch',safe:flip(.22),section:'desvio',variant:0});
  // Transition back to the centre; one clear lane through the loading area.
  [28.2,29.05,29.9,30.75].forEach(at=>gate(at,0,'poligono'));
  [32.5,33.7,34.9].forEach(at=>row(at,.5,[.18],'stitch','poligono'));
  [36,36.8,37.6,38.4,39.2,40,40.8].forEach(at=>gate(at,0,'carga'));
  // A second optional gold, mirrored relative to the first detour.
  [43,44.3,45.6].forEach(at=>row(at,.78,[.48],'stitch','desvio'));
  rows.push({at:43.1,x:flip(.2),kind:'stitch',safe:flip(.78),section:'desvio',variant:0});
  rows.push({at:44.4,x:flip(.2),kind:'gold',safe:flip(.78),section:'desvio',variant:0});
  rows.push({at:45.7,x:flip(.2),kind:'stitch',safe:flip(.78),section:'desvio',variant:0});
  // Last manoeuvres, then a short run into the gate with rewards to the finish.
  [47.2,48,48.8,49.6,50.4,51.2,52,52.8,53.6,54.4,55.2,56].forEach(at=>gate(at,0,'llegada'));
  [57.6,58.6].forEach(at=>row(at,.5,[],'stitch','llegada'));
  // Tráfico lento: el intermitente avisa antes de cada cambio de carril.
  rows.push({at:14.7,x:flip(.22),startX:flip(.22),endX:flip(.22),kind:'traffic',vehicle:'car',section:'avenida',variant:0});
  rows.push({at:27.4,x:flip(.22),startX:flip(.22),endX:flip(.50),kind:'traffic',vehicle:'van',section:'poligono',variant:1});
  rows.push({at:42.0,x:flip(.78),startX:flip(.78),endX:flip(.50),kind:'traffic',vehicle:'car',section:'carga',variant:2});
  rows.push({at:46.4,x:flip(.50),startX:flip(.50),endX:flip(.50),kind:'traffic',vehicle:'van',section:'llegada',variant:3});
  return rows.sort((a,b)=>a.at-b.at);
}
function resetRoute(){itinerary=createItinerary(Math.random()<.5);routeIndex=0;routeClock=0;graceUntil=0;visualSteer=0;turnView=0;feedback=[];goldCollected=0;paused=false;arrivalStarted=false;keys.clear();quipsDone.clear();sceneryScroll=0;roadOffset=0;}
function spawn(elapsed){
  while(routeIndex<itinerary.length&&itinerary[routeIndex].at-routeClock<4.8){
    const e=itinerary[routeIndex++],speed=e.kind==='traffic'?.22:e.at<7?.29:e.at<27?.44:.52;objects.push({...e,y:H*.79+(routeClock-e.at)*H*speed,speed,bob:e.variant+.2,hit:false,near:false});
  }
}
function carShape(){const w=W*.285,img=sprites[4],h=img.naturalWidth?w*img.naturalHeight/img.naturalWidth:w*.72;return{x:roadPoint(carX,H*.79),y:H*.79,w,h,halfW:w*.32,halfH:h*.22}}
function contact(o,car){const p=objectXY(o),rx=o.kind==='traffic'?o.s*.42:o.kind==='nail'?o.s*(Math.floor(o.bob)%3===2?.43:.30):o.s*.38,ry=o.kind==='traffic'?o.s*.50:o.kind==='nail'?o.s*.34:o.s*.38;return Math.abs(p.x-car.x)<car.halfW+rx&&Math.abs(p.y-car.y)<car.halfH+ry}
function pulse(kind,x=carX){feedback.push({kind,x,age:0,life:kind==='coin'?.32:1.1})}
function collectItem(o){
  stitches++;combo++;maxCombo=Math.max(maxCombo,combo);const mult=combo>=10?5:combo>=6?3:combo>=3?2:1;
  score+=(o.kind==='gold'?500:100)*mult;collectSound();pulse(o.kind==='gold'?'gold':'coin');if(o.kind==='gold'){goldCollected++;tone(1320,.16,'triangle',.05,.1)}
  if(wheels<4){repair++;if(repair>=8){repair-=8;wheels++;pulse('repair');tone(520,.12,'square',.04);tone(780,.2,'square',.04,.1)}updateTires();updateRepair()}
}
function puncture(){
  if(gameElapsed<graceUntil)return false;
  if(wheels===4)repair=0;hits++;wheels--;combo=0;score=Math.max(0,score-75);graceUntil=gameElapsed+1.25;
  slowUntil=performance.now()+700;shake=9;hitSound();updateTires();updateRepair();pulse('hit');if(navigator.vibrate)navigator.vibrate(40);
  if(wheels<=0)endGame(true);return true;
}
function drawObjects(dt,elapsed){
  const horizon=Math.min(145,H*.18);ctx.save();ctx.beginPath();ctx.rect(0,horizon,W,H);ctx.clip();
  for(const o of objects){o.y=H*.79+(routeClock-o.at)*H*o.speed;if(o.kind==='traffic'&&o.startX!==o.endX){const move=Math.max(0,Math.min(1,(routeClock-(o.at-1.9))/1.5));o.x=o.startX+(o.endX-o.startX)*(move*move*(3-2*move));o.blink=move<.83}const depth=Math.max(0,o.y/(H*.79)),perspective=o.kind==='traffic'?.42+depth*.58:.20+depth;o.s=(o.kind==='traffic'?(o.vehicle==='van'?72:64):o.kind==='nail'?32:o.kind==='gold'?52:37)*perspective;if(o.y<0)continue;const p=objectXY(o);ctx.globalAlpha=o.kind==='traffic'?Math.min(1,.45+depth*1.9):1;if(o.kind==='nail')drawNails(p.x,p.y,o.s,Math.floor(o.bob)%3);else if(o.kind==='traffic')drawTraffic(p.x,p.y,o.s,o);else drawStitch(p.x,p.y,o.s,o)}ctx.globalAlpha=1;ctx.restore();
  const car=carShape();for(const o of objects){if(o.hit)continue;const p=objectXY(o),hazard=o.kind==='nail'||o.kind==='traffic';if(contact(o,car)){o.hit=true;if(hazard){puncture();if(o.kind==='traffic'){shake=13;tone(145,.16,'square',.06)}if(!running)return}else collectItem(o)}else if(hazard&&!o.near&&p.y>car.y+car.halfH+o.s*.4){o.near=true;if(Math.abs(p.x-car.x)<car.halfW+o.s*.3+12){nearMisses++;score+=50;pulse('near')}}}
  objects=objects.filter(o=>!o.hit&&o.y<H+100);ui.stitches.textContent=stitches;ui.score.textContent=score.toLocaleString('es-ES');$('#comboLabel').textContent=combo>=3?`RACHA ×${combo>=10?5:combo>=6?3:2}`:'PUNTOS';
}
function drawCar(){
  const shape=carShape();const targetTurn=Math.max(-1,Math.min(1,steer));visualSteer+=(targetTurn-visualSteer)*.22;
  if(Math.abs(visualSteer)>.35)turnView=Math.sign(visualSteer);else if(Math.abs(visualSteer)<.12)turnView=0;
  const img=sprites[turnView?3:4],h=img.naturalWidth?shape.w*img.naturalHeight/img.naturalWidth:shape.h;
  const suspension=Math.sin(performance.now()/95)*1.15+(performance.now()<slowUntil?Math.sin(performance.now()/28)*2.2:0);
  ctx.save();ctx.translate(Math.round(shape.x),Math.round(shape.y+suspension+(shake?(Math.random()-.5)*shake:0)));ctx.rotate(visualSteer*.055);if(turnView>0)ctx.scale(-1,1);
  ctx.fillStyle='#06192372';ctx.fillRect(-shape.w*.43,h*.23,shape.w*.86,9);ctx.fillStyle='#7bdce520';ctx.fillRect(-shape.w*.31,h*.29,shape.w*.62,3);
  if(Math.abs(visualSteer)>.52){const dir=Math.sign(visualSteer);ctx.fillStyle='#c6d9cc66';for(let i=0;i<3;i++)ctx.fillRect(-dir*shape.w*(.12+i*.09),h*.32+i*3,5+i*3,2)}
  if(gameElapsed<graceUntil&&Math.floor(gameElapsed*12)%2)ctx.globalAlpha=.55;
  if(img.naturalWidth)ctx.drawImage(img,-shape.w/2,-h/2,shape.w,h);ctx.restore();shake*=.84;if(shake<.3)shake=0;
}
function drawFeedback(dt){
  for(const e of feedback){e.age+=dt;const x=roadPoint(e.x,H*.79),y=H*.79-65;
    if(e.kind==='coin'||e.kind==='near'){ctx.globalAlpha=Math.max(0,1-e.age/e.life);for(let i=0;i<8;i++){const a=i*Math.PI/4+(e.kind==='coin'?e.age*5:0),d=e.age*(e.kind==='coin'?105:72);px(ctx,x+Math.cos(a)*d,y+Math.sin(a)*d*.62,3+(i%2)*2,3+(i%2)*2,e.kind==='coin'?(i%2?'#79e5eb':'#ff8bb2'):'#d4eee1')}ctx.globalAlpha=1}
    else{const label=e.kind==='hit'?'−1 RUEDA':e.kind==='repair'?'+1 RUEDA':'STITCH DORADO';const bx=Math.max(70,Math.min(W-70,x)),accent=e.kind==='hit'?'#ff806d':'#ffd56c';px(ctx,bx-68,y-29,136,34,'#0c2939ef');px(ctx,bx-68,y-29,136,3,accent);caption(ctx,label,bx,y-7,13,accent);if(e.kind==='hit'){for(let i=0;i<7;i++){const a=i*.8;px(ctx,x+Math.cos(a)*e.age*85,y+38+Math.sin(a)*e.age*40,4,3,i%2?'#d7ddd1':'#ffb36d')}}}
  }feedback=feedback.filter(e=>e.age<e.life);
}
function loop(now){
  if(!running||paused)return;const dt=Math.min(.06,(now-last)/1000||0);last=now;gameElapsed+=dt;routeClock+=dt;const elapsed=gameElapsed,remaining=Math.max(0,60-elapsed);
  roadCurve=curveFor(elapsed);const z=zoneIndex(elapsed),names=['BARRIO','AVENIDA','POLÍGONO','ZONA DE CARGA','TRABAJO · 06:00'];if(z!==lastZone){lastZone=z;ui.zone.textContent=names[z];ui.zone.classList.remove('zone-in');void ui.zone.offsetWidth;ui.zone.classList.add('zone-in')}
  if(keys.has('ArrowLeft'))targetX-=dt*.75;if(keys.has('ArrowRight'))targetX+=dt*.75;targetX=Math.max(.12,Math.min(.88,targetX));const before=carX;carX+=(targetX-carX)*Math.min(1,dt*8);steer=(carX-before)/Math.max(.001,dt);
  drawBackground(dt);spawn(elapsed);drawObjects(dt,elapsed);if(!running)return;drawCar();drawFeedback(dt);
  for(const q of[{at:13.8,text:'El café, después de fichar.'},{at:31.6,text:'¡Stitch, vigila los tornillos!'}])if(elapsed>=q.at&&!quipsDone.has(q.at)){quipsDone.add(q.at);showLaia(0,q.text,2400)}
  ui.time.textContent=Math.ceil(remaining);ui.time.classList.toggle('critical',remaining<=10);$('#routeFill').style.width=Math.min(100,elapsed/60*100)+'%';
  if(remaining<=0){startArrival();return}requestAnimationFrame(loop);
}
function pauseRun(){if(!running||paused)return;paused=true;keys.clear();touching=false;$('#pauseScreen').hidden=false;clearInterval(musicTimer)}
function resumeRun(){if(!running||!paused)return;paused=false;$('#pauseScreen').hidden=true;last=performance.now();if(audio?.state==='suspended')audio.resume();startMusic();requestAnimationFrame(loop)}

  function objectXY(o){const horizon=Math.min(145,H*.18),carY=H*.79,y=horizon+(carY-horizon)*(o.y/carY);return {x:roadPoint(o.x,y),y}}
function drawLooseMetal(g,x,y,angle,screw=false,scale=1){
  g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale);
  px(g,-2,-13,5,28,'#173344');px(g,-1,-12,3,25,'#9abcc6');px(g,-1,-12,1,25,'#fff0cf');
  px(g,-5,-14,11,4,'#173344');px(g,-4,-14,9,2,'#dce5d7');
  if(screw){for(let i=-8;i<12;i+=4)px(g,-3,i,7,2,'#7499a6');px(g,-2,-14,5,1,'#688998')}
  else{px(g,0,13,2,3,'#dbe6de');px(g,0,16,1,2,'#173344')}
  g.restore();
}
function drawNails(x,y,s,variant=0){
  ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.scale(s/32,s/32);
  ctx.fillStyle='#07192370';ctx.fillRect(-15,10,30,4);
  if(variant===2){
    drawLooseMetal(ctx,-7,0,-.88,false,.82);drawLooseMetal(ctx,7,3,.65,true,.72);
    px(ctx,-3,5,9,7,'#2a4652');px(ctx,-1,7,5,3,'#b8c9c5');px(ctx,0,8,3,1,'#f7e4ba');
  }else if(variant===1){
    drawLooseMetal(ctx,0,0,.55,true,1);px(ctx,-10,6,8,6,'#26424e');px(ctx,-8,8,4,2,'#c4d0c8');
  }else{
    drawLooseMetal(ctx,0,0,-.55,false,1);px(ctx,7,3,6,6,'#2a4652');px(ctx,8,5,4,2,'#d8ddce');
  }
  ctx.fillStyle='#fff1bf';ctx.globalAlpha=.8;ctx.fillRect(-13,-10,3,2);ctx.fillRect(11,-5,2,2);
  ctx.restore();
}

// Color treatment is a cached canvas effect: the original sprite/alpha stay intact.
let goldenStitch=null;
function getGoldenStitch(){
  if(goldenStitch)return goldenStitch;
  if(!stitchImg.naturalWidth)return null;
  const g=document.createElement('canvas');g.width=stitchImg.naturalWidth;g.height=stitchImg.naturalHeight;
  const p=g.getContext('2d');p.drawImage(stitchImg,0,0);
  p.globalCompositeOperation='source-in';p.fillStyle='#ffd13d';p.fillRect(0,0,g.width,g.height);
  p.globalCompositeOperation='luminosity';p.drawImage(stitchImg,0,0);
  p.globalCompositeOperation='destination-in';p.drawImage(stitchImg,0,0);
  p.globalCompositeOperation='source-over';goldenStitch=g;return g;
}
function drawStitch(x,y,s,o){
  const gold=o.kind==='gold',img=gold?getGoldenStitch():stitchImg;
  ctx.save();ctx.translate(Math.round(x),Math.round(y));
  // A stable contact shadow anchors the collectible to the road.
  ctx.fillStyle=gold?'#c890273f':'#10283755';ctx.fillRect(-s*.38,s*.44,s*.76,Math.max(2,s*.08));
  if(gold){
    const phase=performance.now()/350+o.bob;
    ctx.fillStyle='#ffe895';
    for(let i=0;i<3;i++){const a=phase+i*Math.PI*2/3,dx=Math.round(Math.cos(a)*s*.68),dy=Math.round(Math.sin(a)*s*.60),k=Math.max(1,Math.round(s*.05));ctx.fillRect(dx-k*2,dy,k*5,k);ctx.fillRect(dx,dy-k*2,k,k*5)}
  }
  if(img&&(img.naturalWidth||img.width))ctx.drawImage(img,-s*.58,-s*.58,s*1.16,s*1.16);
  ctx.restore();
}

function drawTraffic(x,y,s,o){
  ctx.save();ctx.translate(Math.round(x),Math.round(y));const van=o.vehicle==='van',w=s*(van?1.02:.9),h=s*(van?1.05:.72),body=['#d75d4d','#d4a640','#4f998e','#a95f80'][o.variant%4];
  ctx.fillStyle='#07192375';ctx.fillRect(-w*.53,h*.38,w*1.06,Math.max(3,s*.09));
  ctx.fillStyle='#111b24';ctx.fillRect(-w*.53,-h*.10,w*.14,h*.48);ctx.fillRect(w*.39,-h*.10,w*.14,h*.48);
  ctx.fillStyle='#091820';ctx.fillRect(-w*.50,-h*.02,w*.10,h*.33);ctx.fillRect(w*.40,-h*.02,w*.10,h*.33);
  ctx.fillStyle=body;ctx.fillRect(-w*.46,-h*.48,w*.92,h*.82);ctx.fillStyle='#f0d7a3';ctx.fillRect(-w*.40,-h*.43,w*.80,h*.10);
  ctx.fillStyle='#213e4d';ctx.fillRect(-w*.36,-h*.31,w*.72,h*(van?.35:.29));ctx.fillStyle='#6ca4a8';ctx.fillRect(-w*.30,-h*.27,w*.23,h*.17);ctx.fillStyle='#9bc4bf';ctx.fillRect(-w*.27,-h*.25,w*.12,h*.06);
  if(van){for(let i=-1;i<=1;i++)px(ctx,i*w*.22-w*.09,-h*.02,w*.18,h*.09,'#e5c987');px(ctx,-w*.18,h*.12,w*.36,h*.05,'#a04442')}
  ctx.fillStyle='#7a2935';ctx.fillRect(-w*.38,h*.19,w*.19,h*.09);ctx.fillRect(w*.19,h*.19,w*.19,h*.09);ctx.fillStyle='#ffd474';ctx.fillRect(-w*.10,h*.24,w*.20,h*.05);
  if(o.blink&&Math.floor(performance.now()/170)%2){ctx.fillStyle='#ffd03b';const side=o.endX>o.startX?1:-1;ctx.fillRect(side>0?w*.36:-w*.46,h*.04,w*.10,h*.10);ctx.fillStyle='#ffd03b55';ctx.fillRect(side>0?w*.29:-w*.49,h*.01,w*.20,h*.16)}ctx.restore();
}

function startArrival(){
  if(arrivalStarted)return;arrivalStarted=true;running=false;clearInterval(musicTimer);ui.hud.hidden=true;ui.tires.hidden=true;ui.zone.hidden=true;ui.repair.hidden=true;ui.laia.hidden=true;const screen=$('#arrival'),c=$('#arrivalCanvas'),g=c.getContext('2d');screen.hidden=false;const begin=performance.now(),duration=4700;let brakePlayed=false,scanPlayed=false,okPlayed=false;
  function scene(now){const t=Math.min(1,(now-begin)/duration),cw=c.width,ch=c.height;g.imageSmoothingEnabled=false;g.clearRect(0,0,cw,ch);
    const sky=['#163a50','#24576b','#3b7781','#72a9a2'];for(let i=0;i<4;i++){g.fillStyle=sky[i];g.fillRect(0,i*31,cw,32)}
    g.fillStyle='#4d737a';g.fillRect(0,112,cw,608);g.fillStyle='#213f4d';g.fillRect(22,138,436,318);g.fillStyle='#315964';g.fillRect(35,151,410,292);
    for(let x=49;x<430;x+=76){g.fillStyle='#173643';g.fillRect(x,246,53,164);g.fillStyle='#79aaa8';g.fillRect(x+6,253,41,31);g.fillStyle='#f4d58b';g.fillRect(x+9,258,15,5);g.fillStyle='#102d39';g.fillRect(x+7,297,39,106)}
    g.fillStyle='#efd097';g.fillRect(46,174,388,60);g.fillStyle='#123746';g.fillRect(53,181,374,46);g.fillStyle='#fff0c2';g.font='bold 21px monospace';g.textAlign='center';g.fillText('CONTROL DE ACCESO · 06:00',240,210);
    g.fillStyle='#213741';g.fillRect(0,450,cw,270);g.fillStyle='#ddcb9e';g.fillRect(0,472,cw,8);g.fillStyle='#81908b';g.fillRect(0,480,cw,4);
    g.fillStyle='#5d7375';g.fillRect(20,542,104,6);g.fillRect(292,542,70,6);g.fillRect(430,542,50,6);g.fillStyle='#d6c78e';g.fillRect(29,548,7,112);g.fillRect(118,548,7,112);g.fillRect(300,548,7,112);g.fillRect(356,548,7,112);
    const car=sprites[2],park=Math.min(1,t/.28),ease=1-Math.pow(1-park,3),parkX=-266+ease*285,carDip=park>.78?Math.sin((park-.78)/.22*Math.PI)*3:0;
    if(t>.23&&!brakePlayed){brakePlayed=true;tone(190,.07,'square',.018);tone(125,.09,'triangle',.012,.05)}
    g.fillStyle='#081a2470';g.fillRect(parkX+23,594+carDip,202,10);if(car.naturalWidth)g.drawImage(car,parkX,480+carDip,245,145);
    if(t>.20&&t<.38){const glow=1-Math.abs(.29-t)/.09;g.globalAlpha=Math.max(0,glow);g.fillStyle='#ff5d62';g.fillRect(parkX+29,550,9,6);g.globalAlpha=1}
    const terminalGlow=t>.69?Math.min(1,(t-.69)/.08):0;g.fillStyle='#efd097';g.fillRect(376,317,54,94);g.fillStyle='#123746';g.fillRect(382,324,42,78);g.fillStyle=terminalGlow?'#70f0c7':'#77cfd2';g.fillRect(388,333,30,21);g.fillStyle='#071f2b';g.fillRect(392,338,22,11);g.fillStyle=terminalGlow?'#7dffc8':'#ffd36d';g.fillRect(397,373,12,12);g.fillStyle='#173946';g.fillRect(395,411,14,42);
    if(t>.31&&t<.69&&laiaRunImg.naturalWidth){const run=Math.min(1,(t-.31)/.38),easeRun=run*run*(3-2*run),frame=Math.floor((now/95)%4),sw=laiaRunImg.naturalWidth/4,sh=laiaRunImg.naturalHeight,x=148+easeRun*174;g.drawImage(laiaRunImg,frame*sw,0,sw,sh,x,326,96,128)}
    if(t>=.69&&laiaImg.naturalWidth){g.drawImage(laiaImg,310,319,72,108);const tap=Math.min(1,(t-.69)/.08);g.fillStyle='#f1a06f';g.fillRect(369+Math.round(tap*4),357,11,5);g.fillStyle='#f6d66f';g.fillRect(379,354,8,11)}
    if(t>.70&&!scanPlayed){scanPlayed=true;tone(720,.055,'square',.026);tone(940,.07,'square',.02,.07)}
    if(t>.70&&t<.86){const scan=(t-.70)/.16;g.strokeStyle=`rgba(112,240,199,${1-scan})`;g.lineWidth=4;g.strokeRect(382-scan*25,324-scan*25,42+scan*50,78+scan*50)}
    if(t>.73){const pop=Math.min(1,(t-.73)/.06),lift=(1-pop)*10;g.globalAlpha=pop;g.fillStyle='#0b2b38';g.fillRect(45,168+lift,390,104);g.fillStyle='#72efc2';g.fillRect(45,168+lift,390,5);g.strokeStyle='#b6d6cc';g.lineWidth=2;g.strokeRect(45,168+lift,390,104);g.fillStyle='#72efc2';g.font='bold 14px monospace';g.fillText('FICHAJE REGISTRADO',240,196+lift);g.fillStyle='#fff1c9';g.font='bold 30px monospace';g.fillText('05:59:59',240,233+lift);g.fillStyle='#ffd36d';g.font='bold 12px monospace';g.fillText('POR LOS PELOS',240,258+lift);g.globalAlpha=1;if(!okPlayed){okPlayed=true;tone(523,.08,'triangle',.03);tone(659,.08,'triangle',.03,.09);tone(784,.16,'triangle',.035,.18)}}
    if(t<1)requestAnimationFrame(scene);else{screen.hidden=true;endGame(false)}
  }requestAnimationFrame(scene);
}

  let toastTimer;function toast(msg){if(/RACHA|^\+|CASI|REPARACIÓN|ATENCIÓN|CURVA|GPS:|JEFE:|STITCH:/.test(msg))return;const t=ui.toast;t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),700)}
  async function countdown(){
    ui.count.style.display='grid';for(const v of ['3','2','1','¡YA!']){ui.count.textContent=v;tone(v==='¡YA!'?740:320,.12,'square',.05);await new Promise(r=>setTimeout(r,v==='¡YA!'?430:620))}ui.count.style.display='none';
  }
  async function startGame(){
    if(starting||running)return;starting=true;
    await assetPromise;initAudio();if(audio?.state==='suspended')audio.resume();ui.start.hidden=true;ui.finish.hidden=true;ui.hud.hidden=false;ui.tires.hidden=false;ui.zone.hidden=false;ui.nudge.hidden=false;
    resetRoute();score=stitches=hits=combo=maxCombo=nearMisses=repair=0;wheels=4;objects=[];carX=targetX=.5;gameElapsed=roadCurve=0;lastZone=-1;dangerSaid=specialSpawned=false;updateTires();updateRepair();ui.score.textContent='0';ui.stitches.textContent='0';ui.time.textContent='60';
    await countdown();starting=false;running=true;last=startAt=lastSpawn=performance.now();startMusic();showLaia(0,'¡A las seis en punto!',2100);requestAnimationFrame(loop);setTimeout(()=>ui.nudge.hidden=true,3000);
  }
  function endGame(failed=false){
    paused=false;keys.clear();feedback=[];$('#pauseScreen').hidden=true;
    running=false;clearInterval(musicTimer);if(failed){tone(130,.18,'sawtooth',.06);tone(82,.4,'square',.05,.16)}else{tone(523,.12,'square',.035);tone(659,.12,'square',.035,.12);tone(784,.25,'square',.035,.24)}
    let stored=0;try{stored=Number(localStorage.getItem('laiaV45Best')||0)}catch(e){}const best=Math.max(score,stored);try{localStorage.setItem('laiaV45Best',best)}catch(e){}
    $('#finishTitle').textContent=failed?'FUERA':'¡LAIA,';$('#finishSub').textContent=failed?'CUATRO RUEDAS KO':'PUNTUAL!';$('#finalScore').textContent=score.toLocaleString('es-ES');$('#finalStitches').textContent=stitches;$('#finalNear').textContent=nearMisses;$('#finalCombo').textContent=maxCombo;$('#finalWheels').textContent=wheels;$('#finalGold').textContent=goldCollected;$('#best').textContent=best.toLocaleString('es-ES');
    const excuses=failed?['Las ruedas piden una segunda oportunidad.']:hits===0?['Puntual y sin un rasguño. Ahora sí: café.']:['Puntual. Stitch se encarga del parte de las ruedas.'];
    $('#excuse').textContent=excuses[Math.floor(Math.random()*excuses.length)];ui.hud.hidden=true;ui.tires.hidden=true;ui.zone.hidden=true;ui.repair.hidden=true;ui.laia.hidden=true;ui.finish.hidden=false;
    drawCatFinish();
  }
  function steerAt(clientX){const r=canvas.getBoundingClientRect(),pixel=(clientX-r.left)*W/r.width,[l,rr]=roadEdges(H*.79);targetX=Math.max(.12,Math.min(.88,(pixel-l)/(rr-l)))}
  let touching=false;canvas.addEventListener('pointerdown',e=>{touching=true;canvas.setPointerCapture(e.pointerId);steerAt(e.clientX)});canvas.addEventListener('pointermove',e=>{if(touching)steerAt(e.clientX)});canvas.addEventListener('pointerup',()=>touching=false);canvas.addEventListener('pointercancel',()=>touching=false);
  canvas.addEventListener('touchstart',e=>{if(e.touches[0]){e.preventDefault();steerAt(e.touches[0].clientX)}},{passive:false});canvas.addEventListener('touchmove',e=>{if(e.touches[0]){e.preventDefault();steerAt(e.touches[0].clientX)}},{passive:false});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseRun()});
  addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight',' ','Escape'].includes(e.key))e.preventDefault();if(e.key==='Escape'){paused?resumeRun():pauseRun();return}keys.add(e.key);if((e.key===' '||e.key==='Enter')&&!running)startGame()});
  addEventListener('keyup',e=>keys.delete(e.key));addEventListener('blur',pauseRun);
  $('#pauseBtn').onclick=pauseRun;$('#resumeBtn').onclick=resumeRun;
  $('#startBtn').onclick=startGame;$('#again').onclick=startGame;
  $('#sound').onclick=()=>{muted=!muted;const button=$('#sound'),label=muted?'Activar sonido':'Silenciar sonido';button.setAttribute('aria-pressed',String(muted));button.setAttribute('aria-label',label);button.title=label;if(muted){clearInterval(musicTimer);if(audio)audio.suspend()}else{initAudio();if(audio?.state==='suspended')audio.resume();if(running&&!paused)startMusic()}};
  $('#share').onclick=async()=>{const text=`He conseguido ${score.toLocaleString('es-ES')} puntos, ${stitches} Stitch, una racha de ${maxCombo} y ${nearMisses} casi en ¡Laia, que llegas tarde! ¿Me ganas?`;try{if(navigator.share)await navigator.share({title:'¡Laia, que llegas tarde!',text});else{await navigator.clipboard.writeText(text);toast('Resultado copiado')}}catch(e){if(e.name!=='AbortError')toast('No se pudo compartir')}};
  drawBackground(0);
})();
