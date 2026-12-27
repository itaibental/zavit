/* זווית · סימולטור סאונד: ציוד, כבלים, מיקסר ושמע */
(()=>{
const $=id=>document.getElementById(id), el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!=null)e.innerHTML=html;return e};

/* ---------- equipment and cables ---------- */
const MICS={dyn:{name:'דינמי אולפני',icon:'🎙️',conn:'xlr',g:1},cond:{name:'קונדנסר',icon:'🎤',conn:'xlr',g:1.7},usb:{name:'מיקרופון USB',icon:'📻',conn:'usbmic',g:0}};
const CABLES={
  xlr:{name:'XLR (נקבה ↔ זכר)',color:'#2f2f33',ends:[{k:'F',conn:'xlr',label:'קצה נקבה (3 חורים)'},{k:'M',conn:'xlr',label:'קצה זכר (3 פינים)'}]},
  xlrmm:{name:'XLR (זכר ↔ זכר)',color:'#7a3b3b',ends:[{k:'M',conn:'xlr',label:'קצה זכר א׳'},{k:'M',conn:'xlr',label:'קצה זכר ב׳'}]},
  pl:{name:'PL סטריאו (אוזניות)',color:'#1f8a70',ends:[{k:'M',conn:'pl',label:'תקע PL לאוזניות'},{k:'M',conn:'pl',label:'תקע PL למיקסר'}]},
  ts:{name:'PL מונו (גיטרה)',color:'#8a6a1f',ends:[{k:'M',conn:'ts',label:'תקע PL מונו א׳'},{k:'M',conn:'ts',label:'תקע PL מונו ב׳'}]},
  usb:{name:'USB ‏(B ↔ A)',color:'#2b62c9',ends:[{k:'M',conn:'usbb',label:'תקע USB-B (מרובע)'},{k:'M',conn:'usba',label:'תקע USB-A (שטוח)'}]},
  psu:{name:'ספק כוח למיקסר',color:'#111',ends:[{k:'M',conn:'dc',label:'תקע DC למיקסר'},{k:'M',conn:'mains',label:'תקע חשמל'}]},
  chg:{name:'מטען למחשב',color:'#555',ends:[{k:'M',conn:'pcpw',label:'תקע למחשב'},{k:'M',conn:'mains',label:'תקע חשמל'}]}};
const CONN={xlr:'XLR',pl:'PL סטריאו 6.35',ts:'PL מונו',mini:'3.5 מ״מ',usbb:'USB-B',usba:'USB-A',dc:'כניסת מתח DC',mains:'שקע חשמל',pcpw:'כניסת טעינה',usbmic:'USB קטן'};

/* ---------- state ---------- */
const CH=[1,2,3,4,5,6].map(i=>({id:'c'+i,name:'מיק '+i,short:String(i)})).concat([{id:'pc',name:'מחשב',short:'PC'},{id:'bt',name:'בלוטות׳',short:'BT'},{id:'fx',name:'אפקטים',short:'FX'}]);
let S;
const fresh=()=>({mics:[null,null,null,null,null,null],talk:[0,0,0,0,0,0],phones:'studio',cables:[],hand:null,power:false,p48:false,pcPlay:false,bt:false,pairing:false,btPlay:false,fxType:'reverb',
  ch:Object.fromEntries(CH.map(c=>[c.id,{gain:c.id[0]==='c'?0:50,send:0,fader:0,mute:false}])),master:0,hp:50,popped:false});

/* ---------- audio ---------- */
const VOICES=['אנגלית','איטלקית','צרפתית','רוסית','ספרדית','ספרדית 2'];
const FILES={c1:'voice1',c2:'voice2',c3:'voice3',c4:'voice4',c5:'voice5',c6:'voice6',pc:'computer',bt:'phone'};
const DATA={},OWN={};
function preload(){for(const[id,f]of Object.entries(FILES))if(!DATA[id])DATA[id]=fetch(`sounds/${f}.mp3`).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).catch(()=>{delete DATA[id];return null})}
let A=null;
function audio(){
  if(A){if(A.ctx.state==='suspended')A.ctx.resume();return A}
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
  const ctx=new AC(),G=v=>{const g=ctx.createGain();g.gain.value=v;return g},An=()=>{const a=ctx.createAnalyser();a.fftSize=512;return a};
  const master=G(0),mAn=An(),hp=G(0),limit=ctx.createDynamicsCompressor();
  master.connect(mAn);master.connect(hp);hp.connect(limit);limit.connect(ctx.destination);
  const fxIn=G(1),fxRet=G(0),fxAn=An(),conv=ctx.createConvolver(),dl=ctx.createDelay(1),fb=G(.42),revG=G(0),echoG=G(0);
  const ir=ctx.createBuffer(2,ctx.sampleRate*1.8,ctx.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3)}
  conv.buffer=ir;dl.delayTime.value=.28;
  fxIn.connect(conv);conv.connect(revG);fxIn.connect(dl);dl.connect(fb);fb.connect(dl);dl.connect(echoG);revG.connect(fxAn);echoG.connect(fxAn);fxAn.connect(fxRet);fxRet.connect(master);
  const strip={};
  /* source -> on/off -> GAIN (which clips when pushed too far) -> fader */
  for(const c of CH){if(c.id==='fx')continue;const src=G(0),trim=G(0),clip=ctx.createWaveShaper(),an=An(),fad=G(0),send=G(0);clip.curve=new Float32Array([-1,0,1]);
    src.connect(trim);trim.connect(clip);clip.connect(an);clip.connect(fad);fad.connect(master);fad.connect(send);send.connect(fxIn);strip[c.id]={src,trim,an,fad,send,node:null}}
  A={ctx,master,mAn,hp,strip,fxRet,fxAn,revG,echoG};
  for(const id of Object.keys(FILES))load(id);
  return A;
}
async function load(id){
  preload();const raw=OWN[id]||await DATA[id];
  if(!raw){say('קובץ הקול לא נטען. בדקו את החיבור לאינטרנט, או העלו קובץ משלכם.','bad');return false}
  let buf;try{buf=await A.ctx.decodeAudioData(raw.slice(0))}catch(e){say('הדפדפן לא הצליח לפתוח את הקובץ.','bad');return false}
  const n=A.strip[id];if(n.node)n.node.stop();n.node=A.ctx.createBufferSource();n.node.buffer=buf;n.node.loop=true;n.node.connect(n.src);n.node.start();return true;
}
function thump(){const a=audio();if(!a||!phonesIn())return;const o=a.ctx.createOscillator(),g=a.ctx.createGain(),now=a.ctx.currentTime;o.frequency.value=60;g.gain.setValueAtTime(.5,now);g.gain.exponentialRampToValueAtTime(.001,now+.25);o.connect(g);g.connect(a.ctx.destination);o.start();o.stop(now+.25)}
/* does this channel have something to say right now */
function playing(id){
  if(id==='pc')return S.pcPlay&&pcLinked();
  if(id==='bt')return S.btPlay&&S.bt&&S.power;
  const i=+id[1]-1;return!!S.talk[i]&&wired(i);
}

