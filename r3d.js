import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const scene=new THREE.Scene();
scene.environment=new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.04).texture;
const camera=new THREE.PerspectiveCamera(40,2.39,.08,300);
const hemi=new THREE.HemisphereLight(0xffffff,0x665544,1);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffffff,2);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14});sun.shadow.bias=-.0004;sun.shadow.normalBias=.02;scene.add(sun);

const tl=new THREE.TextureLoader();
const tex=async(u,color)=>{const t=await tl.loadAsync(u);t.flipY=false;if(color)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
const shadows=o=>o.traverse(m=>{if(m.isMesh){m.castShadow=m.receiveShadow=true;m.frustumCulled=false}});
const loader=new GLTFLoader(),lib={},skins={},painted=new Map();
const image=u=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=u});
/* repaint the masked parts of a texture: channels maps a mask channel to a colour; no mask means the whole texture */
function paint(source,mask,channels,key){let t=painted.get(key);if(t)return t;
  const im=source.image,c=document.createElement('canvas'),W=c.width=im.width,H=c.height=im.height,g=c.getContext('2d',{willReadFrequently:true});
  let m=null;if(mask){g.drawImage(mask,0,0,W,H);m=g.getImageData(0,0,W,H).data;g.clearRect(0,0,W,H)}
  g.drawImage(im,0,0);const img=g.getImageData(0,0,W,H),p=img.data;
  for(const[ch,hex,soft=.65]of channels){const n=parseInt(hex.slice(1),16),col=[n>>16,n>>8&255,n&255];let sum=0,w=0;
    for(let i=0;i<p.length;i+=4){const a=m?m[i+ch]/255:p[i+3]/255;if(a){sum+=a*(p[i]+p[i+1]+p[i+2])/3;w+=a}}
    const base=sum/(w||1)||1;
    for(let i=0;i<p.length;i+=4){const a=m?m[i+ch]/255:1;if(!a)continue;const k=Math.max(.6,Math.min(1.5,Math.pow((p[i]+p[i+1]+p[i+2])/3/base,soft)));
      for(let j=0;j<3;j++)p[i+j]=p[i+j]*(1-a)+Math.min(255,col[j]*k)*a}}
  g.putImageData(img,0,0);t=new THREE.CanvasTexture(c);t.flipY=false;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;painted.set(key,t);
  if(painted.size>24){const old=painted.keys().next().value;painted.get(old).dispose();painted.delete(old)}
  return t}
function recolor(obj,key,colors){const s=skins[key];if(!s||!colors)return;
  const pick=list=>list.filter(x=>x[1]);
  obj.traverse(m=>{if(!m.isMesh)return;const fix=old=>{const n=old.name;let src,mask,ch;
      if(/opacity/i.test(n)&&s.hair){src=s.hair;ch=pick([[0,colors.hair,.4]])}
      else if(/head/i.test(n)){src=s.head;mask=s.headMask;ch=pick([[0,colors.hair,.4],[2,colors.skin]]);if(!mask)ch=[]}
      else{src=s.body;mask=s.bodyMask;ch=pick([[0,colors.top],[1,colors.bottom],[2,colors.skin]]);if(!mask)ch=[]}
      if(!ch.length)return old;const copy=old.clone();copy.map=paint(src,mask,ch,[key,n,ch.join()].join());return copy};
    m.material=Array.isArray(m.material)?m.material.map(fix):fix(m.material)})}
async function person(k){
  const [g,bc,bn,hc,hn,hair]=await Promise.all([loader.loadAsync(`models/${k}.glb`),tex(`models/${k}_body.jpg`,1),tex(`models/${k}_body_n.jpg`),tex(`models/${k}_head.jpg`,1),tex(`models/${k}_head_n.jpg`),k[0]==='c'?null:tex(`models/${k}_hair.png`,1)]);
  const[bodyMask,headMask]=await Promise.all([image(`models/${k}_body_c.png`),image(`models/${k}_head_c.png`)]);skins[k]={body:bc,head:hc,hair,bodyMask,headMask};
  g.scene.traverse(m=>{if(!m.isMesh)return;const fix=old=>{const n=old.name,o={name:n,roughness:.75,metalness:0,envMapIntensity:.45};
      if(hair&&/opacity/i.test(n))Object.assign(o,{map:hair,alphaTest:.45,side:THREE.DoubleSide});else if(/head/i.test(n))Object.assign(o,{map:hc,normalMap:hn,roughness:.6});else Object.assign(o,{map:bc,normalMap:bn});
      return new THREE.MeshStandardMaterial(o)};
    m.material=Array.isArray(m.material)?m.material.map(fix):fix(m.material)});
  shadows(g.scene);lib[k]=g.scene}
/* wraps a model so it stands on the floor, centred, facing +x */
function fit(root,turn,size,axis){const inner=new THREE.Group();root.rotation.y+=turn;inner.add(root);
  let b=new THREE.Box3().setFromObject(inner,true),s=b.getSize(new THREE.Vector3());
  inner.scale.setScalar(size/s[axis]);b=new THREE.Box3().setFromObject(inner,true);const c=b.getCenter(new THREE.Vector3());
  inner.position.set(-c.x,-b.min.y,-c.z);const w=new THREE.Group();w.add(inner);return w}
