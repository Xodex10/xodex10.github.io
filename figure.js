(() => {
  'use strict';
  const canvas = document.getElementById('model');
  const reset = document.getElementById('reset-figure');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const {sin,cos,PI,exp,min,max} = Math;
  const tau = 2 * PI;

  // Classic Lorenz equations at sigma=10, rho=28 and beta=8/3.
  // https://mathworld.wolfram.com/LorenzAttractor.html
  // One continuous orbit, sampled with fourth-order Runge-Kutta integration.
  function lorenz() {
    const d = (x,y,z) => [10*(y-x), x*(28-z)-y, x*y-8*z/3];
    const h = .005;
    let x = .12, y = 1.3, z = 1;
    const lines = [];
    let line = [];
    for (let i=-1700; i<=22400; ++i) {
      const a = d(x,y,z);
      const b = d(x+a[0]*h/2,y+a[1]*h/2,z+a[2]*h/2);
      const c = d(x+b[0]*h/2,y+b[1]*h/2,z+b[2]*h/2);
      const e = d(x+c[0]*h,y+c[1]*h,z+c[2]*h);
      x += h*(a[0]+2*b[0]+2*c[0]+e[0])/6;
      y += h*(a[1]+2*b[1]+2*c[1]+e[1])/6;
      z += h*(a[2]+2*b[2]+2*c[2]+e[2])/6;
      if (i<0) continue;
      const point = [(x+y)*.71, (25-z)*.80, (y-x)*.71];
      line.push(point);
      if (i && i % 40 === 0) {
        lines.push({ points:line, width:.82, opacity:.82 });
        line = [point];
      }
    }
    return lines;
  }

  // Contour lines of a two-component, bivariate Gaussian mixture.
  function mixture() {
    const lines = [];
    const point = (u,v) => {
      const a = exp(-((u+1.02)**2/.78 + (v-.64)**2/1.36));
      const b = exp(-((u-1.06)**2/1.26 + (v+.22)**2/.83));
      return [u, -3.15*a - 2.18*b+.8, v];
    };
    for (let i=0; i<=88; ++i) {
      const points = [];
      for (let j=0; j<=104; ++j) points.push(point(j*6.4/104-3.2, i*5.6/88-2.8));
      lines.push({ points, width:.88, opacity:.89 });
    }
    for (let i=0; i<=52; ++i) {
      const points = [];
      for (let j=0; j<=100; ++j) points.push(point(i*6.4/52-3.2, j*5.6/100-2.8));
      lines.push({ points, width:.59, opacity:.58 });
    }
    return lines;
  }

  // A family of (2,3) torus knots, each on a slightly different tube.
  function trefoil() {
    const lines = [];
    for (let i=0; i<78; ++i) {
      const points = [];
      const r = .52 + i/77 * .93;
      for (let j=0; j<=600; ++j) {
        const t = tau*j/600, u = 3*t+.24*r;
        const ring = 2 + r*cos(u);
        points.push([ring*cos(2*t), -ring*sin(2*t), r*sin(u)]);
      }
      lines.push({ points, width:.78, opacity:.87 });
    }
    return lines;
  }

  const models = [
    { title:'Lorenz attractor', make:lorenz, yaw:.03, pitch:-.41, roll:-.165, depth:8 },
    { title:'Gaussian mixture', make:mixture, yaw:.54, pitch:-.39, roll:0, depth:4 },
    { title:'Trefoil knot', make:trefoil, yaw:-.22, pitch:.84, roll:-.23, depth:3 }
  ];
  let index=0, yaw=0, pitch=0, request=0;
  let drag = null;

  function paint() {
    request = 0;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = min(2.5, max(2, window.devicePixelRatio || 1));
    const ww = Math.round(w*ratio), hh = Math.round(h*ratio);
    if (canvas.width !== ww || canvas.height !== hh) { canvas.width=ww; canvas.height=hh; }
    ctx.setTransform(ww/w,0,0,hh/h,0,0);
    ctx.clearRect(0,0,w,h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const model = models[index];
    if (!model.lines) model.lines = model.make();
    const a = model.yaw + yaw, b = model.pitch + pitch, c = model.roll;
    const ca=cos(a), sa=sin(a), cb=cos(b), sb=sin(b), cc=cos(c), sc=sin(c);
    let l=Infinity, t=Infinity, r=-Infinity, bot=-Infinity;
    for (const line of model.lines) {
      let dz=0;
      if (!line.screen) line.screen=new Float32Array(line.points.length * 2);
      const pixels=line.screen;
      for (let i=0; i<line.points.length; ++i) {
        const [x,y,z] = line.points[i];
        const X=ca*x+sa*z;
        const Z=-sa*x+ca*z;
        const Y=cb*y - sb*Z;
        dz += sb*y+cb*Z;
        const px = cc*X-sc*Y, py=sc*X+cc*Y;
        pixels[i*2]=px;
        pixels[i*2+1]=py;
        l=min(l,px); r=max(r,px); t=min(t,py); bot=max(bot,py);
      }
      line.distance=dz/line.points.length;
    }
    const s=min((w*.965)/(r-l),(h*.965)/(bot-t));
    const dx=(w-s*(r+l))/2;
    const dy=(h-s*(bot+t))/2;
    const weight=max(.67,min(1.22,w/492));
    for (const line of model.lines) {
      const pixels=line.screen;
      const depth=max(0,min(1,(1+line.distance/model.depth)/2));
      ctx.beginPath();
      ctx.moveTo(dx+pixels[0]*s,dy+pixels[1]*s);
      for (let i=2; i<pixels.length; i+=2) ctx.lineTo(dx+pixels[i]*s,dy+pixels[i+1]*s);
      ctx.lineWidth=line.width*weight;
      ctx.strokeStyle='rgba(15, ' + Math.round(82-25*depth) + ', ' + Math.round(247-40*depth) + ', ' + line.opacity*(.68+depth*.32) + ')';
      ctx.stroke();
    }
  }
  function refresh() {
    reset.hidden = Math.abs(yaw) + Math.abs(pitch) < .001;
    if (!request) request = requestAnimationFrame(paint);
  }
  function home() { yaw = pitch = 0; refresh(); }
  function switchTo(step) {
    index = (index+models.length+step)%models.length;
    const title = models[index].title;
    document.getElementById('fig-number').textContent = 'Fig. 0'+(index+1);
    document.getElementById('fig-title').textContent = title;
    canvas.setAttribute('aria-label','Interactive blue line drawing: '+title);
    home();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && canvas.animate) {
      canvas.animate([{opacity:.25,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:270,easing:'ease-out'});
    }
  }
  document.getElementById('figure-next').addEventListener('click', () => switchTo(1));
  document.getElementById('figure-back').addEventListener('click', () => switchTo(-1));
  reset.addEventListener('click',home);
  canvas.addEventListener('dblclick',home);
  canvas.addEventListener('keydown',event => {
    const step=event.shiftKey ? .38 : .17;
    switch (event.key) {
      case 'ArrowLeft': yaw-=step; break;
      case 'ArrowRight': yaw+=step; break;
      case 'ArrowDown': pitch-=step; break;
      case 'ArrowUp': pitch+=step; break;
      case 'Home': home(); break;
      default: return;
    }
    event.preventDefault();
    refresh();
  });
  canvas.addEventListener('pointerdown', event => {
    if (drag || event.button !== 0) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,yaw,pitch};
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event => {
    if (!drag || event.pointerId !== drag.id) return;
    const speed = PI / canvas.clientWidth;
    yaw=drag.yaw+(event.clientX-drag.x)*speed;
    pitch=drag.pitch-(event.clientY-drag.y)*speed;
    refresh();
  });
  canvas.addEventListener('lostpointercapture',event => { if (drag?.id === event.pointerId) drag=null; });
  new ResizeObserver(refresh).observe(canvas);
  paint();
})();
