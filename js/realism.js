// Course scenery. All seeds and coordinates belong to the level, independent of the ride camera.
import * as THREE from 'three';
import { rng, vnoise, fbm, clamp, lerp, canvasTex, radialTex } from './util.js';

const V = THREE.Vector3, C = THREE.Color, UP = new V(0, 1, 0), TAU = 2 * Math.PI;
const origin = 70; // survey station for the approved planting, drainage and ridge patterns
const tangent = (w,s) => w.posAt(s+12).sub(w.posAt(s)).setY(0).normalize();
const low = w => w.lite || w.quality <= .6 || w.reduced;
const biome = (w, fern, marsh, canyon) => w.env.swamp ? marsh : w.env.canyon ? canyon : fern;
const colour = (w, ...palette) => new C(biome(w, ...palette));
const uniform = value => ({ value });
const noHit = () => {};
function add(w, o) { o.raycast = noHit; w.root.add(o); return o; }

// Sunset and blue-hour courses keep their own gradient, light direction and cloud colours.
function profile(E) {
  if (E.snow) return { turf:0xd7e3ef, earth:0xbccbd9, mud:0x7187a1, damp:.18, density:70, ridge:.12, air:.14 };
  if (E.night) return { turf:0x53724a, earth:0x897456, mud:0x514336, damp:.46, density:265, ridge:.13, air:.19 };
  if (E.volcano) return { turf:0x494c32, earth:0x896448, mud:0x4b382f, damp:.12, density:140, ridge:.10, air:.13 };
  if (E.plains) return { turf:0xbba750, earth:0xae8150, mud:0x745133, damp:.24, density:240, ridge:.11, air:.13 };
  if (E.lagoon) return { turf:0xb7b86c, earth:0xe3c38a, mud:0x987344, damp:.36, density:290, ridge:.13, air:.14 };
  if (E.river) return { turf:0x729444, earth:0xb38b5d, mud:0x634c37, damp:.64, density:340, ridge:.21, air:.17 };
  return {};
}

// Compose shader changes in either order, preserving the game's sway and shading.
function patch(m, key, fn) {
  const prev = m.onBeforeCompile, id = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, rr) => { prev.call(m, sh, rr); fn(sh); };
  m.customProgramCacheKey = () => id + '|scenery-' + key;
  m.needsUpdate = true;
}
function position(sh) {
  if (sh.vertexShader.includes('varying vec3 sampleP;')) return;
  sh.vertexShader = 'varying vec3 sampleP;\n' + sh.vertexShader.replace('#include <project_vertex>', `
    #include <project_vertex>
    vec4 localP = vec4(transformed,1.);
    #ifdef USE_INSTANCING
      localP = instanceMatrix * localP;
    #endif
    sampleP = (modelMatrix * localP).xyz;`);
  sh.fragmentShader = 'varying vec3 sampleP;\n' + sh.fragmentShader;
}
function instances(w, geo, mat, list) {
  if (!list.length) { geo.dispose(); mat.dispose(); return; }
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach(([p, q, scale, tint], i) => {
    mesh.setMatrixAt(i, new THREE.Matrix4().compose(p, q, scale));
    if (tint) mesh.setColorAt(i, tint);
  });
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere(); add(w, mesh);
  return mesh;
}
const rotation = (yaw, pitch = 0, roll = 0) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'));
const tiles = {};
function shared(key, draw) {
  if (!tiles[key]) { const t = tiles[key] = draw(); t.userData.keep = true; t.anisotropy = 2; }
  return tiles[key];
}

/* ---------- Light | single scattering, low air and broken shafts ---------- */
function aerial(w, m) {
  if (!m?.isMeshStandardMaterial || m.userData.sampleAir) return;
  m.userData.sampleAir = true;
  patch(m, 'air', sh => {
    position(sh);
    sh.uniforms.air = w.dressing.air;
    sh.fragmentShader = 'uniform vec2 air;\n' + sh.fragmentShader.replace('#include <fog_fragment>', `
      #include <fog_fragment>
      #ifdef USE_FOG
        if (air.y > 0.) {
        float valley = exp2(-0.24 * max(0.,sampleP.y-air.x));
        float veil = smoothstep(10.,72.,vFogDepth) * (0.22+0.78*valley);
        gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,veil*air.y); }
      #endif`);
  });
}

