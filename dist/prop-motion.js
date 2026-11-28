import * as T from './vendor/three.module.min.js';

// Gentle motion for Joyce's props and rooms (farm crops, the seashell room, ...).
// Companion to terrain-motion.js. It reads the same _MOTION attribute, but every amount
// is stored in the model's own units, so it looks right at any model size.
//   x kind: 1 sway (plants: sprout, kelp)        y = how far this point moves (0 at the root)
//           4 glow (crystals)                     y unused
//           5 swing (hanging lamp/chandelier)     y = swing angle in radians, w = pivot height
//           6 glow + bob (the pearl seed)         y = bob height
//           7 float (cloud puffs drift and bob)   y = how far it drifts
//           8 pulse (jellyfish bell squeezes)     y = squeeze strength, around the model's centre line
//           9 swim (whale body wave to the tail)  y = wave height at this point; phase runs head to tail
//          10 water surface (shimmer and glints)  y = ripple size in model units
//          11 falling water (streaks flow down)   y = streak size in model units
//          12 swing + glow (a hanging crystal)    like 5, and it glows
//          13 lit by colour (buildings)           warm yellow window light glows softly and painted
//                                                 blue water shimmers; y = ripple size in model units
//          14 water by colour only (pond tiles)   like 13 but no window glow; y = ripple size
//   z phase, so neighbouring pieces do not move in lockstep.
//   w for kinds other than 5: the whole model gently bobs this much (0 = still).
// Usage: const life=animateProps(gltf.scene); then every frame life.update(seconds).

const vertexMotion=`
  float kind=propMotion.x, amt=propMotion.y, phase=propMotion.z, pivot=propMotion.w, t=propTime;
  vPropKind=kind; vPropPhase=phase; vPropLocal=position; vPropAmt=amt;
  if(kind>.5&&kind<1.5){
    transformed.x+=amt*(sin(t*1.05+phase)+.25*sin(t*2.3+phase*1.7));
    transformed.z+=amt*.6*cos(t*.8+phase*1.3);
  }else if(kind>4.5&&kind<5.5||kind>11.5&&kind<12.5){
    float drop=pivot-position.y;
    transformed.x+=drop*amt*sin(t*1.2+phase);
    transformed.z+=drop*amt*.6*sin(t*.9+phase+1.3);
  }else if(kind>5.5&&kind<6.5){
    transformed.y+=amt*sin(t*1.4+phase);
  }else if(kind>6.5&&kind<7.5){
    transformed.y+=amt*sin(t*.7+phase);
    transformed.x+=amt*.6*sin(t*.45+phase*1.7);
  }else if(kind>7.5&&kind<8.5){
    transformed.xz*=1.-amt*max(0.,sin(t*2.1+phase));
    transformed.y+=amt*.35*max(0.,sin(t*2.1+phase))*position.y;
  }else if(kind>8.5&&kind<9.5){
    transformed.y+=amt*sin(t*1.25+phase);
  }
  if(kind<4.5||kind>5.5&&kind<11.5){
    float objPhase=modelMatrix[3].x*1.3+modelMatrix[3].z*.7;
    transformed.y+=pivot*sin(t*1.05+objPhase);
  }
`;
const fragmentGlow=`
  if(vPropKind>9.5&&vPropKind<10.5){
    vec2 q=vPropLocal.xz/max(vPropAmt,1e-4);
    float c1=sin(q.x+propTime*1.7)+sin(q.y*1.13-propTime*1.3)+sin((q.x+q.y)*.71+propTime*.9);
    float c2=sin(q.x*1.9-propTime*2.1+c1)+sin(q.y*2.3+propTime*1.6);
    float caustic=pow(clamp(.5+.22*(c1+c2*.6),0.,1.),3.);
    float glint=pow(max(0.,sin(q.x*1.7+propTime*2.)*sin(q.y*1.5-propTime*1.6)),24.);
    totalEmissiveRadiance+=diffuseColor.rgb*(caustic*.28+.03)+vec3(.85,1.,1.)*glint*.3;
  }else if(vPropKind>10.5&&vPropKind<11.5){
    float y=vPropLocal.y/max(vPropAmt,1e-4)+propTime*5.;
    float x=(vPropLocal.x+vPropLocal.z)/max(vPropAmt,1e-4)*1.3;
    float streak=pow(.5+.5*sin(y+sin(x)*1.6),6.)*(.6+.4*sin(x*1.3));
    totalEmissiveRadiance+=vec3(.75,.97,1.)*streak*.7+diffuseColor.rgb*.18;
  }else if(vPropKind>12.5&&vPropKind<14.5){
    vec3 b=pow(max(diffuseColor.rgb,vec3(0.)),vec3(1./2.2));          // judge colours as painted
    float mxc=max(b.r,max(b.g,b.b)),mnc=min(b.r,min(b.g,b.b)),sat=mxc>0.?(mxc-mnc)/mxc:0.;
    float warm=smoothstep(.80,.92,b.r)*smoothstep(.62,.78,b.g)*smoothstep(.15,.3,b.r-b.b);
    if(vPropKind<13.5) totalEmissiveRadiance+=diffuseColor.rgb*warm*(.55+.12*sin(propTime*1.7+vPropPhase));
    if(b.b>b.r*1.35&&b.g>b.r*1.1&&sat>.3&&mxc>.35){
      vec2 q=vPropLocal.xz/max(vPropAmt,1e-4);
      float c1=sin(q.x+propTime*1.7)+sin(q.y*1.13-propTime*1.3)+sin((q.x+q.y)*.71+propTime*.9);
      float c2=sin(q.x*1.9-propTime*2.1+c1)+sin(q.y*2.3+propTime*1.6);
      totalEmissiveRadiance+=diffuseColor.rgb*(pow(clamp(.5+.22*(c1+c2*.6),0.,1.),3.)*.3+.03);
    }
  }else if(vPropKind>3.5&&vPropKind<4.5||vPropKind>5.5&&vPropKind<6.5||vPropKind>11.5&&vPropKind<12.5){
    float pulse=.5+.5*sin(propTime*1.6+vPropPhase);
    totalEmissiveRadiance+=diffuseColor.rgb*(.08+.32*pulse)*propGlow;
  }
`;

export function animateProps(root,{glow=1}={}){
  const uniforms={propTime:{value:0},propGlow:{value:glow}};
  root.traverse(object=>{
    if(!object.isMesh) return;
    const geometry=object.geometry;
    const motion=geometry.getAttribute('_motion')??geometry.getAttribute('_MOTION');
    if(!motion) return;
    geometry.setAttribute('propMotion',motion);
    // Swaying tips can leave the original bounds; pad them so nothing pops out of view.
    geometry.computeBoundingSphere(); if(geometry.boundingSphere) geometry.boundingSphere.radius*=1.1;
    const material=object.material.clone();
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      const varyings='varying float vPropKind;\nvarying float vPropPhase;\nvarying vec3 vPropLocal;\nvarying float vPropAmt;\n';
      shader.vertexShader='attribute vec4 propMotion;\nuniform float propTime;\n'+varyings+
        shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+vertexMotion);
      shader.fragmentShader='uniform float propTime;\nuniform float propGlow;\n'+varyings+
        shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+fragmentGlow);
    };
    material.customProgramCacheKey=()=>'sunpetal-props';
    object.material=material;
  });
  return { uniforms, update(seconds){ uniforms.propTime.value=seconds; } };
}