/* ---------- what is connected ---------- */
const plug=port=>{for(const c of S.cables)for(let e=0;e<2;e++)if(c.at[e]===port)return{c,e,other:c.at[1-e]};return null};
const link=(a,b,type)=>{const p=plug(a);return!!p&&p.other===b&&(!type||p.c.type===type)};
const micCabled=i=>!!S.mics[i]&&link('mic'+i,'in'+i,'xlr');
const wired=i=>micCabled(i)&&S.power&&(S.mics[i]!=='cond'||S.p48);
const phonesIn=()=>link('hpEnd','phones','pl');
const mixerFed=()=>link('mxDc','s0','psu')||link('mxDc','s1','psu')||link('mxDc','s2','psu');
const pcFed=()=>['s0','s1','s2'].some(s=>link('pcPw',s,'chg'));
const pcLinked=()=>link('mxUsb','pcUsb','usb')&&pcFed()&&S.power;

/* every cable end can only go into a matching socket */
const PORTS={};
function canPlug(end,port){
  const p=PORTS[port];
  if(p.conn!==end.conn){
    if(p.conn==='pl'&&end.conn==='ts')return'כבל PL מונו מיועד לגיטרה: באוזניות ישמעו רק בצד אחד. צריך PL סטריאו.';
    if(p.conn==='mini')return'לאוזניות טלפון יש שקע ותקע קטנים (3.5). כבל PL ‏(6.35) לא נכנס. בחרו אוזניות אולפן.';
    if(p.conn==='usbmic')return'למיקרופון USB אין יציאת XLR. הוא מתחבר ישר למחשב ולא למיקסר. בחרו מיקרופון דינמי.';
    return`הקצה לא מתאים: ${CONN[end.conn]} לא נכנס ל${p.name} (${CONN[p.conn]}).`;
  }
  if(p.conn==='xlr'&&end.k===p.gender)return end.k==='M'?`תקע זכר לא נכנס ל${p.name}, שגם בו יש פינים. כאן צריך את הקצה הנקבה.`:`תקע נקבה לא נכנס ל${p.name}, שגם בו יש חורים. כאן צריך את הקצה הזכר.`;
  return'';
}

/* ---------- messages ---------- */
function say(msg,kind){const m=$('sndMsg');m.textContent=msg;m.className=kind||''}
const loud=()=>S.master>5&&CH.some(c=>S.ch[c.id].fader>5&&!S.ch[c.id].mute);

/* ---------- actions ---------- */
function pickCable(type){S.hand=S.hand&&S.hand.type===type&&S.hand.at[0]===null&&S.hand.at[1]===null?null:{type,at:[null,null],end:0};render();
  if(S.hand)say('בחרו איזה קצה לחבר, ואז לחצו על השקע המתאים.')}
