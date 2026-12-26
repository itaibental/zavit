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
const loader=new GLTFLoader(),lib={};
async function person(k){
  const [g,bc,bn,hc,hn,hair]=await Promise.all([loader.loadAsync(`models/${k}.glb`),tex(`models/${k}_body.jpg`,1),tex(`models/${k}_body_n.jpg`),tex(`models/${k}_head.jpg`,1),tex(`models/${k}_head_n.jpg`),tex(`models/${k}_hair.png`,1)]);
  g.scene.traverse(m=>{if(!m.isMesh)return;const fix=old=>{const n=old.name,o={name:n,roughness:.75,metalness:0,envMapIntensity:.45};
      if(/opacity/i.test(n))Object.assign(o,{map:hair,alphaTest:.45,side:THREE.DoubleSide});else if(/head/i.test(n))Object.assign(o,{map:hc,normalMap:hn,roughness:.6});else Object.assign(o,{map:bc,normalMap:bn});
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
  model.traverse(o=>{if(o.isBone||/^Bip01/.test(o.name))bones[o.name.replace(/[^a-z0-9]/gi,'').replace('Bip01','')]=o});
  model.updateMatrixWorld(true);
  const at=n=>bones[n].getWorldPosition(V()),f=at('LToe0').sub(at('LFoot'));const turn=Math.atan2(f.z,f.x);
  const box=new THREE.Box3().setFromObject(model,true),height=box.max.y-box.min.y;
  const holder=new THREE.Group(),inner=new THREE.Group();model.rotation.y+=turn;inner.add(model);holder.add(inner);
  const rest=Object.values(bones).map(b=>[b,b.quaternion.clone()]);
  holder.userData={bones,rest,inner,height};return holder}
/* holder is at the origin and unrotated while posing, so forward=+x, left=-z */
function pose(h,sit,swing){const{bones:b,rest,inner}=h.userData;rest.forEach(([o,q])=>o.quaternion.copy(q));inner.position.y=0;h.updateMatrixWorld(true);
  const d=(x,y,z)=>new THREE.Vector3(x,y,z);
  for(const[S,z]of[['L',-1],['R',1]]){const sw=swing*-z;
    if(sit){aim(b[S+'UpperArm'],b[S+'Forearm'],d(.18,-1,z*.14));aim(b[S+'Forearm'],b[S+'Hand'],d(.85,-.42,-z*.12));
      aim(b[S+'Thigh'],b[S+'Calf'],d(1,-.04,z*.1));aim(b[S+'Calf'],b[S+'Foot'],d(.06,-1,0))}
    else{aim(b[S+'UpperArm'],b[S+'Forearm'],d(-sw*.6,-1,z*.13));aim(b[S+'Forearm'],b[S+'Hand'],d(.14-sw*.7,-1,z*.05));
      aim(b[S+'Thigh'],b[S+'Calf'],d(sw,-1,0));aim(b[S+'Calf'],b[S+'Foot'],d(sw-Math.max(0,sw)*.9,-1,0))}}
  h.updateMatrixWorld(true);
  if(sit){const hip=b.LThigh.getWorldPosition(V()).y;inner.position.y=.56-hip;inner.position.x=-.05}else inner.position.x=0}

const std=(color,roughness=.7,extra={})=>new THREE.MeshStandardMaterial({color,roughness,...extra});
function canvasTex(w,draw,rx,ry){const c=document.createElement('canvas');c.width=c.height=w;draw(c.getContext('2d'),w);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;return t}
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const planks=(g,w)=>{for(let i=0;i<8;i++){const x=i*w/8,off=rnd()*w;for(let y=-off;y<w;y+=w*.7){g.fillStyle=`hsl(${27+rnd()*6} 38% ${34+rnd()*14}%)`;g.fillRect(x,y,w/8,w*.7);g.fillStyle='#0004';g.fillRect(x,y,w/8,2)}g.fillStyle='#0004';g.fillRect(x,0,2,w);
  for(let j=0;j<45;j++){g.fillStyle=`rgba(50,25,8,${rnd()*.18})`;g.fillRect(x+rnd()*w/8,rnd()*w,1,20+rnd()*90)}}};
const noise=(base,a="1c")=>(g,w)=>{g.fillStyle=base;g.fillRect(0,0,w,w);for(let i=0;i<9000;i++){g.fillStyle=rnd()<.5?'#0000001c':'#ffffff18';g.fillRect(rnd()*w,rnd()*w,2+rnd()*3,2+rnd()*3)}};
const floorIn=std(0xffffff,.55,{map:canvasTex(1024,planks,40,40)}),floorOut=std(0xffffff,.95,{map:canvasTex(512,noise('#77736a'),60,60)});
const floor=new THREE.Mesh(new THREE.PlaneGeometry(120,120),floorIn);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const plaster=std(0xd8d2c6,.9,{map:canvasTex(256,(g,w)=>{g.fillStyle='#ebe7de';g.fillRect(0,0,w,w);for(let i=0;i<2500;i++){g.fillStyle=rnd()<.5?'#0000000a':'#ffffff0c';g.fillRect(rnd()*w,rnd()*w,2,2)}},1,1)}),wood=std(0xffffff,.45,{map:canvasTex(512,planks,1,1)}),black=std(0x151515,.45,{metalness:.5});
function mesh(geo,mat,x=0,y=0,z=0){const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;return m}
const Box=(a,b,c)=>new THREE.BoxGeometry(a,b,c),Cyl=(a,b,h)=>new THREE.CylinderGeometry(a,b,h,20);
function stand(g,h){g.add(mesh(Cyl(.02,.025,h),black,0,h/2));for(let i=0;i<3;i++){const a=i*Math.PI*2/3,l=mesh(Cyl(.015,.015,.7),black,Math.cos(a)*.22,.24,Math.sin(a)*.22);l.rotation.set(Math.sin(a)*-.75,0,Math.cos(a)*.75);g.add(l)}}
const leafTex=canvasTex(128,(g,w)=>{g.clearRect(0,0,w,w);for(let i=0;i<22;i++){g.save();g.translate(20+rnd()*88,20+rnd()*88);g.rotate(rnd()*6.3);g.fillStyle=`hsl(${90+rnd()*30} 45% ${22+rnd()*22}%)`;g.beginPath();g.ellipse(0,0,17,8,0,0,7);g.fill();g.restore()}},1,1);
const leafMat=new THREE.MeshStandardMaterial({map:leafTex,alphaTest:.5,side:THREE.DoubleSide,roughness:.8});
function build(o){const g=new THREE.Group(),h=o.h;
  if(o.type==='actor')return makePerson(o.model);
  if(o.type==='chair'||o.type==='sofa'){const s=o.type==='chair'?fit(clone(lib.chair),Math.PI/2,h,'y'):fit(clone(lib.sofa),0,2,'x');return s}
  if(o.type==='car'){const src=clone(lib.car),s=new THREE.Box3().setFromObject(src,true).getSize(V());return fit(src,s.z>s.x?Math.PI/2:0,4.3,'x')}
  if(o.type==='table'){const w=o.w||1.4,d=.8;g.add(mesh(Box(w,.05,d),wood,0,h-.025));for(const x of[-1,1])for(const z of[-1,1])g.add(mesh(Cyl(.028,.02,h-.05),black,x*(w/2-.08),(h-.05)/2,z*(d/2-.08)))}
  if(o.type==='tree'){const R=(o.w||1.2)/2;g.add(mesh(Cyl(R*.08,R*.14,h*.62),std(0x5a3d28,.95),0,h*.31));
    const n=520,leaves=new THREE.InstancedMesh(new THREE.PlaneGeometry(R*.45,R*.45),leafMat,n),m=new THREE.Object3D();seed=11;
    for(let i=0;i<n;i++){const u=rnd()*2-1,a=rnd()*6.283,r=R*Math.cbrt(rnd()),q=Math.sqrt(1-u*u);m.position.set(r*q*Math.cos(a),h-R*1.1+r*u*1.1,r*q*Math.sin(a));m.rotation.set(rnd()*3,rnd()*6,rnd()*3);m.updateMatrix();leaves.setMatrixAt(i,m.matrix)}
    leaves.castShadow=true;g.add(leaves)}
  if(o.type==='light'){stand(g,h);const head=new THREE.Group();head.position.y=h;head.add(mesh(Box(.14,.46,.62),black));const face=new THREE.Mesh(new THREE.PlaneGeometry(.56,.4),new THREE.MeshBasicMaterial({color:0xfff2d8}));face.position.x=.072;face.rotation.y=Math.PI/2;head.add(face);head.rotation.z=-.3;g.add(head);
    const l=new THREE.SpotLight(0xffe4bd,22,14,.75,.6,1.6);l.position.set(.1,h,0);l.target.position.set(2.5,.9,0);g.add(l,l.target)}
  if(o.type==='camera'){stand(g,h-.1);g.add(mesh(Box(.34,.18,.14),black,-.03,h));const lens=mesh(Cyl(.055,.06,.18),black,.22,h);lens.rotation.z=Math.PI/2;g.add(lens);g.add(mesh(Box(.12,.07,.05),black,-.08,h+.125))}
  return g}

const nodes=new Map(),walls=new THREE.Group();scene.add(walls);let wallKey='';
function sync(S,cam,time,poseAt){
  const key=JSON.stringify(S.walls);
  if(key!==wallKey){wallKey=key;walls.children.forEach(m=>m.geometry.dispose());walls.clear();
    for(const l of S.walls){const dx=l.x2-l.x1,dy=l.y2-l.y1,L=Math.hypot(dx,dy),a=-Math.atan2(dy,dx);
      for(const[hh,t,y,mat]of[[2.8,.12,1.4,plaster],[.1,.15,.05,wood]]){const m=mesh(Box(L+.12,hh,t),mat,(l.x1+l.x2)/2,y,(l.y1+l.y2)/2);m.rotation.y=a;walls.add(m)}}}
  floor.material=S.walls.length?floorIn:floorOut;
  const seen=new Set();let actors=0,spots=0;
  for(const o of S.items){seen.add(o.id);const i=o.type==='actor'?actors++:0;
    const model=o.type==='actor'?(lib[o.model]?o.model:['f1','m1','f2','m2'][i%4]):'';
    const sit=o.type==='actor'&&(o.pose==='sit'||(!o.pose&&o.h<1.45));
    const sig=[o.type,model,o.h,o.w,sit].join();let n=nodes.get(o.id);
    if(!n||n.sig!==sig){if(n)scene.remove(n.obj);n={sig,obj:build({...o,model})};nodes.set(o.id,n);scene.add(n.obj)}
    const p=poseAt(o,time),obj=n.obj;
    if(o.type==='actor'){const q=poseAt(o,time+.1),moving=!sit&&Math.hypot(q.x-p.x,q.y-p.y)>.02;
      obj.position.set(0,0,0);obj.rotation.set(0,0,0);obj.scale.setScalar(1);
      pose(obj,sit,moving?Math.sin((p.x+p.y)*4.2)*.42:0);
      obj.scale.setScalar(sit?Math.min(1.1,Math.max(.85,(o.h<1.45?1.75:o.h)/obj.userData.height)):o.h/obj.userData.height)}
    obj.position.set(p.x,0,p.y);obj.rotation.y=-p.r;obj.visible=o!==cam;
    obj.traverse(c=>{if(c.isSpotLight){c.castShadow=spots++<3;c.shadow.mapSize.set(1024,1024);c.shadow.bias=-.0005;c.intensity=S.tod==='day'?14:30}})}
  for(const[id,n]of nodes)if(!seen.has(id)){scene.remove(n.obj);nodes.delete(id)}}

const MOOD={day:{sky:0xbcd6ee,sun:0xfff4e4,I:2.4,pos:[6,11,7],hemi:.9,env:.5,exp:.95},
  gold:{sky:0xe9ab72,sun:0xffa250,I:2.8,pos:[-11,4,6],hemi:.55,env:.35,exp:1},
  night:{sky:0x0b1226,sun:0x7f9fe0,I:.45,pos:[-4,9,-6],hemi:.22,env:.1,exp:1.05}};
function render(target,W,H,S,cam,time,aspect,poseAt){
  const m=MOOD[S.tod]||MOOD.day,p=poseAt(cam,time),tilt=cam.tilt*Math.PI/180;
  scene.background=new THREE.Color(m.sky);scene.fog=new THREE.Fog(m.sky,25,90);
  sun.color.set(m.sun);sun.intensity=m.I;sun.position.set(...m.pos);hemi.intensity=m.hemi;scene.environmentIntensity=m.env;renderer.toneMappingExposure=m.exp;
  sync(S,cam,time,poseAt);
  const width=24.9*(aspect<1?1/1.8:1);
  camera.aspect=W/H;camera.fov=2*Math.atan(width/(2*cam.focal)/aspect)*180/Math.PI;camera.updateProjectionMatrix();
  camera.position.set(p.x,cam.h,p.y);camera.lookAt(p.x+Math.cos(p.r)*Math.cos(tilt),cam.h+Math.sin(tilt),p.y+Math.sin(p.r)*Math.cos(tilt));
  renderer.setSize(W,H,false);renderer.render(scene,camera);
  target.getContext('2d').drawImage(renderer.domElement,0,0,W,H)}

Promise.all([...['f1','f2','m1','m2'].map(person),...['chair','sofa','car'].map(prop)]).then(()=>{window.R3D={render};window.dispatchEvent(new Event('r3d'))})
  .catch(e=>{console.error(e);window.dispatchEvent(new CustomEvent('r3d',{detail:'error'}))});