async function prop(k){const g=await loader.loadAsync(`models/${k}.glb`);shadows(g.scene);
  if(k==='chair'){const f=g.scene.getObjectByName('SheenChair_fabric');if(f)f.material=f.material.clone()}
  lib[k]=g.scene}

/* posing: aim each bone at a world direction, whatever its local axes are */
const V=()=>new THREE.Vector3(),Q=()=>new THREE.Quaternion();
function aim(bone,child,dir){bone.updateWorldMatrix(true,true);const a=child.getWorldPosition(V()).sub(bone.getWorldPosition(V())).normalize();
  const delta=Q().setFromUnitVectors(a,dir.clone().normalize()),world=bone.getWorldQuaternion(Q()),parent=bone.parent.getWorldQuaternion(Q());
  bone.quaternion.copy(parent.invert().multiply(delta.multiply(world)))}
function makePerson(key){const model=clone(lib[key]),bones={};
  model.traverse(o=>{if(o.isBone||/^Bip0\d/.test(o.name))bones[o.name.replace(/[^a-z0-9]/gi,'').replace(/^Bip0\d/,'')]=o});
  model.updateMatrixWorld(true);
  const at=n=>bones[n].getWorldPosition(V()),f=at('LToe0').sub(at('LFoot'));const turn=Math.atan2(f.z,f.x);
  const box=new THREE.Box3().setFromObject(model,true),height=box.max.y-box.min.y;
  const holder=new THREE.Group(),inner=new THREE.Group();model.rotation.y+=turn;inner.add(model);holder.add(inner);
  const rest=Object.values(bones).map(b=>[b,b.quaternion.clone()]);
  holder.userData={bones,rest,inner,height};return holder}
/* holder is at the origin and unrotated while posing, so forward=+x, left=-z */
function pose(h,posture,gesture,swing,time,look){const{bones:b,rest,inner}=h.userData;rest.forEach(([o,q])=>o.quaternion.copy(q));inner.position.set(0,0,0);inner.rotation.set(0,0,0);h.updateMatrixWorld(true);
  const d=(x,y,z)=>new THREE.Vector3(x,y,z),footRest=b.LFoot.getWorldPosition(V()).y;
  for(const[S,z]of[['L',-1],['R',1]]){const sw=swing*-z,arm=(u,f)=>{aim(b[S+'UpperArm'],b[S+'Forearm'],u);aim(b[S+'Forearm'],b[S+'Hand'],f)},leg=(t,c)=>{aim(b[S+'Thigh'],b[S+'Calf'],t);aim(b[S+'Calf'],b[S+'Foot'],c)};
    if(posture==='sit'){arm(d(.18,-1,z*.14),d(.85,-.42,-z*.12));leg(d(1,-.04,z*.1),d(.06,-1,0))}
    else if(posture==='floor'){arm(d(-.25,-1,z*.25),d(.5,-.7,-z*.1));leg(d(1,0,z*.18),d(1,-.04,z*.08))}
    else if(posture==='crouch'){arm(d(.35,-.9,z*.2),d(.9,-.3,-z*.1));leg(d(.8,-.3,z*.18),d(-.55,-.83,0))}
    else if(posture==='lie'){arm(d(0,-1,z*.2),d(0,-1,z*.1));leg(d(0,-1,z*.06),d(0,-1,0))}
    else{if(posture==='run')arm(d(-sw*.9,-1,z*.18),d(.75-sw*.5,.05,0));else arm(d(-sw*.6,-1,z*.13),d(.14-sw*.7,-1,z*.05));
      leg(d(sw,-1,0),d(sw-Math.max(0,sw)*(posture==='run'?1.5:.9),-1,0))}
    const R=z>0,wave=Math.sin(time*9);
    if(gesture==='talk')arm(d(.12,-1,z*.2),d(.8,-.2+Math.sin(time*4+z*1.7)*.3,z*Math.sin(time*2.6)*.2));
    if(gesture==='wave'&&R)arm(d(.1,.1,1),d(.1,1,wave*.45));
    if(gesture==='point'&&R)arm(d(1,-.06,.12),d(1,.02,0));
    if(gesture==='clap')arm(d(.35,-.85,z*.18),d(.75,.35,-z*(.3+.3*Math.abs(Math.sin(time*8)))));
    if(gesture==='hand'&&R)arm(d(.15,.75,.55),d(.05,1,.05));
    if(gesture==='raise')arm(d(.1,1,z*.35),d(0,1,z*.05))}
  h.updateMatrixWorld(true);
  const yaw=gesture==='around'?Math.sin(time*1.6)*1.1:look;
  if(yaw){const head=b.Head,world=Q().setFromAxisAngle(d(0,1,0),-yaw).multiply(head.getWorldQuaternion(Q()));head.quaternion.copy(head.parent.getWorldQuaternion(Q()).invert().multiply(world))}
  h.updateMatrixWorld(true);
  if(posture==='sit'){inner.position.y=(h.userData.height<1.45?.63:.56)-b.LThigh.getWorldPosition(V()).y;inner.position.x=-.05;const knee=b.LCalf.getWorldPosition(V()).x;const edge=h.userData.height<1.45?.5:.36;if(knee<edge)inner.position.x+=edge-knee}
  else if(posture==='floor')inner.position.y=.11-b.LThigh.getWorldPosition(V()).y;
  else if(posture==='crouch')inner.position.y=footRest-b.LFoot.getWorldPosition(V()).y;
  else if(posture==='lie'){inner.rotation.z=Math.PI/2;inner.position.set(h.userData.height/2,.14,0)}}

