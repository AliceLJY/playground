// 渲染后端（WebGL 版）：渲染器、天穹、江水和程序纹理。WebGPU 版在 gfx-webgpu.js，接口相同，打包时二选一。
import * as THREE from 'three';
import { noWebGL } from './nogl.js';

export const backend = 'WebGL';
export function createRenderer(canvas, coarse) {
  let renderer;
  // 抗锯齿由后期的中间画布做（四倍采样）；画布自己只在明说不走后期时才开，两处都开等于白做一遍
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: new URLSearchParams(location.search).has('nopost'), powerPreference: 'high-performance' }); }
  catch (e) { noWebGL(); throw e; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;   // 只在直接画到屏幕时生效；走后期时由后期那一遍做
  renderer.info.autoReset = false;            // 一帧里有阴影、倒影、主画面三遍，合起来计数
  renderer.shadowMap.autoUpdate = !coarse;   // 桌面：人和船的影子逐帧更新；手机：只烘一次建筑的影子，人用圆片影
  return renderer;
}
export const ready = () => Promise.resolve();
export function gpuName(renderer) { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown'; }
export const frameInfo = renderer => { const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; renderer.info.reset(); return r; };

// 把相机按水面镜像过去：位置和视线方向的 y 都翻转
export function mirror(rc, camera, y, d) {
  rc.fov = camera.fov; rc.aspect = camera.aspect; rc.near = camera.near; rc.far = camera.far; rc.updateProjectionMatrix();
  camera.getWorldDirection(d);
  rc.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z);
  rc.up.set(0, 1, 0); rc.lookAt(rc.position.x + d.x, rc.position.y - d.y, rc.position.z + d.z);
}

const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
    float fbm(vec2 p){ return vn(p) * .5 + vn(p * 2.03 + 7.) * .25 + vn(p * 4.1 + 13.) * .125; }`;
// 天穹：地平线到天顶的渐变、朝太阳一侧的暖晕、圆盘（入夜是月亮）、两层会飘的云（朝光的一面亮、背光的一面暗）、入夜的星
export function makeSky(SUN, FOG) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4200, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { uSun: { value: SUN }, uHor: { value: FOG }, uZen: { value: new THREE.Color('#5f8fc0') }, uSunCol: { value: new THREE.Color('#ffe9c4') }, uStar: { value: 0 }, uT: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `varying vec3 vD; uniform vec3 uSun, uHor, uZen, uSunCol; uniform float uStar, uT;
    ${NOISE}
    void main(){ vec3 d = normalize(vD); float h = clamp(d.y, 0., 1.), sd = max(dot(d, uSun), 0.), day = 1. - uStar;
      vec3 c = mix(uHor, uZen, pow(h, .42));
      c += uSunCol * pow(sd, 3.) * (1. - h) * (.10 + .16 * day);                         // 朝光那一侧的天边更亮
      vec2 cp = d.xz / (max(d.y, 0.) + .16);
      vec2 q1 = cp * vec2(.5, 1.25) + vec2(uT * .004, 3.), q2 = cp * vec2(1.5, 3.2) - vec2(uT * .007, 11.);
      float n1 = fbm(q1), den = n1 * .78 + fbm(q2) * .34, cov = smoothstep(.42, .76, den) * smoothstep(.02, .2, d.y);
      float lit = clamp((n1 - fbm(q1 + uSun.xz * .22)) * 3.2 + .55, 0., 1.);            // 往太阳那边再取一次厚度，薄的一面受光
      vec3 cl = mix(mix(uZen, uHor, .6) * .84, uHor * .5 + uSunCol * (.62 + .4 * sd) * (.35 + .65 * day), lit);
      c = mix(c, cl, cov * .9);
      float wisp = smoothstep(.5, .8, fbm(cp * vec2(.22, 2.6) + vec2(uT * .002, 21.))) * smoothstep(.1, .45, d.y) * (1. - cov);
      c = mix(c, uHor * .6 + uSunCol * .45 * (.3 + .7 * day), wisp * .28);            // 高处几缕薄云
      c += uSunCol * (smoothstep(.99962, .99985, sd) * (1.2 + 5. * day) + pow(sd, 90.) * .45 * day + pow(sd, 10.) * .12) * (1. - cov * .7);
      vec2 g = d.xz / (max(d.y, 0.) + .35) * 120.; vec2 gi = floor(g); float r = hash(gi);
      float st = step(.986, r) * (1. - smoothstep(.0, .2, length(fract(g) - .5 - (vec2(hash(gi + 3.1), hash(gi + 7.7)) - .5) * .5))) * (.5 + .5 * hash(gi + 1.3)) * (.7 + .3 * sin(uT * 1.7 + r * 50.));
      c += vec3(.9, .95, 1.) * st * uStar * smoothstep(.04, .3, d.y) * (1. - cov) * 1.1;
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}));
  const u = sky.material.uniforms;
  sky.setColors = (hor, zen, sunCol, star) => { u.uHor.value = hor; u.uZen.value = zen; if (sunCol) u.uSunCol.value = sunCol; u.uStar.value = star || 0; };
  sky.tick = t => { u.uT.value = t; };
  return sky;
}

