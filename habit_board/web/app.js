const $ = id => document.getElementById(id);
const form = $('editor');
const fields = form.elements;
const animals = [...'🐰🦊🐻🐱🐶🐼🐨🐯'];
const largeScreen = window.matchMedia('(min-width: 1200px)');
let state;
let revision;
let editing;
let signature;
let offset = 0;
let busy = false;
let polling;
let showWeek = false;
let selectedDay;
let activeChild;
let token = localStorage.getItem('habit-device') || '';

function el(tag, text, cls) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
async function api(operation, data = {}) {
  const response = await fetch('/api/' + operation, {
    method: 'POST', headers: {'Content-Type':'application/json', Authorization:'Bearer ' + token},
    body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('habit-device');
      token = '';
      state = null;
      signature = undefined;
      showWeek = false;
      $('pair').hidden = false;
      $('cards').replaceChildren();
      $('settings').hidden = true;
      $('profile').reset();
      $('profile').hidden = true;
      $('switchView').hidden = true;
    }
    throw new Error(result.error || '保存先との通信を確認してください。');
  }
  return result;
}
function run(fn) {
  return async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    try { await polling; await fn(); }
    catch (error) { $('status').textContent = error.message; }
    finally { busy = false; }
  };
}
$('pair').onsubmit = run(async () => {
  const result = await api('pair', {code:$('pair').elements.code.value.trim()});
  token = result.token;
  localStorage.setItem('habit-device', token);
  $('pair').reset();
  await refresh();
});