function clickPort(id){
  const used=plug(id);
  if(used){
    if(S.power&&loud()){S.popped=true;thump()}
    S.cables=S.cables.filter(c=>c!==used.c);used.c.at[used.e]=null;used.c.end=used.e;
    S.hand=used.c.at[0]===null&&used.c.at[1]===null?null:used.c;
    say(S.power&&loud()?'⚠️ ניתקתם כבל כשהפיידרים למעלה. זה יוצר "פופ" חזק. קודם מורידים פיידרים.':'הכבל נותק מהשקע.',S.power&&loud()?'bad':'');render();return}
  if(!S.hand){say(`${PORTS[id].name}: ${CONN[PORTS[id].conn]}${PORTS[id].conn==='xlr'?PORTS[id].gender==='F'?' נקבה':' זכר':''}. בחרו קודם כבל.`);return}
  const h=S.hand,end=CABLES[h.type].ends[h.end],err=canPlug(end,id);
  if(err){say('✗ '+err,'bad');return}
  h.at[h.end]=id;if(!S.cables.includes(h))S.cables.push(h);
  if(h.at[0]!==null&&h.at[1]!==null){S.hand=null;say('✓ הכבל מחובר בשני הקצוות.','good')}
  else{h.end=1-h.end;say('✓ קצה אחד בפנים. עכשיו הקצה השני.','good')}
  if(S.power&&loud()){S.popped=true;thump();say('⚠️ חיברתם כבל כשהפיידרים למעלה. קודם מורידים אותם.','bad')}
  render();
}
function togglePower(){
  if(!S.power){
    if(!mixerFed()){say('✗ למיקסר אין חשמל. חברו את ספק הכוח למיקסר ולמפצל.','bad');return}
    audio();S.power=true;
    if(loud()){S.popped=true;thump();say('⚠️ הדלקתם כשהפיידרים למעלה. זה מסכן את האוזניות והאוזניים. מורידים לפני ההדלקה.','bad')}
    else{S.popped=false;say('המיקסר דולק. עכשיו מכוונים GAIN ומעלים פיידרים בהדרגה.','good')}
  }else{if(loud()){thump();say('⚠️ כיביתם כשהפיידרים למעלה. הסדר הנכון: מורידים ואז מכבים.','bad')}else say('המיקסר כבוי.');S.power=false}
  render();
}
function solve(){
  const keep=S.power;S=fresh();S.mics=['dyn','dyn',null,null,null,null];
  const c=(type,a,b)=>({type,at:[a,b],end:0});
  S.cables=[c('xlr','mic0','in0'),c('xlr','mic1','in1'),c('usb','mxUsb','pcUsb'),c('psu','mxDc','s0'),c('chg','pcPw','s1'),c('pl','hpEnd','phones')];
  S.power=keep;say('זה החיבור הנכון. עכשיו הדליקו את המיקסר, כוונו GAIN, העלו פיידרים ולחצו "דבר".','good');build();
}

/* ---------- checklist ---------- */
function tasks(){
  const dyn=[0,1,2,3,4,5].filter(i=>S.mics[i]==='dyn'&&micCabled(i));
  return[
    ['חברו לפחות 2 מיקרופונים דינמיים בכבלי XLR',dyn.length>=2],
    ['חברו אוזניות אולפן ליציאת PHONES',phonesIn()&&S.phones==='studio'],
    ['חברו את המחשב למיקסר בכבל USB',link('mxUsb','pcUsb','usb')],
    ['חברו חשמל למיקסר ולמחשב',mixerFed()&&pcFed()],
    ['הדליקו את המיקסר כשהפיידרים למטה',S.power&&!S.popped],
    ['כוונו GAIN (בין 40 ל־75) בכל מיקרופון מחובר',dyn.length>0&&dyn.every(i=>S.ch['c'+(i+1)].gain>=40&&S.ch['c'+(i+1)].gain<=75)],
    ['העלו פיידר ערוץ ופיידר MAIN',S.power&&S.master>30&&dyn.some(i=>S.ch['c'+(i+1)].fader>30&&!S.ch['c'+(i+1)].mute)]];
}
function status(){
  const t=tasks(),done=t.filter(x=>x[1]).length;
  $('sndTasks').innerHTML=t.map(x=>`<li class="${x[1]?'ok':''}">${x[1]?'✓':'○'} ${x[0]}</li>`).join('');
  $('sndScore').textContent=done===t.length?'🎉 כל הכבוד, האולפן מוכן לשידור':`${done} מתוך ${t.length}`;
  const pc=$('pcScreen');pc.textContent=!pcFed()?'אין טעינה':!link('mxUsb','pcUsb','usb')?'אין התקן שמע':!S.power?'המיקסר כבוי':'● מקליט מהמיקסר';
  const bs=$('btState'),state=!S.power?'off':S.bt?'on':S.pairing?'find':'idle';
  if(bs.dataset.state!==state){bs.dataset.state=state;bs.innerHTML={off:'המיקסר כבוי',on:'✓ מחובר ל־ZAVIT-MIX',find:'נמצא התקן:<button type="button" class="hw" id="btJoin">ZAVIT-MIX · התחבר</button>',idle:'לחצו "צימוד" במיקסר'}[state]}
  $('btPair').classList.toggle('blink',state==='find');$('btPair').textContent=state==='on'?'ᛒ מחובר':state==='find'?'ᛒ מחפש…':'ᛒ צימוד';
}