export function build(w) {
  const E = w.env, cfg = profile(E), twilight = E.night || E.snow || E.volcano || E.plains;
  w.dressing = {
    cfg, air: uniform(new THREE.Vector2(0,0)), damp: uniform(0), reflection: uniform(new C()),
    thin: uniform(false), batches: [], normals: [], reduced: null, skyTint: uniform(0),
    leafRange: uniform(44),
    pools: cfg.damp ?? biome(w,.58,.82,.19),
    mirror: cfg.earth ? new C(E.skyHor) : colour(w,0xb4d7e9,0xcfe5db,0xf9d1a2),
  };
  const D = w.dressing;
  const sky = w.sky.material, u = sky.uniforms, f = tangent(w,origin);
  if (!twilight) {
    w.sunDir.copy(f).addScaledVector(f.clone().cross(UP),
      E.river ? (E.lagoon ? .55 : -.55) : biome(w,.54,-.4,.045))
      .setY(E.river ? .72 : biome(w,.46,.34,.408)).normalize();
    const haze = E.river ? new C(E.fog) : colour(w,0xcce3e3,0xc9dfd6,0xffdfbf);
    w.base.fog.copy(haze); w.scene.fog.color.copy(haze); w.scene.background.copy(haze);
    w.scene.fog.near = E.river ? E.fogNear : biome(w,12,10,18);
    w.scene.fog.far = E.river ? E.fogFar : biome(w,142,98,194);
    w.renderer.toneMappingExposure = E.river ? 1 : biome(w,1.04,1.09,.99);
    w.sun.color.copy(E.river ? new C(E.sunCol) : colour(w,0xffe3ad,0xffebc5,0xffdaa6));
    w.sun.intensity = w.base.sunI = biome(w,2.72,2.16,2.8);
    w.hemi.groundColor.copy(E.river ? new C(E.hemiGround) : colour(w,0xc09560,0x9e9564,0xe59868));
    w.hemi.color.copy(E.river ? new C(E.hemiSky) : colour(w,0xc5eaff,0xd0f4f2,0xbddfff));
    w.hemi.intensity = w.base.hemiI = biome(w,1.23,1.38,1.16);
    u.fogc.value.copy(haze); u.sunCol.value.copy(w.sun.color);
    u.dust = uniform(biome(w,.055,.096,.068));

    // Optical depth through a plane-parallel atmosphere with a bounded horizon.
    // Rayleigh wavelength ratios, Henyey-Greenstein Mie lobe, finite solar disc.
    sky.fragmentShader = `
      varying vec3 vD;
      uniform vec3 sunDir, sunCol, fogc;
      uniform sampler2D cl;
      uniform float dust, t, cover, clouded, flash; uniform bool thin;
      void main(){
        vec3 d=normalize(vD); float h=max(d.y,0.), mu=clamp(dot(d,sunDir),-1.,1.);
        float path=inversesqrt(h*h+.012);
        vec3 ray=vec3(.078,.171,.38), beta=ray+dust;
        vec3 scatter=1.-exp(-beta*path);
        float phaseR=.75*(1.+mu*mu);
        float g=.78, lobe=max(.02,1.+g*g-2.*g*mu);
        float phaseM=(1.-g*g)/(lobe*sqrt(lobe));
        vec3 sky=scatter*(ray*phaseR*1.12+dust*phaseM*.175*sunCol)/beta;
        sky=mix(fogc,sky,smoothstep(-.025,.24,d.y));
        float a=length(d-sunDir), aa=max(.0007,fwidth(a));
        sky+=sunCol*(9.*(1.-smoothstep(.009-aa,.009+aa,a))+.44*exp(-16.*a));
        vec2 p=d.xz/(h+.16)*.14+vec2(.19+t*.002,.71);
        float n=texture2D(cl,p).r;
        if(!thin) n=.76*n+.32*texture2D(cl,p*3.7+.12).r;
        float edge=n-texture2D(cl,p+sunDir.xz*.021).r;
        vec3 cloud=mix(vec3(.48,.62,.71),sunCol*1.48,clamp(.54+edge*1.7+mu*.16,0.,1.));
        sky=mix(sky,cloud,smoothstep(.49-cover,.91-cover,n)*smoothstep(.015,.16,h)*smoothstep(.014,.14,a)*.85);
        sky=mix(sky,fogc*(.83+.17*h),clouded)+flash*.38;
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
    sky.needsUpdate = true;
  }
  u.thin = D.thin; u.flash = uniform(0); u.clouded = uniform(0);
  D.near = w.scene.fog.near; D.far = w.scene.fog.far;
  D.intensity = w.renderer.toneMappingExposure;
  w.sun.shadow.needsUpdate = true;
  // Opaque depth rejection avoids shading the entire sky behind the canopy.
  w.sky.renderOrder = 9; w.mtn.renderOrder = 8;
  w.root.traverse(o => aerial(w, o.material));
  ground(w); foliage(w); depth(w);
  if (!E.night && !E.snow && !E.volcano) shafts(w,f);
  for (const mesh of w.vegMeshes) prepare(w,mesh);
  syncQuality(w);
}

function shafts(w,f) {
  const sun = w.sunDir;
  const rays = [];
  const tex = shared('rays', () => canvasTex(128, 256, (ctx, W, H) => {
    const im = ctx.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = y / H, u = (x / W - 0.5) / (0.25 + t * 0.75);
      const a = Math.exp(-12 * u*u) * Math.sin(Math.PI*t) ** 1.6 * (0.3 + 0.7 * fbm(u*21, t*1.6, 2));
      im.data.set([255, 255, 255, 255 * a], (y*W+x)*4);
    }
    ctx.putImageData(im, 0, 0);
  }));
  const side = new V().crossVectors(sun, f).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, sun, side.clone().cross(sun)));
  for (let s=origin-88;s<w.env.len+66;s+=44) {
    const r=rng(w.env.seed+83+(s-origin)*31);
    for (let i = 0; i < biome(w, 13, 10, 5); i++) {
      const p = w.posAt(s + 13 + r()*44);
      p.x += (i%2 ? 1 : -1)*(3+r()*11); p.y += 5+r()*4;
      rays.push([p, q, new V(3+r()*6, 22+r()*14, 1)]);
    }
  }
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xffe4a6, transparent: true,
    opacity: w.env.canyon ? 0.075 : 0.205, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide, forceSinglePass: true });
  w.dressing.shafts = mat;
  fade(w,mat,4,16,53,72);
  sections(w,()=>new THREE.PlaneGeometry(),mat,rays,'shaft');
}

/* ---------- Ground | seamless height fields, wet wheel tracks, loose debris ---------- */
// Periodic value noise. Store independent scales and a litter mask in one RGBA tile.
function tileNoise(x, y, n, m = n) {
  const i = Math.floor(x*n), j = Math.floor(y*m), u = x*n-i, v = y*m-j;
  const a = u*u*(3-2*u), b = v*v*(3-2*v);
  const h = (p, q) => vnoise((p+n)%n+17, (q+m)%m+37);
  return lerp(lerp(h(i,j), h(i+1,j), a), lerp(h(i,j+1), h(i+1,j+1), a), b);
}
function surface(bark = false) {
  const key = bark ? 'flutes' : 'duff';
  if (tiles[key]) return tiles[key];
  const N = bark ? 256 : 512, H = new Float32Array(N*N), r = rng(bark ? 581 : 33);
  const map = shared(key+'Map', () => canvasTex(N,N, ctx => {
    const img = ctx.createImageData(N,N);
    for (let y=0; y<N; y++) for (let x=0; x<N; x++) {
      const u=x/N, v=y/N, i=y*N+x, broad=tileNoise(u,v,7), small=tileNoise(u,v,31);
      if (bark) {
        const s=u+0.064*(broad-.5)+0.024*(small-.5);
        const groove=Math.abs(2*tileNoise(s,v,24,4)-1);
        const grain=tileNoise(s,v,98,13);
        H[i]=0.46*grain+0.54*Math.sqrt(groove);
        const l=95+155*H[i]+24*r();
        img.data.set([l, l*.96, l*.87, 255],i*4);
      } else {
        const sand=tileNoise(u,v,124), grit=r();
        H[i]=sand*.44+small*.3+grit*.26;
        img.data.set([255*broad,255*small,255*H[i],255],i*4);
      }
    }
    ctx.putImageData(img,0,0);
    if (bark) return;
    // Darken alpha only along small, torn, elliptical leaves.
    ctx.globalCompositeOperation='destination-out';
    for (let i=0; i<480; i++) {
      const x=r()*N, y=r()*N, k=2+6*r();
      ctx.save(); ctx.translate(x,y); ctx.rotate(r()*TAU);
      ctx.fillStyle='rgba(0,0,0,.76)'; ctx.beginPath(); ctx.moveTo(-k,0);
      ctx.quadraticCurveTo(0,-k*.76,k,0); ctx.quadraticCurveTo(0,k*.86,-k,0);
      ctx.fill(); ctx.restore();
    }
  }, { repeat:true, linear:!bark }));
  const normal = shared(key+'Normal', () => canvasTex(N,N, ctx => {
    const img=ctx.createImageData(N,N);
    const h=(x,y)=>H[((y+N)%N)*N+(x+N)%N];
    for (let y=0;y<N;y++) for (let x=0;x<N;x++) {
      const dx=2.3*(h(x-1,y)-h(x+1,y)), dy=2.3*(h(x,y+1)-h(x,y-1));
      const k=127/Math.hypot(dx,dy,1);
      img.data.set([128+k*dx,128+k*dy,128+k,255],(y*N+x)*4);
    }
    ctx.putImageData(img,0,0);
  }, {repeat:true, linear:true}));
  if (bark) { map.repeat.set(2,2); normal.repeat.set(2,2); }
  else normal.repeat.set(2,2);
  return tiles[key]={map, normal};
}

export function barkMap() { return surface(true).map; }

// A continuous drainage coordinate avoids interpolating across a wrap on a
// terrain triangle. Pull each pair of pools toward the lower end of its rut.
export function drainage(w,z0,step,nz) {
  const phase = origin + 5.6, rows = new Float32Array(nz);
  const shift = i => {
    const s=phase+20*i;
    return i===0 ? 0 : clamp((w.yr(s-4)-w.yr(s+4))*3.5 + 5*(vnoise(i+41,w.env.seed)-.5),-5,5);
  };
  for(let j=0;j<nz;j++) {
    const d=j*step-z0-phase, i=Math.floor(d/20);
    const t=clamp((d-i*20-5)/10,0,1);
    rows[j]=lerp(shift(i),shift(i+1),t*t*(3-2*t))-d;
  }
  return rows;
}

function ground(w) {
  const E=w.env, D=w.dressing, cfg=D.cfg, m=w.terrain.material;
  const {map,normal}=surface();
  m.map=map; m.normalScale.setScalar(.72);
  D.normals.push([m,normal]);
  patch(m,'earth',sh=>{
    position(sh);
    Object.assign(sh.uniforms,{
      turf:uniform(cfg.turf ? new C(cfg.turf) : colour(w,0x73913b,0x718645,0xb8a064)),
      earth:uniform(cfg.earth ? new C(cfg.earth) : colour(w,0xb18051,0x957349,0xd28a56)),
      mud:uniform(cfg.mud ? new C(cfg.mud) : colour(w,0x60452f,0x493b27,0x925332)),
      damp:D.damp, reflection:D.reflection
    });
    sh.vertexShader='attribute vec3 bank; varying vec3 vBank;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vBank=bank;');
    sh.fragmentShader='varying vec3 vBank; uniform vec3 turf,earth,mud,reflection; uniform float damp;\n'+sh.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>',`
        vec2 xz=sampleP.xz;
        float nearK=1.-smoothstep(8.,32.,length(vViewPosition));
        vec4 grain=texture2D(map,xz*.3333);
        vec3 fields=texture2D(map,xz*.048).rgb;
        float breakup=fields.g-.5+.3*(grain.r-.5);
        float side=abs(vBank.x+.12*breakup);
        float path=1.-smoothstep(2.08,3.86,side+.85*breakup);
        float rut=abs(side-1.04+.1*(fields.r-.5));
        float track=1.-smoothstep(.125,.37,rut+.055*(grain.g-.5));
        float grass=smoothstep(.29,.74,fields.r+.36*breakup);
        float rocks=1.-smoothstep(.58,.93,vBank.y+.18*breakup);
        vec3 base=mix(earth*.74,turf*(.66+.62*fields.g),grass);
        base=mix(base,vColor.rgb*1.14,.47+.53*rocks);
        vec3 road=earth*(.76+.36*fields.r+.22*breakup);
        road=mix(road,turf,.32*grass*(1.-smoothstep(.05,.62,side)));
        float wet=track*smoothstep(.21,.85,fields.g+damp*.32);
        road=mix(road,mud,track*.36+wet*.54);
        float off=mod(vBank.z+(vBank.x<0.?0.:2.3)+10.,20.)-10.;
        float edge=length(vec2(rut/(.09+.29*damp),off/(.25+damp)));
        edge+=.89*(grain.r-.5)+.34*(grain.g-.5)+.27*breakup;
        float pool=1.-smoothstep(.78,.95,edge);
        pool=max(pool,wet*smoothstep(.83,1.,fields.r*.66+grain.r*.19+damp*.37));
        pool*=nearK*smoothstep(.15,.43,damp+.24*grain.r);
        vec3 soil=mix(base,road,path);
        float litter=(1.-grain.a)*smoothstep(1.45,3.35,side)*nearK;
        soil=mix(soil,mix(mud,earth*1.1,grain.r),litter);
        soil*=1.+nearK*(.76*(grain.b-.5)+.31*(grain.g-.5));
        soil*=1.-.35*nearK*(1.-smoothstep(.92,1.34,edge));
        float tread=abs(fract(xz.y*4.85+.71*rut+.09*grain.r)-.5);
        soil*=1.-.21*nearK*track*(1.-smoothstep(.04,.19,tread));
        diffuseColor.rgb=mix(soil,mud*.6,pool);`)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float moisture=smoothstep(.18,.52,damp);
        roughnessFactor=mix(roughness-.32*wet*moisture,mix(.42,.115,moisture),pool);`)
      .replace('#include <normal_fragment_maps>',`
        vec3 flatN=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(flatN,normal,nearK*(1.-.94*pool)));`)
      .replace('#include <opaque_fragment>',`
        float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
        float canopy=smoothstep(.22,.79,grain.r*.59+fields.g*.27+grain.g*.24);
        vec3 water=mix(mud*.54,reflection*(.34+.3*grain.r),canopy);
        outgoingLight=mix(outgoingLight,water,pool*(.18+.54*grazing*grazing));
        #include <opaque_fragment>`);
  });
  const pebbles=[], sticks=[];
  for(let start=origin-80; start<E.len+40; start+=20) {
    const r=rng(E.seed*12+6+(start-origin)*41);
    const point=(s,x)=>new V(x,w.ground(x,-s),-s);
    for (let i=0;i<225;i++) {
      const s=start+1.2+r()**1.4*19, side=r()<.5?-1:1;
      const x=w.xr(s)+side*(r()<.2?r()*2:1.55+r()*2.25);
      const k=(.016+.106*r()**3)*(1-.52*(s-start)/21);
      pebbles.push([point(s,x),rotation(r()*6,r()*.5),new V(1.35*k,.61*k,k),
        new C(E.rock).lerp(new C(E.dirt),r()).multiplyScalar(.62+r()*.91)]);
    }
    for (let i=0;i<38;i++) {
      const s=start+2+r()*16, side=r()<.5?-1:1, root=i%4===0;
      const x=w.xr(s)+side*(root?3.9:1.6+r()*2.1), len=root?1.42:.24+r()*.55;
      let a=point(s,x);
      const n=root?7:2, slope=r()-.48;
      for (let j=1;j<=n;j++) {
        const t=j/n, b=point(s+len*(slope*t+.073*Math.sin(8*t)),x-side*len*t);
        const delta=b.clone().sub(a), k=(root?.074:.023)*(1-.82*t);
        const mid=a.clone().lerp(b,.5); mid.y+=k*.3;
        sticks.push([mid,new THREE.Quaternion().setFromUnitVectors(UP,delta.clone().normalize()),
          new V(k,delta.length()*1.13,k),new C(E.bark).multiplyScalar(.85+t*.38)]);
        a=b;
      }
    }

  }
  const material=new THREE.MeshStandardMaterial({roughness:.93});
  aerial(w,material);
  sections(w,()=>new THREE.IcosahedronGeometry(1,0),material,pebbles,'debris');
  sections(w,()=>new THREE.CylinderGeometry(.84,1.14,1,5,1,true),material,sticks,'debris');
}

