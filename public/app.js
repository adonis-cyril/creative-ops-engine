// Front end: Library (grid plus inspector drawer), Studio and Learnings. Plain DOM, no build
// step. Every value from the API or a CSV goes through esc() before it reaches innerHTML.

import { loadShots, picture, coverFrame, formatFrame, avatarFrame, sceneFrame } from './frames.js';

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (v) => (v === null || v === undefined ? '-' : `$${Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 })}`);
const pct = (v) => (v === null || v === undefined ? '-' : `${Math.round(v * 100)}%`);
const times = (v) => (v === null || v === undefined ? '-' : `${Number(v).toFixed(2)}x`);
const trimStop = (text) => String(text).replace(/\.$/, '');

// Lucide paths, one size and stroke everywhere.
const ICONS = {
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  play: '<path d="m6 3 14 9-14 9z"/>',
  pause: '<path d="M8 4v16M16 4v16"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  back: '<path d="m12 19-7-7 7-7M19 12H5"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const VERDICTS = { winner: 'Winner', winner_weak_hook: 'Weak hook', fatigued: 'Fatigued', learning: 'Learning', watch: 'Watch', loser: 'Loser', not_live: 'Briefed' };
const FILTERS = [['all', 'All'], ['winner', 'Winners'], ['winner_weak_hook', 'Weak hook'], ['fatigued', 'Fatigued'], ['learning', 'Learning'], ['not_live', 'Briefed']];
const CLAIMS = { pass: 'Pass', review: 'Review', block: 'Blocked' };
const FORMAT_NAMES = { MD: 'Mini-Drama', AX: 'Animated Explainer', UGC: 'UGC', VSL: 'VSL Hook Pack', FP: 'Founder Proof', MB: 'Myth-Buster' };
const ITERABLE = new Set(['winner', 'winner_weak_hook', 'fatigued', 'watch']);
const VIEWS = ['library', 'studio', 'learnings'];

const badge = (verdict) => `<span class="badge v-${esc(verdict)}">${esc(VERDICTS[verdict] ?? verdict)}</span>`;
const claimsBadge = (verdict) => `<span class="badge c-${esc(verdict)}">${esc(CLAIMS[verdict] ?? verdict)}</span>`;

const state = {
  catalog: null,
  creatives: [],
  targets: null,
  learnings: null,
  filter: 'all',
  openId: null,
  drawerTab: 'iterations',
  iterating: null,
  skipped: {},
  spec: { format: 'UGC', angle: 'SKEPTIC', hook: 1, lead: 'MARA' },
  // The generated brief. `saved` is the creative it became, or null while it is only a draft.
  draft: null,
  request: 0,
};

const find = (id) => state.creatives.find((c) => c.id === id);
const children = (c) => state.creatives.filter((x) => x.parent_id === c.id);
const formatName = (id) => FORMAT_NAMES[id] ?? state.catalog.formats.find((f) => f.id === id)?.name ?? id;
const angleName = (id) => state.catalog.angles.find((a) => a.id === id)?.label ?? id;
const leadName = (id) => state.catalog.characters.find((c) => c.id === id)?.name ?? id;

// "cold_open" reads "Cold open", "hook_a" reads "Hook A".
function beatName(beat) {
  if (beat === 'cta') return 'CTA';
  const words = beat.replace(/_([a-e])$/, (_m, x) => ` ${x.toUpperCase()}`).replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

async function api(path, options = {}) {
  const res = await fetch(path, { headers: { 'content-type': 'application/json' }, ...options, body: options.body ? JSON.stringify(options.body) : undefined });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `${res.status} on ${path}`);
  return body;
}

/* Notice bar: the one place for import results and errors */
function notify(html, tone = '') {
  $('notice').className = `notice ${tone}`;
  $('notice').innerHTML = `<div class="notice-body">${html}</div><button class="icon-btn" data-dismiss aria-label="Dismiss">${icon('close')}</button>`;
  $('notice').hidden = false;
}
const notifyError = (error) => notify(`<p>${esc(error.message)}</p>`, 'error');
const clearNotice = () => { $('notice').hidden = true; };

/* Navigation */
function currentView() {
  const name = location.hash.slice(1);
  return VIEWS.includes(name) ? name : 'library';
}

function showView() {
  const name = currentView();
  for (const v of VIEWS) $(`view-${v}`).hidden = v !== name;
  for (const a of document.querySelectorAll('.nav a')) {
    if (a.hash === `#${name}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (name !== 'library') closeDrawer();
  if (name === 'studio' && !state.draft) generate();
  window.scrollTo(0, 0);
}

async function refresh() {
  const [creatives, learn] = await Promise.all([api('/api/creatives'), api('/api/learnings')]);
  state.creatives = creatives;
  state.targets = learn.targets;
  state.learnings = learn;
  renderLibrary();
  renderLearnings();
  if (state.openId) renderDrawer();
}

/* Library */
function renderLibrary() {
  $('filters').innerHTML = FILTERS.map(([id, label]) => {
    const n = id === 'all' ? state.creatives.length : state.creatives.filter((c) => c.verdict === id).length;
    return `<button class="pill" data-filter="${id}" aria-pressed="${state.filter === id}">${label}<span class="count">${n}</span></button>`;
  }).join('');
  const rows = state.creatives.filter((c) => state.filter === 'all' || c.verdict === state.filter);
  $('grid').innerHTML = rows.length ? rows.map(creativeCard).join('') : '<p class="empty">No creatives here</p>';
}

function creativeCard(c) {
  const m = c.metrics;
  const numbers = c.daily.length
    ? `<span><b>${times(m.roas)}</b> ROAS</span><span><b>${money(m.cpa)}</b> CPA</span><span><b>${pct(m.thumbstop_rate)}</b> Hook</span>`
    : '<span>Ready to produce</span>';
  return `<button class="card" data-open="${esc(c.id)}" aria-pressed="${c.id === state.openId}">
    <span class="frame">${picture(coverFrame(c, state.creatives))}${badge(c.verdict)}</span>
    <span class="card-title">${esc(c.id)} · ${esc(formatName(c.format))}</span>
    <span class="card-numbers">${numbers}</span>
  </button>`;
}

/* Drawer */
let returnFocus = null;

function openDrawer(id) {
  const c = find(id);
  if (!c) return;
  if (!state.openId) returnFocus = id;
  stop();
  player.t = 0;
  state.openId = id;
  state.drawerTab = ITERABLE.has(c.verdict) ? 'iterations' : 'storyboard';
  $('drawer').inert = false;
  $('drawer').classList.add('open');
  renderDrawer();
  $('drawer').scrollTop = 0;
  $('drawer').focus({ preventScroll: true });
  markOpenCard();
}

function closeDrawer() {
  if (!state.openId) return;
  stop();
  state.openId = null;
  $('drawer').classList.remove('open');
  $('drawer').inert = true;
  markOpenCard();
  document.querySelector(`.card[data-open="${returnFocus}"]`)?.focus({ preventScroll: true });
}

function markOpenCard() {
  for (const card of document.querySelectorAll('.card')) card.setAttribute('aria-pressed', String(card.dataset.open === state.openId));
}

// Numbers that miss their target turn ochre, once there is enough spend to judge them.
function kpis(c) {
  const t = state.targets;
  const m = c.metrics;
  const judged = m.spend >= t.min_spend;
  const cell = (value, label, missed) => `<div class="${judged && missed ? 'missed' : ''}"><dd>${value}</dd><dt>${label}</dt></div>`;
  return `<dl class="kpis">
    ${cell(times(m.roas), 'ROAS', m.roas < t.roas)}
    ${cell(money(m.cpa), 'CPA', m.cpa === null || m.cpa > t.cpa)}
    ${cell(pct(m.thumbstop_rate), 'Hook', m.thumbstop_rate < t.thumbstop)}
    ${cell(pct(m.hold_rate), 'Hold', false)}
    ${cell(money(m.spend), 'Spend', false)}
  </dl>`;
}

function drawerAction(c) {
  const waiting = children(c).filter((x) => x.status === 'briefed').length;
  if (waiting) return `<p class="ready">${icon('check')}${waiting} ${waiting === 1 ? 'test' : 'tests'} ready to produce</p>`;
  if (!ITERABLE.has(c.verdict)) return `<p class="next">${esc(trimStop(c.next_action))}</p>`;
  return `<button class="btn primary large" data-iterate ${state.iterating ? 'disabled' : ''}>Generate next 3 tests</button>`;
}

function renderDrawer() {
  const c = find(state.openId);
  if (!c) return closeDrawer();
  const tabs = [['iterations', 'Iterations'], ['storyboard', 'Storyboard'], ['specs', 'Specs & Meta']];
  const panels = { iterations: iterationsPanel, storyboard: storyboardPanel, specs: specsPanel };
  $('drawer').setAttribute('aria-label', `${c.id} ${formatName(c.format)}`);
  $('drawer').innerHTML = `
    <div class="drawer-top">
      ${c.parent_id ? `<button class="link" data-open="${esc(c.parent_id)}">${icon('back')}${esc(c.parent_id)}</button>` : '<span></span>'}
      <button class="icon-btn" data-close aria-label="Close">${icon('close')}</button>
    </div>
    <header class="drawer-head">
      <span class="frame">${picture(coverFrame(c, state.creatives))}</span>
      <div>
        <h2>${esc(c.id)}${badge(c.verdict)}</h2>
        <p class="sub">${esc(formatName(c.format))} · ${esc(angleName(c.angle))} · ${esc(leadName(c.lead))}</p>
        ${drawerAction(c)}
      </div>
    </header>
    ${c.daily.length ? kpis(c) : ''}
    <div class="tabs" role="tablist">${tabs.map(([id, label]) => `<button role="tab" data-tab="${id}" aria-selected="${id === state.drawerTab}">${esc(label)}</button>`).join('')}</div>
    <div class="panel" role="tabpanel">${panels[state.drawerTab](c)}</div>`;
  if (state.drawerTab === 'storyboard') paintPlayer(true);
}

/* Drawer: iterations */
const HELD = { hook: 'Script body and lead', format: 'Hook and lead', lead: 'Format, hook and script' };

function hypothesis(variable, parent) {
  if (variable === 'format') return 'Shows if the hook carries without its body';
  if (variable === 'lead') return 'Shows if the script wins, or the face';
  if (parent.verdict === 'fatigued') return 'A new opener may bring ROAS back';
  if (parent.verdict === 'winner_weak_hook') return 'A new opener may lift the stop rate';
  return 'A new opener may stop a different audience';
}

// What one test changes, what it holds still and what it would prove, each in a few words.
function testSummary(child, parent) {
  const { test, variables } = child.iteration_note;
  const changes = {
    hook: `${angleName(parent.angle)} H${parent.hook} → ${angleName(child.angle)} H${child.hook}`,
    format: `${formatName(parent.format)} → ${formatName(child.format)}`,
    lead: `${leadName(parent.lead)} → ${leadName(child.lead)}`,
  };
  const single = variables.length === 1;
  return {
    test,
    changed: variables.map((v) => changes[v]).join(', '),
    held: single ? HELD[variables[0]] : 'Hook',
    why: single ? hypothesis(variables[0], parent) : 'Exploratory, shows if the hook travels',
  };
}

function testCard(child, parent, target) {
  const s = testSummary(child, parent);
  return `<button class="test" data-open="${esc(target.id)}">
    <span class="frame">${picture(coverFrame(target, state.creatives))}</span>
    <span class="test-text">
      <span class="test-head"><b>${esc(s.test)}</b><span>${esc(target.id)}</span></span>
      <span class="changed">${esc(s.changed)}</span>
      <span class="locked">${icon('lock')}${esc(s.held)}</span>
      <span class="why">${esc(s.why)}</span>
    </span>
  </button>`;
}

function iterationsPanel(c) {
  const parent = c.parent_id ? find(c.parent_id) : null;
  const kids = children(c);
  const skipped = (state.skipped[c.id] ?? []).map((s) => `<p class="hint">${esc(s.test)} skipped. ${esc(trimStop(s.why))}</p>`).join('');
  const tests = kids.length ? `${parent ? '<h3>Next tests</h3>' : ''}<div class="tests">${kids.map((k) => testCard(k, c, k)).join('')}</div>` : '';
  const origin = parent ? `<h3>Tested against</h3>${testCard(c, parent, parent)}` : '';
  if (tests || skipped || origin) return tests + skipped + origin;
  return `<p class="empty">${state.iterating === c.id ? 'Briefing tests' : 'No tests yet'}</p>`;
}

async function iterate() {
  if (state.iterating) return;
  const id = state.openId;
  state.iterating = id;
  state.drawerTab = 'iterations';
  renderDrawer();
  try {
    const out = await api(`/api/creatives/${id}/iterations`, { method: 'POST' });
    state.skipped[id] = out.skipped;
    state.iterating = null;
    await refresh();
  } catch (error) {
    notifyError(error);
    state.iterating = null;
    if (state.openId) renderDrawer();
  }
}

/* Drawer: storyboard player */
const player = { t: 0, playing: false, scene: null, last: 0, raf: null };

function promptDetails(brief, s) {
  const tokens = brief.cast.filter((c) => s.visual_prompt.includes(c.token)).map((c) => `<span class="token">${esc(c.token)}</span>`).join(' ');
  return `<details><summary>Prompt${icon('chevron')}</summary><p>${esc(s.visual_prompt)}</p>${tokens}</details>`;
}

function sceneRow(brief, s, i) {
  return `<li data-scene="${i}">
    <button data-seek="${s.start}">
      <span class="frame">${picture(sceneFrame(brief, i))}</span>
      <span><span class="scene-head"><b>${esc(beatName(s.beat))}</b><span class="mono">${s.seconds}s</span></span><span class="vo">${esc(s.vo)}</span></span>
    </button>
    ${promptDetails(brief, s)}
  </li>`;
}

function storyboardPanel(c) {
  const b = c.brief;
  return `<div class="board">
    <div class="board-player">
      <div class="phone ${b.ratio === '4x5' ? 'r4x5' : ''}"><div id="phone-shot"></div><p id="phone-caption"></p></div>
      <div class="ruler" id="ruler">${b.scenes.map((s) => `<button data-seek="${s.start}" style="flex:${s.seconds}" aria-label="${esc(beatName(s.beat))}, ${s.seconds} seconds"></button>`).join('')}<i id="playhead"></i></div>
      <div class="transport"><button class="btn" id="play"></button><span class="mono" id="clock"></span></div>
      <button class="btn" data-props>${icon('download')}Remotion props</button>
    </div>
    <ol class="scenes">${b.scenes.map((s, i) => sceneRow(b, s, i)).join('')}</ol>
  </div>`;
}

// Runs every animation frame, so it only touches what moved. The photo, caption and
// highlighted row change when the scene does.
function paintPlayer(force = false) {
  const b = find(state.openId).brief;
  const i = Math.max(b.scenes.findIndex((s) => player.t >= s.start && player.t < s.end), 0);
  $('playhead').style.transform = `translateX(${(player.t / b.seconds) * $('ruler').clientWidth}px)`;
  $('clock').textContent = `${player.t.toFixed(1)} / ${b.seconds}s`;
  if (!force && i === player.scene) return;
  player.scene = i;
  $('phone-shot').innerHTML = picture(sceneFrame(b, i));
  $('phone-caption').textContent = b.scenes[i].caption;
  for (const li of document.querySelectorAll('.scenes li')) li.classList.toggle('on', Number(li.dataset.scene) === i);
  [...document.querySelectorAll('#ruler button')].forEach((seg, n) => seg.classList.toggle('on', n === i));
  paintPlayButton();
}

function paintPlayButton() {
  if ($('play')) $('play').innerHTML = `${icon(player.playing ? 'pause' : 'play')}${player.playing ? 'Pause' : 'Play'}`;
}

function tick(now) {
  if (!player.playing) return;
  player.t += (now - player.last) / 1000;
  player.last = now;
  if (player.t >= find(state.openId).brief.seconds) {
    player.t = 0;
    stop();
  }
  paintPlayer();
  if (player.playing) player.raf = requestAnimationFrame(tick);
}

function play() {
  player.playing = true;
  player.last = performance.now();
  paintPlayButton();
  player.raf = requestAnimationFrame(tick);
}

function stop() {
  player.playing = false;
  cancelAnimationFrame(player.raf);
  paintPlayButton();
}

/* Drawer: specs */
function nameParts(c) {
  const b = c.brief;
  const [date] = c.meta_name.split('_');
  const version = c.meta_name.split('_').at(-1);
  const day = new Date(`20${date.slice(0, 2)}-${date.slice(2, 4)}-${date.slice(4, 6)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return [['Date', day], ['Format', formatName(c.format)], ['Angle', angleName(c.angle)], ['Hook', `H${c.hook}`], ['Lead', leadName(c.lead)], ['Length', `${b.seconds}s`], ['Ratio', b.ratio.replace('x', ':')], ['Version', version]];
}

function roasChart(daily) {
  const days = [...daily].sort((a, b) => a.date.localeCompare(b.date)).map((d) => (d.spend ? d.revenue / d.spend : 0));
  if (days.length < 2) return '';
  const [w, h, pad] = [552, 96, 8];
  const max = Math.max(...days, state.targets.roas) * 1.1;
  const x = (i) => pad + (i / (days.length - 1)) * (w - pad * 2);
  const y = (v) => h - (v / max) * h;
  const target = y(state.targets.roas);
  const end = days.length - 1;
  return `<h3>Daily ROAS<span>Target ${times(state.targets.roas)}</span></h3>
    <svg class="chart" viewBox="0 0 ${w} ${h + 4}" role="img" aria-label="Daily ROAS from ${times(days[0])} to ${times(days[end])}">
      <line x1="0" x2="${w}" y1="${target}" y2="${target}"/>
      <polyline points="${days.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>
      <circle cx="${x(end)}" cy="${y(days[end])}" r="4"/>
    </svg>`;
}

const flagList = (flags) => `<ul class="flags">${flags.map((f) => `<li class="c-${f.severity === 'block' ? 'block' : 'review'}"><b>${esc(f.match)}</b><span>${esc(trimStop(f.why))}</span></li>`).join('')}</ul>`;

const fold = (label, meta, body, attrs = '') => `<details class="fold" ${attrs}><summary>${label}<span class="fold-meta">${meta}</span>${icon('chevron')}</summary><div>${body}</div></details>`;

function avatar(id) {
  const frame = avatarFrame(id);
  return `<span class="avatar">${frame ? picture(frame) : esc(leadName(id).charAt(0))}</span>`;
}

function castFold(brief) {
  const people = brief.cast.map((c) => {
    const id = state.catalog.characters.find((x) => x.token === c.token)?.id;
    const traits = [['Look', c.look], ['Wardrobe', c.wardrobe], ['Setting', c.setting], ['Voice', c.voice], ['Seed', c.seed], ['Avoid', c.negative]];
    return `<div>${avatar(id)}<div>
      <p><b>${esc(c.name)}</b> <span class="token">${esc(c.token)}</span></p>
      <dl>${traits.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
    </div></div>`;
  }).join('');
  return fold('Cast', esc(brief.cast.map((c) => c.name).join(', ')), `<div class="cast">${people}</div>`);
}

function claimsFold({ claims, scenes }) {
  const body = claims.flags.length ? flagList(claims.flags) : `<p class="hint">No flagged claims in ${scenes.length} scenes</p>`;
  return fold('Compliance', claimsBadge(claims.verdict), body);
}

// The JSON is fetched the first time the row opens, see fillManifest.
const propsFold = (id) => fold('Remotion props', '', '<pre class="code"></pre>', `data-manifest="${esc(id)}"`);

function specsPanel(c) {
  const b = c.brief;
  return `
    <h3>Meta ad name</h3>
    <button class="copy" data-copy="${esc(c.meta_name)}"><span class="mono">${esc(c.meta_name)}</span><span class="copy-mark">${icon('copy')}</span></button>
    <dl class="parts">${nameParts(c).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${roasChart(c.daily)}
    <div class="folds">
      ${claimsFold(b)}
      ${castFold(b)}
      ${fold('Offer', '', `<p>${esc(b.cta.offer)}</p><p class="hint">${esc(b.cta.disclaimer)}</p>`)}
      ${propsFold(c.id)}
    </div>
    <button class="btn" data-props>${icon('download')}Download Remotion props</button>`;
}

// Saves only inputProps: that object is the file `remotion render --props` expects.
async function downloadProps(id) {
  try {
    const { inputProps } = await api(`/api/creatives/${id}/manifest`);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(inputProps, null, 2)], { type: 'application/json' }));
    a.download = `${inputProps.meta_name}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  } catch (error) {
    notifyError(error);
  }
}

async function fillManifest(details) {
  const pre = details.querySelector('pre');
  if (!details.open || pre.textContent) return;
  try {
    const { inputProps } = await api(`/api/creatives/${details.dataset.manifest}/manifest`);
    pre.textContent = JSON.stringify(inputProps, null, 2);
  } catch (error) {
    notifyError(error);
  }
}

async function copyText(button) {
  try {
    await navigator.clipboard.writeText(button.dataset.copy);
    button.querySelector('.copy-mark').innerHTML = `${icon('check')}Copied`;
  } catch (error) {
    notifyError(new Error(`Could not copy the ad name: ${error.message}`));
  }
}

/* Studio */
function renderBuilder() {
  const { format, angle, hook, lead } = state.spec;
  const { hooks } = state.catalog.angles.find((a) => a.id === angle);
  const { leads } = state.catalog.formats.find((f) => f.id === format);
  const pressed = (on) => `aria-pressed="${on}"`;
  $('formats').innerHTML = state.catalog.formats.map((f) => `
    <button class="format" data-format="${esc(f.id)}" ${pressed(f.id === format)}>
      <span class="frame">${picture(formatFrame(f.id))}<span class="time">${esc(f.seconds)}s</span></span>
      <span>${esc(formatName(f.id))}</span>
    </button>`).join('');
  $('angles').innerHTML = state.catalog.angles.map((a) => `<button class="pill" data-angle="${esc(a.id)}" ${pressed(a.id === angle)}>${esc(a.label)}</button>`).join('');
  $('hooks').innerHTML = hooks.map((h, i) => `<button class="pill" data-hook="${i + 1}" ${pressed(i + 1 === hook)}>${esc(trimStop(h))}</button>`).join('');
  $('leads').innerHTML = leads.map((id) => `<button class="pill person" data-lead="${esc(id)}" ${pressed(id === lead)}>${avatar(id)}${esc(leadName(id))}</button>`).join('');
}

// A changed choice leaves the brief below out of date, so it dims until the next Generate.
function choose(patch) {
  state.spec = { ...state.spec, ...patch };
  const { leads } = state.catalog.formats.find((f) => f.id === state.spec.format);
  if (!leads.includes(state.spec.lead)) state.spec.lead = leads[0];
  renderBuilder();
  markStale();
}

function markStale() {
  const b = state.draft?.brief;
  const stale = Boolean(b) && ['format', 'angle', 'hook', 'lead'].some((k) => b[k] !== state.spec[k]);
  $('brief').classList.toggle('stale', stale);
  $('brief').inert = stale;
}

async function generate() {
  const request = ++state.request;
  $('generate').disabled = true;
  try {
    const brief = await api('/api/briefs', { method: 'POST', body: state.spec });
    if (request !== state.request) return;
    state.draft = { brief, saved: null, saving: false };
    renderBrief();
  } catch (error) {
    notifyError(error);
  } finally {
    if (request === state.request) $('generate').disabled = false;
  }
}

function briefActions() {
  const { saved, saving } = state.draft;
  if (!saved) return `<button class="btn" id="save" ${saving ? 'disabled' : ''}>Save to library</button>`;
  return `<button class="btn" data-props="${esc(saved.id)}">${icon('download')}Remotion props</button><button class="btn" data-show="${esc(saved.id)}">Open ${esc(saved.id)}</button>`;
}

function renderBrief() {
  const { brief: b, saved } = state.draft;
  // A failed model rewrite arrives as a warning. The reason stays, the server's wording does not.
  const warnings = b.warnings.map((w) => w.replace(/^Live \w+ rewrite skipped, template copy kept\./, 'Rewrite skipped, first draft kept.'));
  const strip = b.scenes.map((s, i) => `<li>
    <span class="frame">${picture(sceneFrame(b, i))}<span class="time">${s.seconds}s</span></span>
    <b>${esc(beatName(s.beat))}</b><p>${esc(s.vo)}</p>
  </li>`).join('');
  const prompts = b.scenes.map((s) => `<li><b>${esc(beatName(s.beat))}</b><p>${esc(s.visual_prompt)}</p></li>`).join('');
  $('brief').innerHTML = `
    <header class="brief-head">
      <h2>${esc(formatName(b.format))}<span>${esc(angleName(b.angle))} · ${esc(leadName(b.lead))} · ${esc(b.seconds)}s</span></h2>
      <div class="row">${briefActions()}</div>
    </header>
    ${warnings.map((w) => `<p class="warning">${esc(w)}</p>`).join('')}
    <ol class="strip" style="--n:${b.scenes.length}">${strip}</ol>
    <div class="folds">
      ${fold('Image and video prompts', `${b.scenes.length} scenes`, `<ol class="prompts">${prompts}</ol>`)}
      ${castFold(b)}
      ${claimsFold(b)}
      ${saved ? propsFold(saved.id) : ''}
    </div>`;
  markStale();
}

async function saveBrief() {
  const { draft } = state;
  if (draft.saving || draft.saved) return;
  draft.saving = true;
  renderBrief();
  const { format, angle, hook, lead } = draft.brief;
  try {
    draft.saved = await api('/api/creatives', { method: 'POST', body: { spec: { format, angle, hook, lead }, brief: draft.brief, made_by: 'agent:brief-generator' } });
    await refresh();
  } catch (error) {
    notifyError(error);
  }
  draft.saving = false;
  if (state.draft === draft) renderBrief();
}

let claimsTimer = null;
let claimsRequest = 0;

function queueClaims() {
  clearTimeout(claimsTimer);
  claimsTimer = setTimeout(runClaims, 200);
}

async function runClaims() {
  const request = ++claimsRequest;
  const text = $('claims-text').value.trim();
  if (!text) {
    $('claims-out').innerHTML = '';
    return;
  }
  try {
    const out = await api('/api/claims', { method: 'POST', body: { text } });
    if (request === claimsRequest) $('claims-out').innerHTML = claimsBadge(out.verdict) + flagList(out.flags);
  } catch (error) {
    if (request === claimsRequest) $('claims-out').innerHTML = `<p class="warning">${esc(error.message)}</p>`;
  }
}

/* Learnings */
function period(creatives) {
  const dates = creatives.flatMap((c) => c.daily.map((d) => d.date)).sort();
  if (!dates.length) return 'No delivery yet';
  const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return `${day(dates[0])} to ${day(dates.at(-1))}`;
}

function ranking(title, rows, name, frame) {
  const max = Math.max(...rows.map((r) => r.roas ?? 0), state.targets.roas) * 1.1;
  const width = (v) => `${((v ?? 0) / max) * 100}%`;
  return `<section class="ranking" style="--target:${width(state.targets.roas)}">
    <h2>${title}</h2>
    <ol>${rows.map((r) => `<li>
      ${frame ? `<span class="frame">${picture(frame(r.key))}</span>` : ''}
      <span class="rank-name">${esc(name(r.key))}<span>${r.winners} of ${r.creatives} winning</span></span>
      <span class="track ${r.roas >= state.targets.roas ? 'hit' : ''}"><i style="width:${width(r.roas)}"></i></span>
      <b>${times(r.roas)}</b>
    </li>`).join('')}</ol>
  </section>`;
}

function rulesFold() {
  const t = state.targets;
  const rules = [
    ['learning', `Under ${money(t.min_spend)} spend`],
    ['fatigued', `ROAS down ${pct(t.fatigue_drop)} in the second half of its run`],
    ['winner', `${times(t.roas)} ROAS, ${money(t.cpa)} CPA, ${pct(t.thumbstop)} hook`],
    ['winner_weak_hook', `Winner numbers, hook under ${pct(t.thumbstop)}`],
    ['watch', 'Within 25% of target ROAS'],
    ['loser', 'Everything else'],
  ];
  return fold('How verdicts work', '', `<dl class="rules">${rules.map(([v, text]) => `<dt>${badge(v)}</dt><dd>${text}</dd>`).join('')}</dl>`);
}

function renderLearnings() {
  const live = state.creatives.filter((c) => c.daily.length);
  const sum = (k) => live.reduce((s, c) => s + c.metrics[k], 0);
  const spend = sum('spend');
  const stats = [
    ['Spend', money(spend)],
    ['ROAS', times(spend ? sum('revenue') / spend : null)],
    ['Winners', live.filter((c) => c.verdict.startsWith('winner')).length],
    ['Fatigued', live.filter((c) => c.verdict === 'fatigued').length],
  ];
  $('view-learnings').innerHTML = `
    <h1>${period(live)}</h1>
    <dl class="stats">${stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    <div class="rankings">
      ${ranking('Formats', state.learnings.by_format, formatName, formatFrame)}
      ${ranking('Hook angles', state.learnings.by_angle, angleName)}
    </div>
    <div class="folds">${rulesFold()}</div>`;
}

/* Import and reset */
function importSummary(out, before) {
  const changes = out.updated_creatives.map((id) => {
    const from = before.get(id);
    const to = find(id).verdict;
    return `<button class="change" data-show="${esc(id)}"><b>${esc(id)}</b> ${to === from ? VERDICTS[to] : `${VERDICTS[from]} → ${VERDICTS[to]}`}</button>`;
  }).join('');
  const skipped = out.unmatched.map((u) => `<li>${esc(u.name)}<span>${esc(u.why)}</span></li>`).join('');
  return `<p>${out.matched} of ${out.rows} rows matched</p>${changes}${skipped ? `<details><summary>${out.unmatched.length} skipped${icon('chevron')}</summary><ul>${skipped}</ul></details>` : ''}`;
}

async function importCsv(readText) {
  const before = new Map(state.creatives.map((c) => [c.id, c.verdict]));
  try {
    const out = await api('/api/import', { method: 'POST', body: { csv: await readText() } });
    await refresh();
    notify(importSummary(out, before));
    location.hash = '#library';
  } catch (error) {
    notifyError(error);
  }
}

async function latestExport() {
  const res = await fetch('samples/meta-export-sample.csv');
  if (!res.ok) throw new Error(`Could not load the latest export (HTTP ${res.status}).`);
  return res.text();
}

async function reset() {
  toggleReset(false);
  try {
    await api('/api/reset', { method: 'POST', body: { confirm: 'reset' } });
    closeDrawer();
    clearNotice();
    Object.assign(state, { filter: 'all', skipped: {}, draft: null });
    await refresh();
    if (currentView() === 'studio') generate();
  } catch (error) {
    notifyError(error);
  }
}

function toggleReset(open) {
  $('reset-confirm').hidden = !open;
  $('reset').setAttribute('aria-expanded', String(open));
}

function toggleClaims() {
  const open = $('claims').hidden;
  $('claims').hidden = !open;
  $('claims-toggle').setAttribute('aria-expanded', String(open));
  if (open) $('claims-text').focus();
}

/* Wiring */
// Opens a creative from another view. pushState fires no hashchange, so the view is
// switched here before the drawer opens.
function showCreative(id) {
  history.pushState(null, '', '#library');
  showView();
  openDrawer(id);
}

function seek(seconds) {
  player.t = seconds;
  paintPlayer();
}

function setTab(tab) {
  stop();
  state.drawerTab = tab;
  renderDrawer();
}

function setFilter(filter) {
  state.filter = filter;
  renderLibrary();
}

const ACTIONS = [
  ['[data-dismiss]', clearNotice],
  ['[data-close]', closeDrawer],
  ['[data-iterate]', iterate],
  ['#play', () => (player.playing ? stop() : play())],
  ['#generate', generate],
  ['#save', saveBrief],
  ['#claims-toggle', toggleClaims],
  ['#load-latest', () => importCsv(latestExport)],
  ['#reset', () => toggleReset($('reset-confirm').hidden)],
  ['#reset-no', () => toggleReset(false)],
  ['#reset-yes', reset],
  ['[data-seek]', (d) => seek(Number(d.seek))],
  ['[data-props]', (d) => downloadProps(d.props || state.openId)],
  ['[data-copy]', (_d, el) => copyText(el)],
  ['[data-tab]', (d) => setTab(d.tab)],
  ['[data-filter]', (d) => setFilter(d.filter)],
  ['[data-open]', (d) => openDrawer(d.open)],
  ['[data-show]', (d) => showCreative(d.show)],
  ['[data-format]', (d) => choose({ format: d.format })],
  ['[data-angle]', (d) => choose({ angle: d.angle, hook: 1 })],
  ['[data-hook]', (d) => choose({ hook: Number(d.hook) })],
  ['[data-lead]', (d) => choose({ lead: d.lead })],
];

function wire() {
  for (const el of document.querySelectorAll('[data-icon]')) el.outerHTML = icon(el.dataset.icon);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.menu')) toggleReset(false);
    for (const [selector, run] of ACTIONS) {
      const el = e.target.closest(selector);
      if (el) return run(el.dataset, el);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('reset-confirm').hidden) closeDrawer();
    else toggleReset(false);
  });
  // `toggle` does not bubble, so it is caught on the way down.
  document.addEventListener('toggle', (e) => e.target.dataset?.manifest && fillManifest(e.target), true);
  window.addEventListener('hashchange', showView);
  $('claims-text').addEventListener('input', queueClaims);
  $('csv-file').addEventListener('change', async (e) => {
    const [file] = e.target.files;
    if (file) await importCsv(() => file.text());
    e.target.value = '';
  });
}

async function init() {
  [state.catalog] = await Promise.all([api('/api/catalog'), loadShots()]);
  await refresh();
  renderBuilder();
  wire();
  showView();
}

init().catch(notifyError);