/* ---------- cables drawing ---------- */
let mouse=null;
function cables(){
  const svg=$('sndCables'),st=$('sndStage');if(!st.offsetWidth)return;
  const base=st.getBoundingClientRect(),z=base.width/st.offsetWidth||1,pos=id=>{const e=st.querySelector(`[data-port="${id}"]`);if(!e)return null;const r=e.getBoundingClientRect();return[(r.left+r.width/2-base.left)/z,(r.top+r.height/2-base.top)/z]};
  svg.setAttribute('width',st.scrollWidth);svg.setAttribute('height',st.scrollHeight);
  let out='';
  const edge=st.querySelector('.mixer').offsetTop;
  const path=(a,b,col,dash,n)=>{const k=55+(n%4)*14,low=Math.max(a[1],b[1]),am=a[1]>=edge,bm=b[1]>=edge;
    /* a mixer jack is always approached from above; two pieces of gear get a loose loop between them */
    const d=am!==bm?`M${a}C${a[0]},${am?a[1]-90:a[1]+k} ${b[0]},${bm?b[1]-90:b[1]+k} ${b}`:`M${a}C${a[0]},${am?a[1]-70:low+k} ${b[0]},${am?b[1]-70:low+k} ${b}`;
    return`<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="7"/><path d="${d}" fill="none" stroke="${col}" stroke-width="4.5" stroke-linecap="round" ${dash?'stroke-dasharray="8 7"':''}/>`};
  S.cables.concat(S.hand&&!S.cables.includes(S.hand)?[S.hand]:[]).forEach((c,n)=>{
    const col=CABLES[c.type].color,a=c.at[0]&&pos(c.at[0]),b=c.at[1]&&pos(c.at[1]);
    if(a&&b)out+=path(a,b,col,false,n);else if((a||b)&&mouse)out+=path(a||b,mouse,col,true,n);
    for(const p of[a,b])if(p)out+=`<circle cx="${p[0]}" cy="${p[1]}" r="8" fill="${col}" stroke="#c4a7f5" stroke-width="2"/>`;
  });
  if(S.bt&&S.power){const a=$('btState').closest('.slot').getBoundingClientRect(),b=$('btPair').getBoundingClientRect(),at=r=>[(r.left+r.width/2-base.left)/z,(r.bottom-base.top)/z],p=at(a),q=[at(b)[0],(b.top-base.top)/z];
    out+=`<path d="M${p}C${p[0]},${p[1]+90} ${q[0]},${q[1]-90} ${q}" fill="none" stroke="#5db2ff" stroke-width="3" stroke-dasharray="2 9" stroke-linecap="round"><animate attributeName="stroke-dashoffset" from="22" to="0" dur=".8s" repeatCount="indefinite"/></path>`}
  svg.innerHTML=mixOnly()?'':out;
}
const mixOnly=()=>$('sndDlg').classList.contains('mixonly');
/* the desk is drawn at one size and scaled to the window */
function fit(){
  const st=$('sndStage'),wrap=$('sndWrap');if(!st.offsetWidth)return;
  st.style.transform='none';wrap.style.height='';
  const only=mixOnly(),mx=st.querySelector('.mixer'),room=wrap.clientWidth,tall=Math.max(360,window.innerHeight*.98-wrap.offsetTop-16);
  const z=only?Math.min(1.6,Math.max(.6,Math.min(room/(mx.offsetWidth+16),tall/(mx.offsetHeight+24)))):Math.max(.62,Math.min(1,room/st.offsetWidth));
  st.style.transform=`scale(${z})`;st.style.marginBottom=-(st.offsetHeight*(1-z))+'px';
  st.style.marginLeft=Math.max(0,(room-st.offsetWidth*z)/2)+'px';
  cables();
}

/* ---------- building the stage ---------- */
function port(id,conn,name,gender){
  PORTS[id]={conn,name,gender};
  const cls=conn==='xlr'?'xlr '+(gender==='F'?'female':'male'):conn;
  return`<button type="button" class="port ${cls}" data-port="${id}" aria-label="${name}"><i></i><i></i><i></i></button>`;
}
function knob(ch,key,label,max=100){return`<label class="knob">${label}<input type="range" min="0" max="${max}" value="${S.ch[ch][key]}" data-ch="${ch}" data-k="${key}"><output>${S.ch[ch][key]}</output></label>`}
function strip(c){
  const s=S.ch[c.id],mic=c.id[0]==='c',i=mic?+c.id[1]-1:-1;
  let top='';
  if(mic)top=port('in'+i,'xlr',`כניסת ערוץ ${i+1}`,'F')+'<small>XLR נקבה</small>';
  else if(c.id==='pc')top=port('mxUsb','usbb','כניסת USB של המיקסר')+'<small>USB</small>';
  else if(c.id==='bt')top=`<button type="button" class="hw" id="btPair">ᛒ צימוד</button><small>בלוטות׳</small>`;
  else top=`<select id="fxType" aria-label="סוג אפקט"><option value="reverb">ריוורב</option><option value="echo">אקו</option><option value="none">ללא</option></select><small>סוג אפקט</small>`;
  return`<div class="strip" data-strip="${c.id}"><div class="io">${top}</div><b>${c.name}</b>
    <div class="srcrow">${mic?`<button type="button" class="hw talk" data-talk="${i}" title="${OWN[c.id]?'הקובץ שלכם':VOICES[i]}">🗣 דבר</button><label class="up" title="העלאת הקלטה משלכם לערוץ">📁<input type="file" accept="audio/*" data-file="${c.id}" aria-label="קובץ קול לערוץ ${i+1}"></label>`:c.id==='fx'?'':`<button type="button" class="hw" data-play="${c.id}">▶ נגן</button>`}</div>
    <small class="voice">${mic?(OWN[c.id]?'הקלטה שלכם':VOICES[i]):c.id==='pc'?'מוזיקת רקע':c.id==='bt'?'שיר מהטלפון':''}</small>
    ${c.id==='fx'?'<div class="knob"></div><div class="knob"></div>':knob(c.id,'gain','GAIN')+knob(c.id,'send','FX')}
    <button type="button" class="hw mute ${s.mute?'on':''}" data-mute="${c.id}">MUTE</button>
    <div class="fz"><span class="meter"><span id="m_${c.id}"></span></span><input type="range" class="fader" min="0" max="100" value="${s.fader}" data-ch="${c.id}" data-k="fader" aria-label="פיידר ${c.name}"></div>
    <output id="f_${c.id}">${s.fader}</output></div>`;
}
function build(){
  for(const k in PORTS)delete PORTS[k];
  const mics=S.mics.map((m,i)=>`<div class="slot"><select data-mic="${i}" aria-label="ציוד לערוץ ${i+1}"><option value="">בחרו מיקרופון…</option>${Object.entries(MICS).map(([k,v])=>`<option value="${k}" ${m===k?'selected':''}>${v.name}</option>`).join('')}</select>
    ${m?`<div class="micpic ${m}">${MICS[m].icon}</div><button type="button" class="hw talk ${S.talk[i]?'on':''}" data-talk="${i}">🗣 דבר</button><div class="ports">${port('mic'+i,MICS[m].conn,`מיקרופון ${i+1}`,'M')}</div>`:'<div class="micpic empty">＋</div>'}</div>`).join('');
  $('sndStage').innerHTML=`<svg id="sndCables" aria-hidden="true"></svg>
  <div class="row gear">${mics}
    <div class="slot dev"><b>💻 מחשב</b><div id="pcScreen" class="screen"></div><button type="button" class="hw" id="pcPlay" data-play="pc">♫ מוזיקה</button>
      <div class="ports"><span>${port('pcUsb','usba','כניסת USB במחשב')}<small>USB</small></span><span>${port('pcPw','pcpw','כניסת הטעינה של המחשב')}<small>טעינה</small></span></div></div>
    <div class="slot dev"><b>📱 טלפון</b><div id="btState" class="screen"></div><button type="button" class="hw" id="btPlay" data-play="bt">♫ נגן שיר</button></div>
    <div class="slot dev"><b>🎧 אוזניות</b><select id="hpType" aria-label="סוג אוזניות"><option value="studio">אולפן 6.35</option><option value="buds">טלפון 3.5</option></select>
      <div class="ports"><span>${port('hpEnd',S.phones==='studio'?'pl':'mini','שקע האוזניות')}<small>שקע</small></span></div></div>
    <div class="slot dev"><b>🔌 חשמל</b><small>מפצל</small><div class="ports strip3">${[0,1,2].map(i=>port('s'+i,'mains',`שקע ${i+1} במפצל`)).join('')}</div></div>
  </div>
  <div class="mixer">
    ${CH.map(strip).join('')}
    <div class="strip master">
      <div class="io"><div class="ports"><span>${port('mxDc','dc','כניסת המתח של המיקסר')}<small>DC IN</small></span><span>${port('phones','pl','יציאת PHONES')}<small>PHONES</small></span></div></div><b>MAIN</b>
      <label class="knob">אוזניות<input type="range" min="0" max="100" value="${S.hp}" id="hpVol"></label>
      <div class="knob"><button type="button" class="hw ${S.p48?'on':''}" id="p48">48V</button></div>
      <button type="button" class="hw power ${S.power?'on':''}" id="sndPower">⏻ ${S.power?'דולק':'כבוי'}</button>
      <div class="fz"><span class="meter"><span id="m_master"></span></span><input type="range" class="fader red" min="0" max="100" value="${S.master}" id="masterF" aria-label="פיידר ראשי"></div>
      <output id="f_master">${S.master}</output><span class="led ${S.power?'on':''}"></span></div>
  </div>
  <p class="cap" dir="rtl">מיקרופון XLR מוציא שמע בתקע <b>זכר</b>, והמיקסר קולט בשקע <b>נקבה</b>. כל הכבלים נכנסים למיקסר מלמעלה.</p>`;
  $('fxType').value=S.fxType;$('hpType').value=S.phones;
  render();
}

