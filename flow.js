// Concept B's original ribbon shader, scoped to the demand composer section.
export function initExperienceFlow({root, reduce, getPaused = () => false}) {
  if (!root) return {sync() {}};
  let layer = root.querySelector('.experience-flow-v20');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'experience-flow-v20';
    layer.setAttribute('aria-hidden', 'true');
    root.prepend(layer);
  }
  let canvas = layer.querySelector('canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    layer.append(canvas);
  }
  const bounds = root.getBoundingClientRect();
  let visible = bounds.bottom > 0 && bounds.top < innerHeight;
  let frame = 0, tick = 0, last = 0, lastPaint = 0, frames = 0;
  let gl = null, paint = null, contextLost = false;
  const vertex = 'attribute vec2 a_position;void main(){gl_Position=vec4(a_position,0.,1.);}';
  const fragment = `precision highp float;
      uniform vec2 u_resolution;uniform float u_time;
      float ribbon(vec2 p,float phase,float shift){
        float wave=.18*sin(p.x*2.5+u_time*.45+phase)+.07*sin(p.x*5.2-u_time*.32+phase);
        float ridge=p.y-wave-shift;
        return exp(-ridge*ridge*43.0);
      }
      void main(){
        vec2 uv=gl_FragCoord.xy/u_resolution;
        vec2 p=(uv-.5)*vec2(u_resolution.x/u_resolution.y,1.7);
        float a=-.48+.08*sin(u_time*.19);mat2 rot=mat2(cos(a),-sin(a),sin(a),cos(a));p=rot*p;
        vec3 col=vec3(.962,.981,1.);
        float band1=ribbon(p,0.,-.43+.10*sin(u_time*.27));
        float band2=ribbon(p,1.9,.54+.10*cos(u_time*.31));
        float band3=ribbon(p,3.,-.9+.12*sin(u_time*.29));
        float edge=pow(abs(uv.x-.5)*2.,.85);
        float protect=.34+.66*edge;
        col=mix(col,vec3(.20,.58,.96),band1*.48*protect);
        col=mix(col,vec3(.30,.79,.94),band2*.53*protect);
        col=mix(col,vec3(.06,.39,.94),band3*.55);
        for(int i=0;i<9;i++){
          float f=float(i);float path=p.y+.43-.18*sin(p.x*2.5+u_time*.45)-.07*sin(p.x*5.2-u_time*.32);
          path+=.022*f+.035*sin(p.x*2.8+u_time*.36+f*.35);
          float line=exp(-path*path*11000.);
          col=mix(col,vec3(.51,.80,1.),line*.22*protect);
          float top=p.y-.54-.18*sin(p.x*2.5+u_time*.45+1.9)-.07*sin(p.x*5.2-u_time*.32+1.9);
          top+=.022*f+.025*sin(p.x*3.7-u_time*.31+f*.22);
          col=mix(col,vec3(.66,.94,1.),exp(-top*top*14000.)*.55*protect);
        }
        float light=.035*sin(p.x*2.8+p.y*3.4-u_time*.52);
        col+=vec3(light*.5,light*.7,light);
        float vignette=smoothstep(.55,.1,length((uv-.5)*vec2(.8,1.)));
        col=mix(col,vec3(.978,.988,1.),vignette*.3);
        gl_FragColor=vec4(col,1.);
      }`;

  function running() {
    return Boolean(paint && !contextLost && visible && !document.hidden && !reduce?.matches && !getPaused());
  }
  function draw() {
    if (!paint || contextLost) return;
    paint();
    canvas.dataset.flowFrames = String(++frames);
    canvas.dataset.flowTime = tick.toFixed(3);
  }
  function resize() {
    if (!gl || !paint || contextLost) return;
    const rect = root.getBoundingClientRect();
    const scale = Math.min(devicePixelRatio || 1, 1);
    const width = Math.max(1, Math.round(rect.width * scale));
    const height = Math.max(1, Math.round(rect.height * scale));
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    draw();
  }
  function loop(now) {
    frame = 0;
    if (!running()) { last = 0; return; }
    if (!last) last = now;
    tick += Math.min((now - last) / 1000, .1);
    last = now;
    if (now - lastPaint >= 32) { lastPaint = now; draw(); }
    frame = requestAnimationFrame(loop);
  }
  function sync() {
    const active = running();
    layer.dataset.flowRunning = String(active);
    if (active && !frame) {
      last = 0;
      lastPaint = 0;
      frame = requestAnimationFrame(loop);
    } else if (!active) {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    }
  }
  function setup() {
    try {
      gl = canvas.getContext('webgl', {alpha: false, antialias: false, depth: false, powerPreference: 'low-power'});
      if (!gl) throw new Error('WebGL unavailable');
      const shader = (kind, source) => {
        const result = gl.createShader(kind);
        gl.shaderSource(result, source);
        gl.compileShader(result);
        if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
          gl.deleteShader(result);
          throw new Error('Light field shader unavailable');
        }
        return result;
      };
      const vert = shader(gl.VERTEX_SHADER, vertex);
      const frag = shader(gl.FRAGMENT_SHADER, fragment);
      const program = gl.createProgram();
      gl.attachShader(program, vert);
      gl.attachShader(program, frag);
      gl.linkProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Light field unavailable');
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'a_position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      const time = gl.getUniformLocation(program, 'u_time');
      const resolution = gl.getUniformLocation(program, 'u_resolution');
      paint = () => {
        gl.uniform1f(time, tick);
        gl.uniform2f(resolution, canvas.width, canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      };
      canvas.hidden = false;
      layer.dataset.flowReady = 'true';
      resize();
      draw();
    } catch {
      paint = null;
      canvas.hidden = true;
      layer.dataset.flowReady = 'false';
    }
    sync();
  }
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    canvas.hidden = true;
    layer.dataset.flowReady = 'false';
    sync();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    paint = null;
    setup();
  });
  document.addEventListener('visibilitychange', sync);
  reduce?.addEventListener('change', sync);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      sync();
    }, {threshold: .02}).observe(root);
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(root);
  else window.addEventListener('resize', resize);
  setup();
  return {sync};
}