/* ---------- Foliage | one cutout atlas, bent cards and filtered backlight ---------- */
function leafAtlas() {
  return shared('atlas',()=>canvasTex(512,512,ctx=>{
    const r=rng(510);
    function stroke(x,y,X,Y,width,col) {
      ctx.strokeStyle=col; ctx.lineWidth=width; ctx.beginPath(); ctx.moveTo(x,y);
      ctx.lineTo(X,Y); ctx.stroke();
    }
    function blade(x,y,X,Y,b) {
      ctx.save(); ctx.translate(x,y); ctx.rotate(Math.atan2(Y-y,X-x));
      const L=Math.hypot(X-x,Y-y);
      const grad=ctx.createLinearGradient(0,-b,0,b);
      for (const [t,c] of [[0,'#c2d77c'],[.46,'#f1f9b8'],[.52,'#a7c482'],[1,'#d8e993']]) grad.addColorStop(t,c);
      ctx.fillStyle=grad; ctx.beginPath(); ctx.moveTo(0,0);
      ctx.bezierCurveTo(.19*L,-b,.64*L,-b,L,0);
      ctx.bezierCurveTo(.62*L,b,.13*L,b,0,0); ctx.fill();
      stroke(0,0,L*.95,0,Math.max(.8,b*.045),'#e6eda8');
      if (b>20) for(let i=1;i<19;i++) {
        const t=i/21;
        for (const sign of [-1,1]) stroke(t*L,0,(t+.095)*L,sign*b*.72*Math.sin(t*Math.PI),1.3,'#ffffff55');
      }
      ctx.restore();
    }
    for(let k=0;k<4;k++) {
      ctx.save(); ctx.translate((k%2)*256,Math.floor(k/2)*256);
      ctx.beginPath(); ctx.rect(3,3,250,250); ctx.clip();
      if(k===0 || k===3) {
        const n=k===0?23:8;
        stroke(128,254,128,13,5,'#c1c679');
        for(let j=0;j<n;j++) for(const sign of [-1,1]) {
          const t=j/n, y=224-t*193, l=(.46+.54*Math.sin((t+.1)*Math.PI))*(1-t*.41);
          const x=128+sign*(95+r()*26)*l, Y=y-(22+r()*37)*l;
          blade(128,y,x,Y,(k===0?8:22)*l+2);
          if(k===3 && j%2===0) blade(128,y,x*.68+41,Y-33,15);
        }
        blade(128,48,128,5,10);
      } else if(k===1) {
        stroke(128,255,128,159,5,'#baba64'); blade(128,220,128,5,130);
        ctx.globalCompositeOperation='destination-out';
        for(let j=0;j<14;j++) {
          const y=40+r()*158, x=r()<.5?18:238;
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(128+(x-128)*(.24+r()*.53),y+26);
          ctx.lineTo(x,y+3+r()*6);ctx.fill();
        }
      } else {
        for(let j=0;j<37;j++) {
          const x=85+86*r(), X=10+236*r(), y=9+r()*140;
          ctx.fillStyle=r()<.5?'#dfe398':'#b2c584'; ctx.beginPath();ctx.moveTo(x,255);
          ctx.quadraticCurveTo(x,112,X,y);ctx.quadraticCurveTo(x+11,119,x+7,255);ctx.fill();
        }
      }
      ctx.restore();
    }
  }));
}
function frondSheet() {
  const pos=[], uv=[], idx=[];
  for(let j=0;j<=4;j++) {
    const t=j/4, n=2*j;
    for(const sign of [-1,1]) {
      pos.push(.5*sign,t-.53*t*t,t*t*.81); uv.push(sign<0?0:1,t);
    }
    if(j<4)idx.push(n,n+1,n+2,n+1,n+3,n+2);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function foliage(w) {
  const E=w.env, D=w.dressing, v=w.vegGeoms(), list=[], trunks=new Set();
  const leaf=E.snow ? new C(0xb5cee1) : E.plains ? new C(0xa19a48) : E.night ? new C(0x326049) : colour(w,0x4a883c,0x488951,0x879054);
  const pale=E.snow ? new C(0xf2faff) : E.plains ? new C(0xf2c965) : E.night ? new C(0x649261) : colour(w,0x9cbe57,0xa4b95f,0xe2b965);
  function card(p,k,yaw,lean,len,width,tint,roll=0) {
    list.push([p,rotation(yaw,lean,roll),new V(width,len,len),tint,k]);
  }
  for(const o of w.vegMeshes) {
    if ([v.broadTrunk,v.palmTrunk,v.dead].includes(o.geometry)) trunks.add(o.material);
  }
  const bark=surface(true);
  for (const m of trunks) {
    m.map=bark.map; m.color.set(E.bark).multiplyScalar(1.65);
    m.normalScale.setScalar(.86); D.normals.push([m,bark.normal]);
  }
  const M=new THREE.Matrix4(), p=new V();
  for (let start=origin-80;start<E.len+55;start+=40) {
    const r=rng(E.seed*71+(start-origin)*59), eye=w.posAt(start); eye.y+=1.85;
    // Assign each crown to a single station. Generate the edge overlap with the
    // same seed, but only emit the fronds owned by this section.
    for(const o of w.vegMeshes) {
      if (E.snow || (o.geometry!==v.broadTrunk && o.geometry!==v.palmTrunk)) continue;
      const palm=o.geometry===v.palmTrunk;
      for(let i=0;i<o.count;i++) {
        o.getMatrixAt(i,M);
        p.setFromMatrixPosition(M);
        if (p.distanceTo(eye)>43 || p.z>eye.z+3) continue;
        const centre=new V(palm?1.4:0,palm?7.2:9.4,palm?.2:0).applyMatrix4(M);
        const k=new V().setFromMatrixScale(M).x;
        for(let j=0;j<11;j++) {
          const a=j*2.4+r()*.5, d=palm?.1:1.3;
          const base=centre.clone().addScaledVector(new V(Math.sin(a),r()-.75,Math.cos(a)),k*d);
          const lean=r()*.88-.38, len=k*(1.48+r()*1.8), tint=r()*.6, shade=.64+r()*.42, roll=r()*.8-.4;
          if (-p.z<start+37) card(base,palm?0:3,a,lean,len,k*(palm?.96:1.84),
            leaf.clone().lerp(pale,tint).multiplyScalar(shade),roll);
        }
      }
    }

    const n=D.cfg.density ?? biome(w,430,375,175);
    for(let i=0;i<n*1.14;i++) {
      const s=start+(i<n ? 1.7+Math.pow(r(),1.45)*34 : 35.7+r()*6), side=r()<.5?-1:1;
      const x=w.xr(s)+side*(3.15+Math.pow(r(),1.6)*(E.swamp?3.4:6.7)), h=w.ground(x,-s);
      if(h<E.waterY-.09 || w.ruinSpots.some(q=>Math.hypot(q.x-x,q.z+s)<q.r*.42))continue;
      const p=new V(x,h-.04,-s), patchiness=fbm(x*.33,s*.28,2);
      const type=E.snow ? 2 : E.plains || E.canyon ? (r()<.75?2:1) : r()<.45?2:patchiness>.52?1:0;
      const k=(.57+r()*.76)*(type===2?.63:1.14)*(E.canyon?.76:1);
      const count=type===2?3:6;
      for(let j=0;j<count;j++) {
        const len=k*(.61+r()*.65), yaw=j*TAU/count+r()*.5;
        const tint=leaf.clone().lerp(pale,r()*(type===2?.96:.56)).multiplyScalar(.6+r()*.62);
        const lean=type===2?-.9+r()*.35:type===1?-.97+r()*.96:-.38+r()*.63;
        card(p,type,yaw,lean,len,len*(type===0?.55:type===2?1.14:E.canyon?.27:.63),tint,r()*.58-.29);
      }
    }

  }
  const m=new THREE.MeshLambertMaterial({map:leafAtlas(),alphaTest:.42,side:THREE.DoubleSide});
  patch(m,'fronds',sh=>{
    position(sh); sh.uniforms.breeze=w.windU; sh.uniforms.sunward=uniform(w.sunDir);
    sh.uniforms.leafRange=D.leafRange;
    sh.vertexShader='attribute float form; uniform float breeze, leafRange;\n'+sh.vertexShader
      .replace('#include <uv_vertex>',`
        #include <uv_vertex>
        vMapUv=(vMapUv+vec2(mod(form,2.),1.-floor(mod(form,4.)*.5)))*.5;`)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 base=instanceMatrix[3].xyz;
        float wave=sin(breeze*1.73+base.x*.75+base.z*.46);
        transformed.x+=wave*uv.y*uv.y*.11;
        transformed.y+=wave*uv.y*.038;
        float reach=leafRange*(form>=4. ? .66 : 1.);
        transformed*=1.-smoothstep(reach-5.,reach,distance(base,cameraPosition));`);
    sh.fragmentShader='uniform vec3 sunward;\n'+sh.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 viewRay=normalize(sampleP-cameraPosition);
        float through=max(0.,dot(viewRay,sunward));
        float facing=abs(dot(normal,mat3(viewMatrix)*sunward));
        outgoingLight*=.61+.39*vMapUv.y;
        outgoingLight+=diffuseColor.rgb*vec3(1.08,1.,.61)*(.11+.62*through*through*facing);
        #include <opaque_fragment>`);
  });
  sections(w,frondSheet,m,list,'leaves');
}

/* ---------- Depth | wooded skylines, ledges, low mist and small signs of life ---------- */
function skyline(w,r) {
  const n=420, pos=[], colors=[], idx=[];
  const f=tangent(w,origin), right=f.clone().cross(UP), E=w.env;
  const fog=new C(E.fog), hill=w.dressing.cfg.ridge ? new C(E.mtn) : colour(w,0x305a4b,0x335952,0xa54b30);
  for(let layer=0;layer<3;layer++) {
    // Keep open vistas and far-bank landmarks in front of all three layers.
    const D=(w.dressing.cfg.ridge ? [390,310,245] : [182,116,69])[layer];
    const amp=(w.dressing.cfg.ridge ?? biome(w,.29,.205,.38))*[1,.74,.54][layer];
    const top=hill.clone().lerp(fog,[.7,.49,.31][layer]);
    const start=pos.length/3, rear=rng(E.seed+layer);
    // Keep fine silhouettes in front and close the remaining arc at a lower resolution.
    for(let i=0;i<=n+180;i++) {
      const a=i<=n ? (i/n-.5)*2.7 : 1.35+(i-n)/180*(TAU-2.7);
      const noise=i<=n ? r() : rear();
      const u=a*3.8+E.seed+layer*21;
      let line=fbm(u,layer+7,4);
      if(E.canyon)line=Math.floor(line*7)/7;
      const serration=E.canyon?noise*.004:vnoise(u*16,layer+7)*.021+noise*.009;
      const h=D*(amp*(.33+line)+serration);
      const p=new V().addScaledVector(f,Math.cos(a)*D).addScaledVector(right,Math.sin(a)*D);
      const c=top.clone().multiplyScalar(.92+.16*vnoise(u*5,layer));
      for(const [y,tint] of [[-13,fog],[h*.32,fog.clone().lerp(c,.38)],[h,c]]) {
        pos.push(p.x,p.y+y,p.z); colors.push(tint.r,tint.g,tint.b);
      }
      if(i<n+180)for(let j=0;j<2;j++){const k=start+i*3+j;idx.push(k,k+1,k+3,k+1,k+4,k+3);}
    }
    for(const arr of [pos,colors]) for(let k=0;k<9;k++) arr[arr.length-9+k]=arr[start*3+k];
  }
  const g=new THREE.BufferGeometry(); g.setIndex(idx);
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const m=new THREE.MeshBasicMaterial({vertexColors:true,fog:false,toneMapped:false,side:THREE.DoubleSide});
  patch(m,'skyline',sh=>{
    sh.uniforms.clouded=w.dressing.skyTint; sh.uniforms.hazeColor=uniform(w.scene.fog.color);
    sh.fragmentShader='uniform vec3 hazeColor; uniform float clouded;\n'+sh.fragmentShader
      .replace('#include <opaque_fragment>','outgoingLight=mix(outgoingLight,hazeColor,clouded);\n#include <opaque_fragment>');
  });
  w.dressing.ridges=add(w,new THREE.Mesh(g,m));
  w.dressing.ridges.renderOrder=7;
}

function strata(w,m,terrain=false) {

  patch(m,'layers'+terrain,sh=>{
    position(sh);
    sh.uniforms.stone=uniform(w.dressing.cfg.ridge ? new C(w.env.rock) : colour(w,0x81796a,0x737567,0xbd6341));
    sh.uniforms.thin=w.dressing.thin;
    sh.fragmentShader='uniform bool thin; uniform vec3 stone;\n'+sh.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      ${terrain ? 'if(vBank.y<.95){' : ''}
      float ledge=sampleP.y+.29*sin(sampleP.x*.47+sampleP.z*.23)+.12*sin(sampleP.z*1.4);
      float band=.5+.5*sin(ledge*3.16+.43*sin(ledge*5.61));
      float ledgeTone=.78+.37*band; if(!thin) ledgeTone+=.07*sin(ledge*17.)+.042*sin(ledge*33.+sampleP.x);
      ${terrain ? 'float exposed=1.-smoothstep(.49,.9,abs(dot(normalize(vNormal),mat3(viewMatrix)*vec3(0.,1.,0.))));' : 'float exposed=1.;'}
      diffuseColor.rgb=mix(diffuseColor.rgb, mix(diffuseColor.rgb,stone,.39)*ledgeTone,exposed);
      ${terrain ? '}' : ''}`);
  });
}
function outcrop() {
  const g=new THREE.CylinderGeometry(.79,1,1,9,6), p=g.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
    const k=.89+.18*vnoise(x*3+7,z*2+y)+.06*Math.cos(y*19);
    p.setXYZ(i,x*k+y*.18,y+.13*(vnoise(x*2,z*2)-.5),z*k);
  }
  g.computeVertexNormals();return g;
}
function depth(w) {
  const r=rng(w.env.seed*23), E=w.env, D=w.dressing;
  const f=tangent(w,origin), right=f.clone().cross(UP);
  skyline(w,r);
  const rock=w.vegGeoms().rock;
  const materials=new Set(w.vegMeshes.filter(o=>o.geometry===rock).map(o=>o.material));
  const stone=new THREE.MeshStandardMaterial({color:E.rock,roughness:.96,flatShading:true,map:w.detail});
  materials.add(stone);
  for(const m of materials) strata(w,m);
  strata(w,w.terrain.material,true);
  aerial(w,stone);
  const forms=[], banks=[];
  // Repeat the ledge and mist distribution with independent seeds down the course.
  function bank(start, r) {
    const f=tangent(w,start), right=f.clone().cross(UP);
    const q=new THREE.Quaternion().setFromUnitVectors(new V(0,0,1),f.clone().negate());
    const base=w.posAt(start);
    for(let j=0;j<13;j++) {
      const s=start+9+r()*59, sign=j%2?1:-1;
      const dx=biome(w,12+r()*12,7+r()*5,13+r()*12);
      const x=w.xr(s)+sign*(E.volcano ? dx+16 : E.snow ? dx+10 : dx);
      const h=w.ground(x,-s), height=(E.plains || E.lagoon ? .52 : 1)*biome(w,1.8+r()*4.1,1.1+r()*2.5,8+r()*21);
      for(let k=0;k<4;k++) {
        const b=1-k*.19, wide=biome(w,2.7,1.3,5.5)*b;
        const p=new V(x-sign*k*wide*.57,h+height*(b*.43-.18),-s+(r()-.5)*wide*2);
        const item=[p,rotation(r()*TAU,.08*r(),.13*r()),new V(wide,height*b,wide*1.24),
          new C().setScalar(.8+.44*r())];
        if (E.river && sign<0) continue;
        if (w.ruinSpots.some(a=>Math.hypot(a.x-p.x,a.z-p.z)<wide+a.r*.65)) continue;
        if (Math.abs(w.roadDx(p.x,p.z))>wide+4) forms.push(item);
      }
    }
    for(let i=0;i<12;i++){
      const p=base.clone().addScaledVector(f,22+i*5.1).addScaledVector(right,(i%2?1:-1)*(4+r()*19));
      p.y=w.yr(-p.z)+1+r()*4;
      banks.push([p,q,new V(32+r()*24,5+r()*7,1)]);
    }

  }
  bank(origin,r);
  for(let start=origin-120;start<E.len+80;start+=60) {
    if(start!==origin) bank(start,rng(E.seed*23+(start-origin)*17));
  }
  sections(w,outcrop,stone,forms,'rock');
  const mist=shared('mist',()=>canvasTex(256,64,(ctx,W,H)=>{
    const img=ctx.createImageData(W,H);
    for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
      const u=x/W,v=y/H, n=fbm(u*6,v*2,3), a=Math.sin(Math.PI*u)**2*Math.sin(Math.PI*v)**2;
      img.data.set([255,255,255,255*a*(.28+n*.85)],(y*W+x)*4);
    }
    ctx.putImageData(img,0,0);
  }));
  const veil=new THREE.MeshBasicMaterial({map:mist,color:D.cfg.ridge ? E.fog : biome(w,0xe4f5eb,0xebffe9,0xffddac),
    opacity:D.cfg.ridge ? .09 : biome(w,.135,.23,.11),transparent:true,depthWrite:false,fog:false,toneMapped:false});
  D.veil=veil; D.opacity=veil.opacity;
  fade(w,veil,10,20,73,86);
  sections(w,()=>new THREE.PlaneGeometry(),veil,banks,'mist');

  // Fireflies, falling snow and drifting embers already have their own emitters.
  if (E.night || E.snow || E.volcano) return;
  const q=new THREE.Quaternion().setFromUnitVectors(new V(0,0,1),f.clone().negate());
  {
    const pts=[];
    for(let i=0;i<92;i++) {
      const p=new V().addScaledVector(f,2+r()*19).addScaledVector(right,(r()-.5)*23);
      p.y+=r()*7-2; pts.push(...p.toArray());
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    const m=new THREE.PointsMaterial({size:.056,map:shared('pollen',()=>radialTex([[0,'white'],[.36,'#ffffffdb'],[1,'#ffffff00']],32)),
      color:0xffed9c,transparent:true,opacity:.78,depthWrite:false,blending:THREE.AdditiveBlending});
    patch(m,'motes',sh=>{
      sh.uniforms.clockS=w.windU;
      sh.vertexShader='uniform float clockS;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        transformed.xy+=vec2(.53*sin(clockS*.65+position.z),.29*cos(clockS+position.x));`);
    });
    D.pollen=add(w,new THREE.Points(g,m));
  }
  const birds=[], g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([
    -1,.18,0,-.45,.28,0,0,0,0, -.45,.28,0,0,.09,0,0,0,0,
    1,.18,0,.45,.28,0,0,0,0, .45,.28,0,0,.09,0,0,0,0],3));
  for(let i=0;i<7;i++) {
    const p=new V().addScaledVector(f,51+r()*12).addScaledVector(right,-17+i*2.7);
    p.y+=15+r()*3+Math.abs(i-3)*.6;
    const k=.42+r()*.32;
    birds.push([p,q.clone().multiply(rotation(0,0,r()*.67-.33)),new V(k,k,k)]);
  }
  const wings=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,color:0x344853});
  patch(wings,'flight',sh=>{
    sh.uniforms.clockS=w.windU;
    sh.vertexShader='uniform float clockS;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=instanceMatrix[3].x;
      transformed.y+=abs(position.x)*.28*sin(clockS*4.+phase);
      transformed.x+=5.*sin(.27*clockS+phase*.028);`);
  });
  D.birds=instances(w,g,wings,birds);
}

// Fade light and mist at the ends of their viewing range, in world space.
function fade(w, mat, a, b, c, d) {
  patch(mat,'fade'+[a,b,c,d].join('-'),sh=>{
    sh.vertexShader='varying float strength;\n'+sh.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      float dist=length(instanceMatrix[3].xz-cameraPosition.xz);
      strength=smoothstep(${a}.,${b}.,dist)*(1.-smoothstep(${c}.,${d}.,dist));`);
    sh.fragmentShader='varying float strength;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',
      'diffuseColor.a*=strength;\n#include <opaque_fragment>');
  });
}