function render(){
  const tray=$('sndTray');
  tray.innerHTML='<b>כבלים:</b> '+Object.entries(CABLES).map(([k,c])=>`<button type="button" data-cable="${k}" class="${S.hand&&S.hand.type===k?'on':''}"><span style="background:${c.color}"></span>${c.name}</button>`).join('');
  const ends=$('sndEnds');
  ends.innerHTML=S.hand?'<b>הקצה ביד:</b> '+CABLES[S.hand.type].ends.map((e,i)=>`<button type="button" data-end="${i}" class="${S.hand.end===i?'on':''}" ${S.hand.at[i]!==null?'disabled':''}>${e.conn==='xlr'?e.k==='F'?'◎ ':'⦿ ':''}${e.label}${S.hand.at[i]!==null?' ✓':''}</button>`).join(''):'';
  const st=$('sndStage');
  st.querySelectorAll('.port').forEach(b=>b.classList.toggle('used',!!plug(b.dataset.port)));
  st.querySelectorAll('[data-talk]').forEach(b=>b.classList.toggle('on',!!S.talk[+b.dataset.talk]));
  st.querySelectorAll('[data-mute]').forEach(b=>b.classList.toggle('on',S.ch[b.dataset.mute].mute));
  for(const[id,on]of[['btPair',S.bt],['p48',S.p48],['sndPower',S.power]])$(id).classList.toggle('on',on);
  if(!S.power){S.bt=false;S.pairing=false}
  st.querySelectorAll('[data-play]').forEach(b=>b.classList.toggle('on',b.dataset.play==='pc'?S.pcPlay:S.btPlay));
  const big=$('sndBig');big.className=S.power?'live':'';big.textContent=S.power?'⏻ המיקסר דולק · לחצו לכיבוי':'⏻ המיקסר כבוי · לחצו להדלקה';
  $('sndPower').textContent='⏻ '+(S.power?'דולק':'כבוי');st.querySelector('.led').classList.toggle('on',S.power);
  apply();status();fit();
}
function apply(){
  if(!A)return;const now=A.ctx.currentTime,set=(g,v)=>g.gain.setTargetAtTime(v,now,.02),curve=v=>Math.pow(v/100,2)*1.4;
  for(const c of CH){const s=S.ch[c.id];if(c.id==='fx')continue;const n=A.strip[c.id],mic=c.id[0]==='c',m=mic?S.mics[+c.id[1]-1]:null;
    set(n.src,playing(c.id)?1:0);set(n.trim,S.power?curve(s.gain)*1.6*(mic?(m?MICS[m].g:0):1):0);set(n.fad,s.mute?0:curve(s.fader));set(n.send,s.send/100)}
  set(A.fxRet,S.ch.fx.mute?0:curve(S.ch.fx.fader));set(A.revG,S.fxType==='reverb'?.9:0);set(A.echoG,S.fxType==='echo'?.8:0);
  set(A.master,S.power?curve(S.master):0);set(A.hp,S.power&&phonesIn()?S.hp/100*.8:0);
}
const buf=new Float32Array(512);
function level(an){an.getFloatTimeDomainData(buf);let p=0;for(const v of buf)p=Math.max(p,Math.abs(v));return p}
function meters(){
  if(!$('sndDlg').open)return;
  if(A){for(const c of CH.concat([{id:'master'}])){const an=c.id==='master'?A.mAn:c.id==='fx'?A.fxAn:A.strip[c.id].an,p=S.power?level(an):0,m=$('m_'+c.id);
    if(m){m.style.height=Math.min(100,Math.sqrt(p)*100)+'%';m.parentElement.classList.toggle('clip',p>.95)}}}
  requestAnimationFrame(meters);
}

