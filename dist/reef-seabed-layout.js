// The Sunpetal seabed town: pure layout data and maths (no three.js), so the game, the walking
// rules and the top-down map all read the same numbers. Local metres: x east, z south (towards
// the town entrance). The town group sits at `seabedFrame` in the world.
export const seabedFrame={x:-20,z:2};

// Round wooden decks. `plaza` is the big central deck around the fountain.
export const seabedPads=[
  {id:'fountain',name:'Central Fountain / Plaza',zone:1,x:0,z:0,r:10.5,kind:'plaza'},
  {id:'boutique',name:'Boutique',zone:2,x:-26,z:8,r:7.2,kind:'shop'},
  {id:'crafting',name:'Crafting & Workshop',zone:3,x:-6,z:-25,r:7.2,kind:'shop'},
  {id:'kitchen',name:'Kitchen / Cafe',zone:4,x:21,z:-14,r:7.2,kind:'shop'},
  {id:'potion',name:'Potion / Alchemy',zone:5,x:31,z:7,r:7.2,kind:'shop'},
  {id:'townhall',name:'Town Hall / Orders',zone:6,x:15,z:29,r:8.4,kind:'shop'},
  {id:'homeL',name:'Homebase 1 (Player 1)',zone:0,x:-33,z:-33,r:8.4,kind:'home'},
  {id:'homeR',name:'Homebase 2 (Player 2)',zone:0,x:33,z:-33,r:8.4,kind:'home'},
  {id:'entrance',name:'Town Entrance',zone:0,x:0,z:50,r:4.6,kind:'gate'}
];

// Empty lots of the Homebase village: cleared dirt where each home will stand (a 3.7 m lot plus yard).
export const homeLots=[-20,-34,-48].flatMap((z,i)=>[{id:'lotW'+(i+1),x:-77.2,z,r:5,yaw:Math.PI/2,kind:'lot'},{id:'lotE'+(i+1),x:-54.8,z,r:5,yaw:-Math.PI/2,kind:'lot'}]);

// Boardwalks as control points. Width is the full width in metres.
export const seabedPaths=[
  {id:'entrance',w:4.2,pts:[[0,50],[0,40],[0,26],[0,9]]},
  {id:'boutique',w:3.4,pts:[[-10,2],[-16,4],[-21,6],[-26,8]]},
  {id:'crafting',w:3.4,pts:[[-2,-10],[-4,-16],[-5,-21],[-6,-25]]},
  {id:'kitchen',w:3.4,pts:[[8,-7],[14,-9],[18,-12],[21,-14]]},
  {id:'potion',w:3.4,pts:[[10,2],[20,4],[26,6],[31,7]]},
  {id:'townhall',w:3.6,pts:[[6,9],[10,16],[13,23],[15,29]]},
  // The long path and bridge west to the Homebase.
  {id:'homebase',w:3.4,pts:[[-26,8],[-34,7],[-44,5.5],[-52,4.4],[-62,2.6],[-70,1.6]]},
  // The Homebase village: a dirt lane north from the Shell Home with side paths that end at empty lots where homes will go.
  {id:'village',w:3.4,pts:[[-70,1.6],[-66,1],[-66,-10],[-66,-22],[-66,-34],[-66,-46],[-66,-52]]},
  {id:'shellhome',w:2.4,pts:[[-72.5,-2.2],[-69,-2.7],[-67.3,-3]]},
  {id:'lotW1',w:2.2,pts:[[-67.3,-20],[-70,-20],[-72.4,-20]]},{id:'lotW2',w:2.2,pts:[[-67.3,-34],[-70,-34],[-72.4,-34]]},{id:'lotW3',w:2.2,pts:[[-67.3,-48],[-70,-48],[-72.4,-48]]},
  {id:'lotE1',w:2.2,pts:[[-64.7,-20],[-62,-20],[-59.6,-20]]},{id:'lotE2',w:2.2,pts:[[-64.7,-34],[-62,-34],[-59.6,-34]]},{id:'lotE3',w:2.2,pts:[[-64.7,-48],[-62,-48],[-59.6,-48]]},
  // The outskirt homes: long winding boardwalks, one from the Boutique side and one from the Kitchen side.
  {id:'homeL',w:2.6,pts:[[-26,8],[-37,3],[-43,-8],[-40,-18],[-36,-26],[-33,-33]]},
  {id:'homeR',w:2.6,pts:[[21,-14],[30,-17],[38,-20],[40,-27],[37,-31],[33,-33]]}
];

