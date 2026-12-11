// 渲染后端（WebGPU 版）：three 的 WebGPURenderer，着色用 TSL 节点写，和 gfx.js 的 GLSL 版逐项对应。
// 浏览器没有 WebGPU 时，WebGPURenderer 会自己退回 WebGL2 后端，HUD 上会写明。
import * as THREE from 'three';
import { noWebGL } from './nogl.js';
import { Fn, float, vec2, vec3, vec4, floor, fract, abs, sin, dot, mix, smoothstep, step, select, mod, max, pow, clamp, normalize, reflect, length, attribute, positionLocal, positionGeometry, normalLocal, normalView, positionViewDirection, positionWorld, cameraPosition, uniform, texture, screenUV, uv, exp, pass, renderOutput, sRGBTransferOETF } from 'three/tsl';

export let backend = 'WebGPU';
let adapterName = 'unknown';
export function createRenderer(canvas, coarse) {
  let renderer;
  // 抗锯齿交给后期里那张中间画布；画布自己再开一遍，后期的每一小遍都要多做一次合并，帧率掉到十几
  try { renderer = new THREE.WebGPURenderer({ canvas, antialias: new URLSearchParams(location.search).has('nopost'), powerPreference: 'high-performance' }); }
  catch (e) { noWebGL(); throw e; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  return renderer;
}
export async function ready(renderer) {
  try { await renderer.init(); }
  catch (e) { noWebGL(); throw e; }   // WebGPU 和 WebGL2 回退都起不来
  const gpu = !!renderer.backend.isWebGPUBackend;
  backend = gpu ? 'WebGPU' : 'WebGL2 回退';
  try {
    if (gpu) { const ad = await navigator.gpu.requestAdapter(), i = ad && ad.info; adapterName = i ? `WebGPU ${i.vendor} ${i.architecture || ''} ${i.description || ''}`.trim() : 'WebGPU'; }
    else { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); adapterName = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'WebGL2'; }
  } catch { adapterName = backend; }
}
export const gpuName = () => adapterName;
export const frameInfo = renderer => ({ calls: renderer.info.render.drawCalls, tris: renderer.info.render.triangles });

const hash = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));
const noise = Fn(([p]) => {
  const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3));
  return mix(mix(hash(i), hash(i.add(vec2(1, 0))), u.x), mix(hash(i.add(vec2(0, 1))), hash(i.add(vec2(1, 1))), u.x), u.y);
});
const fbm = Fn(([p]) => noise(p).mul(0.5).add(noise(p.mul(2.03).add(7)).mul(0.25)).add(noise(p.mul(4.1).add(13)).mul(0.125)));

// 天穹：与 gfx.js 的 makeSky() 同一套公式
export function makeSky(SUN, FOG) {
  const d = normalize(positionLocal), h = clamp(d.y, 0, 1);
  const hor = uniform(FOG), zen = uniform(new THREE.Color('#5f8fc0')), sun = uniform(SUN), sunCol = uniform(new THREE.Color('#ffe9c4')), star = uniform(0), uT = uniform(0);
  const sd = max(dot(d, sun), 0), day = star.oneMinus();
  let c = mix(hor, zen, pow(h, 0.42));
  c = c.add(sunCol.mul(pow(sd, 3).mul(h.oneMinus()).mul(day.mul(0.16).add(0.10))));
  const cp = d.xz.div(max(d.y, 0).add(0.16));
  const q1 = cp.mul(vec2(0.5, 1.25)).add(vec2(uT.mul(0.004), 3)), q2 = cp.mul(vec2(1.5, 3.2)).sub(vec2(uT.mul(0.007), 11));
  const n1 = fbm(q1), den = n1.mul(0.78).add(fbm(q2).mul(0.34)), cov = smoothstep(0.42, 0.76, den).mul(smoothstep(0.02, 0.2, d.y));
  const lit = clamp(n1.sub(fbm(q1.add(sun.xz.mul(0.22)))).mul(3.2).add(0.55), 0, 1);
  const cl = mix(mix(zen, hor, 0.6).mul(0.84), hor.mul(0.5).add(sunCol.mul(sd.mul(0.4).add(0.62)).mul(day.mul(0.65).add(0.35))), lit);
  c = mix(c, cl, cov.mul(0.9));
  const wisp = smoothstep(0.5, 0.8, fbm(cp.mul(vec2(0.22, 2.6)).add(vec2(uT.mul(0.002), 21)))).mul(smoothstep(0.1, 0.45, d.y)).mul(cov.oneMinus());
  c = mix(c, hor.mul(0.6).add(sunCol.mul(0.45).mul(day.mul(0.7).add(0.3))), wisp.mul(0.28));
  c = c.add(sunCol.mul(smoothstep(0.99962, 0.99985, sd).mul(day.mul(5).add(1.2)).add(pow(sd, 90).mul(0.45).mul(day)).add(pow(sd, 10).mul(0.12))).mul(cov.mul(0.7).oneMinus()));
  const g = d.xz.div(max(d.y, 0).add(0.35)).mul(120), gi = floor(g), r = hash(gi);
  const st = step(0.986, r).mul(smoothstep(0, 0.2, length(fract(g).sub(0.5).sub(vec2(hash(gi.add(3.1)), hash(gi.add(7.7))).sub(0.5).mul(0.5)))).oneMinus()).mul(hash(gi.add(1.3)).mul(0.5).add(0.5)).mul(sin(uT.mul(1.7).add(r.mul(50))).mul(0.3).add(0.7));
  c = c.add(vec3(0.9, 0.95, 1).mul(st.mul(star).mul(smoothstep(0.04, 0.3, d.y)).mul(cov.oneMinus()).mul(1.1)));
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false }); m.colorNode = c;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4200, 32, 16), m);
  mesh.setColors = (h2, z2, sc, st2) => { hor.value = h2; zen.value = z2; if (sc) sunCol.value = sc; star.value = st2 || 0; };
  mesh.tick = t => { uT.value = t; };
  return mesh;
}