const names = ['うさぎ','きつね','くま','ねこ','いぬ','パンダ','コアラ','とら'];
const daysJa = ['げつ','か','すい','もく','きん','ど','にち'];
const paths = {
  'じゆう':'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M8 14q4 4 8 0 M9 9h.5 M15 9h.5',
  'べんきょう':'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2Z M8 7h7 M8 11h5',
  'ごはん':'M3 11h18a9 9 0 0 1-18 0Z M8 7l1-3 M12 7l1-3 M16 7l1-3',
  'おふろ':'M3 12h18v3a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5Z M6 12V6a2 2 0 0 1 4 0',
  'ならいごと':'M12 14a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z M8.5 12.5 7 21l5-3 5 3-1.5-8.5',
  'あしたのじゅんび':'M6 8a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v12H6Z M9 4V3h6v1 M9 13h6 M9 16h6',
  'ねるじゅんび':'M5 19L15 9 M14 4h6v5h-6Z M17 4v5'
};
let category;
let overviewOpen = true;
let profileVersion;
let profileChild;
const avatarLabels = {bird:'シマエナガ',panda:'レッサーパンダ',dino:'ティラノサウルス',octopus:'メンダコ',shrimp:'エビフライ'};
function childName(id) {
  return state.profiles[id]?.nickname || '以前の予定（'+(names[animals.indexOf(id)] || '名前未設定')+'）';
}
function illustration(key) {
  const img = document.createElement('img');
  img.src = '/avatars/'+key+'.png';
  img.alt = '';
  return img;
}
for (const [key,name] of Object.entries(avatarLabels)) {
  const label = el('label','','avatar-choice');
  const radio = document.createElement('input');
  radio.type = 'radio'; radio.name = 'avatar'; radio.value = key; radio.required = true;
  label.append(radio,illustration(key),el('span',name));
  $('avatars').append(label);
}
function openProfile(id) {
  profileChild = id;
  const profile = state.profiles[id];
  const editor = $('profile');
  editor.reset();
  editor.hidden = false;
  editor.elements.nickname.value = profile?.nickname || '';
  editor.elements.color.value = profile?.color || 'orange';
  if (profile?.avatar) editor.elements.avatar.value = profile.avatar;
  $('profileTitle').textContent = id ? 'こどもの設定' : 'こどもを登録';
  $('saveProfile').textContent = id ? '変更を保存' : '登録する';
  profileVersion = state.version;
  switchPage(showWeek);
  editor.elements.nickname.focus();
}
function dismissProfile() {
  $('profile').hidden = true;
  switchPage(showWeek);
}
$('newChild').onclick = () => openProfile(null);
$('editChild').onclick = () => openProfile($('child').value);
$('cancelProfile').onclick = dismissProfile;
$('profile').onsubmit = run(async () => {
  const payload = Object.fromEntries(new FormData($('profile')));
  if (!payload.nickname.trim()) throw Error('よび名を入力してね。');
  const result = await api(profileChild ? 'profile' : 'register',{...payload,animal:profileChild,version:profileVersion});
  activeChild = result.animal;
  dismissProfile();
  await refresh();
  $('child').value = result.animal;
  closeEditor();
  switchPage(true);
  renderWeek();
});
function parts(title) {
  if (title.startsWith('べんきょう｜')) return ['べんきょう',title.substring('べんきょう｜'.length)];
  if (/しゅくだい|宿題|ドリル|かんじ|勉強/.test(title)) return ['べんきょう',title];
  return [title,''];
}
function displayTitle(row) { return parts(row.title).filter(Boolean).join('　'); }
function range(row) { return row.start + (row.end ? ' 〜 ' + row.end : ''); }
function dayRows(day) { return state.plan.filter(r => r.animal === $('child').value && r.weekday === day); }
function timeText(n) { return String(Math.floor(n/60)).padStart(2,'0') + ':' + String(n%60).padStart(2,'0'); }
function switchPage(weekly) {
  showWeek = weekly;
  $('cards').hidden = showWeek || !$('profile').hidden;
  $('settings').hidden = !showWeek || !$('profile').hidden;
  $('switchView').hidden = !Object.keys(state.profiles).length || !$('profile').hidden;
  $('switchView').textContent = showWeek ? 'きょうにもどる' : 'しゅうかん';
  document.body.classList.toggle('weekly',showWeek);
  if (showWeek) $('headline').textContent = '1しゅうかんの パターン';
}
$('switchView').onclick = () => {
  $('status').textContent = '';
  overviewOpen = true;
  closeEditor();
  switchPage(!showWeek);
  if (showWeek) renderWeek();
};
$('child').onchange = () => { closeEditor(); renderWeek(); };
$('copy').onclick = run(async () => {
  const days = selectedDay < 5 ? [0,1,2,3,4] : [5,6];
  if (!confirm(daysJa[selectedDay] + 'ようびの予定で、' + (selectedDay < 5 ? 'ほかの平日' : 'もう一方の土日') + 'の予定を置きかえますか？')) return;
  await api('copy', {version:state.version, source:selectedDay, days, animal:$('child').value, replace:true});
  await refresh();
  $('status').textContent = 'コピーしたよ！';
});
for (const key of Object.keys(paths)) {
  const btn = el('button','');
  btn.append(svgIcon(key),el('span',key));
  btn.onclick = () => openEditor(null,key);
  $('palette').append(btn);
}
const timeStep = 10;
const lastStart = 1440 - timeStep;
function setTimes(select,start,end,value) {
  select.replaceChildren();
  const values = new Set([value]);
  for (let n=start; n<=end; n+=timeStep) values.add(timeText(n));
  for (const text of [...values].sort()) select.add(new Option(text,text));
  select.value = value;
}
function openEditor(row,key) {
  form.reset();
  form.hidden = false;
  $('palette').hidden = true;
  editing = row;
  revision = state.version;
  category = key;
  const last = dayRows(selectedDay).at(-1);
  const start = row ? minutes(row.start) : Math.min(lastStart,Math.ceil(minutes(last?.end || last?.start || '16:00')/timeStep)*timeStep);
  setTimes(fields.start,0,lastStart,timeText(start));
  setTimes(fields.end,timeStep,1440,row?.end || timeText(Math.min(1440,start+30)));
  fields.start.dataset.last = fields.start.value;
  fields.title.value = row ? parts(row.title)[1] : '';
  fields.focus.value = row?.focus ?? fields.focus.defaultValue;
  fields.rest.value = row?.rest ?? fields.rest.defaultValue;
  $('editingTitle').textContent = key;
  $('subtitle').hidden = key !== 'べんきょう';
  $('remove').hidden = !row;
  $('cancel').hidden = false;
  form.scrollIntoView({block:'nearest'});
}
fields.start.onchange = () => {
  const duration = Math.max(timeStep,minutes(fields.end.value)-minutes(fields.start.dataset.last));
  const start = Math.min(minutes(fields.start.value),1440-duration);
  setTimes(fields.start,0,lastStart,timeText(start));
  setTimes(fields.end,timeStep,1440,timeText(start+duration));
  fields.start.dataset.last = fields.start.value;
};
for (const select of [fields.start,fields.end]) {
  const steps = el('div','','steppers');
  for (const change of [-timeStep,timeStep]) {
    const btn = el('button',(change < 0 ? '−' : '＋') + timeStep + 'ふん','secondary');
    btn.type = 'button';
    btn.onclick = () => {
      const limit = select === fields.start ? lastStart : 1440;
      const start = select === fields.start ? 0 : minutes(fields.start.value)+timeStep;
      const value = Math.min(limit,Math.max(start,minutes(select.value)+change));
      setTimes(select,select === fields.start ? 0 : timeStep,limit,timeText(value));
      select.dispatchEvent(new Event('change'));
    };
    steps.append(btn);
  }
  select.parentElement.after(steps);
}
function closeEditor() { form.hidden = true; $('palette').hidden = false; }
$('cancel').onclick = closeEditor;
$('remove').onclick = run(async () => {
  if (!editing || !confirm('この予定をパターンから外しますか？')) return;
  await api('archive',{id:editing.id,version:revision});
  closeEditor();
  await refresh();
});
form.onsubmit = run(async () => {
  if (minutes(fields.end.value) <= minutes(fields.start.value)) throw Error('おわりは、はじまりよりあとにしてね。');
  const sub = category === 'べんきょう' ? fields.title.value.trim() : '';
  await api('save',{title:sub ? category+'｜'+sub : category, start:fields.start.value,end:fields.end.value,
    animal:$('child').value,days:[selectedDay],version:revision,id:editing?.id,
    focus:Number(fields.focus.value),rest:Number(fields.rest.value)});
  closeEditor();
  await refresh();
  $('status').textContent = 'よていを ほぞんしたよ。';
});

