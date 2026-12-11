// 后期（WebGL 版）：场景先画进一张半浮点的中间画布（亮度可以超过 1），再依次做
// 接触暗角（按深度算，墙根、檐下、脚边变暗）→ 泛光（只有够亮的地方溢出来）→ 电影式色调映射 → 分色、暗角、细颗粒。
// 手机档不做接触暗角、泛光少两级；连中间画布都建不了的机器退回直接画。
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const TRI = new THREE.BufferGeometry();
TRI.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
TRI.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
const pass = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });

const AO_FS = `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uProj, uProjInv; uniform vec2 uPx;
  vec3 vp(vec2 uv){ vec4 v = uProjInv * vec4(uv * 2. - 1., texture2D(tDepth, uv).x * 2. - 1., 1.); return v.xyz / v.w; }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  void main(){
    if (texture2D(tDepth, vUv).x > .99995) { gl_FragColor = vec4(1.); return; }
    vec3 p = vp(vUv), x1 = vp(vUv + vec2(uPx.x, 0.)), x0 = vp(vUv - vec2(uPx.x, 0.)), y1 = vp(vUv + vec2(0., uPx.y)), y0 = vp(vUv - vec2(0., uPx.y));
    vec3 dx = abs(x1.z - p.z) < abs(p.z - x0.z) ? x1 - p : p - x0, dy = abs(y1.z - p.z) < abs(p.z - y0.z) ? y1 - p : p - y0;
    vec3 n = normalize(cross(dx, dy));
    float R = clamp(-p.z * .045, .3, 7.);                 // 取样半径随距离放大：近处是脚边和檐下，远处是房子之间
    vec3 t = normalize(cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), b = cross(n, t);
    float a0 = ign(gl_FragCoord.xy) * 6.2831853, occ = 0.;
    for (int i = 0; i < 12; i++) {
      float fi = float(i) + .5, r = sqrt(fi / 12.), a = a0 + fi * 2.3999632;
      vec3 sp = p + ((t * cos(a) + b * sin(a)) * r + n * sqrt(1. - r * r)) * R * (.35 + .65 * fract(fi * .618));
      vec4 c = uProj * vec4(sp, 1.); vec2 suv = c.xy / c.w * .5 + .5;
      float sz = vp(suv).z;
      occ += step(sp.z + R * .04, sz) * smoothstep(0., 1., R / (abs(p.z - sz) + 1e-4));
    }
    float ao = 1. - occ / 12.;
    ao = mix(1., ao, exp(-p.z * p.z * .000012));           // 远处交给雾，不再压暗
    gl_FragColor = vec4(ao, 0., 0., 1.);
  }`;
const AOBLUR_FS = `varying vec2 vUv; uniform sampler2D tAO, tDepth; uniform vec2 uDir; uniform float uNear, uFar;
  float lin(vec2 uv){ float d = texture2D(tDepth, uv).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
  void main(){ float z = lin(vUv), s = 0., w = 0.;
    for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float k = exp(-float(i * i) * .16) / (1. + abs(lin(uv) - z) * 60. / z); s += texture2D(tAO, uv).r * k; w += k; }
    gl_FragColor = vec4(s / w, 0., 0., 1.); }`;
const DOWN_FS = `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uThr;
  vec3 s(float x, float y){ return min(texture2D(tSrc, vUv + vec2(x, y) * uPx).rgb, vec3(24.)); }
  void main(){
    vec3 o = s(0., 0.) * .125 + (s(-2., 2.) + s(2., 2.) + s(-2., -2.) + s(2., -2.)) * .03125 + (s(0., 2.) + s(-2., 0.) + s(2., 0.) + s(0., -2.)) * .0625 + (s(-1., 1.) + s(1., 1.) + s(-1., -1.) + s(1., -1.)) * .125;
    if (uThr > 0.) { float br = max(o.r, max(o.g, o.b)), kn = uThr * .5, so = clamp(br - uThr + kn, 0., 2. * kn); o *= max(so * so / (4. * kn + 1e-4), br - uThr) / max(br, 1e-4); }
    gl_FragColor = vec4(o, 1.); }`;
const UP_FS = `varying vec2 vUv; uniform sampler2D tSrc, tAdd; uniform vec2 uPx;
  vec3 s(float x, float y){ return texture2D(tSrc, vUv + vec2(x, y) * uPx).rgb; }
  void main(){ vec3 o = s(0., 0.) * .25 + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * .125 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * .0625;
    gl_FragColor = vec4(o + texture2D(tAdd, vUv).rgb, 1.); }`;
const OUT_FS = `varying vec2 vUv; uniform sampler2D tScene, tBloom, tAO; uniform float uBloom, uExp, uAO, uSat, uVig, uGrain, uT; uniform vec3 uLow, uHigh;
  vec3 fit(vec3 v){ return (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); }
  vec3 aces(vec3 c){ c = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777) * c; c = fit(c); return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * c, 0., 1.); }
  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main(){
    vec3 c = texture2D(tScene, vUv).rgb;
    float ao = texture2D(tAO, vUv).r, lum = dot(c, vec3(.2126, .7152, .0722));
    ao = mix(ao, 1., smoothstep(.9, 2.2, lum) * .5);                          // 直射的高光处少压一点
    c *= mix(vec3(1.), mix(vec3(.30, .29, .36), vec3(1.), ao), uAO);          // 暗角带一点冷色，不是往黑里压
    c += texture2D(tBloom, vUv).rgb * uBloom;
    c = aces(c * uExp);
    float l = dot(c, vec3(.2126, .7152, .0722));
    c = mix(vec3(l), c, uSat) * mix(uLow, uHigh, smoothstep(.02, .7, l));     // 分色：暗部偏冷、亮部偏暖
    vec2 q = vUv - .5; c *= 1. - uVig * smoothstep(.12, .62, dot(q, q));
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (hash(gl_FragCoord.xy + fract(uT) * 91.7) - .5) * uGrain;   // 颗粒加在编码之后，顺带把天空渐变的色阶打散
  }`;