// 江水：与 gfx.js 的 makeWater() 同一套公式
export function makeWater(SUN, FOG, y, DEN) {
  const uT = uniform(0), sun = uniform(SUN), fog = uniform(FOG), deep = uniform(new THREE.Color('#5d6f52')), sky = uniform(new THREE.Color('#cdd6d2')), zen = uniform(new THREE.Color('#5f8fc0')), sunCol = uniform(new THREE.Color('#ffe9c4')), sunI = uniform(4.6);
  const hf = Fn(([p]) => fbm(p.mul(0.3).add(vec2(uT.mul(0.22), uT.mul(0.09)))).mul(2.6)
    .add(fbm(p.mul(1.1).sub(vec2(uT.mul(0.35), uT.mul(0.1)))).mul(0.8))
    .add(fbm(p.mul(3.3).add(vec2(uT.mul(0.5), uT.mul(-0.42)))).mul(0.22))
    .add(sin(p.x.add(p.y).mul(0.21).add(uT.mul(0.5))).mul(0.25)));
  const p = positionWorld.xz, toCam = cameraPosition.sub(positionWorld), dist = length(toCam), e = clamp(dist.mul(0.004), 0.1, 0.6);
  const hx = hf(p.add(vec2(e, 0))).sub(hf(p.sub(vec2(e, 0)))), hz = hf(p.add(vec2(0, e))).sub(hf(p.sub(vec2(0, e))));
  const amp = float(0.165).div(e).div(dist.mul(0.005).add(1));
  const n = normalize(vec3(hx.mul(amp).negate(), 1, hz.mul(amp).negate())), v = normalize(toCam);
  const fr = pow(float(1).sub(max(dot(n, v), 0)), 5).mul(0.97).add(0.03);
  const r0 = reflect(v.negate(), n), r = vec3(r0.x, abs(r0.y), r0.z);
  const skyR = mix(mix(fog, zen, pow(clamp(r.y, 0, 1), 0.45)), sky, 0.3);
  const rt = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType }), use = uniform(0);
  const refl = texture(rt.texture, clamp(vec2(screenUV.x, screenUV.y.oneMinus()).add(n.xz.mul(0.09)), 0.002, 0.998)).rgb;
  const wz = positionWorld.z, shore = smoothstep(0, 30, wz).oneMinus();
  const body = mix(deep, deep.mul(vec3(1.45, 1.3, 0.95)), shore.mul(0.65)).mul(fbm(p.mul(0.05).add(2)).mul(0.28).add(0.86));
  let c = mix(body, mix(skyR, refl, use), clamp(fr.add(0.1), 0, 1));
  const sp = max(dot(r, sun), 0);
  c = c.add(sunCol.mul(sunI).mul(pow(sp, 700).mul(2.2).add(pow(sp, 80).mul(0.16)).add(pow(sp, 12).mul(0.022))));
  c = c.add(hx.add(hz).mul(0.014).mul(amp));
  const foam = smoothstep(0.1, 1.5, wz).oneMinus().mul(step(-0.05, wz)).mul(smoothstep(0.42, 0.7, fbm(p.mul(vec2(1.4, 5)).add(vec2(uT.mul(0.25), 0)))));
  c = mix(c, sky.mul(0.9).add(0.08), foam.mul(0.45));
  c = mix(c, fog, float(1).sub(exp(dist.mul(DEN).mul(dist.mul(DEN)).negate())));
  const m = new THREE.MeshBasicNodeMaterial({ fog: false }); m.colorNode = c;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(9000, 5200), m);
  mesh.rotation.x = -Math.PI / 2; mesh.position.set(0, y, 900);
  const rc = new THREE.PerspectiveCamera(), _d = new THREE.Vector3(), _sz = new THREE.Vector2();
  function renderMirror(renderer, scene, camera) {   // 不能叫 reflect：那是 TSL 里求反射向量的函数
    renderer.getDrawingBufferSize(_sz); const w = Math.max(2, _sz.x >> 1), h = Math.max(2, _sz.y >> 1);
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    rc.fov = camera.fov; rc.aspect = camera.aspect; rc.near = camera.near; rc.far = camera.far; rc.updateProjectionMatrix();
    camera.getWorldDirection(_d);
    rc.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z);
    rc.up.set(0, 1, 0); rc.lookAt(rc.position.x + _d.x, rc.position.y - _d.y, rc.position.z + _d.z);
    mesh.visible = false; renderer.setRenderTarget(rt); renderer.render(scene, rc); renderer.setRenderTarget(null); mesh.visible = true;
    use.value = 1;
  }
  return { mesh, reflect: renderMirror, noReflect() { use.value = 0; }, update(t) { uT.value = t; },
    setColors(d2, s2, f2, z2, sc, si) { deep.value = d2; sky.value = s2; fog.value = f2; if (z2) { zen.value = z2; sunCol.value = sc; sunI.value = si; } } };
}

