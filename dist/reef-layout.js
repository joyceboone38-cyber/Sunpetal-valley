import { floorAt, onPlazaFloor, onPlaza } from './reef-plaza-floor.js';

// The Underwater Plaza replaced the old Homebase island, so these spots sit on its platforms:
// the cottage on the north-west one, the crafting table on the north-east one, the two garden
// beds on the big south platform, and Luma beside Moonlace Reef on the east one.
const farm = onPlaza(-6.6,8);
const cottage = onPlaza(-16.5,-4);
const cottageLanding = onPlaza(-16.18,.4);
const jelly = onPlaza(-.2,2.9);
const shelf = { x: 13, z: -1.5 };
const moonlacePearl = { x: 14.9, z: -2.88 };
const station = onPlaza(-.4,-3.6);
const grotto = { x: 16.6, z: -5.2 };
const glass = { x: 9.45, z: -4.6 };
const secondBed = onPlaza(-3,8.3);
const wardrobe = { x: -114.60, z: -1.93 };
const kitchen = { x: -112, z: -2.25 };
const nook = onPlaza(-16.8,5);
const cottageDoor = onPlaza(-16.5,-1.72);
const cottageExit = { x: cottageDoor.x, z: cottageDoor.z + 1.27 };
// The Rosewood Boutique's front door (the shop faces the fountain) and its inside room.
const boutiqueDoor = { x: -43.1, z: 9.0 };
const boutiqueExit = { x: -41.8, z: 8.6 };
const boutiqueRoom = { x: -112, z: 40, arrival:{x:-112,z:42.45}, bounds:{left:-115.4,right:-108.6,back:38.72,front:42.85} };
const farmDock = {x:-79.5,z:4.2}; // where the bridge path meets the Homebase
const farmWest = -95; // the Homebase sits well away from the plaza, reached by the long bridge path
// The Pearl Reef Sanctuary: one Meshy island, scaled by `scale`. Model coordinates times the
// scale give metres from the island centre (x,z). Plots follow its 4 + 4 + 3 brown tiles.
const farmIsland = {
  x:farmWest,z:4.2,scale:28,
  arrival:{x:farmWest+8.84,z:5.6},
  bounds:{left:farmWest-13.8,right:farmWest+12.6,back:4.2-12.6,front:4.2+5.6},
  ellipse:{rx:11.2,rz:11.7}
};
// Joyce's Conch Shell Home sits at the back of the Homebase island. Offsets are metres from the island centre.
const farmHome={x:farmWest+2.5,z:4.2-7.6,scale:3.4,radius:2.9,yaw:0};
const outdoorBounds={left:farmWest-17,back:-52,front:62,right:24};
const onFarmIsland=({x,z})=>{
  const {left,right,back,front}=farmIsland.bounds;
  return x>=left&&x<=right&&z>=back&&z<=front;
};
const cottageRoom = { x: -112, z: 0, arrival:{x:-112,z:2.45}, bounds:{left:-115.3,right:-108.7,back:-1.28,front:2.85} };
// Twelve plots. The model has 11 (rows of 4, 4 and 3); the 12th sits in the open spot at the end of row 3.
const plotYaw=-Math.atan2(.0128,.0655);
const plotModel=[
  [-.3369,-.1176],[-.2715,-.1049],[-.2060,-.0926],[-.1415,-.0784],
  [-.3501,-.0463],[-.2847,-.0342],[-.2206,-.0207],[-.1545,-.0074],
  [-.3627,.0274],[-.2986,.0398],[-.2332,.0527],[-.1677,.0655]
];
const fieldPlots=plotModel.map(([mx,mz],index)=>{
  const x=farmIsland.x+mx*farmIsland.scale,z=farmIsland.z+mz*farmIsland.scale;
  return {x,z,number:index+1,approach:{x,z:z+1.08},yaw:plotYaw,added:index===11};
});
// Plots are drawn small, to the Siren's size, so they sit closer together round the middle of the field.
{
  const cx=fieldPlots.reduce((s,p)=>s+p.x,0)/fieldPlots.length,cz=fieldPlots.reduce((s,p)=>s+p.z,0)/fieldPlots.length,k=.58;
  fieldPlots.forEach(p=>{p.x=cx+(p.x-cx)*k;p.z=cz+(p.z-cz)*k;p.approach={x:p.x,z:p.z+.72};});
}
const travelLandings = {
  home: {x:-20,z:11}, // south of the fountain, on the plaza deck
  reef: { x: 12, z: -1.5 }
};
const displaySpots = [
  { ...onPlaza(-12.8,1.8), name: 'Fountain steps' },
  { ...onPlaza(-6.9,-6.6), name: 'Garden overlook' }
];

// Joyce is replacing the cottage and the crafting table, so neither is drawn on the plaza for now.
// Their spots (door, landing, table) stay in place so the story and the Life menu keep working.
const homeVisible = false;

export const reefLayout = {
  farm, farmHome, cottage, cottageLanding, cottageDoor, cottageExit, boutiqueDoor, boutiqueExit, boutiqueRoom, farmDock, farmIsland, outdoorBounds, onFarmIsland, cottageRoom, fieldPlots,
  homeVisible, floorAt, onPlazaFloor, jelly, shelf, moonlacePearl, station, grotto, glass, secondBed, wardrobe, kitchen, nook, displaySpots, travelLandings
};