const std=(color,roughness=.7,extra={})=>new THREE.MeshStandardMaterial({color,roughness,...extra});
function canvasTex(w,draw,rx,ry){const c=document.createElement('canvas');c.width=c.height=w;draw(c.getContext('2d'),w);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;return t}
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const planks=(g,w)=>{for(let i=0;i<8;i++){const x=i*w/8,off=rnd()*w;for(let y=-off;y<w;y+=w*.7){g.fillStyle=`hsl(${27+rnd()*6} 38% ${34+rnd()*14}%)`;g.fillRect(x,y,w/8,w*.7);g.fillStyle='#0004';g.fillRect(x,y,w/8,2)}g.fillStyle='#0004';g.fillRect(x,0,2,w);
  for(let j=0;j<45;j++){g.fillStyle=`rgba(50,25,8,${rnd()*.18})`;g.fillRect(x+rnd()*w/8,rnd()*w,1,20+rnd()*90)}}};
const noise=(base,a="1c")=>(g,w)=>{g.fillStyle=base;g.fillRect(0,0,w,w);for(let i=0;i<9000;i++){g.fillStyle=rnd()<.5?'#0000001c':'#ffffff18';g.fillRect(rnd()*w,rnd()*w,2+rnd()*3,2+rnd()*3)}};
const floorIn=std(0xffffff,.55,{map:canvasTex(1024,planks,40,40)}),floorOut=std(0xffffff,.95,{map:canvasTex(512,noise('#77736a'),60,60)});
const floor=new THREE.Mesh(new THREE.PlaneGeometry(120,120),floorIn);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const doorMat=std(0x7a5236,.55);const plaster=std(0xd8d2c6,.9,{map:canvasTex(256,(g,w)=>{g.fillStyle='#ebe7de';g.fillRect(0,0,w,w);for(let i=0;i<2500;i++){g.fillStyle=rnd()<.5?'#0000000a':'#ffffff0c';g.fillRect(rnd()*w,rnd()*w,2,2)}},1,1)}),wood=std(0xffffff,.45,{map:canvasTex(512,planks,1,1)}),black=std(0x151515,.45,{metalness:.5});
function mesh(geo,mat,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;return m}
const Box=(a,b,c)=>new THREE.BoxGeometry(a,b,c),Cyl=(a,b,h)=>new THREE.CylinderGeometry(a,b,h,20);
function stand(g,h){g.add(mesh(Cyl(.02,.025,h),black,0,h/2));for(let i=0;i<3;i++){const a=i*Math.PI*2/3,l=mesh(Cyl(.015,.015,.7),black,Math.cos(a)*.22,.24,Math.sin(a)*.22);l.rotation.set(Math.sin(a)*-.75,0,Math.cos(a)*.75);g.add(l)}}
const leafTex=canvasTex(128,(g,w)=>{g.clearRect(0,0,w,w);for(let i=0;i<22;i++){g.save();g.translate(20+rnd()*88,20+rnd()*88);g.rotate(rnd()*6.3);g.fillStyle=`hsl(${90+rnd()*30} 45% ${22+rnd()*22}%)`;g.beginPath();g.ellipse(0,0,17,8,0,0,7);g.fill();g.restore()}},1,1);
const leafMat=new THREE.MeshStandardMaterial({map:leafTex,alphaTest:.5,side:THREE.DoubleSide,roughness:.8});
const M={};const mat=(c,r=.6,x)=>M[c+r+JSON.stringify(x||0)]||=std(c,r,x);
const screenMat=new THREE.MeshBasicMaterial({map:canvasTex(256,(g,w)=>{const s=g.createLinearGradient(0,0,w,w);s.addColorStop(0,'#1d4f8c');s.addColorStop(.6,'#46a0b8');s.addColorStop(1,'#e8b56a');g.fillStyle=s;g.fillRect(0,0,w,w);g.fillStyle='#0c2238';g.beginPath();g.moveTo(0,w);g.lineTo(w*.35,w*.5);g.lineTo(w*.6,w*.78);g.lineTo(w*.78,w*.62);g.lineTo(w,w*.85);g.lineTo(w,w);g.fill()},1,1)});
/* props are modelled facing +x, resting on y=0 */
function makeProp(type,g){const add=(geo,m,x,y,z)=>{const o=mesh(geo,m,x,y,z);g.add(o);return o},box=(a,b,c,m,x,y,z)=>add(Box(a,b,c),m,x,y,z),cyl=(a,b,h,m,x,y,z)=>add(Cyl(a,b,h),m,x,y,z),ball=(r,m,x,y,z)=>add(new THREE.SphereGeometry(r,32,20),m,x,y,z),disc=(r,t,m,x,y,z)=>{const c=cyl(r,r,t,m,x,y,z);c.rotation.z=Math.PI/2;return c};
  const chrome=mat(0xc9ced2,.25,{metalness:.9}),dark=mat(0x1b1d21,.4),white=mat(0xf1eee8,.9);
  if(type==='bed'){box(2.1,.25,1.6,wood,0,.2,0);box(2,.22,1.5,white,0,.44,0);box(1.35,.06,1.56,mat(0x5b7398,.95),.34,.555,0);for(const z of[-.36,.36])box(.36,.13,.58,white,-.74,.6,z);box(.09,1,1.66,wood,-1.08,.5,0);for(const x of[-.95,.95])for(const z of[-.7,.7])box(.08,.1,.08,dark,x,.05,z)}
  if(type==='fridge'){const steel=mat(0xbfc5c9,.35,{metalness:.75});box(.68,1.8,.72,steel,-.02,.9,0);box(.04,1.14,.71,steel,.34,.6,0);box(.04,.6,.71,steel,.34,1.495,0);box(.035,.55,.025,dark,.39,.85,-.27);box(.035,.3,.025,dark,.39,1.4,-.27)}
  if(type==='desk'){box(.7,.04,1.4,wood,0,.73,0);for(const x of[-.3,.3])for(const z of[-.65,.65])box(.05,.71,.05,dark,x,.355,z);box(.55,.22,.4,wood,0,.6,.42);disc(.015,.02,chrome,.29,.6,.42)}
  if(type==='shelf'){for(const z of[-.49,.49])box(.35,1.85,.03,wood,0,.925,z);box(.02,1.85,1,wood,-.165,.925,0);seed=23;for(let i=0;i<5;i++){const y=.02+i*.45;box(.35,.03,.98,wood,0,y,0);if(i<4)for(let z=-.45;z<.4;){const t=.025+rnd()*.035,hh=.22+rnd()*.14;box(.2+rnd()*.05,hh,t,mat([0x7a3e48,0x2f5d62,0xc9a24b,0x44546e,0xd8d0c0][rnd()*5|0],.8),.02,y+.015+hh/2,z+t/2);z+=t+.004+(rnd()<.12?.12:0)}}}
  if(type==='rug'){box(2.4,.012,1.7,mat(0x9c4a40,1),0,.006,0);box(2.1,.014,1.4,mat(0xd8c3a0,1),0,.007,0);box(1.8,.016,1.1,mat(0x34495e,1),0,.008,0)}
  if(type==='tv'){box(.38,.45,1.3,wood,0,.225,0);box(.02,.36,.6,dark,.19,.225,0);box(.14,.02,.4,dark,0,.46,0);box(.04,.1,.06,dark,0,.51,0);box(.05,.66,1.12,dark,0,.87,0);const s=add(new THREE.PlaneGeometry(1.08,.62),screenMat,.027,.87,0);s.rotation.y=Math.PI/2}
  if(type==='radio'){box(.13,.22,.38,mat(0x9b6a36,.45),0,.11,0);disc(.075,.012,dark,.068,.11,-.085);box(.008,.05,.14,mat(0xf0e2b8,.3),.068,.15,.095);for(const z of[.055,.135])disc(.022,.02,chrome,.072,.07,z);const a=cyl(.004,.004,.26,chrome,-.02,.33,.13);a.rotation.x=.45}
  if(type==='laptop'){box(.25,.016,.35,chrome,0,.008,0);box(.14,.003,.3,dark,-.02,.018,0);const lid=new THREE.Group();lid.position.set(-.125,.016,0);lid.rotation.z=.22;lid.add(mesh(Box(.01,.23,.35),chrome,0,.115,0));const s=new THREE.Mesh(new THREE.PlaneGeometry(.33,.21),screenMat);s.rotation.y=Math.PI/2;s.position.set(.006,.115,0);lid.add(s);g.add(lid)}
  if(type==='phone'){box(.155,.012,.075,dark,0,.006,0);box(.14,.002,.065,mat(0x2b4c66,.15),0,.013,0)}
  if(type==='lamp'){cyl(.16,.18,.03,dark,0,.015,0);cyl(.012,.012,1.35,chrome,0,.7,0);add(new THREE.CylinderGeometry(.14,.22,.28,28,1,true),mat(0xf2dfb4,.9,{emissive:0xffc877,emissiveIntensity:.6,side:THREE.DoubleSide}),0,1.46,0).castShadow=false;const l=new THREE.PointLight(0xffc583,4,7,1.8);l.position.y=1.45;g.add(l);const shade=g.children.find(c=>c.geometry?.type==='CylinderGeometry'&&c.geometry.parameters.openEnded);shade.material=shade.material.clone();g.userData.lamp={l,shade:shade.material}}
  if(type==='cup'){const m=mat(0xf4f4f2,.2);cyl(.042,.034,.11,m,0,.055,0);cyl(.036,.036,.004,mat(0x4a2c1a,.3),0,.111,0);add(new THREE.TorusGeometry(.028,.007,10,20),m,0,.058,.046).rotation.y=Math.PI/2}
  if(type==='bottle'){const m=mat(0x2f7a50,.08,{transparent:true,opacity:.85});cyl(.04,.04,.19,m,0,.095,0);cyl(.014,.04,.05,m,0,.215,0);cyl(.014,.014,.05,m,0,.265,0);cyl(.017,.017,.016,chrome,0,.292,0);cyl(.0405,.0405,.07,white,0,.1,0)}
  if(type==='books'){[0x7a3e48,0x2f5d62,0xc9a24b,0x44546e].forEach((c,i)=>{const b=box(.21,.042,.29,mat(c,.8),0,.022+i*.044,0);b.rotation.y=(i%2?.12:-.08);box(.2,.03,.005,white,0,.022+i*.044,.146).rotation.y=b.rotation.y})}
  if(type==='vase'){cyl(.11,.08,.2,mat(0xb5653f,.8),0,.1,0);seed=5;for(let i=0;i<90;i++){const l=add(new THREE.PlaneGeometry(.11,.11),leafMat,(rnd()-.5)*.2,.24+rnd()*.24,(rnd()-.5)*.2);l.rotation.set(rnd()*3,rnd()*6,rnd()*3)}}
  if(type==='box'){const c=mat(0xb08d5b,.95);box(.5,.45,.5,c,0,.225,0);box(.502,.004,.07,mat(0x8a6c40,.5),0,.451,0)}
  if(type==='suitcase'){const m=mat(0x2f4668,.45);box(.22,.58,.46,m,0,.32,0);for(const z of[-.1,.1])box(.025,.09,.025,chrome,0,.63,z);box(.035,.025,.225,dark,0,.68,0);for(const z of[-.18,.18])disc(.03,.14,dark,0,.03,z)}
  if(type==='ball'){ball(.12,mat(0xd6603a,.4),0,.12,0)}
  return g}