// 程序纹理：与 gfx.js 的 detail() 同一套纹路和旧化（这一版没有拿纹路去拧法线，也没有远处淡出）
export function detail(src, weather = 1) {
  const mat = new THREE.MeshLambertNodeMaterial({ vertexColors: true, side: src.side });
  const m = floor(attribute('aMat', 'float').add(0.5)), p = positionLocal, an = abs(normalLocal);
  const u = select(an.x.greaterThan(an.z), p.z, p.x), v = select(an.x.greaterThan(an.z), p.x, p.z);
  const grain = noise(p.xz.mul(2.3).add(p.y.mul(1.7)));
  const line = (x, w) => smoothstep(0, w, abs(fract(x).sub(0.5)));
  const k1 = float(0.74).add(line(u.mul(2.6), 0.3).mul(0.26)).mul(float(0.9).add(smoothstep(0, 0.25, fract(v.mul(1.6).add(p.y.mul(1.6)))).mul(0.1))).mul(float(0.88).add(grain.mul(0.18))).mul(float(0.93).add(hash(vec2(floor(u.mul(2.6)), floor(v.mul(1.6).add(p.y.mul(1.6))))).mul(0.14)));
  const a2 = select(an.y.greaterThan(0.6), p.x, p.y), b2 = select(an.y.greaterThan(0.6), p.z, u);
  const k2 = float(0.8).add(line(a2.mul(2.4), 0.07).mul(0.2)).mul(float(0.9).add(noise(vec2(a2.mul(3), p.z.add(p.x).mul(14))).mul(0.14))).mul(float(0.93).add(hash(vec2(floor(a2.mul(2.4)), 3)).mul(0.12))).mul(float(0.97).add(noise(vec2(a2.mul(30), b2.mul(1.1))).mul(0.06)));
  const k3 = float(0.8).add(step(0.5, fract(u.add(p.y).mul(5))).mul(0.12)).add(step(0.5, fract(u.sub(p.y).mul(5))).mul(0.12)).mul(float(0.92).add(grain.mul(0.14)));
  const row = floor(p.y.mul(3.3)), col = floor(u.mul(1.5).add(mod(row, 2).mul(0.5)));
  const k4 = float(0.9).add(line(p.y.mul(3.3), 0.08).mul(line(u.mul(1.5).add(mod(row, 2).mul(0.5)), 0.05)).mul(0.1)).mul(float(0.92).add(grain.mul(0.12))).mul(float(0.94).add(hash(vec2(col, row)).mul(0.12)));
  const k5 = float(0.9).add(noise(vec2(p.x.mul(1.4), p.z.mul(24))).mul(0.14)).mul(float(0.9).add(hash(vec2(floor(p.z.div(0.62)), 7)).mul(0.2))).mul(float(0.94).add(grain.mul(0.1)));
  const k0 = float(0.93).add(grain.mul(0.09)).add(noise(vec2(u.mul(11), p.y.mul(11))).mul(0.05));
  let k = select(m.equal(1), k1, select(m.equal(2), k2, select(m.equal(3), k3, select(m.equal(4), k4, select(m.equal(5), k5, k0)))));
  const moss = select(m.equal(1), smoothstep(0.56, 0.86, noise(p.xz.mul(0.21).add(5))).mul(0.5 * weather), float(0));
  const w = step(an.y, 0.5).mul(weather);
  const damp = smoothstep(0, 1.6, p.y).oneMinus().mul(noise(vec2(u.mul(0.8), 3)).mul(0.5).add(0.5));
  const streak = smoothstep(0.5, 0.95, noise(vec2(u.mul(2.4), p.y.mul(0.1).add(7)))).mul(smoothstep(0, 3, p.y));
  const blotch = noise(vec2(u.mul(0.17), p.y.mul(0.23)).add(31)).sub(0.5);
  k = k.mul(float(1).sub(w.mul(damp.mul(0.32).add(streak.mul(0.2)).add(blotch.mul(0.22)))));
  mat.colorNode = vec3(k).mul(mix(vec3(1, 1, 1), vec3(0.80, 0.88, 0.70), moss)).mul(mix(vec3(1, 1, 1), vec3(0.92, 0.95, 0.84), w.mul(damp).mul(0.8)));
  return mat;
}