export function createPost(renderer, opts = {}) {
  const ok = renderer.capabilities.isWebGL2 !== false && (renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'));
  const P = { on: ok && !opts.off, ao: !!opts.ao, bloom: true, levels: opts.levels || 5, exposure: 1.6, bloomK: 0.12, thr: 1.0, aoK: 0.8, sat: 1.06, vig: 0.3, grain: 0.022, low: new THREE.Color(0.96, 0.99, 1.05), high: new THREE.Color(1.03, 1.0, 0.95) };
  const quad = new THREE.Mesh(TRI, null); quad.frustumCulled = false;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), size = new THREE.Vector2();
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  let sceneRT = null, aoA = null, aoB = null, downs = [], ups = [];
  const mAO = pass(AO_FS, { tDepth: { value: null }, uProj: { value: new THREE.Matrix4() }, uProjInv: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } });
  const mBlur = pass(AOBLUR_FS, { tAO: { value: null }, tDepth: { value: null }, uDir: { value: new THREE.Vector2() }, uNear: { value: 0.25 }, uFar: { value: 5000 } });
  const mDown = pass(DOWN_FS, { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uThr: { value: 0 } });
  const mUp = pass(UP_FS, { tSrc: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() } });
  const mOut = pass(OUT_FS, { tScene: { value: null }, tBloom: { value: black }, tAO: { value: white }, uBloom: { value: 0 }, uExp: { value: 1 }, uAO: { value: 0 }, uSat: { value: 1 }, uVig: { value: 0 }, uGrain: { value: 0 }, uT: { value: 0 }, uLow: { value: P.low }, uHigh: { value: P.high } });
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  function build(w, h) {
    for (const t of [sceneRT, aoA, aoB, ...downs, ...ups]) if (t) t.dispose();
    sceneRT = rt(w, h, P.ao ? { samples: 4, depthBuffer: true, depthTexture: new THREE.DepthTexture(w, h) } : { samples: 4, depthBuffer: true });   // 不要传 depthTexture: undefined，three 会去读它的属性
    aoA = aoB = null; if (P.ao) { aoA = rt(w >> 1, h >> 1, { type: THREE.UnsignedByteType }); aoB = rt(w >> 1, h >> 1, { type: THREE.UnsignedByteType }); }
    downs = []; ups = [];
    for (let i = 0, ww = w >> 1, hh = h >> 1; i < P.levels && Math.min(ww, hh) > 8; i++, ww >>= 1, hh >>= 1) { downs.push(rt(ww, hh)); if (i) ups.push(rt(ww << 1, hh << 1)); }
    for (let i = 0; i < ups.length; i++) ups[i].setSize(downs[i].width, downs[i].height);
  }
  function blit(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quad, cam); }
  let t = 0;
  function render(scene, camera) {
    if (!P.on) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
    renderer.getDrawingBufferSize(size);
    if (!sceneRT || sceneRT.width !== size.x || sceneRT.height !== size.y || !!sceneRT.depthTexture !== P.ao) build(size.x, size.y);
    renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
    if (P.ao && P.aoK > 0) {
      mAO.uniforms.tDepth.value = sceneRT.depthTexture; mAO.uniforms.uProj.value.copy(camera.projectionMatrix); mAO.uniforms.uProjInv.value.copy(camera.projectionMatrixInverse); mAO.uniforms.uPx.value.set(1 / aoA.width, 1 / aoA.height);
      blit(mAO, aoA);
      mBlur.uniforms.tDepth.value = sceneRT.depthTexture; mBlur.uniforms.uNear.value = camera.near; mBlur.uniforms.uFar.value = camera.far;
      mBlur.uniforms.tAO.value = aoA.texture; mBlur.uniforms.uDir.value.set(1 / aoA.width, 0); blit(mBlur, aoB);
      mBlur.uniforms.tAO.value = aoB.texture; mBlur.uniforms.uDir.value.set(0, 1 / aoA.height); blit(mBlur, aoA);
    }
    const bloom = P.bloom && P.bloomK > 0 && downs.length > 1;
    if (bloom) {
      let src = sceneRT.texture, sw = size.x, sh = size.y;
      downs.forEach((d, i) => { mDown.uniforms.tSrc.value = src; mDown.uniforms.uPx.value.set(1 / sw, 1 / sh); mDown.uniforms.uThr.value = i ? 0 : P.thr; blit(mDown, d); src = d.texture; sw = d.width; sh = d.height; });
      for (let i = downs.length - 2; i >= 0; i--) { mUp.uniforms.tSrc.value = src; mUp.uniforms.tAdd.value = downs[i].texture; mUp.uniforms.uPx.value.set(1 / sw, 1 / sh); blit(mUp, ups[i]); src = ups[i].texture; sw = ups[i].width; sh = ups[i].height; }
      mOut.uniforms.tBloom.value = src;
    } else mOut.uniforms.tBloom.value = black;
    const u = mOut.uniforms; t += 0.016;
    u.tScene.value = sceneRT.texture; u.tAO.value = P.ao && P.aoK > 0 ? aoA.texture : white;
    u.uBloom.value = bloom ? P.bloomK / (downs.length - 0.5) : 0; u.uExp.value = P.exposure; u.uAO.value = P.ao ? P.aoK : 0; u.uSat.value = P.sat; u.uVig.value = P.vig; u.uGrain.value = P.grain; u.uT.value = t;
    blit(mOut, null);
  }
  return { P, render, get active() { return P.on; } };
}