function build(o){const g=new THREE.Group(),h=o.h;
  if(o.type==='micdesk'){const s=h/.36,m=new THREE.Group(),steel=mat(0x9aa0a6,.3,{metalness:.85}),dark=mat(0x17181b,.45);g.add(m);m.scale.setScalar(s);
    m.add(mesh(Cyl(.07,.08,.025),dark,-.02,.012,0),mesh(Cyl(.011,.011,.24),steel,-.02,.14,0));
    const arm=mesh(Cyl(.009,.009,.14),steel,.02,.29,0);arm.rotation.z=-.9;m.add(arm);
    const body=mesh(Cyl(.033,.033,.15),dark,.09,.33,0);body.rotation.z=Math.PI/2;const grill=mesh(new THREE.SphereGeometry(.043,20,14),steel,.175,.33,0),ring=mesh(Cyl(.036,.036,.02),steel,.135,.33,0);ring.rotation.z=Math.PI/2;
    const pop=mesh(new THREE.TorusGeometry(.062,.006,8,32),dark,.245,.33,0);pop.rotation.y=Math.PI/2;const net=new THREE.Mesh(new THREE.CircleGeometry(.06,32),new THREE.MeshStandardMaterial({color:0x222222,transparent:true,opacity:.35,side:THREE.DoubleSide}));net.position.copy(pop.position);net.rotation.y=Math.PI/2;
    m.add(body,grill,ring,pop,net,mesh(Box(.008,.07,.008),steel,.21,.262,0));return g}
  if(o.type==='boom'){const reach=o.reach??1.4,black2=mat(0x15161a,.5),fur=mat(0x55595f,1),steel=mat(0x8a9096,.35,{metalness:.8});stand(g,h);
    g.add(mesh(new THREE.SphereGeometry(.05,16,10),black2,0,h,0));const tip=h-.08,len=Math.hypot(reach+.35,.08),pole=mesh(Cyl(.014,.014,len),steel,(reach-.35)/2,h-.04,0);pole.rotation.z=Math.PI/2-Math.atan2(.08,reach+.35)*1;g.add(pole);
    g.add(mesh(Box(.16,.12,.12),black2,-.38,h+.01,0),mesh(Cyl(.004,.004,.14),black2,reach,tip-.06,0));
    const mic=new THREE.Group();mic.position.set(reach,tip-.16,0);mic.rotation.z=-.45;const tube=mesh(new THREE.CapsuleGeometry(.055,.26,6,16),fur);tube.rotation.z=Math.PI/2;const ring=mesh(new THREE.TorusGeometry(.075,.008,8,24),black2);ring.rotation.y=Math.PI/2;mic.add(tube,ring);g.add(mic);return g}
  if(o.type==='greenscreen'){const w=o.d||2,cloth=std(0x00b140,.95),metal=mat(0xaeb4b9,.35,{metalness:.8}),base=.09;
    g.add(mesh(Box(.015,h-base,w),cloth,0,base+(h-base)/2,0),mesh(Box(.13,.09,w+.12),metal,0,.045,0),mesh(Box(.035,.035,w+.04),metal,0,h,0),mesh(Cyl(.012,.012,h-.05),metal,-.07,h/2,0));
    for(const z of[-w*.35,w*.35])g.add(mesh(Box(.42,.025,.06),metal,0,.012,z));return g}
  const T=types[o.type];if(T&&T.g){makeProp(o.type,g);g.scale.y=o.h/T.h;return g}
  if(o.type==='actor'){const p=makePerson(o.model);recolor(p,o.model,o.colors);return p}
  if(o.type==='chair'||o.type==='sofa'){const s=o.type==='chair'?fit(clone(lib.chair),Math.PI/2,h,'y'):fit(clone(lib.sofa),0,2,'x');return s}
  if(o.type==='car'){const src=clone(lib.car),s=new THREE.Box3().setFromObject(src,true).getSize(V());return fit(src,s.z>s.x?Math.PI/2:0,4.3,'x')}
  if(o.type==='table'){const w=o.w||1.4,d=o.d||.8;
    if(o.shape==='round'||o.shape==='oval'){const top=mesh(new THREE.CylinderGeometry(.5,.5,.05,48),wood,0,h-.025);top.scale.set(w,1,d);g.add(top);
      for(const x of o.shape==='oval'&&w>1.4?[-w*.25,w*.25]:[0]){g.add(mesh(Cyl(.045,.055,h-.06),black,x,(h-.05)/2,0));const foot=mesh(Cyl(.5,.5,.03),black,x,.015,0);foot.scale.set(Math.min(w,d)*.55,1,Math.min(w,d)*.55);g.add(foot)}}
    else{g.add(mesh(Box(w,.05,d),wood,0,h-.025));for(const x of[-1,1])for(const z of[-1,1])g.add(mesh(Cyl(.028,.02,h-.05),black,x*(w/2-.08),(h-.05)/2,z*(d/2-.08)))}}
  if(o.type==='tree'){const R=(o.w||1.2)/2;g.add(mesh(Cyl(R*.08,R*.14,h*.62),std(0x5a3d28,.95),0,h*.31));
    const n=520,leaves=new THREE.InstancedMesh(new THREE.PlaneGeometry(R*.45,R*.45),leafMat,n),m=new THREE.Object3D();seed=11;
    for(let i=0;i<n;i++){const u=rnd()*2-1,a=rnd()*6.283,r=R*Math.cbrt(rnd()),q=Math.sqrt(1-u*u);m.position.set(r*q*Math.cos(a),h-R*1.1+r*u*1.1,r*q*Math.sin(a));m.rotation.set(rnd()*3,rnd()*6,rnd()*3);m.updateMatrix();leaves.setMatrixAt(i,m.matrix)}
    leaves.castShadow=true;g.add(leaves)}
  if(o.type==='light'){stand(g,h);const head=new THREE.Group();head.position.y=h;head.add(mesh(Box(.14,.46,.62),black));const face=new THREE.Mesh(new THREE.PlaneGeometry(.56,.4),new THREE.MeshBasicMaterial({color:0xfff2d8}));face.position.x=.072;face.rotation.y=Math.PI/2;head.add(face);head.rotation.z=-.3;g.add(head);
    const l=new THREE.SpotLight(0xffe4bd,22,16,.75,.5,1.5);l.position.set(.1,h,0);l.target.position.set(2.5,.9,0);g.add(l,l.target);g.userData.spot={l,face,head}}
  if(o.type==='camera'&&o.rig&&o.rig!=='tripod'){const body=(x,y)=>{g.add(mesh(Box(.34,.18,.14),black,x-.03,y));const l=mesh(Cyl(.055,.06,o.rig==='zoom'?.34:.18),black,x+(o.rig==='zoom'?.3:.22),y);l.rotation.z=Math.PI/2;g.add(l)};
    const rod=(x,y,z,len)=>g.add(mesh(Cyl(.016,.016,len),black,x,y,z));
    if(o.rig==='shoulder'){body(0,h);g.add(mesh(Box(.2,.06,.3),black,-.18,h-.12));for(const z of[-.16,.16])rod(.12,h-.16,z,.18)}
    if(o.rig==='steadicam'){body(0,h);rod(-.03,h-.4,0,.62);g.add(mesh(Box(.22,.09,.16),black,-.03,h-.72));g.add(mesh(Box(.02,.12,.18),mat(0x1d4f8c,.2),.09,h-.6));const arm=mesh(Box(.4,.04,.04),black,-.24,h-.42);arm.rotation.z=-.25;g.add(arm);g.add(mesh(Box(.1,.36,.34),black,-.47,h-.5))}
    if(o.rig==='dolly'){g.add(mesh(Box(.9,.1,.6),black,0,.18));for(const x of[-.34,.34])for(const z of[-.26,.26]){const w=mesh(Cyl(.09,.09,.07),mat(0x777777,.4),x,.11,z);w.rotation.x=Math.PI/2;g.add(w)}rod(0,(h+.2)/2,0,h-.3);body(0,h);for(const z of[-.26,.26])g.add(mesh(Box(2.6,.03,.04),mat(0xb9bec3,.3,{metalness:.8}),0,.015,z));for(let x=-1.2;x<=1.21;x+=.3)g.add(mesh(Box(.06,.02,.66),wood,x,.01,0))}
    if(o.rig==='zoom'){stand(g,h-.1);body(0,h)}
    if(o.rig==='phone'){stand(g,h-.09);g.add(mesh(Box(.02,.16,.08),black,0,h));g.add(mesh(Box(.022,.015,.015),mat(0x3355aa,.1),.012,h+.06))}
    return g}
  if(o.type==='camera'){stand(g,h-.1);g.add(mesh(Box(.34,.18,.14),black,-.03,h));const lens=mesh(Cyl(.055,.06,.18),black,.22,h);lens.rotation.z=Math.PI/2;g.add(lens);g.add(mesh(Box(.12,.07,.05),black,-.08,h+.125))}
  return g}