/* ---------- page wiring ---------- */
const css=`#sndDlg{width:min(1240px,100vw);max-width:100vw;max-height:98vh;padding:10px}
#sndDlg .bar{flex-wrap:wrap;gap:6px;margin-bottom:6px}#sndDlg h2{margin:0;font-size:20px}
#sndTray button span{display:inline-block;width:10px;height:10px;border-radius:50%;margin-inline-end:5px}
#sndDlg button.on{background:#c4a7f5;color:#17201d;border-color:#c4a7f5}
#sndMsg{min-height:1.4em;font-weight:700;padding:6px 10px;border-radius:6px;background:#c4a7f526;margin:6px 0}#sndMsg.bad{background:#d5453f38}#sndMsg.good{background:#2fae5a33}
#sndWrap{direction:ltr;overflow:auto;border-radius:10px;background:#6b4f3a}
#sndStage{position:relative;direction:ltr;width:1058px;transform-origin:0 0;padding:12px 0;color:#eee;font-size:12px}
#sndCables{position:absolute;left:0;top:0;pointer-events:none;z-index:3}
#sndStage .row.gear{display:flex;gap:6px;align-items:stretch;justify-content:center}
#sndStage .slot{width:96px;display:flex;flex-direction:column;align-items:center;gap:4px;direction:rtl;background:#1d1f23;border-radius:8px;padding:5px 2px}
#sndStage .slot>.ports{margin-top:auto}#sndStage .ports{display:flex;gap:6px;justify-content:center;direction:ltr}
#sndStage .ports span{display:flex;flex-direction:column;align-items:center;gap:1px}#sndStage .ports.strip3{gap:1px}
#sndStage .cap{direction:rtl;text-align:center;margin:8px 0 0;color:#fff}
#sndStage select{width:100%;font-size:11px;padding:2px;background:#2a2d33;color:#fff;border:1px solid #666;min-height:0}
#sndStage .micpic{font-size:38px;line-height:1.2;height:48px}#sndStage .micpic.empty{opacity:.35}
#sndStage .mixer{display:flex;gap:6px;width:max-content;margin:58px auto 0;background:linear-gradient(#34373d,#17181b);border:3px solid #0d0e10;border-radius:12px;padding:8px}
#sndStage .strip{width:96px;display:flex;flex-direction:column;align-items:center;gap:5px;background:#ffffff0d;border-radius:8px;padding:6px 0}
#sndStage .strip.master{background:#c4a7f526}
#sndStage .io{width:100%;height:60px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px;background:#0006;border-radius:6px;padding-top:6px}
#sndStage .knob{height:50px;line-height:1.1;display:flex;flex-direction:column;align-items:center;font-size:10px;margin:0;color:#ccc}
#sndStage .knob input{width:78px;accent-color:#c4a7f5;margin:0}#sndStage .knob output{font-size:10px}
#sndStage .fz{display:flex;gap:8px;height:140px;align-items:stretch}
#sndStage .fader{writing-mode:vertical-lr;direction:rtl;width:30px;height:140px;margin:0;accent-color:#e9e9ee;cursor:ns-resize;touch-action:none}
#sndStage .fader.red{accent-color:#ff6a5f}
#sndStage .meter{width:7px;background:#000;border-radius:3px;display:flex;align-items:flex-end;overflow:hidden}
#sndStage .meter span{display:block;width:100%;height:0;background:linear-gradient(to top,#35d06a,#35d06a 60%,#ffd23f)}
#sndStage .meter.clip{background:#e5322b}
#sndStage .hw{font-size:11px;padding:2px 8px;background:#2a2d33;color:#eee;border:1px solid #555}
#sndStage .hw.mute.on{background:#e5483f;color:#fff}
#sndStage .port{width:30px;height:30px;padding:0;border-radius:50%;background:#0b0b0d;border:3px solid #9aa0a8;position:relative;z-index:2;flex:none;cursor:pointer;min-height:0}
#sndStage .port i{display:none}
#sndStage .port.xlr i{display:block;position:absolute;width:5px;height:5px;border-radius:50%;left:4px;top:10px}
#sndStage .port.xlr i:nth-child(2){left:15px}#sndStage .port.xlr i:nth-child(3){left:10px;top:3px}
#sndStage .port.female i{background:#000;box-shadow:0 0 0 1.5px #c9ced6}#sndStage .port.male i{background:#f1d68a}
#sndStage .port.usbb,#sndStage .port.usba,#sndStage .port.usbmic,#sndStage .port.pcpw{border-radius:5px}
#sndStage .port.usba{height:18px;border-color:#4b8bff}#sndStage .port.usbb{border-color:#4b8bff}
#sndStage .port.mains{border-color:#eee;background:radial-gradient(circle at 35% 50%,#777 3px,transparent 4px),radial-gradient(circle at 65% 50%,#777 3px,#0b0b0d 4px)}
#sndStage .port.used{box-shadow:0 0 0 3px #c4a7f5}
#sndStage .led{width:10px;height:10px;border-radius:50%;background:#5a1c18}#sndStage .led.on{background:#4dff88;box-shadow:0 0 8px #4dff88}
#sndStage .screen{background:#0a2b33;color:#7fe8ff;border-radius:4px;padding:3px;width:100%;min-height:36px;font-size:11px;text-align:center}
#sndTasks{list-style:none;padding:0;margin:6px 0;columns:3;column-gap:18px;font-size:13px}#sndTasks li.ok{color:#1d8a47;font-weight:700}
#sndBig{width:100%;font-size:19px;font-weight:800;padding:9px;margin:2px 0 8px;background:#8f2a24;color:#fff;border:2px solid #d5453f;border-radius:8px}
#sndBig.live{background:#14703a;border-color:#4dff88;box-shadow:0 0 14px #4dff8880}
#sndStage .srcrow{height:24px;display:flex;gap:3px;align-items:center}#sndStage small.voice{height:14px;color:#c4a7f5;font-size:10px}
#sndStage .up{cursor:pointer;margin:0;font-size:14px}#sndStage .up input{position:absolute;width:1px;height:1px;opacity:0}#sndStage .up:focus-within{outline:2px solid #c4a7f5}
#sndStage .blink{animation:sndblink .8s steps(2) infinite}@keyframes sndblink{50%{background:#2b62c9}}
#sndDlg.mixonly #sndTaskBox,#sndDlg.mixonly #sndTray,#sndDlg.mixonly #sndEnds,#sndDlg.mixonly .gear,#sndDlg.mixonly .cap{display:none!important}
#sndDlg.mixonly .mixer{margin-top:0}#sndDlg.mixonly{width:100vw;height:98vh}
.credit{font-size:11px;opacity:.7;margin:6px 0 0}
@media(max-width:900px){#sndTasks{columns:2}}@media(max-width:640px){#sndTasks{columns:1}}`;
document.head.appendChild(el('style','',css));
const dlg=el('dialog','',`<div class="bar"><h2 id="sndTitle">🎛 סימולטור חיבור מיקסר</h2><span style="flex:1"></span>
    <button type="button" id="sndView" aria-pressed="false">👁 צפייה במיקסר</button><button type="button" id="sndAll">🗣 כולם מדברים</button><button type="button" id="sndSolve">הראה חיבור נכון</button><button type="button" id="sndReset">התחל מחדש</button><button type="button" id="sndClose">סגור</button></div>
  <button type="button" id="sndBig"></button>
  <details id="sndTaskBox" open><summary><b>המשימה</b> · <span id="sndScore"></span></summary><ul id="sndTasks"></ul></details>
  <div class="bar" id="sndTray"></div><div class="bar" id="sndEnds"></div>
  <p id="sndMsg" role="status"></p>
  <div id="sndWrap"><div id="sndStage"></div></div>
  <details><summary><b>הסבר קצר</b></summary><ul>
    <li><b>מיקרופון דינמי</b>: עמיד, קולט פחות רעשי חדר, ולא צריך מתח. <b>קונדנסר</b> רגיש יותר וצריך 48V.</li>
    <li><b>XLR</b>: שלושה מוליכים (מאוזן), ולכן הוא מסנן רעשים גם בכבל ארוך. הקצה הנקבה למיקרופון, הזכר למיקסר.</li>
    <li><b>GAIN</b> קובע כמה חזק האות נכנס. אם המד אדום, יש עיוות. <b>פיידר</b> קובע כמה ממנו יוצא למיקס.</li>
    <li><b>FX</b> שולח חלק מהערוץ לאפקט. פיידר "אפקטים" קובע כמה מהאפקט נשמע.</li>
    <li><b>PL</b>: תקע 6.35 מ״מ. סטריאו (שתי טבעות) לאוזניות, מונו (טבעת אחת) לגיטרה.</li>
    <li><b>סדר עבודה</b>: מחברים כשהכול כבוי, פיידרים למטה, מדליקים, מכוונים GAIN ומעלים. בסיום: מורידים, מכבים ומנתקים.</li></ul></details>
  <p class="credit">קולות: Allison Smith, June Wallack, Maxim Topal, Menardi/Flora (חבילות Asterisk). מוזיקה: Manolo Camp, Macroform. רישיונות <a href="sounds/CREDITS.txt" target="_blank" rel="noopener">CC BY-SA / CC BY</a>.</p>`);
