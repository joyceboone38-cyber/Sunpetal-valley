import * as T from './vendor/three.module.min.js';
import { loadReefModel } from './reef-model-loader.js';

// The inside of the Rosewood Boutique: a warm dollhouse room with a counter, clothing racks, dress forms,
// a mirror, shelves of folded pieces and soft hanging lights. It sits off to the side of the world like the cottage room.
const pi=Math.PI;
export function buildBoutiqueRoom(scene,layout,materials){
  const room=new T.Group();
  room.name='Rosewood Boutique';
  room.position.set(layout.boutiqueRoom.x,0,layout.boutiqueRoom.z);
  room.visible=false;
  scene.add(room);
  const {gold,wood}=materials;
  const std=(color,o={})=>new T.MeshStandardMaterial({color,roughness:.7,...o});
  const rose=std('#b8566f'),roseDark=std('#8a3d52'),cream=std('#f3dccb'),blush=std('#f6c9d6'),plank=['#dba98b','#cf9a7c'].map(c=>std(c,{roughness:.62}));
  const glass=new T.MeshPhysicalMaterial({color:'#bfe9ff',emissive:'#7ec8f2',emissiveIntensity:.35,roughness:.12,clearcoat:.7,transparent:true,opacity:.85});
  const mesh=(geo,mat,x,y,z)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.receiveShadow=true;room.add(m);return m;};
  const block=(mat,x,y,z,w,h,d)=>mesh(new T.BoxGeometry(w,h,d),mat,x,y,z);
  const cyl=(mat,x,y,z,rt,rb,h,seg=24)=>mesh(new T.CylinderGeometry(rt,rb,h,seg),mat,x,y,z);

  // Floor, back wall with a cream dado and gold rail, low side walls.
  block(roseDark,0,-.17,.12,8.55,.19,6.7);
  for(let i=0;i<12;i++)block(plank[i%2],0,-.01,-2.81+.52*i,8.0,.035,.495);
  block(rose,0,1.47,-3.02,8.2,2.96,.18);
  block(cream,0,.42,-2.9,8.12,.84,.1);
  block(gold,0,.86,-2.84,8.15,.04,.05);
  block(gold,0,2.9,-2.9,8.2,.05,.2);
  for(const x of [-4.04,4.04]){block(rose,x,.33,-.72,.14,.66,4.59);block(gold,x,.68,-.72,.177,.04,4.65);}

  // Two arched windows and a hand-painted shop sign.
  for(const x of [-2.9,2.9]){
    const w=mesh(new T.SphereGeometry(1,28,20),glass,x,1.85,-2.88);w.scale.set(.6,.88,.08);
    const f=mesh(new T.TorusGeometry(1,.04,8,40),gold,x,1.85,-2.78);f.scale.set(.62,.9,1);
    block(gold,x,1.85,-2.75,1.16,.035,.04);block(gold,x,1.85,-2.74,.035,1.72,.04);
  }
  const sign=document.createElement('canvas');sign.width=512;sign.height=128;
  const g=sign.getContext('2d');
  g.fillStyle='#f6d8dc';g.beginPath();g.roundRect(4,4,504,120,40);g.fill();
  g.lineWidth=6;g.strokeStyle='#d9a441';g.stroke();
  g.fillStyle='#8a3d52';g.font='italic 700 54px Georgia, serif';g.textAlign='center';g.textBaseline='middle';
  g.fillText('Rosewood Boutique',256,66);
  const tex=new T.CanvasTexture(sign);tex.colorSpace=T.SRGBColorSpace;
  mesh(new T.PlaneGeometry(2.6,.65),new T.MeshStandardMaterial({map:tex,roughness:.6}),0,2.35,-2.9);

  // The counter with a little shell register.
  block(wood,0,.5,-2.0,2.5,.95,.7).castShadow=true;
  block(cream,0,1.0,-2.0,2.7,.1,.82);
  block(gold,0,.38,-1.64,2.5,.04,.03);
  block(roseDark,.7,1.14,-2.0,.5,.22,.36);
  const shell=mesh(new T.SphereGeometry(.18,16,10,0,pi*2,0,pi/2),std('#f7cfe0'),-.7,1.07,-2.0);shell.scale.set(1,.7,1);
  cyl(std('#f6e6b4',{emissive:'#ffcf7a',emissiveIntensity:.5}),.7,1.35,-2.0,.07,.07,.14);

  // Clothing racks: gold rails with garments in soft colours.
  const palette=['#f58fb3','#c8a2f2','#9ad7e8','#ffd88a','#f5f0e6','#ff9f86','#a8e2c0','#d68fe0'];
  const rack=(x,z)=>{
    for(const dx of [-.62,.62]){cyl(gold,x+dx,.62,z,.025,.03,1.24,10);cyl(gold,x+dx,.02,z,.1,.1,.04,16);}
    const bar=cyl(gold,x,1.22,z,.02,.02,1.3,10);bar.rotation.z=pi/2;
    for(let i=0;i<9;i++){
      const hx=x-.52+i*.13,h=.5+.16*((i*37)%5)/4;
      const cloth=mesh(new T.BoxGeometry(.11,h,.1),std(palette[(i+Math.round(x*3))%palette.length],{roughness:.85}),hx,1.2-h/2-.03,z);
      cloth.rotation.y=.25*Math.sin(i*1.7);
      cyl(gold,hx,1.22,z,.012,.012,.07,6);
    }
  };
  rack(-2.55,-1.2);rack(2.55,-1.2);

  // Dress forms wearing pastel skirts.
  const dressForm=(x,z,color,tilt=0)=>{
    cyl(std('#6c4a3a'),x,.03,z,.22,.24,.06);
    cyl(std('#6c4a3a'),x,.5,z,.025,.025,.9,8);
    const skirt=mesh(new T.ConeGeometry(.34,.68,28,1,true),std(color,{side:T.DoubleSide,roughness:.8}),x,.62,z);skirt.rotation.y=tilt;
    cyl(std(color,{roughness:.8}),x,1.18,z,.14,.17,.34);
    cyl(std('#e8cdb8'),x,1.42,z,.05,.07,.1);
    mesh(new T.SphereGeometry(.07,12,10),std('#e8cdb8'),x,1.5,z);
  };
  dressForm(-1.35,.1,'#f58fb3');dressForm(1.35,.1,'#b79af0',.4);dressForm(0,-.35,'#9ad7e8',.2);

  // Wall shelves with folded stacks, hats and bags.
  for(const [y,x] of [[1.35,-1.7],[1.35,1.7],[1.85,-1.7],[1.85,1.7]]){
    block(wood,x,y,-2.78,1.5,.05,.28);
    for(let i=0;i<4;i++)block(std(palette[(i+Math.round(y*5)+(x>0?3:0))%palette.length],{roughness:.9}),x-.5+i*.3,y+.09,-2.78,.24,.12+.02*i,.2);
  }
  const hat=mesh(new T.CylinderGeometry(.2,.2,.04,20),std('#f7e3b6'),-1.7,1.42,-2.7);
  mesh(new T.SphereGeometry(.12,14,10,0,pi*2,0,pi/2),std('#f7e3b6'),-1.7,1.44,-2.7);

  // A tall mirror, a rug, a soft pouf and a potted plant.
  const mirror=mesh(new T.TorusGeometry(1,.05,10,48),gold,-3.35,1.1,-1.65);mirror.scale.set(.5,.95,1);mirror.rotation.y=.35;
  const mglass=mesh(new T.CircleGeometry(1,40),new T.MeshPhysicalMaterial({color:'#e9f4ff',emissive:'#bfe0ff',emissiveIntensity:.25,roughness:.05,metalness:.2}),-3.35,1.1,-1.64);mglass.scale.set(.5,.95,1);mglass.rotation.y=.35;
  const rug=cyl(std('#c97aa0'),0,.03,1.45,1.15,1.15,.02,40);rug.scale.z=.55;
  const rugEdge=mesh(new T.TorusGeometry(1.1,.02,6,48),gold,0,.045,1.45);rugEdge.rotation.x=-pi/2;rugEdge.scale.y=.55;
  cyl(std('#f6c9d6'),2.4,.22,1.6,.34,.38,.44);mesh(new T.TorusGeometry(.35,.04,8,24),gold,2.4,.44,1.6).rotation.x=-pi/2;
  cyl(std('#e7b38f'),-2.6,.2,1.7,.2,.15,.4);
  for(let i=0;i<7;i++){const leaf=mesh(new T.SphereGeometry(.16,10,8),std('#5fb97e'),-2.6+Math.cos(i*.9)*.14,.55+(i%3)*.12,1.7+Math.sin(i*.9)*.14);leaf.scale.set(.6,1.3,.35);leaf.rotation.set(Math.sin(i)*.4,i,Math.cos(i)*.4);}

  // Soft pendant lights and a warm glow.
  for(const x of [-2.2,0,2.2]){
    cyl(gold,x,2.8,.6,.006,.006,.55,5);
    mesh(new T.SphereGeometry(.17,16,12),new T.MeshBasicMaterial({color:'#ffe2a6'}),x,2.45,.6);
  }
  const light=new T.PointLight('#ffd0a8',24,9,2);light.position.set(0,3,.9);room.add(light);
  const fill=new T.PointLight('#ffc6dc',8,7,2);fill.position.set(0,1.6,-1.2);room.add(fill);

  // A few of Joyce's pieces, if they load: a standing lamp and a framed picture.
  const addModel=async(file,x,z,height,rot=0,y=0)=>{
    try{
      const {scene:model}=await loadReefModel('./environment/props/'+file);
      const part=model.clone(true),box=new T.Box3().setFromObject(part),size=box.getSize(new T.Vector3());
      const k=height/Math.max(size.y,1e-6);part.scale.setScalar(k);
      part.position.set(-(box.min.x+box.max.x)/2*k,-box.min.y*k,-(box.min.z+box.max.z)/2*k);
      const holder=new T.Group();holder.add(part);holder.position.set(x,y,z);holder.rotation.y=rot;room.add(holder);
    }catch(e){}
  };
  addModel('kk-lamp_standing.glb',3.55,-2.4,1.5);
  addModel('kk-pictureframe_standing_A.glb',0,-2.0,.28,0,1.05);
  return room;
}