// 江水：泥黄的水色（近岸更浅更浑）、按视角强弱的倒影（贴着水面看是镜子，从上往下看是水色）、朝太阳的一条碎光、驳岸脚下一线白沫
export function makeWater(SUN, FOG, y, DEN) {
const waterMat = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSun: { value: SUN }, uFog: { value: FOG }, uDeep: { value: new THREE.Color('#5d6f52') }, uSky: { value: new THREE.Color('#cdd6d2') }, uZen: { value: new THREE.Color('#5f8fc0') }, uSunCol: { value: new THREE.Color('#ffe9c4') }, uSunI: { value: 4.6 }, uDen: { value: 0.0019 }, uRefl: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uUse: { value: 0 } },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec3 vW; uniform float uT, uDen, uUse, uSunI; uniform vec3 uCam, uSun, uFog, uDeep, uSky, uZen, uSunCol; uniform sampler2D uRefl; uniform vec2 uRes;
    ${NOISE}
    float h(vec2 p){ return fbm(p * .3 + vec2(uT * .22, uT * .09)) * 2.6 + fbm(p * 1.1 - vec2(uT * .35, uT * .1)) * .8 + fbm(p * 3.3 + vec2(uT * .5, -uT * .42)) * .22 + sin((p.x + p.y) * .21 + uT * .5) * .25; }
    void main(){ vec2 p = vW.xz; float dist = length(uCam - vW), e = clamp(dist * .004, .1, .6);
      float hx = h(p + vec2(e, 0.)) - h(p - vec2(e, 0.)), hz = h(p + vec2(0., e)) - h(p - vec2(0., e));
      float amp = .55 * (.3 / e) / (1. + dist * .005);
      vec3 n = normalize(vec3(-hx * amp, 1., -hz * amp)), v = normalize(uCam - vW);
      float fr = .03 + .97 * pow(1. - max(dot(n, v), 0.), 5.);
      vec3 r = reflect(-v, n); r.y = abs(r.y);
      vec3 skyR = mix(mix(uFog, uZen, pow(clamp(r.y, 0., 1.), .45)), uSky, .3);
      vec2 suv = gl_FragCoord.xy / uRes;
      vec3 refl = texture2D(uRefl, clamp(vec2(suv.x, 1. - suv.y) + n.xz * .09, .002, .998)).rgb;   // 倒影：镜像相机拍的一遍，按水面法线扰动
      float shore = 1. - smoothstep(0., 30., vW.z);
      vec3 body = mix(uDeep, uDeep * vec3(1.45, 1.3, .95), shore * .65) * (.86 + .28 * fbm(p * .05 + 2.));
      vec3 c = mix(body, mix(skyR, refl, uUse), clamp(fr + .1, 0., 1.));
      float sp = max(dot(r, uSun), 0.);
      c += uSunCol * uSunI * (pow(sp, 700.) * 2.2 + pow(sp, 80.) * .16 + pow(sp, 12.) * .022);        // 碎光：亮度超过 1 的部分交给泛光
      c += (hx + hz) * .014 * amp;
      float foam = (1. - smoothstep(.1, 1.5, vW.z)) * step(-.05, vW.z) * smoothstep(.42, .7, fbm(p * vec2(1.4, 5.) + vec2(uT * .25, 0.)));
      c = mix(c, uSky * .9 + .08, foam * .45);
      c = mix(c, uFog, 1. - exp(-dist * dist * uDen * uDen));
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
  waterMat.uniforms.uDen.value = DEN;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(9000, 5200), waterMat);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, y, 900);
  let rt = null; const rc = new THREE.PerspectiveCamera(), _d = new THREE.Vector3(), _sz = new THREE.Vector2();
  function reflect(renderer, scene, camera) {
    renderer.getDrawingBufferSize(_sz); const w = Math.max(2, _sz.x >> 1), h = Math.max(2, _sz.y >> 1);
    if (!rt) rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }); else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    mirror(rc, camera, y, _d);
    mesh.visible = false; renderer.setRenderTarget(rt); renderer.render(scene, rc); renderer.setRenderTarget(null); mesh.visible = true;
    waterMat.uniforms.uRefl.value = rt.texture; waterMat.uniforms.uRes.value.copy(_sz); waterMat.uniforms.uUse.value = 1;
  }
  const U = waterMat.uniforms;
  return { mesh, reflect, noReflect() { U.uUse.value = 0; }, update(t, cam) { U.uT.value = t; U.uCam.value.copy(cam); },
    setColors(deep, sky, fog, zen, sunCol, sunI) { U.uDeep.value = deep; U.uSky.value = sky; U.uFog.value = fog; if (zen) { U.uZen.value = zen; U.uSunCol.value = sunCol; U.uSunI.value = sunI; } } };
}