dlg.id='sndDlg';dlg.setAttribute('aria-labelledby','sndTitle');document.body.appendChild(dlg);
const open=el('button','','🎛 סימולטור סאונד');open.id='openSound';open.type='button';
const before=$('learn');before.parentNode.insertBefore(open,before);
if(typeof HELP!=='undefined')HELP['#openSound']=['סימולטור סאונד','תרגול חיבור מיקסר, מיקרופונים, אוזניות ומחשב.','מלמד לבחור כבלים, לחבר בסדר נכון ולאזן ערוצים.'];

open.onclick=()=>{preload();if(A)A.ctx.resume();if(document.body.classList.contains('learning'))$('learn').click();if(!S){S=fresh();dlg.showModal();build();say('התחילו בבחירת מיקרופון לכל ערוץ שתרצו, ואז בחרו כבל.')}else{dlg.showModal();render()}meters();fit()};
dlg.addEventListener('close',()=>{if(A)A.ctx.suspend()});
dlg.addEventListener('keydown',e=>e.stopPropagation());
$('sndClose').onclick=()=>dlg.close();
$('sndBig').onclick=e=>{e.stopPropagation();togglePower()};
$('sndView').onclick=e=>{e.stopPropagation();const on=dlg.classList.toggle('mixonly');$('sndView').classList.toggle('on',on);$('sndView').setAttribute('aria-pressed',on);$('sndView').textContent=on?'↩ חזרה לשולחן':'👁 צפייה במיקסר';S.hand=null;render()};
$('sndAll').onclick=e=>{e.stopPropagation();audio();const live=[0,1,2,3,4,5].filter(wired),stop=live.length&&live.every(i=>S.talk[i]);S.talk=S.talk.map((v,i)=>!stop&&wired(i)?1:0);
  if(!live.length)say('אין עדיין מיקרופון מחובר ופעיל. חברו מיקרופונים והדליקו את המיקסר.','bad');else say(stop?'כולם שתקו.':!phonesIn()?'המדים זזים, אבל כדי לשמוע צריך לחבר אוזניות.':'כל המיקרופונים המחוברים מדברים.');render()};