// 入夜的灯在地上照出的一圈光：与 gfx.js 的 poolMat() 对应（实例色由节点材质自己乘进去）
export function poolMat() {
  const k = uniform(0), r = dot(positionGeometry.xz, positionGeometry.xz), a = float(1).sub(r).max(0).pow(4);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false });
  m.colorNode = vec3(a.mul(k)); m.uniforms = { uK: k };
  return m;
}

// 人物的边缘光：这一版只加在用图集的部件上（脸和衣服），素色的手脚没有
export const rimColor = { value: new THREE.Color(0, 0, 0) };
export const rim = mat => mat;
// 云影：这一版没有（地面用的是 three 的标准材质，只给房子加会对不上）
export const cloudU = { k: { value: 0 }, t: { value: 0 } };
export const cloudShade = mat => mat;

// 后期：场景画进中间画布 → 色调映射 → 分色与暗角。这一版没有接触暗角和泛光（2026-12-11 在 M4 上实测）：
// three 自带的 GTAO 读不了多重采样的深度，着色器编不过；自带的 BloomNode 一开，1440×900 从 58 帧掉到 14–37 帧，降它的分辨率也没用。
export function createPost(renderer, opts = {}) {
  const P = { on: !opts.off, ao: false, bloom: false, exposure: 1.4, bloomK: 0.5, aoK: 0.8, low: new THREE.Color(0.95, 0.99, 1.06), high: new THREE.Color(1.04, 1.0, 0.94) };
  const uLow = uniform(P.low), uHigh = uniform(P.high);
  let pipe = null, cam = null;
  function build(scene, camera) {
    const sp = pass(scene, camera, { samples: 4 }), c = sp.getTextureNode('output').rgb;
    const o = renderOutput(vec4(c, 1), renderer.toneMapping, THREE.LinearSRGBColorSpace).rgb, l = dot(o, vec3(0.2126, 0.7152, 0.0722)), q = screenUV.sub(0.5);
    const g = mix(vec3(l), o, 1.06).mul(mix(uLow, uHigh, smoothstep(0.02, 0.7, l))).mul(float(1).sub(smoothstep(0.12, 0.62, dot(q, q)).mul(0.3)));
    pipe = new THREE.RenderPipeline(renderer); pipe.outputColorTransform = false; pipe.outputNode = vec4(sRGBTransferOETF(g.max(0)), 1);
    cam = camera;
  }
  function render(scene, camera) {
    renderer.toneMappingExposure = P.exposure * 0.6;
    if (!P.on) { renderer.render(scene, camera); return; }
    if (!pipe || cam !== camera) build(scene, camera);
    pipe.render();
  }
  return { P, render, get active() { return P.on; } };
}

// 图集材质：与 gfx.js 的 atlasMat() 同一套做法，用节点写
export function atlasMat(tex, mask, cols, rows) {
  const mat = new THREE.MeshLambertNodeMaterial();
  const p = uv().add(attribute('aCell', 'vec2')).mul(vec2(1 / cols, 1 / rows));
  mat.colorNode = texture(tex, p).rgb.mul(mix(vec3(1, 1, 1), attribute('aTint', 'vec3'), texture(mask, p).r));
  mat.emissiveNode = uniform(rimColor.value).mul(pow(float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)), 3)).mul(mat.colorNode.mul(0.9).add(0.05));
  return mat;
}