let actionAt,types={};
const nodes=new Map(),walls=new THREE.Group();scene.add(walls);let wallKey='';
function sync(S,cam,time,poseAt){
  const key=JSON.stringify(S.walls)+S.tod+(window.artStamp?.()||0);
  if(key!==wallKey){wallKey=key;let glows=0;walls.traverse(m=>{m.geometry?.dispose();if(m.userData.art){m.material.map?.dispose();m.material.dispose()}});walls.clear();
    for(const l of S.walls){const dx=l.x2-l.x1,dy=l.y2-l.y1,L=Math.hypot(dx,dy),a=-Math.atan2(dy,dx);
      /* pieces are built in the wall's own frame: x runs along it from its first end */
      const g=new THREE.Group();g.position.set(l.x1,0,l.y1);g.rotation.y=a;walls.add(g);
      const piece=(from,to,y0,y1,t,mat)=>{if(to-from>.005)g.add(mesh(Box(to-from,y1-y0,t),mat,(from+to)/2,(y0+y1)/2,0))};
      const solid=(from,to)=>{piece(from,to,0,2.8,.12,plaster);piece(from,to,0,.1,.15,wood)};
      let at=-.06;for(const d of[...(l.doors||[])].sort((p,q)=>p.u-q.u)){const from=d.u*L-d.w/2,to=from+d.w;solid(at,from);at=Math.max(at,to);
        piece(from,to,2.1,2.8,.12,plaster);for(const x of[from,to])g.add(mesh(Box(.07,2.14,.16),wood,x,1.07,0));piece(from-.035,to+.035,2.1,2.17,.16,wood);
        const leaf=new THREE.Group();leaf.position.set(from+.035,0,0);leaf.rotation.y=-d.open*Math.PI/180*(d.flip?-1:1);const w=d.w-.07;
        leaf.add(mesh(Box(w,2.08,.045),doorMat,w/2,1.04,0));for(const z of[-.05,.05])leaf.add(mesh(Box(.11,.025,.03),black,w-.11,1.02,z));g.add(leaf)}
      solid(at,L+.06);
      /* decorations hang just proud of the plaster, on the chosen side */
      for(const a of l.art||[]){const side=a.side||1,tex=new THREE.CanvasTexture(window.artCanvas(a,S.tod));tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=8;
        const hang=new THREE.Group();hang.position.set(a.u*L,a.y,side*.062);hang.rotation.y=side>0?0:Math.PI;g.add(hang);
        const lit=a.kind==='neon'||a.kind==='screen'||a.kind==='window',opt={map:tex,transparent:a.kind==='neon'||a.kind==='clock',alphaTest:a.kind==='clock'?.5:0,depthWrite:a.kind!=='neon'};
        const face=new THREE.Mesh(new THREE.PlaneGeometry(a.w,a.h),lit?new THREE.MeshBasicMaterial({...opt,toneMapped:false}):std(0xffffff,.6));if(!lit)Object.assign(face.material,opt);face.userData.art=true;face.receiveShadow=!lit;
        const framed=a.kind==='picture'||a.kind==='screen'||a.kind==='window';if(framed){const f=a.kind==='screen'?.03:.05;hang.add(mesh(Box(a.w+f*2,a.h+f*2,.035),a.kind==='screen'?black:a.kind==='window'?plaster:wood,0,0,0))}
        face.position.z=framed?.019:.002;hang.add(face);
        if(lit&&S.tod==='night'&&glows<5){glows++;const pl=new THREE.PointLight(a.kind==='neon'?a.color||'#ff3da5':a.kind==='window'?0x8fb0ff:0x9fc0ff,a.kind==='neon'?1.6:.7,4.5,1.8);pl.position.z=.3;hang.add(pl)}}}}
  floor.material=S.walls.length?floorIn:floorOut;
  const seen=new Set();let actors=0,spots=0;
  for(const o of S.items){seen.add(o.id);const i=o.type==='actor'?actors++:0;
    const model=o.type==='actor'?(lib[o.model]?o.model:['f1','m1','f2','m2'][i%4]):'';
    const sig=[o.type,model,o.h,o.w,o.d,o.rig,o.shape,o.reach,JSON.stringify(o.colors||0)].join();let n=nodes.get(o.id);
    if(!n||n.sig!==sig){if(n)scene.remove(n.obj);n={sig,obj:build({...o,model})};if(o.type==='tv'||o.type==='laptop'){const l=new THREE.PointLight(0x8fb8ff,o.type==='tv'?1.8:.5,4,1.8);l.position.set(.4,o.type==='tv'?.9:.2,0);l.visible=false;n.obj.add(l);n.obj.userData.glow=l}nodes.set(o.id,n);scene.add(n.obj)}
    const p=poseAt(o,time),obj=n.obj;
    if(o.type==='actor'){const q=poseAt(o,time+.1),moving=Math.hypot(q.x-p.x,q.y-p.y)>.02,act=actionAt(o,time);
      let posture=act.posture;if(posture==='stand'&&moving)posture='walk';
      const gait=posture==='walk'||posture==='run',amp=posture==='run'?.75:.42,rate=posture==='run'?9:5.5;
      const swing=gait?Math.sin(moving?(p.x+p.y)*(posture==='run'?3:4.2):time*rate)*amp:0;
      let look=0;const target=act.look&&S.items.find(x=>x.id===act.look);
      if(target){const t=poseAt(target,time),a=Math.atan2(t.y-p.y,t.x-p.x)-p.r;look=Math.max(-1.2,Math.min(1.2,Math.atan2(Math.sin(a),Math.cos(a))))}
      obj.position.set(0,0,0);obj.rotation.set(0,0,0);obj.scale.setScalar(1);
      pose(obj,posture,act.gesture,swing,time,look);
      obj.scale.setScalar((!o.act&&!o.pose&&o.h<1.45?1.75:o.h)/obj.userData.height)}
    let lift=o.elev||0;
    if(o.type==='actor'){const a=actionAt(o,time);if(a.posture==='lie'||a.posture==='sit'){for(const s of S.items){if(s.type!=='bed')continue;const b=poseAt(s,time),c=Math.cos(b.r),n=Math.sin(b.r),dx=p.x-b.x,dy=p.y-b.y;if(Math.abs(dx*c+dy*n)<1.15&&Math.abs(-dx*n+dy*c)<.85)lift+=a.posture==='lie'?s.h*.58:0}}}
    obj.position.set(p.x,lift,p.y);obj.rotation.y=-p.r;obj.visible=o!==cam;
    const night=S.tod==='night',power=o.on===false?0:(o.power??100)/100,{spot,lamp,glow}=obj.userData;
    if(spot){const{l,face,head}=spot;l.color.set(o.color||'#ffe4bd');l.intensity=power*(night?24:S.tod==='gold'?24:14);l.angle=Math.min(1.45,(o.beam??86)*Math.PI/360);
      l.visible=power>0;l.castShadow=l.visible&&spots++<4;l.shadow.mapSize.set(1024,1024);l.shadow.bias=-.0005;l.shadow.normalBias=.03;
      const aim=o.aim??.9;l.target.position.set(2.5,aim,0);head.rotation.z=Math.atan2(aim-o.h,2.4);face.material.color.set(o.color||'#ffe4bd').multiplyScalar(power>0?1:.08)}
    if(lamp){lamp.l.color.set(o.color||'#ffc583');lamp.l.intensity=power*(night?6:4);lamp.l.visible=power>0;lamp.shade.emissive.set(o.color||'#ffc877');lamp.shade.emissiveIntensity=power*(night?1.1:.6)}
    if(glow){glow.visible=night&&o.on!==false}}
  for(const[id,n]of nodes)if(!seen.has(id)){scene.remove(n.obj);nodes.delete(id)}}