function sections(w, make, mat, list, kind) {
  const chunks=new Map();
  for(const item of list) {
    const i=Math.floor(-item[0].z/40);
    if(!chunks.has(i)) chunks.set(i,[]);
    chunks.get(i).push(item);
  }
  for(const group of chunks.values()) {
    const geo=make();
    // Bit 2 marks the half of each clump that tapers away first.
    if(kind==='leaves') geo.setAttribute('form',new THREE.InstancedBufferAttribute(Float32Array.from(group,(v,i)=>v[4]+4*(i%2)),1));
    const mesh=instances(w,geo,mat,group);
    prepare(w,mesh,kind);
  }
}

// A wide 40 m tree batch can intersect both frusta even when almost every
// individual tree is outside them. Keep immutable inputs and compact just the
// active rows. The shadow pass uses only the caster prefix of the same buffers.
function prepare(w, mesh, kind='vegetation') {
  const g=mesh.geometry, n=mesh.count, bounds=new Float32Array(n*4);
  const matrix=new THREE.Matrix4(), sphere=new THREE.Sphere();
  if(!g.boundingSphere) g.computeBoundingSphere();
  for(let i=0;i<n;i++) {
    mesh.getMatrixAt(i,matrix);
    sphere.copy(g.boundingSphere).applyMatrix4(matrix);
    sphere.center.toArray(bounds,4*i);
    bounds[4*i+3]=sphere.radius+.4;
  }
  const attrs=[mesh.instanceMatrix,mesh.instanceColor,g.attributes.form].filter(Boolean)
    .map(attr=>({attr:attr.setUsage(THREE.DynamicDrawUsage),src:attr.array.slice()}));
  const batch={mesh,kind,bounds,attrs,cast:mesh.castShadow,order:new Int32Array(n).fill(-1),
    visible:new Int32Array(n),casters:0,total:0};
  if(batch.cast) {
    mesh.onBeforeShadow=()=>{ mesh.count=batch.casters; };
    mesh.onAfterShadow=()=>{ mesh.count=batch.total; };
  }
  w.dressing.batches.push(batch);
}