function clock() {
  const now = Math.floor((Date.now() + offset) / 1000);
  if (state) $('tvclock').textContent = timeText(Math.floor((now-state.midnight)/60)%1440);
  for (const timer of document.querySelectorAll('[data-until]')) {
    const seconds = Math.max(0, Number(timer.dataset.until) - now);
    timer.textContent = seconds ? Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0') : '時間だよ';
  }
  for (const meter of document.querySelectorAll('progress[data-end]')) {
    const minutes = (now - state.midnight) / 60;
    const left = Math.max(0, Math.ceil(Number(meter.dataset.end) - minutes));
    meter.value = Math.max(0, Math.min(meter.max, minutes - Number(meter.dataset.start)));
    meter.nextSibling.textContent = minutes < Number(meter.dataset.start) ? timeText(Number(meter.dataset.start)) + ' から はじめよう'
      : left ? 'おわりまで あと ' + left + 'ふん' : 'おわりの時間だよ';
  }
}
function minutes(time) {
  const [h,m] = time.split(':').map(Number);
  return h * 60 + m;
}
function svgIcon(label) {
  const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
  icon.setAttribute('viewBox','0 0 24 24');
  icon.setAttribute('aria-hidden','true');
  const shape = document.createElementNS(icon.namespaceURI,'path');
  shape.setAttribute('d',label === 'avatar' ? 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M4 21v-2a8 6 0 0 1 16 0v2Z' : paths[label] || paths['じゆう']);
  icon.append(shape);
  return icon;
}
function activityHeading(title) {
  const [category,sub] = parts(title);
  const wrap = el('div','','activity');
  const icon = svgIcon(category);
  const text = el('div','');
  text.append(el('h2',category));
  if (sub) text.append(el('strong',sub));
  wrap.append(icon,text);
  return wrap;
}
function timeline(rows, current, remaining) {
  const section = el('section','','timeline');
  const heading = el('h3','ねるまでに');
  heading.append(el('small','あと ' + remaining + ' こ'));
  section.append(heading);
  const list = el('ol','');
  for (const row of rows) {
    const active = row.id === current?.id;
    const done = row.mode === 'done';
    const item = el('li','', active ? 'current' : done ? 'finished' : '');
    item.append(el('b',done ? '✓' : active ? '▶' : '○'), svgIcon(parts(row.title)[0]), el('span',displayTitle(row)), el('small',active ? 'いまここ' : row.start));
    list.append(item);
  }
  const sleep = el('li','','bed');
  sleep.append(el('b','☾'),el('span','おやすみ'),el('small',rows.at(-1)?.end || ''));
  list.append(sleep);
  section.append(list);
  return section;
}
function renderCards() {
  const oldFocus = document.activeElement.dataset.action;
  const oldAnimal = document.activeElement.dataset.animal;
  const panel = $('cards');
  panel.replaceChildren();
  const present = Object.keys(state.profiles);
  if (!present.length) {
    const empty = el('section','','onboard');
    empty.append(el('h2','こどもはまだ登録されていません'));
    empty.append(el('p','よび名と、すきな絵をえらんでね。'));
    const add = el('button','こどもを登録');
    add.onclick = () => openProfile(null);
    empty.append(add);
    panel.append(empty);
  }
  if (!present.includes(activeChild)) activeChild = present[0];
  if (present.length > 1) {
    const picker = el('nav','','siblings');
    picker.setAttribute('aria-label','こどものきりかえ');
    for (const animal of present) {
      const button = el('button',childName(animal),'secondary');
      if (state.profiles[animal].avatar) button.prepend(illustration(state.profiles[animal].avatar));
      button.dataset.action = 'pick-'+animal;
      button.setAttribute('aria-pressed',String(animal === activeChild));
      button.onclick = () => { activeChild = animal; renderCards(); };
      picker.append(button);
    }
    panel.append(picker);
  }
  for (const animal of present.filter(a => a === activeChild)) {
    const child = el('section','','child-board');
    const badge = el('h2',childName(animal));
    child.dataset.color = state.profiles?.[animal]?.color || 'orange';
    const key = state.profiles[animal]?.avatar;
    const avatar = key ? illustration(key) : svgIcon('avatar');
    avatar.classList.add('avatar');
    badge.prepend(avatar);
    badge.append(el('small','★ シール ' + (state.stickers[animal] || 0) + ' 枚'));
    child.append(badge);
    const card = el('article','','now-card');
    const rows = state.rows.filter(r => r.animal === animal);
    const pending = rows.filter(r => r.mode !== 'done');
    const task = pending.find(r => r.mode !== 'ready') || pending[0];
    const next = pending.find(r => r !== task);
    if (largeScreen.matches) $('headline').textContent = 'ねるまでに あと '+pending.length+' こ';
    if (task) {
      const top = el('div','','card-top');
      top.append(el('strong','いま'),el('small',task.start + (task.end ? ' 〜 ' + task.end : '')));
      card.append(top, activityHeading(task.title));
      if (task.end) {
        const meter = document.createElement('progress');
        meter.setAttribute('aria-label','予定の経過');
        meter.dataset.start = minutes(task.start);
        meter.dataset.end = minutes(task.end);
        meter.max = minutes(task.end) - minutes(task.start);
        card.append(meter, el('small','','remaining'));
      }
      if (task.until) {
        card.append(el('small',task.mode === 'focus' ? '集中タイム' : '休けいタイム'));
        const timer = el('p','','timer');
        timer.dataset.until = task.until;
        card.append(timer);
      }

      const day = state.date;
      for (const [mode,label] of [['focus','はじめる'],['rest','休けい'],['done','できた！']]) {
        if (mode === task.mode || (mode === 'rest' && task.mode === 'ready')) continue;
        const button = el('button',mode === 'focus' && task.mode === 'rest' ? '集中にもどる' : label,
                          mode === 'done' ? 'complete' : 'timer-control');
        button.dataset.action = task.id + '-' + mode;
        button.dataset.animal = animal;
        button.onclick = run(async () => {
          await api('act', {id:task.id, date:day, mode, sequence:task.sequence});
          await refresh();
          if (mode === 'done') $('status').textContent = childName(animal) + ' にシールが1枚！';
        });
        card.append(button);
      }
    } else {
      card.append(el('div','☾','sleep-icon'),el('h2',rows.length ? 'ぜんぶできた！' : '今日は予定なし'));
      if (rows.length) card.append(el('p','おやすみなさい'));
    }
    child.append(card);
    if (next) {
      const upcoming = el('aside','','upcoming');
      upcoming.append(el('h3','つぎは'));
      for (const row of pending.filter(r => r !== task).slice(0,2)) {
        const item = el('div','');
        item.append(svgIcon(parts(row.title)[0]),el('small',range(row)),el('strong',displayTitle(row)));
        upcoming.append(item);
      }
      child.append(upcoming);
    }
    child.append(timeline(rows,task,pending.length));
    panel.append(child);
  }
  clock();
  const buttons = [...panel.querySelectorAll('button')];
  if (oldFocus || (largeScreen.matches && document.activeElement === document.body)) {
    (buttons.find(b => b.dataset.action === oldFocus) || buttons.find(b => b.dataset.animal === oldAnimal) || buttons[0])?.focus();
  }
}
function renderWeek() {
  const week = $('week');
  week.replaceChildren();
  $('tabs').replaceChildren();
  const previous = $('child').value;
  $('child').replaceChildren(...Object.keys(state.profiles).map(id => new Option(childName(id),id)));
  if (state.profiles[previous]) $('child').value = previous;
  const overview = $('overview');
  overview.replaceChildren();
  $('settings').classList.toggle('overview-open',overviewOpen);
  const grid = el('div','','week-grid');
  for (let index=0;index<7;index++) {
    const rows = dayRows(index);
    const choose = () => {
      selectedDay = index; overviewOpen = false; closeEditor(); renderWeek();
    };
    const col = el('button','','day-column');
    col.classList.toggle('today',index === state.weekday);
    col.append(el('b',daysJa[index]+(index === state.weekday ? '・きょう' : '')));
    for (const row of rows) {
      const block = el('span','', parts(row.title)[0] === 'ならいごと' ? 'lesson block' : 'block');
      block.append(el('strong',displayTitle(row)),el('small',range(row)));
      col.append(block);
    }
    col.append(el('small','☾ '+(rows.at(-1)?.end || '—'),'bedtime'));
    col.onclick = choose;
    grid.append(col);
    const tab = el('button',daysJa[index].slice(0,1));
    tab.setAttribute('aria-label',daysJa[index]+'ようび');
    tab.setAttribute('aria-pressed',String(index === selectedDay));
    tab.classList.toggle('has-lesson',rows.some(r => r.title === 'ならいごと'));
    tab.onclick = choose;
    $('tabs').append(tab);
  }
  const modes = el('div','','modes');
  const morning = el('button','あさ','secondary');
  morning.disabled = true;
  modes.append(morning,el('span','よる'));
  const footer = el('div','','week-footer');
  const review = el('button','おうちのひとに みてもらう');
  review.onclick = run(async () => {
    await api('review',{animal:$('child').value});
    $('status').textContent = 'おうちの端末に おしらせしたよ。';
  });
  footer.append(el('small','水色：ならいごと　 白：そのほか'),review);
  overview.append(modes,grid,footer);
  const back = el('button','週の一覧へ','week-back secondary');
  back.onclick = () => { overviewOpen = true; closeEditor(); renderWeek(); };
  week.append(back);
  const rows = dayRows(selectedDay);
  $('copy').textContent = selectedDay < 5 ? 'へいじつに コピー' : 'どにちに コピー';
  $('copy').disabled = !rows.length;
  for (const row of rows) {
    const button = el('button','','week-row');
    const label = parts(row.title)[0];
    const overlaps = rows.some(r => r.id !== row.id && r.start < row.end && row.start < r.end);
    button.append(el('small',range(row)),svgIcon(label),el('strong',displayTitle(row)),el('span',overlaps ? '時間がかさなるよ' : 'なおす'));
    button.onclick = () => openEditor(row,label);
    week.append(button);
  }
  week.append(el('p','☾　おやすみ　'+(rows.at(-1)?.end || '—'),'bedtime'));
  $('palette').hidden = !form.hidden;
}

async function refresh() {
  const fresh = await api('view');
  const first = !state;
  const planChanged = first || state.version !== fresh.version;
  offset = fresh.now * 1000 - Date.now();
  state = fresh;
  if (state.notice && sessionStorage.getItem('notice') !== String(state.notice.serial)) {
    $('status').textContent = childName(state.notice.animal)+' の週間予定を確認してね。';
    sessionStorage.setItem('notice',String(state.notice.serial));
    // On the TV the notice floats over the board, so let it fade after a while.
    if (largeScreen.matches) {
      const text = $('status').textContent;
      setTimeout(() => { if ($('status').textContent === text) $('status').textContent = ''; }, 20000);
    }
  }
  const [,month,day] = state.date.split('-');
  $('date').textContent = Number(month)+'がつ '+Number(day)+'にち（'+daysJa[state.weekday]+'）';
  document.body.classList.toggle('tv',largeScreen.matches);
  $('tvclock').hidden = !largeScreen.matches;
  $('pair').hidden = true;
  $('deviceCode').hidden = state.role !== 'parent';
  if (first) selectedDay = state.weekday;
  if (!showWeek && !largeScreen.matches) $('headline').textContent = 'こんばんは！';
  switchPage(showWeek);
  const key = JSON.stringify([largeScreen.matches,state.date,state.rows,state.stickers,state.profiles]);
  if (key !== signature) { renderCards(); signature = key; }
  if (planChanged) {
    renderWeek();
    if (!first && !form.hidden && revision !== state.version) {
      $('cancel').hidden = false;
      $('status').textContent = '予定が更新されました。編集する予定を選び直してください。';
    }
  }
}
// Remote-control D-pad: move focus between visible buttons anywhere on the page.
document.addEventListener('keydown', event => {
  const keys = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
  const dir = keys[event.key];
  if (!dir || ['INPUT','SELECT','TEXTAREA'].includes(event.target.tagName)) return;
  const visible = [...document.querySelectorAll('main button')].filter(b => !b.disabled && b.getClientRects().length);
  if (event.target.tagName !== 'BUTTON') {
    const first = visible.find(b => $('cards').contains(b)) || visible[0];
    if (first) { event.preventDefault(); first.focus(); }
    return;
  }
  const center = button => {
    const rect = button.getBoundingClientRect();
    return [rect.left + rect.width/2, rect.top + rect.height/2];
  };
  const [x,y] = center(event.target);
  let best, min = Infinity;
  for (const button of visible) {
    const [bx,by] = center(button);
    const forward = (bx-x)*dir[0] + (by-y)*dir[1];
    const sideways = Math.abs((by-y)*dir[0] + (bx-x)*dir[1]);
    if (forward > 2 && forward + 4*sideways < min) {
      best = button;
      min = forward + 4*sideways;
    }
  }
  if (best) { event.preventDefault(); best.focus(); best.scrollIntoView({block:'nearest'}); }
});
async function poll() {
  if (!token || busy || polling) return;
  polling = refresh();
  try {
    await polling;
    if ($('status').dataset.offline) {
      $('status').textContent = '';
      delete $('status').dataset.offline;
    }
  } catch {
    $('status').textContent = '接続を確認中です。';
    $('status').dataset.offline = '1';
  } finally { polling = undefined; }
}
$('issueCode').onclick = run(async () => {
  const result = await api('issue-code');
  $('issuedCode').textContent = result.code.replace(/(\d{4})(?=\d)/g,'$1 ') + '（15分間・1回だけ）';
  clearTimeout(issuedTimer);
  issuedTimer = setTimeout(() => { $('issuedCode').textContent = ''; }, 15*60*1000);
});
let issuedTimer;

// open-board.ps1 on the host PC passes a single-use secret in the fragment, which is never sent in requests.
const launch = new URLSearchParams(location.hash.slice(1)).get('launch');
if (launch) history.replaceState(null,'',location.pathname+location.search);
async function start() {
  if (launch) {
    // Always consume the secret; the server keeps a working editing token and replaces others.
    try {
      token = (await api('launch',{secret:launch})).token;
      localStorage.setItem('habit-device', token);
      sessionStorage.removeItem('habit-qr-pending');
    } catch (error) { $('status').textContent = error.message; }
  }
  $('pair').hidden = Boolean(token);
  await poll();
  setInterval(poll, 2500);
}
$('pair').hidden = true;
start();
setInterval(clock, 500);