const MOOD={day:{sky:0xbcd6ee,sun:0xfff4e4,I:2.4,pos:[6,11,7],hemi:.9,env:.5,exp:.95},
  gold:{sky:0xe9ab72,sun:0xffa250,I:2.8,pos:[-11,4,6],hemi:.55,env:.35,exp:1},
  night:{sky:0x03050b,sun:0x6f8fd8,I:.07,pos:[-4,9,-6],hemi:.035,env:.018,exp:1.05}};
function render(target,W,H,S,cam,time,aspect,poseAt,actionFn,typeTable,focal,sensor){
  actionAt=actionFn;types=typeTable;
  const m=MOOD[S.tod]||MOOD.day,p=poseAt(cam,time),tilt=cam.tilt*Math.PI/180;
  scene.background=new THREE.Color(m.sky);scene.fog=new THREE.Fog(m.sky,25,90);
  sun.color.set(m.sun);sun.intensity=m.I;sun.position.set(...m.pos);hemi.intensity=m.hemi;scene.environmentIntensity=m.env;renderer.toneMappingExposure=m.exp;
  sync(S,cam,time,poseAt);
  const width=sensor*(aspect<1?1/1.8:1);
  camera.aspect=W/H;camera.fov=2*Math.atan(width/(2*focal)/aspect)*180/Math.PI;camera.updateProjectionMatrix();
  camera.position.set(p.x,cam.h,p.y);camera.lookAt(p.x+Math.cos(p.r)*Math.cos(tilt),cam.h+Math.sin(tilt),p.y+Math.sin(p.r)*Math.cos(tilt));if(cam.roll)camera.rotateZ(cam.roll*Math.PI/180);
  /* how each rig moves: handheld shakes, a steadicam floats, the rest hold still */
  const n=(a,b)=>Math.sin(time*a)*.6+Math.sin(time*b+1.3)*.4;
  if(cam.rig==='shoulder'||cam.rig==='phone'){const k=cam.rig==='phone'?.6:1;camera.rotateY(n(2.3,5.7)*.008*k);camera.rotateX(n(3.1,7.3)*.006*k);camera.rotateZ(n(1.7,4.1)*.009*k);camera.position.y+=n(5.5,9)*.012*k}
  if(cam.rig==='steadicam'){camera.position.y+=Math.sin(time*1.4)*.012;camera.rotateZ(Math.sin(time*.9)*.002)}
  renderer.setSize(W,H,false);renderer.render(scene,camera);
  target.getContext('2d').drawImage(renderer.domElement,0,0,W,H)}

Promise.all([...['f1','f2','m1','m2','c1','c2','c3','c4'].map(person),...['chair','sofa','car'].map(prop)]).then(()=>{window.R3D={render};window.dispatchEvent(new Event('r3d'))})
  .catch(e=>{console.error(e);window.dispatchEvent(new CustomEvent('r3d',{detail:'error'}))});