const view=new THREE.Frustum(), pv=new THREE.Matrix4(), bound=new THREE.Sphere();
function cull(w,cam) {
  const D=w.dressing, lite=D.reduced, eye=cam.position;
  cam.updateMatrixWorld();
  view.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  w.sun.updateMatrixWorld(); w.sun.target.updateMatrixWorld();
  // On skipped lite frames, keep sampling the last rendered shadow transform.
  if(w.sun.shadow.autoUpdate || w.sun.shadow.needsUpdate) w.sun.shadow.updateMatrices(w.sun);
  const shadow=w.sun.shadow.getFrustum();
  // Low marsh sunlight lets tall trees nearly 90 m away shade the causeway.
  const limit=lite ? 48 : w.env.swamp ? 96 : 72, fog=w.scene.fog.far;
  for(const batch of D.batches) {
    const {mesh,kind,bounds,attrs,cast,order,visible}=batch;
    const reach=kind==='debris' ? (lite?13:23) : kind==='leaves' ? D.leafRange.value
      : kind==='mist' ? 86 : kind==='shaft' ? 72 : Math.min(150,fog+4);
    const bs=mesh.boundingSphere;
    if((lite && kind==='shaft') || bs.center.distanceToSquared(eye)>(reach+bs.radius+1)**2 ||
      (!view.intersectsSphere(bs) && !(cast && shadow.intersectsSphere(bs)))) {
      mesh.visible=false; continue;
    }
    let count=0, tail=order.length;
    for(let i=0;i<order.length;i++) {
      if(lite && ((kind==='leaves' || kind==='debris' || kind==='rock') && i%2 || kind==='mist' && i%3)) continue;
      bound.center.fromArray(bounds,i*4); bound.radius=bounds[i*4+3];
      const d2=bound.center.distanceToSquared(eye);
      if(d2>(reach+bound.radius)**2) continue;
      if(cast && d2<limit*limit && shadow.intersectsSphere(bound)) visible[count++]=i;
      else if(view.intersectsSphere(bound)) {
        if(kind==='leaves' && i%2 && d2>(reach*.66+bound.radius)**2) continue;
        visible[--tail]=i;
      }
    }
    batch.casters=count;
    const total=batch.total=mesh.count=count+order.length-tail;
    mesh.visible=total>0; mesh.castShadow=count>0;
    let changed=false;
    for(let dst=0;dst<total;dst++) {
      const i=visible[dst<count ? dst : tail+dst-count];
      if(order[dst]===i) continue;
      changed=true; order[dst]=i;
      for(const {attr,src} of attrs) {
        const n=attr.itemSize;
        for(let j=0;j<n;j++) attr.array[dst*n+j]=src[i*n+j];
      }
    }
    if(changed) for(const {attr} of attrs) attr.needsUpdate=true;
  }
}

