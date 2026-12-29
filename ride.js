(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => Array.from(document.querySelectorAll(selector));
  const ride = $('#ride'), stage = $('.ride-stage'), track = $('.track');
  const scene = $('.ride-scene'), map = $('.ride-map'), copy = $('.ride-copy');
  const vignette = $('.vignette'), digits = $('.digit-sketch');
  const trace = $('#trace'), rider = $('.rider'), pedals = $('.pedals');
  const welcome = $('#welcome'), story = $('#ride-story');
  const begin = $('#begin'), read = $('#read-stop'), next = $('#ride-next');
  const buttons = $$('#stops button'), miniatures = $$('[data-visual]');
  const reset = $('#start-over'), bar = $('.milestones'), fill = $('.scale div');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const stacked = matchMedia('(max-width: 760px), (max-aspect-ratio: 9/10)');
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a,b,t) => a+(b-a)*t;
  const stopNumber = n => String(n).padStart(2, '0');
  const svg = (parent, name, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.entries(attrs).forEach(([key,val]) => el.setAttribute(key, val));
    parent.append(el);
    return el;
  };

  // One coordinate for both inputs: the viewBox lane has 600 equal-length
  // samples. The pacing table allows a longer look at a project near each stop.
  const samples = [12, 57, 145, 240, 320, 457, 547, 600];
  const beats = [0, 300, 800, 1300, 1800, 2400, 2920, 3200];
  const last = beats[beats.length - 1];
  const length = trace.getTotalLength();
  const points = Array.from({length:601}, (_,i) => trace.getPointAtLength(i*length/600));
  const pointAt = n => {
    const i = clamp(Math.floor(n),0,599), f = clamp(n-i);
    return { x:mix(points[i].x,points[i+1].x,f), y:mix(points[i].y,points[i+1].y,f) };
  };
  const pace = x => x*.58 + x*x*(3-2*x)*.42;
  function positionAt(distance) {
    let i = 0;
    while (i < beats.length-2 && beats[i+1] < distance) i++;
    const t = pace(clamp((distance-beats[i]) / (beats[i+1]-beats[i])));
    return { n: mix(samples[i],samples[i+1],t), position: i+t-1 };
  }
  function distanceAt(n) {
    let lo = 0, hi = last;
    for (let j = 0; j < 17; j++) {
      const middle = (lo + hi)/2;
      if (positionAt(middle).n < n) lo = middle;
      else hi = middle;
    }
    return (hi + lo)/2;
  }

  let active = -2, position = 0, step = samples[0], frame = -1;
  let trigger = null, timeline = null, travel = null, drag = null;
  let pinned = false, laneSize = .84, previousWidth = 0;
  let span = 0, start = 0;
  let thesisRest = 0, thesisNear = 0, thesisX = -1;
  const canAnimate = () => !motion.matches && Boolean(window.gsap && window.ScrollTrigger);

  const pins = buttons.map((button, i) => {
    const v = points[samples[i+1]];
    const line = svg($('#wires'), 'g', {});
    const pair = ['halo','ink'].map(cls => svg(line, 'line', {x1:v.x, y1:v.y, class:cls}));
    const ring = svg($('#rings'), 'g', {transform:'translate('+v.x+' '+v.y+')'});
    const outer = svg(ring, 'circle', {r: 15});
    const inner = svg(ring, 'circle', {r: 6.9});
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.style.left = (100*i/(buttons.length - 1))+'%';
    bar.append(dot);
    const hover = state => {
      button.classList.toggle('hot',state);
      ring.classList.toggle('hot',state);
      dot.classList.toggle('hot',state);
    };
    [button, dot].forEach(el => {
      el.addEventListener('pointerenter', e => { if(e.pointerType === 'mouse') hover(true); });
      el.addEventListener('pointerleave', () => hover(false));
      el.addEventListener('focus', () => { if(el.matches(':focus-visible')) hover(true); });
      el.addEventListener('blur', () => hover(false));
      el.setAttribute('aria-controls', 'ride-story');
    });
    button.addEventListener('click', () => {
      if (active === i) read.click();
      else seek(i);
    });
    dot.addEventListener('click', () => seek(i));
    return {v,line,pair,ring,outer,inner,button,dot};
  });

  // A small illustration of centroids, not observations from a study.
  [[62,77,0],[164,42,1],[251,94,2]].forEach(([x,y,k]) => {
    const g = svg($('#cluster-sketch'), 'g', {fill:['#1146d9','#ed4e12','#33415e'][k]});
    for (let i=1;i<32;i++) {
      const a = 2.4*i+k, r = 6.9*Math.sqrt(i);
      svg(g,'circle',{cx:x+r*1.29*Math.cos(a),cy:y+r*.88*Math.sin(a),r:2.9});
    }
    svg(g,'path',{d:'M'+(x-7)+' '+y+'h14m-7 -7v14',stroke:'#fcfaf4','stroke-width':9});
    svg(g,'path',{d:'M'+(x-7)+' '+y+'h14m-7 -7v14',stroke:'#131d2d','stroke-width':3});
  });

  // HTML lettering keeps every stop legible, even on a phone. The line to
  // the thesis sign angles out of the way as the bike comes around the bend.
  function placeLabels() {
    const {width:w,height:h} = track.getBoundingClientRect();
    if (!w || !h) return;
    previousWidth = w;
    const small = w < 560;
    laneSize = small ? 1.01 : .84;
    const xy = small ?
      [[.32,-.108],[.844,1.024],[.908,-.055],[.64,-.108],[.497,1.105],[.156,.987]] :
      [[.4725,.006],[.72,.947],[.898,.155],[.716,.006],[.343,1.011],[.108,.833]];
    const radii = small ? 18 : 15;
    const half = pins.map(({button}) => button.getBoundingClientRect().width/2);
    const x = xy.map(([tx],i) => clamp(w*tx,half[i]+1,w-half[i]-1));
    if (small) {
      for (const row of [[0,3,2],[5,4,1]]) {
        const [l,c,r] = row;
        const gap = Math.max(2,Math.min(14,(w-2*(half[l]+half[c]+half[r]))/2 - 1));
        x[c] = Math.min(x[c],x[r]-half[c]-half[r]-gap);
        x[l] = Math.min(x[l],x[c]-half[c]-half[l]-gap);
        if (x[l] < half[l]) {
          x[l] = half[l];
          x[c] = x[l]+half[l]+half[c]+gap;
          x[r] = Math.max(x[r],x[c]+half[c]+half[r]+gap);
        }
      }
    }
    pins.forEach(({button,outer,inner,pair}, i) => {
      const [left,top] = [x[i]/w, xy[i][1]];
      button.style.left = (left*100)+'%';
      button.style.top = (top*100)+'%';
      outer.setAttribute('r',radii);
      inner.setAttribute('r',radii*.45);
      pair.forEach(l => { l.setAttribute('x2',left*1200); l.setAttribute('y2',top*640); });
    });
    thesisRest = x[3] / w;
    thesisNear = small ? clamp((x[2]-half[3]-half[2]-9)/w, thesisRest, .77) : .832;
    thesisX = -1;
    rider.style.width = 198*laneSize/12 + '%';
    drawBike(step);
  }

  function drawBike(n) {
    step = clamp(n,samples[0],600);
    const {x,y} = pointAt(step), a = pointAt(step-3), b = pointAt(step+3);
    const dx = b.x-a.x, dy = b.y-a.y, face = dx>=0 ? 1 : -1;
    const bank = clamp(Math.abs(dx)/(Math.hypot(dx,dy)*.29 || 1));
    const angle = clamp(Math.atan2(dy*face,Math.abs(dx))*180/Math.PI, -37,37)*.9*bank;
    const sx = x*100/(198*laneSize), sy = y*100/(193*laneSize);
    const turn = face * (.58 + .42*bank);
    // Origin is the point between the tyres, not the centre of the rider.
    rider.style.transform = 'translate3d('+sx+'%,'+sy+'%,0) rotate('+angle+'deg) scaleX('+turn+') translate(-50.50505%,-93.78238%)';
    trace.setAttribute('stroke-dashoffset', (600-step).toFixed(2));
    const approach = clamp((71-Math.abs(step-samples[4]))/42);
    const tx = mix(thesisRest,thesisNear,approach*approach*(3-2*approach));
    if (tx!==thesisX && thesisRest) {
      thesisX = tx;
      pins[3].button.style.left = tx*100+'%';
      pins[3].pair.forEach(l=>l.setAttribute('x2',tx*1200));
    }
    const pose = Math.round(16*step/42)%16;
    if (pose !== frame) {
      frame = pose;
      pedals.style.backgroundPosition = ((pose%4)*100/3)+'% '+(Math.floor(pose/4)*100/3)+'%';
    }
  }

  // Only run when the words, fonts or viewport change. Measure a single
  // line, not glyph height, which varies between fonts and browsers.
  function fitCopy() {
    const title = active < 0 ? $('#name') : $('#story-heading');
    copy.classList.remove('brief','tight','long');
    vignette.style.removeProperty('height');
    digits.style.removeProperty('max-width');
    title.classList.remove('small','compact');
    title.style.whiteSpace = 'nowrap';
    if (title.scrollWidth > title.clientWidth+1) title.classList.add('compact');
    if (title.scrollWidth > title.clientWidth+1) title.classList.add('small');
    title.style.removeProperty('white-space');
    if (!pinned) return;

    // Keep the map still when the copy changes. Trade the little sketch for
    // space only when the next row would otherwise cover a button.
    const space = scene.clientHeight - (stacked.matches ? map.offsetHeight : 0) - 2;
    if (active >= 0) {
      const h = vignette.offsetHeight;
      const available = Math.min(h, h + space - copy.offsetHeight);
      const minimum = [69,47,46,43,47,69][active];
      if (available < minimum) copy.classList.add('brief');
      else {
        if (available < h) vignette.style.height = available+'px';
        if (active===2) digits.style.maxWidth = (available*3.45)+'px';
      }
    }
    if (copy.offsetHeight>space) copy.classList.add('tight');
    if (copy.offsetHeight>space) title.classList.add('compact');
    if (copy.offsetHeight>space) title.classList.add('small');
    // Very long custom text and large accessibility fonts can still need
    // more room. Never clip the words or let them hide the stop controls.
    if (copy.offsetHeight>space) copy.classList.add('long');
  }
  function select(index, force=false) {
    if (active === index && !force) return;
    const initial = active === -2;
    const focused = document.activeElement;
    const atStart = index < 0;
    active = index;
    ride.dataset.at = atStart ? 'start' : buttons[index].dataset.stop;
    welcome.hidden = !atStart;
    story.hidden = atStart;
    if (!atStart) {
      const item = buttons[index].dataset;
      $('#story-kicker').textContent = item.kicker;
      $('#story-name').textContent = item.title;
      $('#story-description').textContent = item.summary;
      $('#story-link').textContent = item.action;
      read.href = '#'+item.stop;
      read.dataset.open = item.stop;
      miniatures.forEach(el => el.toggleAttribute('hidden', el.dataset.visual !== item.stop));
      $('#ride-status').textContent = 'Stop '+(index+1)+' of 6: '+item.title+'. '+item.summary;
    } else if (!initial) {
      $('#ride-status').textContent = 'Start of the ride. '+$('#full-name').textContent;
    }
    fitCopy();
    pins.forEach(({ring,line,button,dot},i) => {
      ring.classList.toggle('visited', i<index);
      ring.classList.toggle('active', i===index);
      line.classList.toggle('active', i===index);
      button.setAttribute('aria-pressed',String(i===index));
      dot.classList.toggle('done',i<=index);
      dot.setAttribute('aria-label', 'Stop '+(i+1)+': '+button.textContent);
      if (i===index) dot.setAttribute('aria-current','step');
      else dot.removeAttribute('aria-current');
    });
    reset.disabled = atStart;
    reset.textContent = atStart ? 'Start' : stopNumber(index+1)+' / 06';
    next.firstElementChild.textContent = index<5 ? 'Next: '+buttons[index+1].textContent : 'See all projects';
    if (focused === begin && !atStart) read.focus({preventScroll:true});
    if (atStart && (focused === read || focused === reset)) begin.focus({preventScroll:true});
    const card = atStart ? welcome : story;
    if (!initial && !force && !motion.matches && card.animate) {
      card.getAnimations().forEach(animation => animation.cancel());
      // Keep the action stationary, including while a keyboard user focuses it.
      card.animate([{opacity:.45},{opacity:1}],
        {duration:235,easing:'cubic-bezier(.22,.79,.29,1)'});
    }
  }
  function render(distance) {
    position = clamp(distance,0,last);
    const s = positionAt(position);
    drawBike(s.n);
    const activeIndex = travel ? travel.index : clamp(Math.round(s.position),-1,5);
    select(activeIndex);
    fill.style.transform = 'scaleX('+clamp(s.position/5)+')';
  }

  // Seeking uses real scroll position too, so the next wheel or touch gesture
  // picks up at exactly the requested station. Never trap wheel/touch input.
  function interrupt(event) {
    if (!travel) return;
    const {tween,index} = travel;
    travel = null;
    tween?.kill();
    // A reader can open a project before the animated seek is over. Finish
    // the trip before the dialog records its return position, but leave
    // wheel, drag and other navigation gestures free to change direction.
    if (event && event.type !== 'wheel' &&
        event.target.closest?.('#read-stop, #stops button[aria-pressed="true"]')) {
      setDistance(beats[index+1]);
    }
  }
  function setDistance(d) {
    if (pinned) {
      // Update the scroller's cached position in the same frame. Otherwise
      // the scrub can replay part of the previous stop after a direct jump.
      trigger.scroll(start+span*d/last);
      trigger.update();
      trigger.getTween()?.progress(1);
    }
    render(d);
  }
  function seek(index, instant=false) {
    interrupt();
    index = clamp(index,-1,5);
    const d = beats[index+1];
    if (!pinned || instant || Math.abs(d-position)<6) {
      setDistance(d);
      if (!pinned && (instant || stage.getBoundingClientRect().top < -80))
        stage.scrollIntoView({block:'start',behavior:'instant'});
      return;
    }
    select(index);
    const journey = {distance:position,index};
    travel = journey;
    journey.tween = gsap.to(journey, {
      distance:d, duration:.36+.52*Math.abs(d-position)/last,
      ease:'power2.inOut',
      onUpdate: () => setDistance(journey.distance),
      onComplete: () => { travel = null; setDistance(d); }
    });
  }
  begin.addEventListener('click', e => {e.preventDefault();seek(0);});
  reset.addEventListener('click', () => seek(-1));
  next.addEventListener('click', () => {
    if (active===5) $('.site-header [data-show-all]').click();
    else seek(active+1);
  });
  $$('a[href="#top"]').forEach(a => a.addEventListener('click', () => {
    interrupt(); seek(-1,true);
  }));
  document.addEventListener('click', e => {
    if (e.target.closest('[data-show-all],[href="#about"],[data-open]')) interrupt(e);
  },true);
  ['wheel','touchstart','pointerdown'].forEach(type =>
    window.addEventListener(type,interrupt,{passive:true,capture:true}));
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (['PageUp','PageDown','ArrowUp','ArrowDown','Home','End',' '].includes(e.key)) interrupt();
    if (!['ArrowRight','ArrowLeft'].includes(e.key)) return;
    if (e.target !== document.body && !ride.contains(e.target)) return;
    const r = stage.getBoundingClientRect();
    if (r.bottom < innerHeight*.6 || r.top > innerHeight*.5) return;
    e.preventDefault();
    const wanted = clamp(active+(e.key==='ArrowRight'?1:-1), -1,5);
    seek(wanted);
    if (bar.contains(e.target) || $('#stops').contains(e.target)) {
      const focus = wanted<0 ? begin : bar.contains(e.target) ? pins[wanted].dot : buttons[wanted];
      focus.focus({preventScroll:true});
    }
  });

  // A weak continuity penalty keeps the rider on the intended branch where
  // the two loops cross. A tap without movement can jump to either branch.
  function xy(e) {
    const box = track.getBoundingClientRect();
    return {x:(e.clientX-box.left)*1200/box.width, y:(e.clientY-box.top)*640/box.height};
  }
  function nearest(x,y,lock) {
    let best = Infinity, wanted = 0;
    for (let j=0;j<points.length;j++) {
      const v = points[j], delta = Math.abs(j-step);
      const cost = (v.x-x)**2 + (v.y-y)**2 + (lock ? Math.min(delta,600-delta)**2*.14 : 0);
      if (cost < best) { best = cost; wanted = j; }
    }
    return wanted;
  }
  track.addEventListener('pointerdown',e => {
    if (!e.isPrimary || e.button!==0 || e.target.closest('button')) return;
    const p = xy(e), current = pointAt(step);
    const onBike = rider.contains(e.target);
    drag = {id:e.pointerId, p, moved:false, dx:onBike ? current.x-p.x : 0, dy:onBike ? current.y-p.y : 0};
    track.setPointerCapture(e.pointerId);
  });
  track.addEventListener('pointermove',e => {
    if (!drag || e.pointerId!==drag.id) return;
    const p = xy(e);
    if (!drag.moved && Math.hypot(p.x-drag.p.x, p.y-drag.p.y)<10) return;
    if (motion.matches) return;
    drag.moved = true;
    track.classList.add('dragging');
    setDistance(distanceAt(nearest(p.x+drag.dx,p.y+drag.dy,true)));
  });
  function release() { drag=null;track.classList.remove('dragging'); }
  track.addEventListener('pointerup',e => {
    if (!drag || e.pointerId!==drag.id) return;
    const {x,y}=xy(e), moved=drag.moved;
    release();
    if (moved) return;
    const index = pins.findIndex(({v})=>Math.hypot(v.x-x,v.y-y)<Math.max(43,24000/previousWidth));
    if (index>=0) {seek(index);return;}
    const i = nearest(x,y,false), v=points[i];
    if (Math.hypot(v.x-x,v.y-y)<90) {
      if (!pinned) seek(clamp(Math.round(positionAt(distanceAt(i)).position),-1,5));
      else setDistance(distanceAt(i));
    }
  });
  track.addEventListener('lostpointercapture',release);
  track.addEventListener('pointercancel',release);

  function measure() {
    start = scrollY + ride.getBoundingClientRect().top;
    span = ride.offsetHeight - stage.offsetHeight;
  }
  function mode() {
    const enable = canAnimate() && innerHeight >= (stacked.matches ? 604 : 496);
    const keepStop = ride.classList.contains('ready') && scrollY<=start+span+1;
    const saved = pinned && span>0 ? last*clamp((scrollY-start)/span) : position;
    const switching = enable !== pinned;
    if (switching) {
      interrupt();
      trigger?.kill();
      timeline?.kill();
      trigger = timeline = null;
      pinned = enable;
      ride.classList.toggle('is-scrubbing',pinned);
    }
    $('#cue-copy').textContent = pinned ? 'Scroll to ride' : 'Explore the stops';
    measure();
    if (pinned && !trigger) {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ignoreMobileResize:true});
      const state = {distance:0};
      timeline = gsap.timeline({paused:true}).to(state, {
        distance:last, duration:1, ease:'none', onUpdate:()=>render(state.distance)
      });
      trigger = ScrollTrigger.create({
        trigger: ride, start:'top top', end:()=>'+='+span, animation: timeline,
        scrub:.25, onRefreshInit:measure,
        onUpdate: self => { if (drag || travel) self.getTween()?.progress(1); }
      });
      timeline.progress(clamp((scrollY-start)/span));
    } else if (trigger) trigger.refresh();
    if (keepStop) {
      if (!pinned && switching) window.scrollTo({top:start,behavior:'instant'});
      setDistance(saved);
    }
    placeLabels();
    fitCopy();
  }

  // The content below is never hidden awaiting an animation. These are
  // one-shot entrances, not another scroll catch.
  if (!motion.matches && 'IntersectionObserver' in window) {
    const enter = new IntersectionObserver(entries => {
      let n=0;
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting) continue;
        enter.unobserve(target);
        if (motion.matches || !target.animate) continue;
        target.animate([{opacity:.64,transform:'translateY(13px)'},{opacity:1,transform:'translateY(0)'}],
          {duration:430,delay:55*n++,easing:'cubic-bezier(.17,.82,.24,1)',fill:'backwards'});
      }
    },{threshold:.02});
    $$('#project-list article, .about-content, .shapes .artwork').forEach(el=>enter.observe(el));
  }
  document.addEventListener('portfolio:copy', () => {
    select(active,true);
    placeLabels();
  });
  document.addEventListener('portfolio:preview',e => {
    const section = e.detail, index = buttons.findIndex(el => el.dataset.stop === section);
    if (section === 'home' || index >= 0) seek(index,true);
  });

  render(0);
  mode();
  ride.classList.add('ready');
  let viewport = [innerWidth,innerHeight];
  window.addEventListener('resize', () => {
    // Address-bar movement on a phone must not change the length of the ride.
    if (innerWidth===viewport[0] && Math.abs(viewport[1]-innerHeight)<120 && matchMedia('(pointer:coarse)').matches) return;
    viewport = [innerWidth,innerHeight]; mode();
  });
  motion.addEventListener('change',mode);
  const onFonts = () => {placeLabels();fitCopy();};
  document.fonts.ready.then(onFonts);
  document.fonts.addEventListener('loadingdone',onFonts);
  window.addEventListener('pageshow',() => {
    if (pinned) {measure();trigger.refresh();trigger.getTween()?.progress(1);}
  });
})();
