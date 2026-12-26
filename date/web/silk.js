// Living silk, drawn on the graphics chip. drape(canvas) returns a cloth that sways, leans towards a touch, and can fall.
export const TONES = { rani: ['#2b0320', '#c50f5f', '#ff9ab8'], wine: ['#1c0210', '#7d0a2e', '#f08a7e'], saffron: ['#3a0d05', '#d6600f', '#ffdf9a'], emerald: ['#03191a', '#0b6b58', '#a8f0cf'], midnight: ['#08061f', '#2a2f8f', '#b6b8ff'], pearl: ['#3b2430', '#c79a94', '#fff4ea'] };
const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;uniform vec2 r,m;uniform float t,o,z,press;uniform vec3 a,b,c;
float cloth(vec2 p){p+=.16*vec2(sin(p.y*2.1+t*.31),cos(p.x*1.7-t*.23));vec2 d=p-m;float g=exp(-dot(d,d)*3.);p+=d*g*(.22+.25*press);
 float s=p.x*1.05+p.y*(.62+o*.5);float w=s*(4.6+o*5.)+1.7*sin(p.y*1.7+t*.22+sin(s*2.))+.9*sin(p.x*2.9-p.y*2.2+t*.17);
 return sin(w)*.5+.21*sin(w*2.07+1.3+p.y*2.6)+.07*sin(w*4.3-p.x*5.)-g*.35*press;}
float n21(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec2 u=gl_FragCoord.xy/r;vec2 p=(gl_FragCoord.xy-.5*r)/min(r.x,r.y)*z;vec2 q=p;q.y+=o*1.7;
 float edge=1.12-o*1.45+.05*sin(p.x*5.+t*.8)+.035*sin(p.x*13.-t);edge+=.05*cloth(vec2(p.x*1.4,0.))*o;
 float vis=smoothstep(edge,edge-.012,u.y);if(vis<=0.){gl_FragColor=vec4(0.);return;}
 float e=.006,h=cloth(q);vec3 n=normalize(vec3(h-cloth(q+vec2(e,0.)),h-cloth(q+vec2(0.,e)),e*2.1));
 vec3 l=normalize(vec3(-.45,.62,.62));float d=max(dot(n,l),0.);float sp=pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),22.);float rim=pow(1.-n.z,2.4);
 vec3 k=mix(a,b,smoothstep(.02,.85,d+.16*h));k=mix(k,c,sp*.62+rim*d*.3);k*=.72+.34*smoothstep(-.8,.7,h);
 k+=c*smoothstep(edge-.05,edge-.012,u.y)*.25*step(.01,o);k+=(n21(gl_FragCoord.xy)-.5)*.022;gl_FragColor=vec4(k*vis,vis);}`;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
export function drape(cv, { tone = 'rani', zoom = 1.5, open = 0 } = {}) {
  const api = { open, press: 0, tone, stop() { dead = true; ro.disconnect(); io.disconnect(); }, to(v, ms = 1500) { if (calm) { api.open = v; once(); return Promise.resolve(); } const s = api.open, t0 = performance.now(); cancel++; const id = cancel; return new Promise(ok => { const f = () => { if (id !== cancel || dead) return ok(); const k = Math.min(1, (performance.now() - t0) / ms), x = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; api.open = s + (v - s) * x; k < 1 ? requestAnimationFrame(f) : ok(); }; f(); }); } };
  let dead = false, seen = true, cancel = 0, last = 0; const m = [.5, .3], aim = [.5, .3];
  const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  const ro = new ResizeObserver(size), io = new IntersectionObserver(e => { seen = e[0].isIntersecting; });
  // No graphics support: a still picture of the cloth, which slides away the same way.
  if (!gl) { cv.style.cssText += `;background:url(/icons/silk.jpg) center/cover`; api.to = (v, ms = 1500) => { cv.style.transition = `transform ${ms}ms cubic-bezier(.6,0,.3,1)`; cv.style.transform = `translateY(${v * 105}%)`; return new Promise(r => setTimeout(r, ms)); }; return api; }
  const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); gl.attachShader(P, x); }, P = gl.createProgram();
  sh(gl.VERTEX_SHADER, VS); sh(gl.FRAGMENT_SHADER, FS); gl.linkProgram(P); gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); const loc = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['r', 'm', 't', 'o', 'z', 'press', 'a', 'b', 'c'].map(k => [k, gl.getUniformLocation(P, k)])), t0 = performance.now() - 40000 * Math.random();
  function size() { const s = Math.min(1, 900 / Math.max(cv.clientWidth, cv.clientHeight, 1)) * Math.min(1.5, devicePixelRatio || 1) * .8; cv.width = Math.max(2, cv.clientWidth * s); cv.height = Math.max(2, cv.clientHeight * s); gl.viewport(0, 0, cv.width, cv.height); once(); }
  function once() { const c = TONES[api.tone] || TONES.rani; m[0] += (aim[0] - m[0]) * .07; m[1] += (aim[1] - m[1]) * .07; gl.uniform2f(U.r, cv.width, cv.height); gl.uniform2f(U.m, m[0], m[1]); gl.uniform1f(U.t, (performance.now() - t0) / 1000); gl.uniform1f(U.o, api.open); gl.uniform1f(U.z, zoom); gl.uniform1f(U.press, api.press); gl.uniform3fv(U.a, rgb(c[0])); gl.uniform3fv(U.b, rgb(c[1])); gl.uniform3fv(U.c, rgb(c[2])); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  const lean = e => { const b = cv.getBoundingClientRect(), k = Math.min(b.width, b.height); aim[0] = (e.clientX - b.left - b.width / 2) / k * zoom; aim[1] = -(e.clientY - b.top - b.height / 2) / k * zoom; };
  addEventListener('pointermove', lean, { passive: true }); ro.observe(cv); io.observe(cv); size();
  let prev = 0, slow = 0; // On a phone that cannot keep up, the cloth holds still except when it falls.
  const loop = n => { if (prev) slow = n - prev > 110 ? slow + 1 : Math.max(0, slow - .2); prev = n; if (dead || !cv.isConnected) { api.stop(); removeEventListener('pointermove', lean); gl.getExtension('WEBGL_lose_context')?.loseContext(); return; } if (seen && !document.hidden && n - last > (slow > 12 ? 700 : 30)) { last = n; once(); } requestAnimationFrame(loop); };
  if (!calm) requestAnimationFrame(loop); return api;
}