export function syncQuality(w) {
  const D=w.dressing, lite=!!low(w);
  if(!D) return;
  D.leafRange.value=lite ? 22 : w.quality<1 ? 34 : 44;
  if(D.reduced===lite) return;
  D.thin.value=D.reduced=lite;
  for(const [mat,normal] of D.normals) {
    mat.normalMap=lite ? null : normal;
    mat.needsUpdate=true;
  }
  if(D.birds) D.birds.count=lite ? 3 : 7;
  D.ridges.geometry.setDrawRange(0,lite ? 2*600*12 : Infinity);
}

export function update(w,cam,flash) {
  const D=w.dressing, wx=w.wx, sky=w.sky.material.uniforms;
  syncQuality(w);
  const vis=clamp((wx.fogK-.3)/.7,0,1)*(1-wx.dark);
  D.air.value.set(w.yr(-cam.position.z),D.reduced ? 0 : D.cfg.air ?? biome(w,.25,.43,.16));
  D.damp.value=w.env.snow ? D.pools : lerp(D.pools,.97,wx.rain);
  D.reflection.value.copy(D.mirror).lerp(w.scene.fog.color,1-vis).multiplyScalar(1-wx.dark*.5+flash);
  D.skyTint.value=1-vis;
  sky.clouded.value=1-vis; sky.flash.value=flash;
  sky.glow.value=w.env.night || w.env.twilight ? 0 : vis;
  w.scene.environmentIntensity=.3*(1-wx.dark*.75);
  w.renderer.toneMappingExposure=D.intensity*(1-wx.dark*.12);
  D.ridges.position.copy(cam.position);
  if(D.shafts) D.shafts.opacity=(w.env.plains ? .052 : w.env.canyon ? .075 : w.env.river ? .115 : .205)*vis;
  D.veil.opacity=D.opacity*(.65+.35*vis);
  D.veil.color.set(D.cfg.ridge ? w.env.fog : biome(w,0xe4f5eb,0xebffe9,0xffddac)).lerp(w.scene.fog.color,1-vis);
  if(D.pollen) {
    D.pollen.position.copy(cam.position); D.pollen.visible=!D.reduced && vis>.02;
    D.pollen.material.opacity=.78*vis; D.birds.position.copy(cam.position);
    D.birds.visible=vis>.15;
  }
  cull(w,cam);
}

