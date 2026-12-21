(() => {
'use strict';
const C = window.APP_CONFIG || {};
const $ = id => document.getElementById(id);
const TZ = 'Asia/Dhaka';
const BNS = '০১২৩৪৫৬৭৮৯';
const bn = n => String(n == null ? '' : n).replace(/\d/g, d => BNS[d]);
const toEn = s => String(s == null ? '' : s).replace(/[০-৯]/g, c => String(c.charCodeAt(0) - 0x09E6));
const store = {
  get(k, d) { try { const v = localStorage.getItem('bd_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('bd_' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('bd_' + k); } catch (e) {} },
};
const S = {
  donors: [], people: [], byPhone: new Map(), donorPhones: new Set(), staff: [], gap: 120, certEvery: 5, loadedAt: 0,
  sGroup: '', eGroup: '', sel: null, selP: null, extra: {}, busy: false, block: '',
  mgr: store.get('mgr', null), med: store.get('med', null), sameMed: store.get('sameMed', true), askedPin: false,
};

/* ---------- ছোট সহায়ক ---------- */
function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  kids.flat().forEach(c => { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); });
  return e;
}
const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const dmy = s => s ? s.split('-').reverse().join('/') : '';
function dayDiff(a, b) {
  const f = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((f(b) - f(a)) / 864e5);
}
function ago(days) {
  if (days === null) return 'রেকর্ড নেই';
  if (days < 1) return 'আজ';
  if (days < 30) return bn(days) + ' দিন আগে';
  if (days < 365) return bn(Math.floor(days / 30)) + ' মাস আগে';
  return bn(Math.floor(days / 365)) + ' বছর আগে';
}
function normPhone(p) {
  let s = toEn(p).replace(/\D/g, '');
  if (s.indexOf('880') === 0) s = '0' + s.slice(3);
  if (s.length === 10 && s[0] === '1') s = '0' + s;
  return s;
}
const validPhone = s => /^01[3-9]\d{8}$/.test(s);
const validLink = l => /^https:\/\//.test(l || '') && !/PASTE/i.test(l);
function status(d) {
  const days = d.last ? dayDiff(d.last, todayStr()) : null;
  const available = days === null || days >= S.gap;
  return { days, available, left: available ? 0 : S.gap - days };
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = el('textarea', { readonly: true, class: 'offscreen' });
    ta.value = t; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
    ta.remove(); return ok;
  }
}
function flash(btn, text, back) { btn.textContent = text; setTimeout(() => { btn.textContent = back; }, 1500); }
const groupBn = g => String(g).replace('+', '(+ve)').replace('-', '(-ve)');

/* ---------- নাম মেলানো (বাংলা/English, ছোট-বড় হাত, অংশ, বানান-ভুল সহনশীল) ---------- */
const skelWord = w => /^[a-z]+$/.test(w) ? w.replace(/[aeiouhwy]/g, '').replace(/(.)\1+/g, '$1') : '';
const tokens = q => String(q || '').toLowerCase().replace(/[.,()]/g, ' ').split(/\s+/).filter(Boolean);
function prepNames(o, names) {
  o.lname = names.filter(Boolean).join(' ').toLowerCase().replace(/[.,()]/g, ' ');
  o.sk = o.lname.split(/\s+/).map(skelWord).filter(x => x.length >= 2);
  return o;
}
/** 0 = সরাসরি মিল, 1 = উচ্চারণ-মিল (rakib ≈ রাকিব/Rakeeb), -1 = মেলেনি */
function score(o, q) {
  q = String(q || '').trim();
  if (!q) return 0;
  if (/^[\d০-৯\s+-]+$/.test(q)) {
    const dg = toEn(q).replace(/\D/g, '');
    return dg.length >= 3 && o.phones.some(p => p.indexOf(dg) >= 0) ? 0 : -1;
  }
  let worst = 0;
  for (const t of tokens(q)) {
    if (o.lname.indexOf(t) >= 0) continue;
    const st = skelWord(t);
    if (st.length >= 2 && o.sk.some(w => w.indexOf(st) >= 0)) { worst = 1; continue; }
    return -1;
  }
  return worst;
}

/* ---------- API ---------- */
async function http(url, opts) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 25000);
  try {
    const r = await fetch(url, Object.assign({ signal: ctl.signal, redirect: 'follow', cache: 'no-store' }, opts));
    return await r.json();
  } finally { clearTimeout(t); }
}
const apiReady = () => /^https:\/\//.test(C.API_URL || '') && !/PASTE/.test(C.API_URL);
const apiGet = a => http(C.API_URL + '?action=' + a + '&_=' + Date.now());
const apiPost = body => http(C.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });

