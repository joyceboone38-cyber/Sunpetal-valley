import * as T from './vendor/three.module.min.js';
import { CLEAR_TOWN_MODELS, seabedFrame, seabedPads, homeLots, seabedSamples, deckHeight } from './reef-seabed-layout.js';
import { loadReefModel } from './reef-model-loader.js';
import { animateProps } from './prop-motion.js';

// The Sunpetal seabed town. No floating islands: the town sits on the sea floor, joined by warm
// wooden boardwalks and round wooden decks (one per building), with a shell fountain at the
// centre and a shell arch at the town entrance. Everything is plain instanced geometry with flat
// colours, so it stays crisp and light. It builds the first time Joyce leaves her Homebase.
const rngFrom=seed=>{let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const noise=(x,z)=>{
  const n=Math.sin(x*.131+1.7)*Math.cos(z*.117-.4)+.6*Math.sin(x*.29-z*.23+2.1)+.35*Math.sin(x*.61+z*.57);
  return n/1.95; // about -1..1
};
const hex=c=>new T.Color(c);

export function buildSeabed(scene) {
  const group=new T.Group();
  group.name='Sunpetal Seabed Town';
  group.position.set(seabedFrame.x,0,seabedFrame.z);
  group.visible=true;
  scene.add(group);
  const state={loaded:false,time:0,water:null,kelp:null,glow:null,sparkle:null,props:[],drifters:[]};
  const woodTones=['#e0aa70','#cf9660','#ecbc82','#c48c5c','#d9a26a'].map(hex);
  const woodDark=hex('#6a4426');

  // Distance from a local point to the nearest wooden floor, used to flatten the sand and to keep props off the boards.
  const walkPoints=[];
  for(const path of seabedSamples)for(let i=0;i<path.samples.length;i+=2)walkPoints.push([path.samples[i].x,path.samples[i].z,path.w/2]);
  const walkDistance=(x,z)=>{
    let best=1e9;
    for(const pad of [...seabedPads,...homeLots])best=Math.min(best,Math.hypot(x-pad.x,z-pad.z)-pad.r);
    for(const [px,pz,half] of walkPoints){const d=Math.hypot(x-px,z-pz)-half;if(d<best)best=d;}
    return best;
  };

  function buildGround(){
    const size=250,seg=300;
    const geo=new T.PlaneGeometry(size,size,seg,seg);
    geo.rotateX(-Math.PI/2);
    geo.translate(0,0,6);
    const pos=geo.attributes.position;
    const colors=new Float32Array(pos.count*3);
    const sand=hex('#f0cf94'),sandPale=hex('#f8e6bd'),verge=hex('#d1a669'),grass=hex('#62c24a'),grassLight=hex('#8fd957'),grassDeep=hex('#3fa66a'),teal=hex('#4cc3a0');
    const c=new T.Color();
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i);
      const near=walkDistance(x,z);
      const dune=(noise(x*.7,z*.7)*.34+noise(x*.23+9,z*.23)*.55);
      const hold=smooth(1.2,6,near); // flat under and just beside the boardwalks
      pos.setY(i,(dune-.1)*hold*smooth(2,28,Math.hypot(x,z-6)*.7+near*.3)*smooth(13,19,Math.hypot(x+75,z-2.2))*smooth(.9,1.4,Math.hypot((x-lagoon.x)/(lagoon.rx+2),(z-lagoon.z)/(lagoon.rz+2)))-.02-1.0*(1-smooth(.55,1.2,Math.hypot((x-lagoon.x)/(lagoon.rx+.6),(z-lagoon.z)/(lagoon.rz+.6)))));
      // Seaside Haven look: lush green meadow, warm sand paths with a wobbly edge, a darker tan verge.
      const n1=noise(x*.9+3,z*.9-5),n2=noise(x*.55-8,z*.55+4),wob=noise(x*1.7,z*1.7)*.45;
      // One calm meadow: soft light and shade drifting across it, no hard patches.
      c.copy(grass).lerp(grassLight,smooth(-.2,.6,n1)*.75).lerp(grassDeep,smooth(.1,.9,-n1)*.55);
      c.lerp(teal,smooth(.5,1,n2)*.18);
      {const v=.5+(c.g-.45)*.35;colors[i*3]=v*.92;colors[i*3+1]=v;colors[i*3+2]=v*.88;} // the game's sun is strong, so the sand is dimmed
    }
    geo.setAttribute('color',new T.BufferAttribute(colors,3));
    geo.computeVertexNormals();
    // Grass baked from Joyce's Terrain Tile (top view, mirrored so it repeats without seams), tinted gently by the vertex colours.
    const grassMap=new T.TextureLoader().load('./environment/ground-grass.jpg');
    grassMap.wrapS=grassMap.wrapT=T.RepeatWrapping;grassMap.repeat.set(size/9,size/9);grassMap.anisotropy=8;grassMap.colorSpace=T.SRGBColorSpace;
    const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,map:grassMap,roughness:.95,metalness:0}));
    mesh.receiveShadow=true;mesh.name='Seabed';
    group.add(mesh);
  }

  // Sand paths and plazas: smooth ribbons and discs laid just above the meadow, with a tan verge, so the edges stay crisp.
  function buildPaths(){
    const rng=rngFrom(31);
    const cobble=new T.TextureLoader().load('./environment/path-cobble.jpg');cobble.wrapS=cobble.wrapT=T.RepeatWrapping;cobble.colorSpace=T.SRGBColorSpace;cobble.anisotropy=8;
    const heightMap=new T.TextureLoader().load('./environment/path-height.jpg');heightMap.wrapS=heightMap.wrapT=T.RepeatWrapping;
    // cols: how many strips across a path. The cobbled layer is cut finely so the stones can really stand up (displacement).
    const mk=(color,lift,widen,offset,tex,part='both',hm=heightMap)=>{
      const pos=[],idx=[],uv=[],cols=tex?18:1,rings=tex?40:1,fine=tex?4:1;
      for(const path of part==='pads'||part==='lots'?[]:seabedSamples){
        const base=pos.length/3,rowLen=cols+1;
        const dense=[];
        path.samples.forEach((sm,i,arr)=>{dense.push({sm,i});if(i<arr.length-1&&fine>1)for(let f=1;f<fine;f++){const t=f/fine,n2=arr[i+1];dense.push({sm:{x:sm.x+(n2.x-sm.x)*t,z:sm.z+(n2.z-sm.z)*t,heading:sm.heading+(n2.heading-sm.heading)*t},i:i+t});}});
        dense.forEach(({sm,i},di)=>{
          const w=(path.w+widen)/2+noise(sm.x*1.3,sm.z*1.3)*.28;
          const nx=Math.cos(sm.heading),nz=-Math.sin(sm.heading);
          const run=(i*.5)/(path.w*1.0);
          for(let c=0;c<=cols;c++){const f=1-2*c/cols;pos.push(sm.x+nx*w*f,lift,sm.z+nz*w*f);uv.push(c/cols*2.2,run*2.2);}
          if(di>0&&![...seabedPads,...homeLots].some(pd=>Math.hypot(sm.x-pd.x,sm.z-pd.z)<pd.r*.97)&&!(Math.hypot((sm.x-lagoon.x)/(lagoon.rx+.8),(sm.z-lagoon.z)/(lagoon.rz+.8))<1))for(let c=0;c<cols;c++){const a=base+(di-1)*rowLen+c,b=a+rowLen;idx.push(a,a+1,b,a+1,b+1,b);}
        });
      }
      for(const pad of part==='paths'?[]:part==='pads'?seabedPads:part==='lots'?homeLots:[...seabedPads,...homeLots]){
        const base=pos.length/3,seg=tex?180:64;
        pos.push(pad.x,lift,pad.z);uv.push(.5,.5);
        for(let ring=1;ring<=rings;ring++)for(let k=0;k<=seg;k++){
          const a=k/seg*Math.PI*2,r=(pad.r+widen/2+noise(pad.x+Math.cos(a)*9,pad.z+Math.sin(a)*9)*.3)*ring/rings;
          pos.push(pad.x+Math.cos(a)*r,lift,pad.z+Math.sin(a)*r);uv.push(.5+Math.cos(a)*r/.5,.5+Math.sin(a)*r/1.55);
        }
        for(let k=0;k<seg;k++)idx.push(base,base+k+2,base+k+1);
        for(let ring=1;ring<rings;ring++)for(let k=0;k<seg;k++){
          const a=base+1+(ring-1)*(seg+1)+k,b=a+seg+1;idx.push(a,a+1,b,a+1,b+1,b);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.BufferAttribute(new Float32Array(pos),3));
      g.setAttribute('uv',new T.BufferAttribute(new Float32Array(uv),2));
      g.setIndex(idx);g.computeVertexNormals();
      for(let i=0;i<g.attributes.normal.count;i++)g.attributes.normal.setXYZ(i,0,1,0);
      const mat=new T.MeshStandardMaterial({color:tex?new T.Color(.62,.6,.58):hex(color),map:tex||null,roughness:.95,polygonOffset:true,polygonOffsetFactor:offset,polygonOffsetUnits:offset,side:T.DoubleSide});
      if(tex){mat.displacementMap=hm;// Dirt stays flat: displaced dirt made her shadow break into black stripes.
      const soft=tex!==cobble;mat.displacementScale=soft?0:.08;mat.displacementBias=soft?0:-.015;mat.bumpMap=hm;mat.bumpScale=soft?1.2:3;}
      const mesh=new T.Mesh(g,mat);mesh.receiveShadow=!tex||tex===cobble;group.add(mesh);
    };
    mk('#6f6240',.02,.6,-2);   // tan verge
    // Plazas keep the cobble; the walking paths are packed earth (soil colour taken from the Terrain Tile).
    const dirt=new T.TextureLoader().load('./environment/path-dirt.jpg');dirt.wrapS=dirt.wrapT=T.RepeatWrapping;dirt.colorSpace=T.SRGBColorSpace;dirt.anisotropy=8;
    const dirtH=new T.TextureLoader().load('./environment/path-dirt-height.jpg');dirtH.wrapS=dirtH.wrapT=T.RepeatWrapping;
    mk('#9c8656',.045,0,-5,cobble,'pads');
    mk('#9c8656',.045,0,-5,dirt,'paths',dirtH);
    mk('#9c8656',.045,0,-5,dirt,'lots',dirtH);
  }

  function buildDecks(){
    const plankGeo=new T.BoxGeometry(1,1,1);
    const mat=new T.MeshStandardMaterial({roughness:.78,metalness:0});
    const items=[];
    const rng=rngFrom(7);
    // Round decks: parallel boards clipped to the circle.
    for(const pad of seabedPads){
      const top=pad.kind==='plaza'?deckHeight-.02:deckHeight-.012;
      for(let z=-pad.r+.25;z<=pad.r-.2;z+=.5){
        const half=Math.sqrt(Math.max(0,pad.r*pad.r-z*z))-.12;
        if(half<.6)continue;
        // Break long boards into two pieces with a seam, the way a real deck is laid.
        const pieces=half>3.2?2:1;
        for(let k=0;k<pieces;k++){
          const len=pieces===1?half*2:(half*2-.06)/2;
          const cx=pieces===1?0:(k===0?-half+len/2:half-len/2);
          items.push({x:pad.x+cx,y:top-.05,z:pad.z+z,sx:len,sy:.1,sz:.44,ry:0,tone:rng()});
        }
      }
    }
    // Boardwalks: one board across the path every half metre, following the curve.
    seabedSamples.forEach((path,index)=>{
      for(const s of path.samples){
        if(seabedPads.some(pad=>Math.hypot(s.x-pad.x,s.z-pad.z)<pad.r+.2))continue; // no boards laid over a deck
        items.push({x:s.x,y:deckHeight-.04,z:s.z,sx:path.w,sy:.1,sz:.44,ry:s.heading,tone:rng()});
      }
    });
    const planks=new T.InstancedMesh(plankGeo,mat,items.length);
    const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),s=new T.Vector3(),col=new T.Color();
    items.forEach((it,i)=>{
      e.set(0,it.ry,0);q.setFromEuler(e);p.set(it.x,it.y,it.z);s.set(it.sx,it.sy,it.sz);
      m.compose(p,q,s);planks.setMatrixAt(i,m);
      col.copy(woodTones[Math.floor(it.tone*woodTones.length)%woodTones.length]);
      col.multiplyScalar((.94+((it.tone*17)%1)*.1)*.3);
      planks.setColorAt(i,col);
    });
    planks.instanceMatrix.needsUpdate=true;planks.instanceColor.needsUpdate=true;
    planks.receiveShadow=true;planks.name='Boardwalk planks';
    group.add(planks);

    // Dark understructure so the boards read as a raised deck, not a painted floor.
    const base=new T.MeshStandardMaterial({color:woodDark,roughness:.9});
    for(const pad of seabedPads){
      const skirt=new T.Mesh(new T.CylinderGeometry(pad.r-.05,pad.r+.12,.1,56),base);
      skirt.position.set(pad.x,-.02,pad.z);group.add(skirt);
      const rim=new T.Mesh(new T.TorusGeometry(pad.r-.02,.13,8,72),new T.MeshStandardMaterial({color:hex('#8c5c34'),roughness:.7}));
      rim.rotation.x=Math.PI/2;rim.position.set(pad.x,deckHeight-.015,pad.z);group.add(rim);
    }
    const beamGeo=new T.BoxGeometry(1,1,1);
    const beams=[];
    seabedSamples.forEach(path=>{for(let i=0;i<path.samples.length;i+=3){const q=path.samples[i];if(seabedPads.some(pad=>Math.hypot(q.x-pad.x,q.z-pad.z)<pad.r+.6))continue;beams.push({s:q,w:path.w});}});
    const beam=new T.InstancedMesh(beamGeo,base,beams.length);
    beams.forEach((b,i)=>{
      e.set(0,b.s.heading,0);q.setFromEuler(e);p.set(b.s.x,.045,b.s.z);s.set(b.w-.1,.09,.9);
      m.compose(p,q,s);beam.setMatrixAt(i,m);
    });
    beam.instanceMatrix.needsUpdate=true;group.add(beam);

    // Pearl and lilac inlay ring on the plaza deck.
    const inlay=new T.Mesh(new T.TorusGeometry(7.2,.12,6,96),new T.MeshStandardMaterial({color:hex('#fbe7f2'),roughness:.4,emissive:hex('#f6b6d4'),emissiveIntensity:.18}));
    inlay.rotation.x=Math.PI/2;inlay.position.set(0,deckHeight-.0,0);group.add(inlay);
    const inlay2=new T.Mesh(new T.TorusGeometry(9.6,.09,6,96),new T.MeshStandardMaterial({color:hex('#bda2ee'),roughness:.4}));
    inlay2.rotation.x=Math.PI/2;inlay2.position.set(0,deckHeight-.0,0);group.add(inlay2);
  }

  // A tide pool with a ring of stones, like the pond in the middle of Seaside Haven.
  const pond={x:-17,z:-17,r:5};
  // Joyce's Origami Water Kit: the tide pool is one of its pieces (water_50, a pond with rocks and grass).
  async function placeKitPiece(name,{x,z,size,y=.02,yaw=0}){
    try{
      const {scene:kit}=await loadReefModel('./environment/props/water-kit.glb');
      let piece=null;kit.traverse(o=>{if(o.name===name&&!piece)piece=o;});
      if(!piece)return false;
      const part=piece.clone(true);part.position.set(0,0,0);part.rotation.set(0,0,0);part.scale.set(1,1,1);part.updateMatrixWorld(true);
      const box=new T.Box3().setFromObject(part),sz=box.getSize(new T.Vector3());
      const k=size/Math.max(sz.x,sz.z,1e-6);
      const holder=new T.Group(),inner=new T.Group();
      part.position.set(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2);
      inner.add(part);inner.scale.setScalar(k);holder.add(inner);holder.position.set(x,y,z);holder.rotation.y=yaw;
      part.traverse(o=>{if(o.isMesh&&o.material){o.material=o.material.clone();o.material.color?.multiplyScalar(.4);o.material.envMapIntensity=.25;if(o.material.emissive)o.material.emissiveIntensity=0;}});
      state.props.push(animateProps(part,{glow:.4}));
      group.add(holder);return true;
    }catch(e){return false;}
  }
  // Joyce's Pond Tile: a stream-and-stones grass tile with moving water, set flush with the 3D grass tiles.
  async function placePondTile(){
    try{
      const {scene:tile}=await loadReefModel('./environment/props/pond-tile.glb');
      const box=new T.Box3().setFromObject(tile),size=box.getSize(new T.Vector3()),k=7/size.x;
      const part=tile.clone(true);
      part.traverse(o=>{if(o.isMesh&&o.material){o.material=o.material.clone();o.material.color?.multiplyScalar(.62);}});
      state.props.push(animateProps(part,{glow:.4}));
      part.position.set(-(box.min.x+box.max.x)/2,0,-(box.min.z+box.max.z)/2);
      const holder=new T.Group(),inner=new T.Group();inner.add(part);inner.scale.setScalar(k);holder.add(inner);
      holder.position.set(pond.x,-.12-.3*k,pond.z);group.add(holder);return true;
    }catch(e){return false;}
  }
  function buildPond(){
    placePondTile().then(ok=>{if(ok)fallbackPond.visible=false;});
    const fallbackPond=new T.Group();group.add(fallbackPond);
    buildPondFallback(fallbackPond);
  }
  function buildPondFallback(parent){
    const water=new T.Mesh(new T.CircleGeometry(pond.r,48),new T.MeshStandardMaterial({color:hex('#2a8fc4'),emissive:hex('#3fc4e8'),emissiveIntensity:.5,roughness:.2}));
    water.rotation.x=-Math.PI/2;water.position.set(pond.x,.03,pond.z);water.scale.set(1,1,.8);parent.add(water);
    state.pond=water;
    const rng=rngFrom(5),count=26;
    const stones=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.85,flatShading:true}),count);
    const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),sc=new T.Vector3(),col=new T.Color();
    for(let i=0;i<count;i++){
      const a=i/count*Math.PI*2,k=.45+rng()*.45;
      e.set(0,rng()*6,0);q.setFromEuler(e);
      p.set(pond.x+Math.cos(a)*(pond.r+.2),k*.35,pond.z+Math.sin(a)*(pond.r+.2)*.8);sc.set(k*1.3,k*.8,k*1.1);
      m.compose(p,q,sc);stones.setMatrixAt(i,m);
      stones.setColorAt(i,col.set(rng()<.5?'#9aa0a8':'#b3a9a0').multiplyScalar(.5+rng()*.1));
    }
    parent.add(stones);
  }

  // The Homebase bridge: a calm lagoon channel crossed by a flat wooden bridge with railings (no steps).
  const lagoon={x:-44,z:5.5,rx:3.8,rz:7,y:-.5};
  function buildBridge(){
    // The lagoon: a rippling surface. The mesh moves in gentle waves and a ripple pattern drifts across it.
    const rings=26,seg=72,wp=[],wuv=[],wi=[];
    wp.push(lagoon.x,lagoon.y,lagoon.z);wuv.push(.5,.5);
    for(let r=1;r<=rings;r++)for(let k=0;k<=seg;k++){const a=k/seg*Math.PI*2,rr=r/rings;wp.push(lagoon.x+Math.cos(a)*lagoon.rx*rr,lagoon.y,lagoon.z+Math.sin(a)*lagoon.rz*rr);wuv.push(.5+Math.cos(a)*rr*.5,.5+Math.sin(a)*rr*.5);}
    for(let k=0;k<seg;k++)wi.push(0,k+2,k+1);
    for(let r=1;r<rings;r++)for(let k=0;k<seg;k++){const a=1+(r-1)*(seg+1)+k,b=a+seg+1;wi.push(a,a+1,b,a+1,b+1,b);}
    const wg=new T.BufferGeometry();
    wg.setAttribute('position',new T.BufferAttribute(new Float32Array(wp),3));
    wg.setAttribute('uv',new T.BufferAttribute(new Float32Array(wuv),2));
    wg.setIndex(wi);wg.computeVertexNormals();
    // Water surface baked from Joyce's Pond Tile, mirrored so it repeats without seams.
    const rip=new T.TextureLoader().load('./environment/water-surface.jpg');rip.wrapS=rip.wrapT=T.RepeatWrapping;rip.repeat.set(2.2,3.6);rip.colorSpace=T.SRGBColorSpace;rip.anisotropy=8;
    const water=new T.Mesh(wg,new T.MeshStandardMaterial({color:new T.Color(.42,.62,.85),map:rip,emissive:new T.Color(.35,.7,1),emissiveMap:rip,emissiveIntensity:.3,roughness:.12,metalness:.15,polygonOffset:true,polygonOffsetFactor:-9,polygonOffsetUnits:-9}));
    group.add(water);state.lagoonWave={geo:wg,rip,base:wp.slice()};
    state.lagoon=water;
    placeFootbridge();
  }
  async function placeFootbridge(){
    try{
      const {scene:fb}=await loadReefModel('./environment/props/footbridge.glb');
      const part=fb.clone(true),box=new T.Box3().setFromObject(part);
      part.traverse(o=>{if(o.isMesh&&o.material){o.material=o.material.clone();o.material.color?.multiplyScalar(.8);}});
      part.position.set(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2);
      const holder=new T.Group();holder.add(part);
      holder.scale.set(10/1.9,2.0,2.7/1.18);holder.position.set(-44,.02-.296*2.0,5.5);group.add(holder);
    }catch(e){/* the lagoon is still crossable */}
  }

  // Round green bushes and little flowers over the meadow.
  function buildMeadow(place){
    const rng=rngFrom(23);
    const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),sc=new T.Vector3(),col=new T.Color();
    const bushPts=place(150,5.5,60);
    const bush=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({roughness:.9,flatShading:true}),bushPts.length);
    const greens=['#3fa84a','#56bd4c','#2f9a5a','#6fcd55'].map(hex);
    bushPts.forEach(([x,z],i)=>{
      const k=.5+rng()*.9;e.set(0,rng()*6,0);q.setFromEuler(e);
      p.set(x,k*.3,z);sc.set(k*.7,k*.5,k*.65);m.compose(p,q,sc);bush.setMatrixAt(i,m);
      bush.setColorAt(i,col.copy(greens[Math.floor(rng()*greens.length)]).multiplyScalar(.3));
    });
    group.add(bush);
    const flowerPts=place(520,5,62);
    const fl=new T.InstancedMesh(new T.SphereGeometry(.08,8,6),new T.MeshStandardMaterial({roughness:.5,emissive:hex('#ffffff'),emissiveIntensity:.08}),flowerPts.length);
    const tones=['#ff7aa8','#ffd84a','#ffffff','#ff9b55','#c29bff','#7fd6ff'].map(hex);
    flowerPts.forEach(([x,z],i)=>{p.set(x,.14,z);sc.set(1,1,1);q.identity();m.compose(p,q,sc);fl.setMatrixAt(i,m);fl.setColorAt(i,tones[Math.floor(rng()*tones.length)]);});
    group.add(fl);
  }

  // Posts with warm glass lanterns along both edges of every boardwalk, and round the plaza.
  function buildLanterns(){
    const posts=[];
    seabedSamples.forEach(path=>{
      let travelled=0,last=path.samples[0],side=1;
      for(const s of path.samples){
        travelled+=Math.hypot(s.x-last.x,s.z-last.z);last=s;
        if(travelled<3.4)continue;
        travelled=0;
        for(const sd of [-1,1]){
          const x=s.x+Math.cos(s.heading)*(path.w/2-.12)*sd,z=s.z-Math.sin(s.heading)*(path.w/2-.12)*sd;
          if(seabedPads.some(pad=>Math.hypot(x-pad.x,z-pad.z)<pad.r+.4))continue;
          posts.push({x,z});
        }
        side*=-1;
      }
    });
    for(const pad of seabedPads){
      const count=Math.round(pad.r*1.6);
      for(let k=0;k<count;k++){
        const a=k/count*Math.PI*2+.2;
        const x=pad.x+Math.cos(a)*(pad.r-.25),z=pad.z+Math.sin(a)*(pad.r-.25);
        // Leave the openings where a boardwalk arrives.
        if(seabedSamples.some(path=>path.samples.some(s=>Math.hypot(s.x-x,s.z-z)<path.w/2+.7)))continue;
        if(k%2===0)posts.push({x,z});
      }
    }
    const postMat=new T.MeshStandardMaterial({color:hex('#80522f'),roughness:.8});
    const postGeo=new T.CylinderGeometry(.07,.09,.95,8);postGeo.translate(0,.475,0);
    const capGeo=new T.SphereGeometry(.12,10,8);
    const orbGeo=new T.SphereGeometry(.11,12,10);
    const orbMat=new T.MeshBasicMaterial({color:hex('#ffe2a6')});
    const P=new T.InstancedMesh(postGeo,postMat,posts.length);
    const C=new T.InstancedMesh(capGeo,new T.MeshStandardMaterial({color:hex('#f6d8ec'),roughness:.4}),posts.length);
    const O=new T.InstancedMesh(orbGeo,orbMat,posts.length);
    const m=new T.Matrix4();
    const glow=new Float32Array(posts.length*3);
    posts.forEach((p,i)=>{
      m.makeTranslation(p.x,deckHeight-.02,p.z);P.setMatrixAt(i,m);
      m.makeTranslation(p.x,deckHeight+.93,p.z);C.setMatrixAt(i,m);
      m.makeTranslation(p.x,deckHeight+1.18,p.z);O.setMatrixAt(i,m);
      glow[i*3]=p.x;glow[i*3+1]=deckHeight+1.18;glow[i*3+2]=p.z;
    });
    group.add(P,C,O);
    // A soft warm halo for every lantern, drawn as one batch of points.
    const cv=document.createElement('canvas');cv.width=cv.height=64;
    const g=cv.getContext('2d'),grad=g.createRadialGradient(32,32,2,32,32,32);
    grad.addColorStop(0,'rgba(255,226,166,.95)');grad.addColorStop(.35,'rgba(255,210,140,.35)');grad.addColorStop(1,'rgba(255,200,130,0)');
    g.fillStyle=grad;g.fillRect(0,0,64,64);
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(glow,3));
    const pts=new T.Points(geo,new T.PointsMaterial({map:new T.CanvasTexture(cv),size:1.3,transparent:true,depthWrite:false,blending:T.AdditiveBlending,sizeAttenuation:true}));
    pts.frustumCulled=false;group.add(pts);
    state.glow=pts;
  }

  function petalFan(count,spread,radius,petalSize,color,tip){
    const g=new T.Group();
    const mat=new T.MeshStandardMaterial({color:hex(color),roughness:.35,emissive:hex(tip),emissiveIntensity:.12});
    for(let k=0;k<count;k++){
      const f=count===1?.5:k/(count-1);
      const a=(f-.5)*spread;
      const petal=new T.Mesh(new T.SphereGeometry(1,16,12),mat);
      petal.scale.set(petalSize*.62,petalSize,petalSize*.22);
      petal.position.set(Math.sin(a)*radius,petalSize*.88,Math.cos(a)*radius*.28);
      petal.rotation.z=-a*.9;petal.rotation.y=a*.35;
      g.add(petal);
    }
    return g;
  }

  function buildFountain(){
    const f=new T.Group();f.name='Shell Fountain';f.position.set(0,deckHeight+.14,0);f.scale.setScalar(.8);
    const pearl=new T.MeshStandardMaterial({color:hex('#fdeaf3'),roughness:.35});
    const lilac=new T.MeshStandardMaterial({color:hex('#c9b0f0'),roughness:.45});
    const wall=new T.Mesh(new T.LatheGeometry([[4.1,0],[4.7,0],[4.85,.45],[4.7,.95],[4.25,1.0],[4.1,.7],[4.1,0]].map(([r,y])=>new T.Vector2(r,y)),64),pearl);
    f.add(wall);
    const trim=new T.Mesh(new T.TorusGeometry(4.78,.16,8,72),new T.MeshStandardMaterial({color:hex('#f4cf7a'),roughness:.3,metalness:.25}));
    trim.rotation.x=Math.PI/2;trim.position.y=.98;f.add(trim);
    const step=new T.Mesh(new T.CylinderGeometry(5.5,5.7,.22,64),lilac);step.position.y=.11;f.add(step);
    const water=new T.Mesh(new T.CircleGeometry(4.15,56),new T.MeshStandardMaterial({color:hex('#5fd6d0'),emissive:hex('#27b8c8'),emissiveIntensity:.5,roughness:.15,transparent:true,opacity:.92}));
    water.rotation.x=-Math.PI/2;water.position.y=.72;f.add(water);state.water=water;
    const stem=new T.Mesh(new T.CylinderGeometry(.55,.95,1.5,24),lilac);stem.position.y=1.1;f.add(stem);
    const bowl=new T.Mesh(new T.SphereGeometry(1.35,28,16,0,Math.PI*2,0,Math.PI*.5),pearl);bowl.position.y=1.7;bowl.scale.y=.55;f.add(bowl);
    const shell=petalFan(11,Math.PI*1.45,1.5,1.9,'#f8b8da','#ff8fc6');shell.position.y=1.9;f.add(shell);
    const back=petalFan(9,Math.PI*1.2,1.1,1.5,'#d7b4f4','#b48cf2');back.position.set(0,2.05,-.35);back.scale.setScalar(.9);f.add(back);
    const pearlOrb=new T.Mesh(new T.SphereGeometry(.52,24,18),new T.MeshStandardMaterial({color:hex('#fff6fb'),emissive:hex('#ffd9ee'),emissiveIntensity:.9,roughness:.2}));
    pearlOrb.position.set(0,2.2,.25);f.add(pearlOrb);
    // Four small spouts spilling into the basin.
    for(let k=0;k<4;k++){
      const a=k/4*Math.PI*2+Math.PI/4;
      const spout=new T.Mesh(new T.SphereGeometry(.34,14,10),pearl);
      spout.position.set(Math.cos(a)*4.7,.95,Math.sin(a)*4.7);f.add(spout);
    }
    f.scale.setScalar(.55);
    group.add(f);
  }

  function buildGate(){
    const pad=seabedPads.find(p=>p.id==='entrance');
    const g=new T.Group();g.position.set(pad.x,deckHeight-.02,pad.z-1.2);g.name='Town entrance arch';
    const lilac=new T.MeshStandardMaterial({color:hex('#c3a4ee'),roughness:.4});
    const pearl=new T.MeshStandardMaterial({color:hex('#fbe3f0'),roughness:.35});
    for(const sx of [-1,1]){
      const pillar=new T.Mesh(new T.CylinderGeometry(.55,.72,4.2,16),lilac);pillar.position.set(sx*2.8,2.1,0);g.add(pillar);
      const cap=new T.Mesh(new T.SphereGeometry(.72,16,12),pearl);cap.position.set(sx*2.8,4.3,0);g.add(cap);
      const orb=new T.Mesh(new T.SphereGeometry(.4,16,12),new T.MeshStandardMaterial({color:hex('#fff4fa'),emissive:hex('#ffd0ea'),emissiveIntensity:.9}));orb.position.set(sx*2.8,5.2,0);g.add(orb);
    }
    const arch=new T.Mesh(new T.TorusGeometry(2.8,.5,12,40,Math.PI),pearl);arch.position.y=4.3;g.add(arch);
    const crest=petalFan(9,Math.PI*1.3,1.5,1.5,'#f6b4d8','#ff8fc6');crest.position.set(0,7.1,0);g.add(crest);
    group.add(g);
  }

  function buildScatter(){
    const rng=rngFrom(11);
    const place=(count,minDist,maxR)=>{
      const out=[];let tries=0;
      while(out.length<count&&tries<count*40){
        tries++;
        const x=(rng()*2-1)*maxR,z=(rng()*2-1)*(maxR*1.05)+6;
        if(walkDistance(x,z)<minDist||Math.hypot(x-pond.x,(z-pond.z)/.8)<pond.r+3||Math.hypot(x+75,(z-2.2)*1.15)<24||Math.hypot((x-lagoon.x)/(lagoon.rx+3),(z-lagoon.z)/(lagoon.rz+3))<1)continue;
        out.push([x,z]);
      }
      return out;
    };
    const m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),p=new T.Vector3(),s=new T.Vector3(),col=new T.Color();
    // Faceted rocks.
    const rocks=place(60,6,62);
    const rockMesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.8,flatShading:true}),rocks.length);
    const rockTones=['#a9adb4','#9a9ea6','#b8b0a8','#8d9aa6','#a79fb0'].map(hex);
    rocks.forEach(([x,z],i)=>{
      const k=.4+rng()*.9;e.set((rng()-.5)*.4,rng()*6.28,(rng()-.5)*.4);q.setFromEuler(e);
      p.set(x,k*.3,z);s.set(k*(1+rng()*.8),k*(.55+rng()*.5),k*(1+rng()*.8));m.compose(p,q,s);rockMesh.setMatrixAt(i,m);
      rockMesh.setColorAt(i,col.copy(rockTones[Math.floor(rng()*rockTones.length)]).multiplyScalar((.9+rng()*.2)*.45));
    });
    group.add(rockMesh);
    // Branching coral: rounded stems with round tips.
    const coralTones=['#ff8fb4','#ff6fb8','#5fd9cb','#ffaa78','#b790ff'].map(hex);
    const clusters=place(16,6.5,60);
    const stems=[];
    clusters.forEach(([x,z])=>{
      const tone=coralTones[Math.floor(rng()*coralTones.length)],base=.7+rng()*1.3;
      const n=3+Math.floor(rng()*4);
      for(let k=0;k<n;k++){
        const a=rng()*6.28,lean=.18+rng()*.5,h=base*(.7+rng()*.8);
        stems.push({x:x+Math.cos(a)*.25,z:z+Math.sin(a)*.25,a,lean,h,tone});
        // A side branch on taller stems.
        if(h>1.1)stems.push({x:x+Math.cos(a)*.25+Math.sin(a)*lean*h*.45,z:z+Math.sin(a)*.25-Math.cos(a)*lean*h*.0,a:a+.9,lean:lean+.4,h:h*.5,tone,y:h*.6});
      }
    });
    const stemMesh=new T.InstancedMesh(new T.CylinderGeometry(.09,.17,1,7),new T.MeshStandardMaterial({roughness:.55}),stems.length);
    const tipMesh=new T.InstancedMesh(new T.SphereGeometry(.17,10,8),new T.MeshStandardMaterial({roughness:.4,emissive:hex('#ff7ab8'),emissiveIntensity:.12}),stems.length);
    stems.forEach((st,i)=>{
      e.set(Math.cos(st.a)*st.lean,0,-Math.sin(st.a)*st.lean);q.setFromEuler(e);
      const y0=st.y||0;
      p.set(st.x,y0+st.h/2*Math.cos(st.lean),st.z);s.set(1,st.h,1);m.compose(p,q,s);stemMesh.setMatrixAt(i,m);
      stemMesh.setColorAt(i,st.tone);
      const tip=new T.Vector3(0,st.h/2,0).applyQuaternion(q).add(p);
      m.compose(tip,new T.Quaternion(),new T.Vector3(1.15,1.15,1.15));tipMesh.setMatrixAt(i,m);tipMesh.setColorAt(i,col.copy(st.tone).lerp(hex('#fff0f6'),.35));
    });
    group.add(stemMesh,tipMesh);
    // Kelp: tall, thin and swaying.
    const kelpPts=place(0,6,64);
    const kelp=new T.InstancedMesh(new T.CylinderGeometry(.05,.16,1,6,6),new T.MeshStandardMaterial({color:hex('#4aa87a'),roughness:.7}),kelpPts.length);
    kelp.userData.items=kelpPts.map(([x,z])=>({x,z,h:2+rng()*3.2,ph:rng()*6.28}));
    state.kelp=kelp;group.add(kelp);
    // Crystals near the plaza and the homes, like the glowing ones in the art.
    const crystals=place(40,6,36);
    const cMesh=new T.InstancedMesh(new T.ConeGeometry(.28,1,6),new T.MeshStandardMaterial({color:hex('#9fe7ff'),emissive:hex('#5fd0ff'),emissiveIntensity:.55,roughness:.2,flatShading:true}),crystals.length);
    crystals.forEach(([x,z],i)=>{
      const h=.6+rng()*1.5;e.set((rng()-.5)*.5,rng()*6,(rng()-.5)*.5);q.setFromEuler(e);p.set(x,h/2,z);s.set(1,h,1);m.compose(p,q,s);cMesh.setMatrixAt(i,m);
      cMesh.setColorAt(i,col.copy(rng()<.5?hex('#9fe7ff'):hex('#e0b0ff')));
    });
    // (the loose cone crystals read as random spikes in the meadow, so they are not added; the crystal-cluster props remain)
    buildMeadow(place);
    // Drifting sparkle motes over the whole town.
    const motes=new Float32Array(240*3);
    for(let i=0;i<240;i++){motes[i*3]=(rng()*2-1)*55;motes[i*3+1]=.6+rng()*7;motes[i*3+2]=(rng()*2-1)*58+6;}
    const mg=new T.BufferGeometry();mg.setAttribute('position',new T.BufferAttribute(motes,3));
    const sparkle=new T.Points(mg,new T.PointsMaterial({color:hex('#e8fbff'),size:.18,transparent:true,opacity:.8,depthWrite:false}));
    sparkle.frustumCulled=false;group.add(sparkle);state.sparkle=sparkle;
  }


  // Joyce's animated props: blossom trees, crystal clusters, cloud jellyfish and drifting pastel clouds.
  // prop-motion.js moves them from the model's own _MOTION data. Each is scaled to a height in metres.
  async function placeProp(file,{x,z,height,y=0,yaw=0,drift,dim=1}){
    try{
      const {scene:model}=await loadReefModel('./environment/props/'+file);
      const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3());
      const k=height/Math.max(size.y,1e-6);
      const holder=new T.Group();
      model.scale.setScalar(k);
      model.position.set(-(box.min.x+box.max.x)/2*k,-box.min.y*k,-(box.min.z+box.max.z)/2*k);
      holder.add(model);holder.position.set(x,y,z);holder.rotation.y=yaw;
      state.props.push(animateProps(model));
      if(dim!==1)model.traverse(o=>{if(o.isMesh&&o.material?.color)o.material.color.multiplyScalar(dim);});
      if(drift)state.drifters.push({holder,...drift,x,z,y});
      group.add(holder);
    }catch(e){/* a missing prop is skipped */}
  }
  // The NPC homes: Joyce's Cottage Home Lot on every empty village lot, door and gate turned to the lane.
  async function placeHomes(){
    const files=['home-green-leaf','home-pink-mushroom','home-purple-flower'];
    // Each lot is Joyce's Cottage Home Lot (fence, gate, path, bench, veggie bed, trees) with its own cottage set in and its own colours.
    const looks=[
      {fence:null,tree:{blossom:0,garden:0},accent:null},
      {fence:'#f3ede4',tree:{blossom:-125,garden:-165,garden2:true},accent:null},
      {fence:'#b9e9d6',tree:{blossom:100,garden:100},accent:null}
    ];
    const hueShift=(mat,deg)=>{
      const m=mat.clone();m.userData.noShare=true;
      const r=deg*Math.PI/180,c=Math.cos(r),sn=Math.sin(r);
      m.onBeforeCompile=sh=>{
        sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
          { float gr=diffuseColor.g-max(diffuseColor.r,diffuseColor.b)*.92;
            if(gr>.015){
              float k=clamp(gr*6.,0.,1.);
              mat3 R=mat3(vec3(${(.299+.701*c+.168*sn).toFixed(4)},${(.587-.587*c+.33*sn).toFixed(4)},${(.114-.114*c-.497*sn).toFixed(4)}),vec3(${(.299-.299*c-.328*sn).toFixed(4)},${(.587+.413*c+.035*sn).toFixed(4)},${(.114-.114*c+.292*sn).toFixed(4)}),vec3(${(.299-.3*c+1.25*sn).toFixed(4)},${(.587-.588*c-1.05*sn).toFixed(4)},${(.114+.886*c-.203*sn).toFixed(4)}));
              diffuseColor.rgb=mix(diffuseColor.rgb,clamp(R*diffuseColor.rgb,0.,1.),k);
            } }`);
      };
      return m;
    };
    try{
      const lotSrc=(await loadReefModel('./environment/props/cottage-home-lot.glb')).scene;
      const houses=await Promise.all(files.map(f=>loadReefModel('./environment/props/'+f+'.glb').then(m=>m.scene)));
      const order=[0,1,2,1,2,0];
      homeLots.forEach((lot,i)=>{
        const v=order[i%6],look=looks[v];
        const model=lotSrc.clone(true);
        model.traverse(o=>{
          if(o.name==='Cottage')o.visible=false;
          if(!o.isMesh)return;
          let n=o,tag='';while(n&&!tag){if(/^(Fence_|Gate|Blossom_Tree|Garden_Tree|Wooden_Gate)/.test(n.name))tag=n.name;n=n.parent;}
          if(!tag)return;
          if(/Fence_|Gate/.test(tag)&&look.fence){const m=o.material.clone();m.map=null;m.color.set(look.fence);o.material=m;}
          else if(/Blossom_Tree/.test(tag)&&look.tree.blossom)o.material=hueShift(o.material,look.tree.blossom);
          else if(/Garden_Tree/.test(tag)&&look.tree.garden)o.material=hueShift(o.material,look.tree.garden);
        });
        const k=2.45;model.scale.setScalar(k);
        const house=houses[v].clone(true);
        const hb=new T.Box3().setFromObject(house),hs=hb.getSize(new T.Vector3()),hc=hb.getCenter(new T.Vector3());
        const hk=1.78/Math.max(hs.x,hs.z,1e-6);
        house.scale.setScalar(hk);house.position.set(-hc.x*hk,-hb.min.y*hk+.02,-.5-hc.z*hk);
        model.add(house);
        const holder=new T.Group();holder.add(model);holder.position.set(lot.x,.23,lot.z);holder.rotation.y=lot.yaw;
        const gate=model.getObjectByName('Wooden_Gate')||model.getObjectByName('Gate');if(gate)gate.rotation.y=-1.6;
        state.props.push(animateProps(model));group.add(holder);
      });
    }catch(e){console.warn('homes',e);}
  }
  // Moves a spot outwards until it is clear of boardwalks, so a tree never grows through the planks.
  const clear=(x,z,gap)=>{
    for(let i=0;i<30&&walkDistance(x,z)<gap;i++){const d=Math.hypot(x,z)||1;x+=x/d*.8;z+=z/d*.8;}
    return [x,z];
  };
  // Joyce's buildings, one on each pad, with their doors turned to the fountain.
  function buildTown(){
    const face=(x,z)=>Math.atan2(-x,-z);
    const town=[['rosewood-boutique.glb',-26,8,3.5],['hearthforge-cottage.glb',-6,-25,3.5],['cozy-inn.glb',21,-14,3.3],['garden-cottage-store.glb',31,7,3.5],['starflag-manor.glb',15,29,4.0],['whimsical-cottage.glb',-33,-33,3.3],['timber-cottage.glb',33,-33,3.4]];
    town.forEach(([file,x,z,h])=>placeProp(file,{x,z,height:h,yaw:face(x,z),dim:BUILDING_DIM}));
  }
  const BUILDING_DIM=.8;

  // The forest kit: pines, round trees, apple bushes, benches and signposts, each cloned from one download.
  async function buildKit(){
    try{
      const {scene:kit}=await loadReefModel('./environment/props/forest-kit.glb');
      const byName={};kit.traverse(o=>{if(o.name&&!byName[o.name])byName[o.name]=o;});
      const rng=rngFrom(404);
      const spot=(minR,maxR,gap)=>{
        for(let t=0;t<60;t++){
          const a=rng()*6.283,d=minR+rng()*(maxR-minR),x=Math.cos(a)*d-10,z=Math.sin(a)*d*.9;
          if(walkDistance(x,z)<gap||Math.hypot(x-pond.x,(z-pond.z)/.8)<pond.r+4||Math.hypot((x-lagoon.x)/(lagoon.rx+4),(z-lagoon.z)/(lagoon.rz+4))<1||Math.hypot(x+75,(z-2.2)*1.1)<26)continue;
          return [x,z];
        }
        return null;
      };
      const put=(name,x,z,height,yaw=0)=>{
        const src=byName[name];if(!src)return;
        const m=src.clone(true);m.position.set(0,0,0);m.rotation.set(0,0,0);m.scale.set(1,1,1);m.updateMatrixWorld(true);
        const box=new T.Box3().setFromObject(m),size=box.getSize(new T.Vector3());
        const k=height/Math.max(size.y,1e-6);
        m.scale.setScalar(k);
        m.position.set(-(box.min.x+box.max.x)/2*k,-box.min.y*k,-(box.min.z+box.max.z)/2*k);
        m.traverse(o=>{if(o.isMesh&&o.material){o.material=o.material.clone();o.material.color?.multiplyScalar(.85);}});
        const holder=new T.Group();holder.add(m);holder.position.set(x,0,z);holder.rotation.y=yaw;group.add(holder);
      };
      for(let i=0;i<11;i++){const s2=spot(38,80,7);if(s2)put('pine_tree',s2[0],s2[1],4.6+rng()*2,rng()*6);}
      for(let i=0;i<10;i++){const s2=spot(30,75,7);if(s2)put('round_tree',s2[0],s2[1],4+rng()*1.6,rng()*6);}
      for(let i=0;i<9;i++){const s2=spot(12,60,4.5);if(s2)put('apple_bush',s2[0],s2[1],1.2+rng()*.5,rng()*6);}
      for(let i=0;i<7;i++){const s2=spot(14,60,4.5);if(s2)put('bush',s2[0],s2[1],1+rng()*.45,rng()*6);}
      for(let i=0;i<5;i++){const s2=spot(20,65,5);if(s2)put('small_rocks',s2[0],s2[1],.6+rng()*.4,rng()*6);}
      // Benches round the fountain, facing it, and two signposts.
      [145,236,300].forEach(deg=>{const a=deg*Math.PI/180,x=Math.cos(a)*8.4,z=Math.sin(a)*8.4;put('bench',x,z,.7,Math.atan2(-x,-z));});
      put('signpost',3.4,37,1.3,Math.PI);put('signpost',-33.5,11,1.3,-1.2);
    }catch(e){/* the kit is optional */}
  }

  // Terrain tiles: Joyce's real 3D grass blocks, laid edge to edge on a fixed grid in a patch that follows the player.
  // Only the leafy top of each tile is kept and instanced, and tiles stay off paths, pads, the pond and the lagoon.
  const tiles={mesh:null,span:2.5,cells:'',max:260};
  async function buildTiles(){
    try{
      const {scene:tile}=await loadReefModel('./environment/props/terrain-tile.glb');
      let src=null;tile.traverse(o=>{if(o.isMesh&&!src)src=o;});
      if(!src)return;
      const g=src.geometry,pos=g.attributes.position,idx=g.index.array,keep=[];
      g.computeBoundingBox();
      for(let i=0;i<idx.length;i+=3){
        const y=(pos.getY(idx[i])+pos.getY(idx[i+1])+pos.getY(idx[i+2]))/3;
        if(y<=.2)continue;
        let inside=true;for(let q=0;q<3;q++){if(Math.max(Math.abs(pos.getX(idx[i+q])),Math.abs(pos.getZ(idx[i+q])))>.86){inside=false;break;}}
        if(inside)keep.push(idx[i],idx[i+1],idx[i+2]);
      }
      const top=g.clone();top.setIndex(keep);
      const w=1.72,k=tiles.span/w;
      top.translate(0,-.3,0);
      top.scale(k,k,k);
      const mat=src.material.clone();mat.color?.multiplyScalar(.62);mat.side=T.FrontSide;
      const mesh=new T.InstancedMesh(top,mat,tiles.max);
      mesh.frustumCulled=false;mesh.count=0;mesh.name='Terrain tiles';
      group.add(mesh);tiles.mesh=mesh;
    }catch(e){/* tiles are optional */}
  }
  function placeTiles(px,pz){
    const t=tiles.mesh;if(!t)return;
    const sp=tiles.span,gx=Math.round((px-seabedFrame.x)/sp),gz=Math.round((pz-seabedFrame.z)/sp);
    const key=gx+','+gz;if(key===tiles.cells)return;tiles.cells=key;
    let n=0;
    for(let dz=-8;dz<=8&&n<tiles.max;dz++)for(let dx=-8;dx<=8&&n<tiles.max;dx++){
      const cx=(gx+dx)*sp,cz=(gz+dz)*sp;
      const h=sp/2;
      if(Math.hypot(dx,dz)>8.2)continue;
      let clear=walkDistance(cx,cz)>h*.5;for(const ox of [-1,0,1])for(const oz of [-1,0,1])if(clear&&walkDistance(cx+ox*h,cz+oz*h)<-.9)clear=false;
      if(!clear)continue;
      if(Math.hypot((cx-pond.x),(cz-pond.z))<pond.r+sp)continue;
      if(Math.hypot((cx-lagoon.x)/(lagoon.rx+sp),(cz-lagoon.z)/(lagoon.rz+sp))<1)continue;
      if(Math.hypot(cx+77,(cz-1))<14)continue;
      // Every tile is turned a random way, nudged and slightly enlarged so the patches overlap into one natural lawn, not a grid.
      const ci=gx+dx,cj=gz+dz,r1=Math.abs(Math.sin(ci*12.9898+cj*78.233)*43758.5453)%1,r2=Math.abs(Math.sin(ci*39.3468+cj*11.135)*24634.6345)%1,r3=Math.abs(Math.sin(ci*73.156+cj*52.235)*13758.2)%1;
      tmpE.set(0,r1*Math.PI*2,0);tmpQ.setFromEuler(tmpE);
      tmpP.set(cx+(r2-.5)*.5,.115+r3*.025,cz+(r3-.5)*.5);
      tmpS.set(1.2+r2*.1,1,1.2+r3*.1);
      tmpM.compose(tmpP,tmpQ,tmpS);t.setMatrixAt(n++,tmpM);
    }
    t.count=n;t.instanceMatrix.needsUpdate=true;
  }

  function buildProps(){
    const trees=[['pink-blossom-tree.glb',-14,-8,4.1],['blossom-tree.glb',13,-4,3.9],['pink-blossom-tree.glb',9,14,3.6],['blossom-tree.glb',-13,20,3.9],
      ['pink-blossom-tree.glb',-4,36,3.6],['blossom-tree.glb',6,38,3.3],['pink-blossom-tree.glb',-36,-8,4.4],['blossom-tree.glb',37,-9,4.4],['pink-blossom-tree.glb',-12,-30,3.9]];
    trees.forEach(([file,x,z,h],i)=>{const [cx,cz]=clear(x,z,6);placeProp(file,{x:cx,z:cz,height:h,yaw:i*1.9});});
    const crystals=[[-5,40],[5,40],[-4.5,30],[4.5,30],[-4.5,20],[4.5,20],[-13,-1],[13,-1],[-8,-14],[8,-12]];
    crystals.forEach(([x,z],i)=>{const [cx,cz]=clear(x,z,4.2);placeProp('crystal-cluster.glb',{x:cx,z:cz,height:1.2,yaw:i*.7});});
    // Joyce's coral archway marks the town entrance; reef lanterns stand round the plaza between the paths.
    placeProp('coral-archway.glb',{x:0,z:44,height:3.3,yaw:0});
    [33,73,130,214,289,345].forEach((deg,i)=>{const a=deg*Math.PI/180;placeProp('reef-lantern.glb',{x:Math.cos(a)*9.4,z:Math.sin(a)*9.4,height:1.7,yaw:-a+Math.PI/2});});
    placeProp('shipwreck.glb',{x:-40,z:32,height:4,yaw:.7});
    [[-8,6,-6,.8],[10,-3,-9,.65],[-3,-12,8,.9],[6,18,5,.75]].forEach(([x,z,r,sp],i)=>
      placeProp('cloud-jelly.glb',{x,z,height:1.3,y:9+i*1.2,yaw:i,drift:{r:r,speed:sp*.07,phase:i*1.6,bob:.5}}));
    placeClouds(46);
  }

  // The meadow itself is cheap and also lies round the Homebase, so it is built at once; the rest waits until she leaves.
  const loadGround=()=>{if(state.ground)return;state.ground=true;buildGround();};
  // A whole sky of pastel clouds. The model is read once and cloned, so 46 clouds cost one download.
  async function placeClouds(count){
    try{
      const {scene:src}=await loadReefModel('./environment/props/pastel-clouds.glb');
      const box=new T.Box3().setFromObject(src),size=box.getSize(new T.Vector3());
      const rng=rngFrom(91);
      for(let i=0;i<count;i++){
        const model=src.clone(true);
        const a=rng()*Math.PI*2,d=8+Math.sqrt(rng())*115;
        const x=Math.cos(a)*d-10,z=Math.sin(a)*d*.9;
        const y=15+rng()*20,w=9+rng()*13;
        const k=w/Math.max(size.x,size.z,1e-6);
        const holder=new T.Group();
        model.scale.setScalar(k);
        model.position.set(-(box.min.x+box.max.x)/2*k,-box.min.y*k,-(box.min.z+box.max.z)/2*k);
        holder.add(model);holder.position.set(x,y,z);holder.rotation.y=rng()*6.28;
        state.props.push(animateProps(model));
        state.drifters.push({holder,r:5+rng()*9,speed:.008+rng()*.014,phase:rng()*6.28,bob:.5+rng()*.8,x,z,y});
        group.add(holder);
      }
    }catch(e){/* clouds are optional */}
  }

  const load=()=>{
    if(state.loaded)return;
    state.loaded=true;
    loadGround();buildPaths();buildBridge();buildPond();placeHomes();if(!CLEAR_TOWN_MODELS){buildLanterns();buildFountain();buildScatter();buildProps();buildTown();buildKit();}buildTiles();
  };

  const tmpM=new T.Matrix4(),tmpQ=new T.Quaternion(),tmpE=new T.Euler(),tmpP=new T.Vector3(),tmpS=new T.Vector3();
  return {
    ensureLoaded:load,
    ensureGround:loadGround,
    group,
    tick(time,px,pz){
      if(!state.loaded)return;
      if(px!==undefined)placeTiles(px,pz);
      for(const p of state.props)p.update(time);
      for(const d of state.drifters){const a=d.phase+time*d.speed*6.28;d.holder.position.set(d.x+Math.cos(a)*d.r,d.y+Math.sin(time*.4+d.phase)*d.bob,d.z+Math.sin(a)*d.r*.7);}
      if(state.lagoon)state.lagoon.material.emissiveIntensity=.22+Math.sin(time*1.1)*.05;
      const lw=state.lagoonWave;
      if(lw){
        const arr=lw.geo.attributes.position.array,base=lw.base;
        for(let i=0;i<arr.length;i+=3){const x=base[i],z=base[i+2];arr[i+1]=lagoon.y+Math.sin(x*1.4+time*1.5)*.035+Math.sin(z*1.9-time*1.2+x*.5)*.03+Math.sin((x+z)*.8+time*.8)*.02;}
        lw.geo.attributes.position.needsUpdate=true;lw.geo.computeVertexNormals();
        lw.rip.offset.set(time*.03,time*.045);
      }
      if(state.pond)state.pond.material.emissiveIntensity=.4+Math.sin(time*1.3)*.12;
      if(state.water)state.water.material.emissiveIntensity=.45+Math.sin(time*1.6)*.12;
      if(state.sparkle)state.sparkle.position.y=Math.sin(time*.35)*.25;
      const kelp=state.kelp;
      if(kelp){
        const items=kelp.userData.items;
        for(let i=0;i<items.length;i++){
          const it=items[i],sway=Math.sin(time*.9+it.ph)*.16;
          tmpE.set(sway,0,Math.cos(time*.7+it.ph)*.14);tmpQ.setFromEuler(tmpE);
          tmpP.set(it.x,it.h/2*Math.cos(sway),it.z);tmpS.set(1,it.h,1);
          tmpM.compose(tmpP,tmpQ,tmpS);kelp.setMatrixAt(i,tmpM);
        }
        kelp.instanceMatrix.needsUpdate=true;
      }
    },
    setViewHeight(){},
    get loaded(){return state.loaded;}
  };
}
