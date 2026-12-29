/*
 * To change the writing, edit content.json, not this file.
 * Press E on the homepage to preview edits and download the same JSON format.
 * The existing HTML is a readable fallback if a file is missing or invalid.
 */
(() => {
  'use strict';
  const $ = (selector, root=document) => root.querySelector(selector);
  const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
  const editor = $('#editor'), form = $('#edit-form'), menu = $('#edit-section');
  const fields = $('#edit-fields'), notice = $('#edit-message'), uploader = $('#upload-text');
  const cv = $('#page-cv').content;
  const groups = [];
  let group;
  function section(id,label,hint) {
    group = {id,label,hint,fields:[]};
    groups.push(group);
    menu.add(new Option(label,id));
  }
  function bind(key,label,targets,limit=1000,attr='',kind='') {
    const nodes = Array.isArray(targets) ? targets : [targets];
    const get = n => attr ? n.getAttribute(attr) : n.textContent;
    const first = get(nodes[0]).trim();
    const put = val => {
      nodes.forEach(n => {
        if (attr) n.setAttribute(attr,val);
        else n.textContent = val;
      });
    };
    group.fields.push({key,label,limit,kind,first,put});
  }
  section('home','Homepage','Your introduction appears next to the double loop. A line break starts a new line.');
  bind('name','Name',[$('#full-name'),$('#credit'),$('#reader-title',cv)],50);
  bind('tagline','Field of study',$('.specialty'),65);
  bind('introduction','Introduction',$('#introduction'),210);

  section('about','About me','Your degrees and dates are shared with the online CV. Edit those in the CV section.');
  bind('lookingFor','What I’m looking for',$('#aim'));
  bind('interests','What interests me',$('#interests'));
  bind('teaching','Tutoring',$('#teaching'));
  bind('spareTime','Outside my studies',$('#spare-time'));
  bind('drawing','Behind the double loop',$('#drawing-note'));

  section('contact','Contact','The email address changes on the website and in the online CV. The PDF is a separate file.');
  bind('email','Email address',[$('#contact .email'),$('.cv-line a',cv)],150,'','email');
  bind('github','GitHub profile',$('.contact-social .url-row:first-of-type a'),300,'','url');
  bind('linkedin','LinkedIn profile',$('.contact-social .url-row:last-of-type a'),300,'','url');

  section('cv','Online CV','These fields control the online CV. The downloadable PDF stays separate, so replace it when the details change.');
  const para = $$('.resume > p',cv);
  bind('city','Location',$('#cv-city',cv),70);
  bind('summary','Summary',para[0]);
  const rows = $$('.resume .detail-row',cv);
  const education = $$('.background .detail-row');
  rows.forEach((row,i) => {
    const what = ['masters','bachelors','school','job'][i];
    const prefix = ['Master’s','Bachelor’s','Secondary school','Work'][i];
    const both = (a,b=a) => education[i] ? [$(a,row),$(b,education[i])] : $(a,row);
    bind(what,prefix+' title',both('h4','h3'),135);
    bind(what+'Place',prefix+' institution or employer',both('p'),135);
    bind(what+'Dates',prefix+' dates',both('span'),44);
  });
  bind('project','Project summary',para[1]);
  bind('projectLabel','Project link label',$('#cv-project-title',cv),95);
  $$('dd',cv).forEach((el,i) => bind(['programming','tools','languages'][i],el.previousElementSibling.textContent,el));
  bind('experience','Experience',para[2]);
  bind('interests','Interests',para[3]);

  $$('#stops button').forEach((button,i) => {
    const id = button.dataset.stop;
    const project = $('.project[data-open="'+id+'"]');
    const page = $('#page-'+id).content;
    section(id, '0'+(i+1)+' · '+button.textContent,
      'The first fields appear on the ride. The project title is shared by the list and the full project. Chart data is kept separate.');
    bind('sign','Short map label',button,14);
    bind('heading','Ride heading',button,30,'data-title');
    bind('category','Ride category',button,40,'data-kicker');
    bind('teaser','Ride description',button,152,'data-summary');
    bind('button','Button label',button,29,'data-action');
    bind('title','Project title',[$('h3',project),$('#reader-title',page)],85);
    bind('summary','Project list description',$('p',project),300);
    bind('tools','Project list details',$('.stack',project),110);
    bind('intro','Opening paragraph',$('p.lede',page));
    bind('subheading','Project subheading',$('h3',page),105);
    [...page.children].filter(el => el.matches('p:not(.lede,.thesis-credit)')).forEach((p,n) =>
      bind('paragraph'+(n+1),'Project paragraph '+(n+1),p,1900));
  });

  function defaults() {
    return Object.fromEntries(groups.map(g => [g.id,
      Object.fromEntries(g.fields.map(f => [f.key,f.first]))]));
  }
  function validate(data) {
    if (!data || typeof data !== 'object' || !data.home || !data.contact) throw Error('Choose a portfolio content.json file.');
    const out = defaults();
    for (const g of groups) {
      for (const f of g.fields) {
        const input = data[g.id]?.[f.key] ?? f.first;
        const val = typeof input === 'string' ? input.trim() : '';
        const error = () => { throw Error('Check “'+f.label+'” in '+g.label+'.'); };
        if (!val || val.length>f.limit) error();
        if (f.kind==='email' && !/^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(val)) error();
        if (f.kind==='url') {
          let url;
          try { url = new URL(val); } catch { error(); }
          if (url.protocol!=='https:' || url.username || url.password) error();
        }
        out[g.id][f.key] = val;
      }
    }
    return out;
  }

  let current = defaults(), draft, editing;
  function apply(data) {
    current = validate(data);
    for (const g of groups) {
      for (const f of g.fields) f.put(current[g.id][f.key]);
    }
    const {home,contact} = current;
    $('.wordmark').setAttribute('aria-label',home.name+', home');
    const title = home.name + ' | ' + home.tagline;
    $('meta[property="og:title"]').content = title;
    $('meta[name="description"]').content = home.introduction.replace(/\s+/g,' ');
    [$('#contact .email'),$('.cv-line a',cv)].forEach(a => {a.href='mailto:'+contact.email;});
    for (const selector of ['.contact-social .social-link','.contact-social .url-row a']) {
      $$(selector).forEach((a,i) => {a.href = i===0 ? contact.github : contact.linkedin;});
    }
    document.dispatchEvent(new Event('portfolio:copy'));
  }
  function message(text,bad=false) {
    notice.textContent = text;
    notice.classList.toggle('error',bad);
  }
  function display(id) {
    editing = groups.find(g => g.id===id) || groups[0];
    menu.value = editing.id;
    const help = document.createElement('p');
    help.textContent = editing.hint;
    fields.replaceChildren(help);
    editing.fields.forEach(f => {
      const label = document.createElement('label');
      label.append(f.label);
      const multiline = !f.kind && f.limit>140;
      const input = document.createElement(multiline?'textarea':'input');
      input.value = draft[editing.id][f.key];
      input.name = f.key;
      input.maxLength = f.limit;
      input.required = true;
      if (multiline) input.rows=clampRows(input.value.length);
      else input.type=f.kind||'text';
      input.addEventListener('input',() => {
        draft[editing.id][f.key] = input.value;
        message('');
      });
      label.append(input);
      fields.append(label);
    });
    fields.scrollTop = 0;
  }
  const clampRows = n => Math.min(7,Math.max(3,Math.ceil(n/56)));
  function download() {
    if (!form.reportValidity()) return;
    try {
      const text = JSON.stringify(validate(draft),null,2)+'\n';
      const url = URL.createObjectURL(new Blob([text],{type:'application/json;charset=utf-8'}));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'content.json';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),30000);
      message('Keep content.json to reload these words here or replace the website’s text file.');
    } catch (err) {message(err.message,true);}
  }
  menu.addEventListener('change',() => {message('');display(menu.value);});
  $('#load-text').addEventListener('click',()=>uploader.click());
  $('#download-text').addEventListener('click', download);
  $('#edit-close').addEventListener('click',()=>editor.close());
  uploader.addEventListener('change',async () => {
    const file = uploader.files[0];
    if (!file) return;
    try {
      if (file.size > 180000) throw Error('Choose the small content.json file from this editor.');
      draft = validate(JSON.parse(await file.text()));
      display(menu.value);
      message('Text loaded. Choose Preview changes to try it on the page.');
    } catch (err) {message(err instanceof SyntaxError?'That file isn’t valid JSON. Choose content.json.':err.message,true);}
    uploader.value='';
  });
  form.addEventListener('submit',e => {
    e.preventDefault();
    try {
      apply(draft);
      editor.close();
      document.dispatchEvent(new CustomEvent('portfolio:preview',{detail:editing.id}));
    } catch (err) { message(err.message,true); }
  });
  // No browser storage, account or publishing endpoint. The form is just
  // a view onto plain strings and validates imported data before use.
  let issue = '';
  const loaded = location.protocol === 'file:' ? Promise.resolve() :
    fetch('./content.json',{cache:'no-cache'}).then(r => {
      if (!r.ok) throw Error('Could not read content.json.');
      return r.json();
    }).then(data => {
      const valid = validate(data);
      if (JSON.stringify(valid)!==JSON.stringify(current)) apply(valid);
    }).catch(e => {issue = 'Using the original text. '+e.message;});
  async function edit() {
    await loaded;
    if (document.querySelector('dialog[open]')) return;
    draft = JSON.parse(JSON.stringify(current));
    display(editing?.id || 'home');
    message(issue,Boolean(issue));
    editor.showModal();
  }
  window.addEventListener('keydown',e => {
    if (e.key.toLowerCase()!=='e' || e.ctrlKey || e.altKey || e.metaKey || e.repeat ||
        e.target.isContentEditable || e.target.closest('input,textarea,select,dialog')) return;
    edit();
  });
  let previous = -Infinity;
  const mark = $('.wordmark');
  document.addEventListener('click',e => {
    if (!mark.contains(e.target) || !e.detail || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
      previous=-Infinity;
      return;
    }
    if (e.timeStamp-previous<470) {
      previous=-Infinity; e.preventDefault(); edit();
    } else previous=e.timeStamp;
  },true);
})();