// 云影：大块的云在地上投下的暗影，慢慢往东飘。按世界坐标算，地面、房子、船、人用的是同一片云（k 是深浅，t 是飘到哪了，由主程序按天色给）
export const cloudU = { k: { value: 0 }, t: { value: 0 } };
const CLOUD = sh => { sh.uniforms.uCloudK = cloudU.k; sh.uniforms.uCloudT = cloudU.t;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCw;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 cwp = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\ncwp = instanceMatrix * cwp;\n#endif\nvCw = (modelMatrix * cwp).xz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vCw; uniform float uCloudK, uCloudT;
      float cHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float cNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(cHash(i), cHash(i + vec2(1., 0.)), f.x), mix(cHash(i + vec2(0., 1.)), cHash(i + vec2(1., 1.)), f.x), f.y); }`)
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1. - uCloudK * smoothstep(.46, .74, cNoise(vCw * .0105 + vec2(uCloudT, uCloudT * .3)) * .68 + cNoise(vCw * .027 + vec2(uCloudT * 1.6, 0.)) * .32);'); };
export function cloudShade(mat) { mat.onBeforeCompile = sh => { CLOUD(sh); /* 地面 */ }; return mat; }

// 程序纹理：按顶点上的材质号，在片元里给瓦、木板、篾席、砖石加纹路（不用任何贴图）。
// 纹路同时当作高低去拧法线（近处才拧），瓦垄和砖缝在斜光下有起伏；竖直的墙面另加旧化：墙根返潮、檐下水渍、整面深浅。
export function detail(mat, weather = 1) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWeather = { value: weather };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMat; varying float vMat; varying vec3 vOp; varying vec3 vOn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vOp = position; vOn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying float vMat; varying vec3 vOp; varying vec3 vOn; uniform float uWeather; float dK = 1.;
      float dHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float dNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(dHash(i), dHash(i + vec2(1., 0.)), f.x), mix(dHash(i + vec2(0., 1.)), dHash(i + vec2(1., 1.)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float m = floor(vMat + .5), k = 1., bh = 0.; vec3 p = vOp; vec3 an = abs(vOn), tint = vec3(1.);
        float u = an.x > an.z ? p.z : p.x;                      // 沿墙面或屋脊的水平方向
        float grain = dNoise(p.xz * 2.3 + p.y * 1.7);
        if (m == 1.) { float v = an.x > an.z ? p.x : p.z, row = floor(v * 1.6 + p.y * 1.6);
          bh = mix(smoothstep(.0, .3, abs(fract(u * 2.6) - .5)), .7, smoothstep(.25, .9, fwidth(u * 2.6)));
          k = (.74 + .26 * bh) * (.9 + .1 * smoothstep(.0, .25, fract(v * 1.6 + p.y * 1.6))) * (.88 + .18 * grain) * (.93 + .14 * dHash(vec2(floor(u * 2.6), row)));
          tint = mix(tint, vec3(.80, .88, .70), smoothstep(.56, .86, dNoise(p.xz * .21 + 5.)) * .5 * uWeather); }
        else if (m == 2.) { float a = an.y > .6 ? p.x : p.y, b = an.y > .6 ? p.z : u;
          bh = smoothstep(0., .07, abs(fract(a * 2.4) - .5)) * .6;
          k = (.8 + .2 * smoothstep(0., .07, abs(fract(a * 2.4) - .5))) * (.9 + .14 * dNoise(vec2(a * 3., (p.z + p.x) * 14.))) * (.93 + .12 * dHash(vec2(floor(a * 2.4), 3.))) * (.97 + .06 * dNoise(vec2(a * 30., b * 1.1))); }
        else if (m == 5.) { k = (.9 + .14 * dNoise(vec2(p.x * 1.4, p.z * 24.))) * (.9 + .2 * dHash(vec2(floor(p.z / .62), 7.))) * (.94 + .1 * grain); }
        else if (m == 3.) { float w1 = step(.5, fract((u + p.y) * 5.)), w2 = step(.5, fract((u - p.y) * 5.)); k = (.8 + .12 * w1 + .12 * w2) * (.92 + .14 * grain); }
        else if (m == 4.) { float row = floor(p.y * 3.3), col = floor(u * 1.5 + mod(row, 2.) * .5);
          float far = smoothstep(.12, .5, fwidth(p.y * 3.3) + fwidth(u * 1.5));
          bh = mix(smoothstep(0., .08, abs(fract(p.y * 3.3) - .5)) * smoothstep(0., .05, abs(fract(u * 1.5 + mod(row, 2.) * .5) - .5)), .9, far);
          k = (.9 + .1 * bh) * (.92 + .12 * grain) * (1. + .12 * (dHash(vec2(col, row)) - .5) * (1. - far)); bh *= .3; }
        else { k = .93 + .09 * grain + .05 * dNoise(vec2(u * 11., p.y * 11.)); }
        if (an.y < .5 && uWeather > 0.) {
          float damp = (1. - smoothstep(0., 1.6, p.y)) * (.5 + .5 * dNoise(vec2(u * .8, 3.)));
          float streak = smoothstep(.5, .95, dNoise(vec2(u * 2.4, p.y * .1 + 7.))) * smoothstep(0., 3., p.y);
          float blotch = dNoise(vec2(u * .17, p.y * .23) + 31.) - .5;
          k *= 1. - uWeather * (.32 * damp + .2 * streak + .22 * blotch);
          tint *= mix(vec3(1.), vec3(.92, .95, .84), uWeather * damp * .8);
        }
        diffuseColor.rgb *= k * tint; dK = bh; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        float amt = .07 * (1. - smoothstep(5., 45., length(vViewPosition)));   // 纹路当高低用：瓦垄约七厘米，砖缝两厘米
        normal = normalize(abs(det) * normal - amt * sign(det) * (dFdx(dK) * r1 + dFdy(dK) * r2)); }`);
    CLOUD(sh);
  };
  return mat;
}

