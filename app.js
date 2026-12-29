(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const list = $('#project-list');
  const toggle = $('#all');
  const reader = $('#reader');
  const body = $('#reader-body');
  const download = $('.download');
  const projects = $$('.project').map(link => link.dataset.open);
  const owner = () => $('#full-name').textContent;
  const defaultTitle = () => owner() + ' | ' + $('.specialty').textContent;
  let current = null;
  let priorHash = '';
  let session = null;
  let chartWatch = null;
  let feedbackTimer;

  // Change which projects are visible without losing the reader's place.
  function setExpanded(expanded) {
    list.classList.toggle('expanded', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    $('span', toggle).textContent = expanded ? 'Show selected' : 'All projects';
    $('#project-heading').textContent = expanded ? 'All projects' : 'Selected projects';
    $$('article', list).slice(3).forEach(card => { card.hidden = !expanded; });
  }
  toggle.addEventListener('click', () => setExpanded(!list.classList.contains('expanded')));
  $$('[data-show-all]').forEach(a => a.addEventListener('click', e => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) setExpanded(true);
  }));
  if (location.hash === '#projects') setExpanded(true);

  // Keep all PDF bytes local, even inside a preview with cross-origin asset redirects.
  // With scripts disabled the main CV link still points directly at the file.
  if (window.cvBytes) {
    const buffer = Uint8Array.from(atob(window.cvBytes), ch => ch.charCodeAt(0));
    const pdf = new Blob([buffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(pdf);
    download.href = url;
    window.addEventListener('pagehide', event => {
      if (!event.persisted) URL.revokeObjectURL(url);
    });
    delete window.cvBytes;
  }

  const on = (target, event, handler) =>
    target.addEventListener(event, handler, { signal: session.signal });

  function bars(values, scale, decimals, suffix) {
    $$('.bars > div', body).forEach((row, i) => {
      $('.bar-track div', row).style.width = (100 * values[i] / scale) + '%';
      $('strong', row).textContent = values[i].toFixed(decimals) + suffix;
    });
  }

  function skills() {
    const select = $('#skill-choice');
    const draw = () => bars(select.value.split(',').map(Number), 40, 1, '%');
    on(select, 'change', draw);
    draw();
  }

  function parallel() {
    const slider = $('#workers');
    function draw() {
      const n = Number(slider.value);
      $('#worker-count').textContent = n;
      const speedup = p => 1 / ((1 - p) + p / n);
      bars([speedup(.84), speedup(.47)], 5.5, 2, '×');
    }
    on(slider, 'input', draw);
    draw();
  }

  function digits() {
    const choices = $$('#components input');
    const errors = ['0.042008','0.028274','0.028221','0.033480','0.037898'];
    const grid = $('.digit-grid');
    const draw = () => {
      const i = choices.findIndex(choice => choice.checked);
      $('.restored', grid).style.backgroundPositionX = ((i + 2) / 6 * 100) + '%';
      grid.setAttribute('aria-label', 'Handwritten digits 3, 7 and 8: original, noisy and reconstructed with ' + choices[i].value + ' principal components.');
      $('#mse').textContent = errors[i];
    };
    on($('#components'), 'change', draw);
    draw();
  }

  // Both the little route sketch and the full chart use the same two days.
  // H. Fanaee-T, Bike Sharing, UCI (2013), CC BY 4.0.
  // https://archive.ics.uci.edu/dataset/275/bike-sharing-dataset
  const fri = [68,22,12,5,6,28,106,277,502,230,161,192,259,248,240,212,349,558,564,391,293,247,171,171];
  const sat = [106,74,65,17,7,7,21,48,91,156,279,321,416,455,452,499,464,407,371,387,224,177,143,125];
  [fri,sat].forEach((day,i) => {
    $(i ? '#mini-saturday' : '#mini-friday').setAttribute('points',
      day.map((v,j) => (4+309*j/23).toFixed(1) + ',' + (130-v/5).toFixed(1)).join(' '));
  });

  function bikes() {
    const svg = $('#bike-lines');
    const slider = $('#rental-hour');
    const left = 32, top = 18, right = 19, bottom = 30;
    const time = h => String(h).padStart(2,'0') + ':00';
    let width, height;
    const x = h => left + h * width / 23;
    const y = n => top + (1 - n / 600) * height;
    const stroke = ['var(--color-primary)', 'var(--orange)'];
    let vline, dots;
    function el(kind, attrs, label) {
      const node = document.createElementNS('http://www.w3.org/2000/svg', kind);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
      if (label !== undefined) node.textContent = label;
      svg.append(node);
      return node;
    }
    function mark() {
      const h = Number(slider.value);
      $('#friday').textContent = fri[h];
      $('#saturday').textContent = sat[h];
      $('#hour-text').textContent = time(h);
      slider.setAttribute('aria-valuetext', time(h) + ': Friday ' + fri[h] + ' rentals; Saturday ' + sat[h] + ' rentals.');
      if (!dots) return;
      vline.setAttribute('x1',x(h));
      vline.setAttribute('x2',x(h));
      dots.forEach((point,i) => {
        point.setAttribute('cx',x(h));
        point.setAttribute('cy',y(i ? sat[h] : fri[h]));
      });
    }
    function render() {
      const w = svg.clientWidth, h = svg.clientHeight;
      if (!w || !h) return;
      svg.setAttribute('viewBox', [0,0,w,h].join(' '));
      width = w - left - right;
      height = h - top - bottom;
      svg.replaceChildren();
      for (const n of [0,200,400,600]) {
        el('line', { x1:left, x2:w-right, y1:y(n), y2:y(n), stroke:'#d5d8df' });
        el('text', { x:left-7, y:y(n)+4, 'text-anchor':'end' }, n);
      }
      for (const hour of [0,6,12,18,23]) {
        el('text', { x:x(hour), y:h-8, 'text-anchor':'middle' }, time(hour));
      }
      vline = el('line',{ y1:top, y2:h-bottom, stroke:'#747986', 'stroke-dasharray':'3 3' });
      [fri,sat].forEach((day,i) => {
        el('polyline', {
          points:day.map((n,j) => x(j)+','+y(n)).join(' '), stroke:stroke[i], fill:'none',
          'stroke-width':2.5, 'stroke-linejoin':'round', 'stroke-dasharray': i ? '6 4' : 'none'
        });
      });
      dots = stroke.map(fill => el('circle',{r:5, fill, stroke:'white', 'stroke-width':1.5}));
      mark();
    }
    function point(event) {
      const offset = event.clientX - svg.getBoundingClientRect().left - left;
      slider.value = Math.max(0,Math.min(23,Math.round(23 * offset / width)));
      mark();
    }
    on(slider,'input',mark);
    on(svg,'pointerdown',event => {
      svg.setPointerCapture(event.pointerId);
      point(event);
    });
    on(svg,'pointermove',event => {
      if (event.pointerType === 'mouse' || svg.hasPointerCapture(event.pointerId)) point(event);
    });
    chartWatch = new ResizeObserver(render);
    chartWatch.observe(svg);
    render();
  }

  function ellipticCurve() {
    const svg = $('#curve-plot');
    const slider = $('#curve-x');
    const axes = $('.curve-axes', svg);
    const curve = $('.curve-line', svg);
    const chord = $('.curve-chord', svg);
    const mirror = $('.curve-mirror', svg);
    const sumLabel = $('#curve-sum text', svg);
    const left = -2.65, right = 3.15, root = -2.1038034027355366;
    const upper = x => Math.sqrt(Math.max(0, x*x*x - 3*x + 3));
    const number = n => n.toFixed(2).replace('-', '−');
    let width, height;
    const X = x => width * (x - left) / (right - left);
    const Y = y => height * (.5 - y / 8.5);
    const point = (x, y) => X(x).toFixed(2) + ',' + Y(y).toFixed(2);
    const move = (id, x, y) => $(id, svg).setAttribute('transform', 'translate(' + point(x,y) + ')');

    function mark() {
      // A real-valued illustration. P = (−2, 1); the slider keeps all three intersections distinct.
      const qx = Number(slider.value), qy = upper(qx);
      const slope = (qy - 1) / (qx + 2);
      const lineY = x => 1 + slope * (x + 2);
      const tx = slope*slope + 2 - qx, ty = lineY(tx);
      chord.setAttribute('d', 'M' + point(left,lineY(left)) + 'L' + point(right,lineY(right)));
      mirror.setAttribute('d', 'M' + point(tx,ty) + 'L' + point(tx,-ty));
      move('#curve-q', qx, qy);
      move('#curve-t', tx, ty);
      move('#curve-sum', tx, -ty);
      const roomOnRight = width - X(tx) > 62;
      sumLabel.setAttribute('text-anchor', roomOnRight ? 'start' : 'end');
      sumLabel.setAttribute('x', roomOnRight ? 12 : -12);
      sumLabel.setAttribute('y', roomOnRight ? -4 : 12);
      $('#curve-value').textContent = 'x = ' + number(qx);
      slider.setAttribute('aria-valuetext', 'Q at (' + number(qx) + ', ' + number(qy) +
        '). P plus Q at (' + number(tx) + ', ' + number(-ty) + ').');
    }
    function render() {
      width = svg.clientWidth;
      height = svg.clientHeight;
      if (!width || !height) return;
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      axes.setAttribute('d', 'M0,' + Y(0) + 'H' + width + 'M' + X(0) + ',0V' + height);
      // Sample both halves more densely near the vertical tangent at the left edge.
      const points = [];
      for (let n=-250; n<=250; n++) {
        const x = root + (right - root) * (n/250)**2;
        points.push(point(x, Math.sign(n) * upper(x)));
      }
      curve.setAttribute('d', 'M' + points.join('L'));
      move('#curve-p', -2, 1);
      mark();
    }
    function drag(event) {
      const box = svg.getBoundingClientRect();
      slider.value = left + (event.clientX - box.left) / box.width * (right - left);
      mark();
    }
    on(slider, 'input', mark);
    on(svg, 'pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary) return;
      svg.setPointerCapture(event.pointerId);
      drag(event);
    });
    on(svg, 'pointermove', event => {
      if (svg.hasPointerCapture(event.pointerId)) drag(event);
    });
    chartWatch = new ResizeObserver(render);
    chartWatch.observe(svg);
    render();
  }

  const interactive = {
    luxembourg: skills, digits, 'bike-sharing': bikes, 'k-means': parallel, 'elliptic-curves': ellipticCurve
  };
  function disconnect() {
    session?.abort();
    chartWatch?.disconnect();
    chartWatch = null;
    $('.feedback', reader).hidden = true;
  }

  function renderReader(id) {
    const template = document.getElementById('page-' + id);
    if (!template || !('content' in template)) return;
    disconnect();
    current = id;
    session = new AbortController();
    $('#reader-category').textContent = template.dataset.category;
    body.replaceChildren(template.content.cloneNode(true));
    download.hidden = id !== 'cv';
    $('#reader-foot').hidden = id === 'cv';
    const title = $('#reader-title', reader);
    document.title = (id === 'cv' ? 'Curriculum vitae' : title.textContent) + ' | ' + owner();
    if (!reader.open) reader.showModal();
    interactive[id]?.();
    reader.scrollTop = 0;
    title.focus({preventScroll:true});
  }

  function show(id) {
    if (current === id) return;
    const wasOpen = reader.open;
    if (!wasOpen) priorHash = location.hash;
    // The dialog never moves the document. On a return to an existing
    // fragment (especially #top), don't let the browser follow that anchor
    // again and lose the stop where the reader opened the dialog.
    let holdScroll = false;
    const resumeScroll = () => {
      try { history.scrollRestoration = 'auto'; } catch { /* Sandboxed history. */ }
    };
    try {
      if (!wasOpen && priorHash && history.scrollRestoration === 'auto') {
        history.scrollRestoration = 'manual';
        holdScroll = true;
      }
      history[wasOpen ? 'replaceState' : 'pushState'](
        { portfolioPage:true, priorHash }, '', '#' + id
      );
      if (holdScroll) {
        window.addEventListener('popstate', () => requestAnimationFrame(() => {
          if (!reader.open) resumeScroll();
        }), {once:true});
      }
    } catch {
      // Sandboxed previews may not allow a URL change.
      if (holdScroll) resumeScroll();
    }
    renderReader(id);
  }
  function dismiss() {
    if (!reader.open) return;
    disconnect();
    current = null;
    reader.close();
    document.title = defaultTitle();
  }
  function closeReader(toProjects = false) {
    if (!reader.open) return;
    const ownEntry = history.state?.portfolioPage;
    const onDeepLink = location.hash === '#' + current;
    dismiss();
    const jump = () => requestAnimationFrame(() => {
      $('#projects').scrollIntoView({block:'start'});
      $('#all').focus({preventScroll:true});
    });
    if (!onDeepLink) { if (toProjects) jump(); return; }
    try {
      if (ownEntry) {
        if (toProjects) window.addEventListener('popstate', jump, {once:true});
        history.back();
      } else {
        history.replaceState(null,'',location.pathname + location.search + priorHash);
        if (toProjects) jump();
      }
    } catch { if (toProjects) jump(); }
  }
  function fromLocation() {
    const id = location.hash.substring(1);
    if (projects.includes(id) || id === 'cv') {
      priorHash = history.state?.priorHash || '';
      if (current !== id) renderReader(id);
    } else dismiss();
  }

  document.addEventListener('click', event => {
    const target = event.target.closest('[data-open]');
    if (!target || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (typeof reader.showModal !== 'function') return;
    event.preventDefault();
    show(target.dataset.open);
  });
  $('.close', reader).addEventListener('click', () => closeReader());
  $('#next-project').addEventListener('click', () => show(projects[(projects.indexOf(current)+1) % projects.length]));
  $('#return-projects').addEventListener('click', () => closeReader(true));
  reader.addEventListener('cancel', event => { event.preventDefault(); closeReader(); });
  let outside = false;
  reader.addEventListener('pointerdown', event => { outside = event.target === reader; });
  reader.addEventListener('click', event => {
    if (outside && event.target === reader) closeReader();
    outside = false;
  });
  window.addEventListener('hashchange', fromLocation);
  window.addEventListener('popstate', fromLocation);
  document.addEventListener('portfolio:copy', () => {
    if (current) renderReader(current);
    else document.title = defaultTitle();
  });
  document.addEventListener('portfolio:preview', e => {
    const section = e.detail;
    if (section === 'cv') show('cv');
    if (section === 'about' || section === 'contact') {
      document.getElementById(section).scrollIntoView({block:'start'});
    }
  });
  fromLocation();

  // Copy has a selectable, visible fallback for browsers without clipboard access.
  document.addEventListener('click', async event => {
    const button = event.target.closest('button.copy');
    if (!button) return;
    const a = $('a', button.parentElement);
    const mail = a.protocol === 'mailto:';
    const value = mail ? a.textContent.trim() : a.href;
    let success = false;
    try {
      await navigator.clipboard.writeText(value);
      success = true;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(a);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      try { success = document.execCommand('copy'); } catch { /* Leave selected. */ }
    }
    const status = reader.open ? $('.feedback',reader) : $('#feedback');
    $$('.feedback').forEach(x => { x.hidden = true; });
    clearTimeout(feedbackTimer);
    if (success) {
      const icon = $('.icon', button);
      icon.classList.replace('i-copy','i-check');
      setTimeout(() => icon.classList.replace('i-check','i-copy'), 2000);
    }
    status.textContent = success ? (mail ? 'Email address copied' : 'Link copied') : 'Text selected. Use your device’s copy command.';
    status.hidden = false;
    feedbackTimer = setTimeout(() => { status.hidden = true; }, success ? 2300 : 5000);
  });
})();