$('sndReset').onclick=()=>{S=fresh();build();say('התחלנו מחדש.')};
$('sndSolve').onclick=()=>{audio();solve()};
dlg.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!S)return;const d=b.dataset;
  if(d.port){audio();return clickPort(d.port)}
  if(d.cable)return pickCable(d.cable);
  if(d.end){S.hand.end=+d.end;return render()}
  if(d.talk!==undefined){const i=+d.talk;audio();S.talk[i]=S.talk[i]?0:1;
    if(S.talk[i]&&!wired(i))say(!micCabled(i)?'המיקרופון לא מחובר בכבל XLR, ולכן לא קורה כלום.':!S.power?'המיקסר כבוי.':'מיקרופון קונדנסר צריך מתח 48V.','bad');
    else if(S.talk[i]&&!phonesIn())say('המד זז, אבל כדי לשמוע צריך לחבר אוזניות.');return render()}
  if(d.mute){S.ch[d.mute].mute=!S.ch[d.mute].mute;return render()}
  if(b.id==='sndPower')return togglePower();
  if(b.id==='p48'){S.p48=!S.p48;say(S.p48?'48V פועל. מתח פנטום נדרש רק לקונדנסר.':'48V כבוי.');return render()}
  if(b.id==='btPair'){if(!S.power){say('הדליקו קודם את המיקסר.','bad');return}
    if(S.bt){S.bt=false;S.btPlay=false;say('הבלוטות׳ נותק.')}else{S.pairing=!S.pairing;say(S.pairing?'המיקסר במצב צימוד. עכשיו בחרו ZAVIT-MIX בטלפון.':'הצימוד בוטל.')}return render()}
  if(b.id==='btJoin'){S.bt=true;S.pairing=false;say('✓ הטלפון מחובר בבלוטות׳. לחצו "נגן שיר" והעלו את פיידר הבלוטות׳.','good');return render()}
  if(d.play==='pc'){audio();S.pcPlay=!S.pcPlay;if(S.pcPlay&&!pcLinked())say('כדי שהמחשב יישמע צריך USB, טעינה ומיקסר דולק.','bad');return render()}
  if(d.play==='bt'){audio();S.btPlay=!S.btPlay;if(S.btPlay&&!S.bt)say('הטלפון עוד לא צומד. לחצו "צימוד" במיקסר.','bad');return render()}
});
dlg.addEventListener('input',e=>{
  const x=e.target,d=x.dataset;
  if(d.ch){const v=+x.value;S.ch[d.ch][d.k]=v;const o=d.k==='fader'?$('f_'+d.ch):x.nextElementSibling;o.textContent=v;
    if(d.k==='gain'&&d.ch[0]==='c'&&v>80)say('⚠️ GAIN גבוה מדי: האות יתעוות.','bad')}
  else if(x.id==='masterF'){S.master=+x.value;$('f_master').textContent=S.master}
  else if(x.id==='hpVol')S.hp=+x.value;
  else return;
  apply();status();
});
dlg.addEventListener('change',e=>{
  const x=e.target;
  if(x.dataset.file){const id=x.dataset.file,f=x.files[0];if(!f)return;f.arrayBuffer().then(async buf=>{const old=OWN[id];OWN[id]=buf;audio();if(await load(id)){say('✓ ההקלטה שלכם נטענה לערוץ '+id[1]+'.','good');build()}else{if(old)OWN[id]=old;else delete OWN[id]}});return}
  if(x.dataset.mic!==undefined){const i=+x.dataset.mic;S.cables=S.cables.filter(c=>!c.at.includes('mic'+i));if(S.hand&&S.hand.at.includes('mic'+i))S.hand=null;S.mics[i]=x.value||null;S.talk[i]=0;build();
    if(x.value==='usb')say('מיקרופון USB לא מתאים למיקסר הזה: אין לו יציאת XLR.','bad');else if(x.value==='cond')say('קונדנסר יעבוד רק עם 48V. למשימה מתאים מיקרופון דינמי.');else if(x.value)say('בחירה טובה. עכשיו בחרו כבל XLR.','good')}
  else if(x.id==='hpType'){S.cables=S.cables.filter(c=>!c.at.includes('hpEnd'));if(S.hand&&S.hand.at.includes('hpEnd'))S.hand=null;S.phones=x.value;build()}
  else if(x.id==='fxType'){S.fxType=x.value;apply()}
});
$('sndStage').addEventListener('pointermove',e=>{if(!S||!S.hand)return;const r=$('sndStage').getBoundingClientRect();const z=r.width/$('sndStage').offsetWidth||1;mouse=[(e.clientX-r.left)/z,(e.clientY-r.top)/z];cables()});
window.addEventListener('resize',()=>{if(dlg.open)fit()});
dlg.addEventListener('toggle',()=>{if(S&&dlg.open)fit()},true);
})();