function setDonors(data) {
  S.donors = (data.donors || []).map(d => { d.phones = d.phones || []; return prepNames(d, [d.name].concat(d.alts || [])); });
  S.donorPhones = new Set(); S.donors.forEach(d => d.phones.forEach(p => S.donorPhones.add(p)));
  S.staff = data.staff || S.staff || [];
  S.gap = data.gap || 120; S.certEvery = data.certEvery || 5; S.loadedAt = data.t || Date.now();
  renderSearch();
}
function setPeople(list) {
  S.people = (list || []).map(x => prepNames({ phones: x.p || [], name: x.n || '', en: x.e || '', faculty: x.f || '', level: x.l || '', room: x.r || '', session: x.s || '' }, [x.n, x.e]));
  S.byPhone = new Map(); S.people.forEach(o => o.phones.forEach(p => S.byPhone.set(p, o)));
  renderSearch();
}
const infoFor = d => { for (const p of d.phones) { const o = S.byPhone.get(p); if (o) return o; } return null; };

function setFresh(ok) {
  const t = new Date(S.loadedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  $('fresh').textContent = ok ? '✓ ' + t : '⚠ অফলাইন · ' + t;
}
async function loadDonors(force) {
  const cached = store.get('donors', null);
  if (cached && !S.donors.length) { setDonors(cached); setFresh(false); }
  if (!apiReady()) { $('cfgErr').hidden = false; return; }
  if (!force && cached && Date.now() - cached.t < 30000) { setFresh(true); return; }
  try {
    const r = await apiGet('donors');
    if (!r.ok) throw new Error(r.error || 'error');
    const data = { t: Date.now(), donors: r.donors, gap: r.gap, certEvery: r.certEvery, staff: r.staff || [] };
    store.set('donors', data); setDonors(data); setFresh(true);
  } catch (e) {
    if (S.donors.length) setFresh(false);
    else $('results').replaceChildren(el('div', { class: 'notice err', text: 'তালিকা লোড হয়নি। ইন্টারনেট দেখে ↻ চাপুন।' }));
  }
}
/** PIN-সুরক্ষিত তথ্য (সবার অনুষদ/লেভেল/রুম + সার্ভের তালিকা)। */
async function fetchPeople(pin) {
  try {
    const r = await apiPost({ action: 'people', pin: pin });
    if (!r.ok) return { ok: false, pin: r.code === 'pin', msg: r.error };
    store.set('people', { t: Date.now(), list: r.people });
    setPeople(r.people);
    return { ok: true };
  } catch (e) { return { ok: false, msg: 'ইন্টারনেট সমস্যা' }; }
}
function ensurePin() {
  const have = store.get('pin', '');
  if (have) return Promise.resolve(have);
  return new Promise(resolve => {
    const m = $('pinModal');
    m.hidden = false; $('pinErr').textContent = ''; $('pinIn').value = ''; $('pinIn').focus();
    const close = v => { m.hidden = true; $('pinOk').onclick = null; $('pinCancel').onclick = null; $('pinIn').onkeydown = null; resolve(v); };
    const ok = async () => {
      const v = $('pinIn').value.trim();
      if (!v) return;
      $('pinOk').disabled = true;
      const r = await fetchPeople(v);
      $('pinOk').disabled = false;
      if (r.ok) { store.set('pin', v); close(v); } else $('pinErr').textContent = r.pin ? 'PIN ভুল' : (r.msg || 'সমস্যা হয়েছে');
    };
    $('pinOk').onclick = ok;
    $('pinCancel').onclick = () => close(null);
    $('pinIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
  });
}

/* ---------- চিপ / ট্যাব ---------- */
function mkChips(id, items, onPick) {
  const box = $(id);
  box.replaceChildren(...items.map(g => el('button', { type: 'button', class: 'chip', 'data-g': g, text: g })));
  box.addEventListener('click', e => { const g = e.target.dataset && e.target.dataset.g; if (g) onPick(g); });
}
const markChips = (id, g) => document.querySelectorAll('#' + id + ' .chip').forEach(c => c.classList.toggle('on', c.dataset.g === g));
function showTab(name) {
  $('tab-search').hidden = name !== 'search';
  $('tab-entry').hidden = name !== 'entry';
  $('navSearch').classList.toggle('on', name === 'search');
  $('navEntry').classList.toggle('on', name === 'entry');
  if (name === 'entry') {
    applyCalled();
    if (!store.get('pin', '') && !S.askedPin) { S.askedPin = true; ensurePin(); }
  }
}

/* ---------- খোঁজা ---------- */
function markCalled(name, phone, group, id) {
  store.set('called', { id: id || phone, name: name, phone: phone, group: group || '', t: Date.now() });
  updateDot();
}
function getCalled() {
  const c = store.get('called', null);
  if (c && Date.now() - c.t > 12 * 3600 * 1000) { store.del('called'); return null; }
  return c;
}
function updateDot() { $('dot').hidden = !getCalled(); }

function callRow(phone, name, group, id) {
  return el('div', { class: 'callrow' },
    el('span', { class: 'num', text: phone }),
    el('a', { class: 'btn call', href: 'tel:' + phone, onclick: () => markCalled(name, phone, group, id), text: '📞 কল' }),
    el('button', { type: 'button', class: 'btn ghost', text: 'কপি', onclick: async e => {
      const b = e.currentTarget; markCalled(name, phone, group, id);
      flash(b, (await copyText(phone)) ? '✓' : '✗', 'কপি');
    } }));
}
const infoLine = o => o ? [o.faculty, o.level, o.room ? bn(o.room) : ''].filter(Boolean).join(' · ') : '';

function donorCard(d, waiting) {
  const st = status(d), o = infoFor(d);
  const sub = bn(d.count) + ' বার · শেষ: ' + (d.last ? ago(st.days) + ' (' + dmy(d.last) + ')' : 'রেকর্ড নেই') +
    (waiting ? ' · ' + bn(st.left) + ' দিন পরে available' : '');
  const phone = d.phones[0];
  const more = d.phones.length > 1 && el('details', null, el('summary', { text: 'আরও ' + bn(d.phones.length - 1) + 'টি নম্বর' }),
    d.phones.slice(1).map(p => callRow(p, d.name, d.group, d.id)));
  return el('div', { class: 'card' + (waiting ? ' rest' : '') },
    el('div', { class: 'row' }, el('div', null, el('div', { class: 'name', text: d.name }), el('div', { class: 'sub', text: sub }),
      infoLine(o) && el('div', { class: 'sub', text: infoLine(o) })), el('span', { class: 'badge', text: d.group })),
    phone ? callRow(phone, d.name, d.group, d.id) : el('div', { class: 'sub', text: 'ফোন নম্বর নেই' }), more);
}
function personCard(o) {
  const phone = o.phones[0];
  return el('div', { class: 'card' },
    el('div', { class: 'row' }, el('div', null, el('div', { class: 'name', text: o.name }), el('div', { class: 'sub', text: infoLine(o) || 'সার্ভে' })),
      el('span', { class: 'badge none', text: 'কখনো দেননি' })),
    phone && callRow(phone, o.name, '', phone));
}
function renderSearch() {
  const q = $('q').value.trim(), g = S.sGroup, inc = $('incSurvey').checked;
  const box = $('results');
  if (!g && !q) { box.replaceChildren(el('div', { class: 'empty', text: 'রক্তের গ্রুপ বাছুন' })); return; }
  const list = S.donors.map(d => ({ d, sc: score(d, q) })).filter(x => x.sc >= 0 && (!g || x.d.group === g));
  const avail = [], wait = [];
  list.forEach(x => { const st = status(x.d); (st.available ? avail : wait).push({ d: x.d, st, sc: x.sc }); });
  avail.sort((a, b) => a.sc - b.sc || (b.st.days === null ? 1e9 : b.st.days) - (a.st.days === null ? 1e9 : a.st.days));
  wait.sort((a, b) => a.sc - b.sc || a.st.left - b.st.left);
  const out = [el('h3', { text: '✅ Available (' + bn(avail.length) + ' জন)' })];
  if (avail.length) avail.slice(0, 80).forEach(x => out.push(donorCard(x.d, false)));
  else out.push(el('div', { class: 'empty', text: 'এখন কেউ available নেই' }));
  if (wait.length) out.push(el('details', null, el('summary', { text: '⏳ এখনো available নয় (' + bn(wait.length) + ' জন)' }), wait.slice(0, 80).map(x => donorCard(x.d, true))));
  if (inc) {
    if (!S.people.length) out.push(el('div', { class: 'notice', text: 'সার্ভের তথ্য এখনো লোড হয়নি। PIN দিয়ে চালু করুন বা একটু পরে ↻ চাপুন।' }));
    else {
      const sv = S.people.filter(o => !o.phones.some(p => S.donorPhones.has(p)) && score(o, q) >= 0)
        .sort((a, b) => score(a, q) - score(b, q) || a.name.localeCompare(b.name));
      if (sv.length) {
        const title = g ? '👤 গ্রুপ জানা নেই — সার্ভের, যারা কখনো দেননি (' + bn(sv.length) + ' জন)' : '👤 সার্ভের, যারা কখনো দেননি (' + bn(sv.length) + ' জন)';
        const cards = sv.slice(0, 60).map(personCard);
        if (sv.length > 60) cards.push(el('div', { class: 'sub', text: 'আরও ' + bn(sv.length - 60) + ' জন আছে — নাম লিখে খুঁজুন।' }));
        out.push(g ? el('details', null, el('summary', { text: title }), cards) : el('div', null, el('h3', { text: title }), cards));
      }
    }
  }
  box.replaceChildren(...out);
}

/* ---------- এন্ট্রি: নির্বাচন ও অটোফিল ---------- */
function setGroup(g) { S.eGroup = g || ''; markChips('eChips', S.eGroup); }
function clearSel() { S.sel = null; S.selP = null; $('selInfo').hidden = true; }
function candidates(q) {
  const out = [];
  S.donors.forEach(d => { const sc = score(d, q); if (sc >= 0) out.push({ donor: d, sc }); });
  S.people.forEach(o => { if (o.phones.some(p => S.donorPhones.has(p))) return; const sc = score(o, q); if (sc >= 0) out.push({ person: o, sc }); });
  const nm = c => (c.donor || c.person).name;
  out.sort((a, b) => a.sc - b.sc || (a.donor ? 0 : 1) - (b.donor ? 0 : 1) || nm(a).localeCompare(nm(b)));
  return out.slice(0, 8);
}
function selectCandidate(c) {
  const d = c.donor || null, o = c.person || (d ? infoFor(d) : null);
  S.sel = d; S.selP = o;
  $('f_name').value = d ? d.name : o.name;
  $('f_phone').value = (d && d.phones[0]) || (o && o.phones[0]) || '';
  setGroup(d ? d.group : '');
  setDetails(o);
  let t;
  if (d) { const st = status(d); t = '✓ আগের ডোনার · ' + bn(d.count) + ' বার · শেষ: ' + ago(st.days) + (st.available ? '' : ' · ⏳ ' + bn(st.left) + ' দিন পরে available'); }
  else t = '✓ সার্ভের তথ্য পাওয়া গেছে (আগে রক্ত দেননি) — গ্রুপ বাছুন';
  $('selInfo').textContent = t; $('selInfo').hidden = false;
  $('sugg').hidden = true; $('phoneSugg').hidden = true;
}
function showSugg(boxId, q) {
  const box = $(boxId);
  q = (q || '').trim();
  if (q.length < 2) { box.hidden = true; return; }
  const list = candidates(q);
  if (!list.length) { box.hidden = true; return; }
  box.replaceChildren(...list.map(c => {
    const d = c.donor, o = c.person, nm = (d || o).name, ph = (d ? d.phones[0] : o.phones[0]) || '';
    let meta;
    if (d) { const st = status(d); meta = d.group + ' · ' + ph + ' · ' + bn(d.count) + ' বার · ' + (st.available ? '✅' : '⏳ ' + bn(st.left) + ' দিন'); }
    else meta = 'সার্ভে · ' + ph + ' · কখনো দেননি';
    const li = el('li', { role: 'option' }, el('div', { class: 'n', text: nm }), el('div', { class: 'm', text: meta }));
    li.addEventListener('mousedown', e => e.preventDefault());
    li.addEventListener('click', () => { selectCandidate(c); $('f_name').blur(); $('f_phone').blur(); });
    return li;
  }));
  box.hidden = false;
}

/* ---------- অনুষদ / লেভেল / রুম ---------- */
function addOption(sel, v) { if (v && ![...sel.options].some(o => o.value === v)) sel.append(el('option', { value: v, text: v })); }
function levelOptions(fac) {
  const f = (C.FACULTIES || []).find(x => x.name === fac);
  const max = f ? f.levels : 5, out = [];
  for (let l = 1; l <= max; l++) for (let s = 1; s <= 2; s++) {
    if (f && l === max && f.lastSems && s > f.lastSems) continue;
    out.push(bn(l) + ' সিমেস্টার ' + bn(s));
  }
  return out.concat(C.EXTRA_LEVELS || []);
}
function rebuildLevels(keep) {
  const sel = $('f_level');
  sel.replaceChildren(el('option', { value: '', text: '— বাছুন —' }), ...levelOptions($('f_fac').value).map(v => el('option', { value: v, text: v })));
  if (keep) { addOption(sel, keep); sel.value = keep; }
}
function setFaculty(v) { const s = $('f_fac'); addOption(s, v); s.value = v || ''; rebuildLevels(); }
function setLevel(v) { const s = $('f_level'); addOption(s, v); s.value = v || ''; }
function setBlock(b) { S.block = b || ''; markChips('blocks', S.block); }
function setRoom(str) {
  const m = toEn(str || '').match(/^\s*(\d{1,3})\s*[\/-]\s*(\S+)\s*$/);
  if (m && (C.BLOCKS || []).indexOf(m[2]) >= 0) { $('f_room').value = m[1]; setBlock(m[2]); }
  else { $('f_room').value = toEn(str || ''); setBlock(''); }
  checkRoom();
}
function getRoom() {
  const n = toEn($('f_room').value).trim();
  if (!n) return '';
  return S.block && /^\d+$/.test(n) ? n + '/' + S.block : n;
}
function roomValid(n) { return (C.ROOM_RANGES || []).some(r => n >= r[0] && n <= r[1]); }
function checkRoom() {
  const n = toEn($('f_room').value).trim();
  $('roomWarn').hidden = !(n && /^\d+$/.test(n) && !roomValid(Number(n)));
}
function setDetails(o) {
  setFaculty(o && o.faculty || ''); setLevel(o && o.level || ''); setRoom(o && o.room || '');
  updateMore(true);
}
function updateMore(autoOpen) {
  const fac = $('f_fac').value, lvl = $('f_level').value, room = getRoom();
  const parts = [fac, lvl, room ? bn(room) : ''].filter(Boolean);
  $('moreSum').textContent = 'অনুষদ · লেভেল · রুম' + (parts.length ? ':  ' + parts.join(' · ') : ' — পূরণ করুন');
  if (autoOpen) $('more').open = !(fac && lvl && room);
}

/* ---------- কারণ ---------- */
function buildPurpose() {
  $('f_purpose').replaceChildren(...(C.PURPOSES || []).map(p => el('option', { value: p, text: p })), el('option', { value: '__other', text: 'অন্য…' }));
  setPurpose(C.DEFAULT_PURPOSE || (C.PURPOSES || [])[0] || '');
}
function setPurpose(v) {
  const s = $('f_purpose');
  if ((C.PURPOSES || []).indexOf(v) >= 0) { s.value = v; $('f_purpose_other').hidden = true; }
  else { s.value = '__other'; $('f_purpose_other').hidden = false; $('f_purpose_other').value = v || ''; }
}
const getPurpose = () => $('f_purpose').value === '__other' ? $('f_purpose_other').value.trim() : $('f_purpose').value;

/* ---------- ম্যানেজ / মাধ্যম বাছাই ---------- */
const staffLabel = s => s.short || s.bn || s.en;
const mgrText = () => !S.mgr ? '' : S.mgr.kind === 'self' ? C.SELF_MANAGER : S.mgr.text;
const medText = () => {
  if (S.sameMed) return !S.mgr ? '' : S.mgr.kind === 'self' ? C.SELF_MEDIUM : S.mgr.text;
  return !S.med ? '' : S.med.kind === 'self' ? C.SELF_MEDIUM : S.med.text;
};
function mkPicker(inputId, ulId, selfText, get, set) {
  const inp = $(inputId), ul = $(ulId);
  const show = () => {
    const tk = tokens(inp.value);
    const items = [];
    const typed = inp.value.trim();
    if (!typed || selfText.indexOf(typed) >= 0) items.push(el('li', { role: 'option', 'data-self': '1' }, el('div', { class: 'n', text: '👤 ' + selfText })));
    S.staff.filter(s => !tk.length || tk.every(t => [s.en, s.bn, s.short, s.post].join(' ').toLowerCase().indexOf(t) >= 0)).forEach(s => {
      const li = el('li', { role: 'option' }, el('div', { class: 'n', text: staffLabel(s) }), el('div', { class: 'm', text: [s.en, s.post].filter(Boolean).join(' · ') }));
      li.addEventListener('click', () => { set({ kind: 'staff', text: staffLabel(s) }); inp.value = staffLabel(s); ul.hidden = true; });
      items.push(li);
    });
    if (!items.length) { ul.hidden = true; return; }
    if (items[0].dataset && items[0].dataset.self) items[0].addEventListener('click', () => { set({ kind: 'self', text: selfText }); inp.value = selfText; ul.hidden = true; });
    items.forEach(li => li.addEventListener('mousedown', e => e.preventDefault()));
    ul.replaceChildren(...items); ul.hidden = false;
  };
  inp.addEventListener('focus', () => { show(); setTimeout(() => { try { inp.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) {} }, 50); });
  inp.addEventListener('input', () => { set(inp.value.trim() ? { kind: 'text', text: inp.value.trim() } : null); show(); });
  const cur = get();
  if (cur) inp.value = cur.kind === 'self' ? selfText : cur.text;
}
function saveStaffPrefs() { store.set('mgr', S.mgr); store.set('med', S.med); store.set('sameMed', S.sameMed); }

/* ---------- এন্ট্রি: ফর্ম ---------- */
function notice(cls, text, actions) {
  $('notice').replaceChildren(el('div', { class: 'notice ' + cls }, el('div', { text: text }),
    (actions || []).map(a => el('button', { type: 'button', class: 'btn ' + (a.cls || 'ghost'), text: a.label, onclick: a.fn }))));
}
const clearNotice = () => $('notice').replaceChildren();
function hallInfo() {
  const halls = C.HALLS || [];
  if (!halls.length) return { name: '', link: '', app: '' };
  const h = halls.length === 1 ? halls[0] : (halls[Number($('f_hall').value)] || halls[0]);
  return { name: h.name, link: validLink(h.link) ? h.link : '', app: h.appLink || 'fb-messenger://' };
}
function resetForm() {
  $('f_name').value = ''; $('f_phone').value = '';
  setGroup(''); clearSel(); S.extra = {};
  setDetails(null); $('more').open = false; updateMore(true);
  setPurpose(C.DEFAULT_PURPOSE || ''); $('f_ref').value = C.DEFAULT_REFERENCE || ($('f_ref').options[0] || {}).value || '';
  $('sugg').hidden = true; $('phoneSugg').hidden = true;
  $('f_date').value = todayStr(); $('f_date').hidden = true; $('dateToggle').hidden = false; $('dateLabel').textContent = 'আজ';
}
function applyCalled() {
  updateDot();
  const c = getCalled(), ban = $('calledBanner');
  if (!c) { ban.hidden = true; return; }
  if (!S.sel && !S.selP && !$('f_name').value.trim() && !$('f_phone').value.trim()) {
    const d = S.donors.find(x => x.id === c.id || x.phones.indexOf(c.phone) >= 0);
    const o = S.byPhone.get(c.phone);
    if (d) selectCandidate({ donor: d });
    else if (o) selectCandidate({ person: o });
    else { $('f_name').value = c.name; $('f_phone').value = c.phone; setGroup(c.group); }
    if (c.phone) $('f_phone').value = c.phone;
  }
  ban.replaceChildren(el('span', { text: '📞 শেষ কল: ' + c.name }),
    el('button', { type: 'button', class: 'link', text: 'বাদ দিন', onclick: () => { store.del('called'); resetForm(); applyCalled(); } }));
  ban.hidden = false;
}

async function submit() {
  clearNotice();
  const name = $('f_name').value.trim().replace(/\s+/g, ' ');
  const phone = normPhone($('f_phone').value);
  if (!name) return notice('err', 'ডোনারের নাম লিখুন');
  if (!validPhone(phone)) return notice('err', 'ফোন নম্বর ঠিক নয় (যেমন 01712345678)');
  if (!S.eGroup) return notice('err', 'রক্তের গ্রুপ বাছুন');
  if (!mgrText()) return notice('err', '"ম্যানেজ"-এ কর্মী বাছুন (বা ডোনার নিজে)');
  if (!S.sameMed && !medText()) return notice('err', '"মাধ্যম" বাছুন');
  const purpose = getPurpose();
  const pin = store.get('pin', '') || await ensurePin();
  if (!pin) return notice('err', 'কর্মী PIN ছাড়া সেভ হবে না');
  const hall = hallInfo();
  const body = Object.assign({
    action: 'add', pin: pin, name: name, phone: phone, group: S.eGroup, date: $('f_date').value || todayStr(),
    room: getRoom(), faculty: $('f_fac').value, level: $('f_level').value, purpose: purpose, ref: $('f_ref').value,
    medium: medText(), manager: mgrText(), link: S.sel ? S.sel.id : undefined,
  }, S.extra);
  const keep = { name: (S.sel && S.sel.name) || (S.selP && S.selP.name) || name, hall: hall, medium: body.medium, manager: body.manager, purpose: purpose };
  setBusy(true);
  try {
    const r = await apiPost(body);
    if (!r.ok) {
      if (r.code === 'pin') store.del('pin');
      notice('err', r.error || 'সমস্যা হয়েছে');
    } else if (r.status === 'ok') done(r, body, keep);
    else if (r.status === 'similar') {
      notice('', '⚠️ নতুন নম্বর, কিন্তু একই রকম নামে আগে ডোনার আছে। একই ব্যক্তি হলে বাছুন:', r.candidates.map(c => ({
        label: c.name + ' · ' + (c.phones[0] || '') + ' · ' + bn(c.count) + ' বার (এই ব্যক্তিই — নতুন নম্বর যোগ হবে)',
        fn: () => { S.extra.link = c.id; submit(); } })).concat([{ label: 'না, এটা নতুন ডোনার', cls: 'call', fn: () => { S.extra.link = 'new'; submit(); } }]));
    } else if (r.status === 'too_soon') {
      notice('', '⚠️ ' + r.name + ' সর্বশেষ ' + bn(r.gap) + ' দিন আগে রক্ত দিয়েছেন (' + bn(r.gapDays) + ' দিনের কম)। তবুও এন্ট্রি করবেন?', [
        { label: 'হ্যাঁ, এন্ট্রি করুন', cls: 'call', fn: () => { S.extra.confirm = true; submit(); } },
        { label: 'বাতিল', fn: clearNotice }]);
    } else if (r.status === 'group_diff') {
      notice('', '⚠️ ' + r.name + '-এর গ্রুপ আগে ' + r.saved + ' সেভ করা আছে, আপনি ' + r.given + ' দিয়েছেন।', [
        { label: 'গ্রুপ ' + r.given + ' করে আপডেট করুন', cls: 'call', fn: () => { S.extra.fixGroup = true; submit(); } },
        { label: 'আগেরটাই (' + r.saved + ') রাখুন', fn: () => { setGroup(r.saved); submit(); } }]);
    } else notice('err', r.message || 'সমস্যা হয়েছে');
  } catch (e) { notice('err', 'ইন্টারনেট সমস্যা। আবার চেষ্টা করুন (সেভ হয়েছে কি না নিশ্চিত না হলে আগে খুঁজে দেখুন)।'); }
  setBusy(false);
}
function setBusy(b) { S.busy = b; $('saveBtn').disabled = b; $('saveBtn').textContent = b ? 'সেভ হচ্ছে…' : 'সেভ করুন'; }

/* ---------- সেভের পর: মেসেজ ---------- */
function buildMessage(v) {
  return String(C.MESSAGE_TEMPLATE || '').replace(/\{(\w+)\}/g, (_, k) => (v[k] == null ? '' : v[k])).replace(/[ \t]+$/gm, '');
}
function done(r, body, keep) {
  store.del('called'); updateDot(); saveStaffPrefs();
  const isNew = r.count === 1;
  const msg = buildMessage({
    date: bn(dmy(body.date)), name: keep.name + (isNew ? '(নতুন)' : ''), phone: bn(r.phone), group: groupBn(r.group),
    faculty: body.faculty, level: bn(body.level), medium: keep.medium, manager: keep.manager, purpose: keep.purpose,
    room: bn(body.room), comment: body.ref, hall: keep.hall.name,
  });
  const ta = el('textarea', { class: 'msgbox', rows: '12', 'aria-label': 'Messenger মেসেজ' });
  ta.value = msg;
  const open = () => () => { copyText(ta.value); };
  const title = '✅ ' + r.name + ' — ' + bn(r.count) + ' নম্বর রক্তদান' + (r.cert ? ' · 🏅 সার্টিফিকেটের যোগ্য!' : '');
  const box = $('done');
  box.replaceChildren(
    el('div', { class: 'title', text: title }),
    el('div', { class: 'sub', text: 'Messenger-এ পাঠানোর মেসেজ (দরকার হলে এখানেই বদলান):' }), ta,
    el('div', { class: 'dbtns' },
      el('button', { type: 'button', class: 'btn ghost', text: '📋 কপি', onclick: async e => { const b = e.currentTarget; flash(b, (await copyText(ta.value)) ? '✓ কপি হয়েছে' : '✗ হয়নি', '📋 কপি'); } }),
      keep.hall.link && el('a', { class: 'btn call', href: keep.hall.link, target: '_blank', rel: 'noopener noreferrer', text: '💬 গ্রুপ খুলুন', onclick: open() })),
    keep.hall.app && el('a', { class: 'btn ghost full', href: keep.hall.app, text: '📱 Messenger অ্যাপ খুলুন (ফোনে)', onclick: open() }),
    el('div', { class: 'hint', text: 'বোতাম চাপলে মেসেজ নিজে কপি হয়ে যায় — গ্রুপে গিয়ে শুধু পেস্ট করুন।' }),
    el('button', { type: 'button', class: 'primary btn full', text: '＋ নতুন এন্ট্রি', onclick: () => { box.hidden = true; $('entryForm').hidden = false; clearNotice(); applyCalled(); } }));
  $('entryForm').hidden = true; box.hidden = false; clearNotice();
  resetForm();
  loadDonors(true);
}

/* ---------- init ---------- */
function init() {
  mkChips('sChips', C.GROUPS || [], g => { S.sGroup = S.sGroup === g ? '' : g; markChips('sChips', S.sGroup); renderSearch(); });
  mkChips('eChips', C.GROUPS || [], g => { setGroup(g); });
  mkChips('blocks', C.BLOCKS || [], b => { setBlock(S.block === b ? '' : b); updateMore(false); });
  $('q').addEventListener('input', renderSearch);
  $('incSurvey').addEventListener('change', async e => {
    if (e.target.checked && !S.people.length) { const pin = await ensurePin(); if (!pin) e.target.checked = false; }
    else if (e.target.checked && !store.get('pin', '')) { const pin = await ensurePin(); if (!pin) e.target.checked = false; }
    store.set('inc', e.target.checked); renderSearch();
  });
  $('navSearch').addEventListener('click', () => showTab('search'));
  $('navEntry').addEventListener('click', () => showTab('entry'));
  $('refresh').addEventListener('click', () => { loadDonors(true); const p = store.get('pin', ''); if (p) fetchPeople(p); });

  // অপশন তৈরি
  $('f_fac').replaceChildren(el('option', { value: '', text: '— বাছুন —' }), ...(C.FACULTIES || []).map(f => el('option', { value: f.name, text: f.name })));
  rebuildLevels();
  $('f_fac').addEventListener('change', () => { rebuildLevels(); updateMore(false); });
  $('f_level').addEventListener('change', () => updateMore(false));
  const rooms = [];
  (C.ROOM_RANGES || []).forEach(r => { for (let n = r[0]; n <= r[1]; n++) rooms.push(el('option', { value: String(n) })); });
  $('roomList').replaceChildren(...rooms);
  $('f_room').addEventListener('input', () => { checkRoom(); updateMore(false); });
  buildPurpose();
  $('f_purpose').addEventListener('change', () => { const o = $('f_purpose').value === '__other'; $('f_purpose_other').hidden = !o; if (o) $('f_purpose_other').focus(); });
  const refs = C.REFERENCES || [];
  $('refWrap').hidden = !refs.length;
  $('f_ref').replaceChildren(...refs.map(r => el('option', { value: r, text: r })));
  $('f_ref').value = C.DEFAULT_REFERENCE || refs[0] || '';
  const halls = C.HALLS || [];
  if (halls.length > 1) {
    $('hallWrap').hidden = false;
    $('f_hall').replaceChildren(...halls.map((h, i) => el('option', { value: String(i), text: h.name })));
    $('f_hall').value = store.get('hall', '0');
    $('f_hall').addEventListener('change', () => store.set('hall', $('f_hall').value));
  }
  $('f_date').value = todayStr(); $('f_date').max = todayStr();
  $('dateToggle').addEventListener('click', () => { $('f_date').hidden = false; $('dateToggle').hidden = true; });
  $('f_date').addEventListener('change', () => { $('dateLabel').textContent = dmy($('f_date').value); });

  // কর্মী বাছাই (আগের পছন্দ মনে রাখে)
  mkPicker('f_mgr', 'mgrSugg', C.SELF_MANAGER, () => S.mgr, v => { S.mgr = v; saveStaffPrefs(); });
  mkPicker('f_med', 'medSugg', C.SELF_MEDIUM, () => S.med, v => { S.med = v; saveStaffPrefs(); });
  $('sameMed').checked = !!S.sameMed; $('medWrap').hidden = !!S.sameMed;
  $('sameMed').addEventListener('change', e => { S.sameMed = e.target.checked; $('medWrap').hidden = S.sameMed; saveStaffPrefs(); });

  // নাম / ফোন সাজেশন ও অটোফিল
  $('f_name').addEventListener('input', e => {
    const v = e.target.value;
    if (S.sel || S.selP) { if (v.trim() !== ((S.sel && S.sel.name) || (S.selP && S.selP.name))) clearSel(); }
    showSugg('sugg', v);
  });
  $('f_phone').addEventListener('input', e => {
    const raw = e.target.value, n = toEn(raw);
    if (n !== raw) e.target.value = n;
    const p = normPhone(n);
    if (validPhone(p) && !S.sel && !S.selP) {
      const d = S.donors.find(x => x.phones.indexOf(p) >= 0), o = S.byPhone.get(p);
      if (d) { selectCandidate({ donor: d }); $('f_phone').value = p; return; }
      if (o) { selectCandidate({ person: o }); $('f_phone').value = p; return; }
    }
    showSugg('phoneSugg', n);
  });
  document.addEventListener('click', e => { document.querySelectorAll('.sugg').forEach(u => { if (!u.parentElement.contains(e.target)) u.hidden = true; }); });
  $('entryForm').addEventListener('submit', e => { e.preventDefault(); if (S.busy) return; S.extra = {}; submit(); });

  // সার্ভের তথ্য (আগে লোড করা থাকলে সাথে সাথে)
  const pc = store.get('people', null);
  if (pc && pc.list) setPeople(pc.list);
  $('incSurvey').checked = !!store.get('inc', false) && !!(pc && pc.list);
  const pin = store.get('pin', '');
  if (pin && (!pc || Date.now() - pc.t > 6 * 3600 * 1000)) fetchPeople(pin).then(r => { if (!r.ok && r.pin) store.del('pin'); });

  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('install').hidden = false; });
  $('install').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $('install').hidden = true; });
  window.addEventListener('appinstalled', () => { $('install').hidden = true; });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { loadDonors(false); updateDot(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  updateMore(true);
  renderSearch(); updateDot(); loadDonors(false);
}
init();
})();