// 入夜的灯在地上照出的一圈光：贴地的圆片，中间亮、往外淡，叠加在地面上
export function poolMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vP; varying vec3 vC; void main(){ vP = position.xz; vC = instanceColor; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; varying vec3 vC; uniform float uK;
      void main(){ float r = dot(vP, vP), a = (1. - r) * (1. - r) * step(r, 1.); gl_FragColor = vec4(vC * a * a * uK, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
export { createPost } from './post.js';


// 人物的边缘光：背着镜头的轮廓处加一点天光的颜色（颜色由主程序按天色给），不然人在逆光和阴影里是一块平的颜色
export const rimColor = { value: new THREE.Color(0, 0, 0) };
const RIM = sh => { CLOUD(sh); sh.uniforms.uRim = rimColor;
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
    .replace('#include <opaque_fragment>', '{ float rk = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.); outgoingLight += uRim * rk * (diffuseColor.rgb * .9 + .05); }\n#include <opaque_fragment>'); };
export function rim(mat) { mat.onBeforeCompile = sh => { RIM(sh); /* 素色部件 */ }; return mat; }

// 图集材质：脸和衣服都画在一张分格的画布上，每个人用实例属性 aCell 选格、aTint 染色。
// mask 是同样分格的灰度图：白处乘上 aTint（皮肤、布料），黑处保持画上去的原色（眼白、头发、纽扣）。
export function atlasMat(tex, mask, cols, rows) {
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uMask = { value: mask }; sh.uniforms.uCell = { value: new THREE.Vector2(1 / cols, 1 / rows) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell; attribute vec3 aTint; uniform vec2 uCell; varying vec3 vTint;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (uv + aCell) * uCell; vTint = aTint;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMask; varying vec3 vTint;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= texture2D(map, vMapUv).rgb * mix(vec3(1.), vTint, texture2D(uMask, vMapUv).r);');
    RIM(sh);
  };
  return mat;
}