// Catmull-Rom through the control points, returned as evenly spaced samples with their heading.
export function samplePath(pts,step=.55){
  const P=[pts[0],...pts,pts[pts.length-1]];
  const dense=[];
  for(let i=1;i<P.length-2;i++){
    const [p0,p1,p2,p3]=[P[i-1],P[i],P[i+1],P[i+2]];
    for(let k=0;k<24;k++){
      const t=k/24,t2=t*t,t3=t2*t;
      dense.push([0,1].map(a=>.5*((2*p1[a])+(-p0[a]+p2[a])*t+(2*p0[a]-5*p1[a]+4*p2[a]-p3[a])*t2+(-p0[a]+3*p1[a]-3*p2[a]+p3[a])*t3)));
    }
  }
  dense.push(pts[pts.length-1]);
  const out=[];let carry=0;
  for(let i=0;i<dense.length-1;i++){
    const [a,b]=[dense[i],dense[i+1]];
    const len=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(len===0)continue;
    let at=carry?step-carry:0;
    while(at<=len){
      const f=at/len;
      out.push({x:a[0]+(b[0]-a[0])*f,z:a[1]+(b[1]-a[1])*f,heading:Math.atan2(b[0]-a[0],b[1]-a[1])});
      at+=step;
    }
    carry=len-(at-step);
  }
  return out;
}

const sampled=seabedPaths.map(path=>({...path,samples:samplePath(path.pts,.5)}));
export const seabedSamples=sampled;

// True where the town has a wooden floor under the point (world coordinates).
export function boardwalkAt(worldX,worldZ){
  const x=worldX-seabedFrame.x,z=worldZ-seabedFrame.z;
  // The whole meadow is walkable. Only the lagoon, the pond and the open sea beyond the town are swum.
  if(x>-104&&x<76&&z>-72&&z<74){
    const inLagoon=Math.hypot((x+44)/3.9,(z-5.5)/7.1)<1&&!(Math.abs(x+44)<5&&Math.abs(z-5.5)<1.9);
    const inPond=Math.hypot(x+17,z+17)<4.2;
    return !inLagoon&&!inPond;
  }
  for(const pad of seabedPads)if(Math.hypot(x-pad.x,z-pad.z)<=pad.r)return true;
  for(const path of sampled){
    const half=path.w/2;
    for(const s of path.samples)if(Math.abs(s.x-x)<=half&&Math.abs(s.z-z)<=half&&Math.hypot(s.x-x,s.z-z)<=half)return true;
  }
  return false;
}

export const deckHeight=0; // paths are flush with the ground: no steps
export const seabedWorld=id=>{
  const pad=seabedPads.find(p=>p.id===id);
  return pad?{x:+(seabedFrame.x+pad.x).toFixed(2),z:+(seabedFrame.z+pad.z).toFixed(2)}:undefined;
};

// Things the swimmer cannot pass through (local metres, radius). The fountain basin is the first.
// Set to false to bring back the old town models and their collision.
export const CLEAR_TOWN_MODELS=true;
export const seabedSolids=[
  ...homeLots.map(l=>({id:'house-'+l.id,x:l.x-Math.sin(l.yaw)*1.2,z:l.z-Math.cos(l.yaw)*1.2,r:2.3})),
  ...(CLEAR_TOWN_MODELS?[]:[{id:'fountain',x:0,z:0,r:3.6},
  {id:'boutique',x:-26,z:8,r:3.3},{id:'crafting',x:-6,z:-25,r:3.4},{id:'kitchen',x:21,z:-14,r:3},
  {id:'potion',x:31,z:7,r:3.9},{id:'townhall',x:15,z:29,r:2.9},{id:'homeL',x:-33,z:-33,r:3.3},{id:'homeR',x:33,z:-33,r:3.1}])
];
export const seabedSolidsWorld=seabedSolids.map(o=>({...o,x:seabedFrame.x+o.x,z:seabedFrame.z+o.z}));

// The Homebase footbridge: an arched deck over the lagoon. Walkers follow its height so she really crosses it.
export const footbridge={x:-44,z:5.5,half:5,halfWidth:1.15,scaleY:2.0,drop:.296,lift:.02};
const bridgeProfile=[.296,.326,.356,.38,.419,.431,.45,.462,.472,.474,.472,.463,.45,.433,.406,.378,.357,.326,.296];
export function bridgeDeckAt(worldX,worldZ){
  const dx=worldX-seabedFrame.x-footbridge.x,dz=worldZ-seabedFrame.z-footbridge.z;
  if(Math.abs(dx)>footbridge.half||Math.abs(dz)>footbridge.halfWidth)return 0;
  const f=(dx/footbridge.half*.5+.5)*(bridgeProfile.length-1),i=Math.min(bridgeProfile.length-2,Math.floor(f)),t=f-i;
  const v=bridgeProfile[i]*(1-t)+bridgeProfile[i+1]*t;
  return footbridge.lift+(v-footbridge.drop)*footbridge.scaleY;
}
