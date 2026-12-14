// Front end for the three tabs. Plain DOM, no build step. Every value from the API or a CSV
// goes through esc() before it reaches innerHTML.

const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = (v) => (v === null || v === undefined ? '-' : `$${Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 })}`);
const pct = (v) => (v === null || v === undefined ? '-' : `${Math.round(v * 100)}%`);
const num = (v) => (v === null || v === undefined ? '-' : Number(v).toFixed(2));
const badge = (v, text = v) => `<span class="badge v-${esc(v)}">${esc(String(text).replaceAll('_', ' '))}</span>`;

const state = {
  catalog: null,
  format: 'UGC',
  brief: null,
  creatives: [],
  filter: 'all',
  selected: null,
  fresh: new Set(),
  current: null,
  manifest: null,
  unsaved: null,
  playing: false,
  t: 0,
};

async function api(path, options = {}) {
  const res = await fetch(path, { headers: { 'content-type': 'application/json' }, ...options, body: options.body ? JSON.stringify(options.body) : undefined });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `${res.status} on ${path}`);
  return body;
}

function showError(target, error) {
  target.innerHTML = `<p class="warning">${esc(error.message)}</p>`;
}

/* Tabs */
function showTab(name) {
  history.replaceState(null, '', `#${name}`);
  for (const b of document.querySelectorAll('[role=tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
  for (const s of document.querySelectorAll('.tab')) s.hidden = s.id !== `tab-${name}`;
  if (name === 'timeline') renderTimelinePicker();
  if (name === 'log') loadLog();
}

/* Tab 1: formats and briefs */
function renderFormats() {
  $('format-list').innerHTML = state.catalog.formats.map((f) => `
    <button class="format-card" data-format="${esc(f.id)}" aria-pressed="${f.id === state.format}">
      <strong>${esc(f.name)} <span class="mono">${esc(f.id)}</span></strong>
      <span>${esc(f.seconds)}s, ${esc(f.ratio.replace('x', ':'))}, ${esc(f.beats)} beats. ${esc(f.summary)}</span>
    </button>`).join('');
  const format = state.catalog.formats.find((f) => f.id === state.format);
  const chars = Object.fromEntries(state.catalog.characters.map((c) => [c.id, c]));
  $('lead').innerHTML = format.leads.map((id) => `<option value="${esc(id)}">${esc(chars[id].name)}, ${esc(chars[id].role)}</option>`).join('');
}

function renderHooks() {
  const angle = state.catalog.angles.find((a) => a.id === $('angle').value);
  $('hook').innerHTML = angle.hooks.map((h, i) => `<option value="${i + 1}">H${i + 1}: ${esc(h)}</option>`).join('');
}

function renderBrief(brief) {
  const scenes = brief.scenes.map((s) => `
    <tr>
      <td class="mono">${s.start}-${s.end}s</td>
      <td><strong>${esc(s.beat.replaceAll('_', ' '))}</strong><br><span class="muted small">${esc(s.purpose)}</span></td>
      <td>${esc(s.shot)}<details><summary>Image/video prompt</summary><p class="mono">${esc(s.visual_prompt)}</p></details></td>
      <td>${esc(s.vo)}</td>
      <td>${esc(s.caption)}</td>
    </tr>`).join('');
  const cast = brief.cast.map((c) => `
    <div class="cast-card">
      <p><strong>${esc(c.name)}</strong> <span class="mono">${esc(c.token)}</span></p>
      <p class="muted">${esc(c.role)}</p>
      <p>Look: ${esc(c.look)}</p>
      <p>Wardrobe: ${esc(c.wardrobe)}</p>
      <p>Setting: ${esc(c.setting)}</p>
      <p>Voice: ${esc(c.voice)}</p>
      <p class="mono small">seed ${esc(c.seed)}</p>
      <p class="muted">Avoid: ${esc(c.negative)}</p>
    </div>`).join('');
  const warnings = brief.warnings.map((w) => `<p class="warning">${esc(w)}</p>`).join('');
  $('brief').innerHTML = `
    <div class="brief-head">
      <h2>${esc(brief.format_name)}: ${esc(brief.angle_label)}, hook ${esc(brief.hook)}</h2>
      <span class="name">${esc(brief.meta_name)}</span>
    </div>
    <p class="muted">${esc(brief.seconds)} seconds, ${esc(brief.ratio.replace('x', ':'))}. Copy source: ${esc(brief.source)}. Claims check: ${badge(brief.claims.verdict)}</p>
    ${warnings}
    <div class="scroll"><table>
      <thead><tr><th>Time</th><th>Beat</th><th>Shot</th><th>Voiceover</th><th>Caption</th></tr></thead>
      <tbody>${scenes}</tbody>
    </table></div>
    <h2>Character bible</h2>
    <p class="muted small">Paste the token and the look line into every image or video prompt so the character holds across scenes and iterations.</p>
    <div class="cast">${cast}</div>
    <h2>CTA</h2>
    <p>${esc(brief.cta.offer)}. <span class="mono small">${esc(brief.cta.url)}</span></p>
    <p class="muted small">${esc(brief.cta.disclaimer)}</p>`;
}

async function generate() {
  $('brief-status').textContent = 'Generating...';
  try {
    state.brief = await api('/api/briefs', { method: 'POST', body: { format: state.format, angle: $('angle').value, hook: Number($('hook').value), lead: $('lead').value } });
    renderBrief(state.brief);
    state.unsaved = { brief: state.brief, meta_name: state.brief.meta_name, id: null };
    state.current = state.unsaved;
    $('add-brief').disabled = false;
    $('brief-status').textContent = 'Not saved yet. Add it to the log to track it and export a render manifest.';
  } catch (error) {
    showError($('brief'), error);
    $('brief-status').textContent = '';
  }
}

async function addBrief() {
  const b = state.brief;
  try {
    const creative = await api('/api/creatives', { method: 'POST', body: { spec: { format: b.format, angle: b.angle, hook: b.hook, lead: b.lead }, brief: b, made_by: 'agent:brief-generator' } });
    state.current = creative;
    state.unsaved = null;
    state.fresh = new Set([creative.id]);
    $('add-brief').disabled = true;
    $('brief-status').textContent = `Saved as ${creative.id}, ${creative.meta_name}.`;
  } catch (error) {
    $('brief-status').textContent = error.message;
  }
}

async function runClaims() {
  const out = await api('/api/claims', { method: 'POST', body: { text: $('claims-text').value } });
  const flags = out.flags.map((f) => `<div class="flag v-${f.severity === 'block' ? 'block' : 'review'}"><strong>${esc(f.rule.replaceAll('_', ' '))}</strong> on "${esc(f.match)}". ${esc(f.why)}</div>`).join('');
  $('claims-out').innerHTML = `<p>Verdict: ${badge(out.verdict)}</p>${flags}`;
}

/* Tab 2: timeline, naming, manifest */
async function renderTimelinePicker() {
  state.creatives = await api('/api/creatives');
  const options = state.creatives.map((c) => `<option value="${esc(c.id)}">${esc(c.id)}  ${esc(c.meta_name)}</option>`);
  if (state.unsaved) options.unshift('<option value="unsaved">Unsaved brief from tab 1</option>');
  $('timeline-pick').innerHTML = options.join('');
  $('timeline-pick').value = state.current?.id ?? (state.unsaved ? 'unsaved' : state.creatives[0]?.id);
  selectTimeline($('timeline-pick').value);
}

async function selectTimeline(value) {
  state.current = value === 'unsaved' ? state.unsaved : state.creatives.find((c) => c.id === value);
  state.t = 0;
  stop();
  if (!state.current) return;
  $('phone').classList.toggle('r4x5', state.current.brief.ratio === '4x5');
  drawTimeline();
  renderNamer();
  state.manifest = null;
  $('manifest-download').disabled = true;
  if (state.current.id) {
    state.manifest = await api(`/api/creatives/${state.current.id}/manifest`);
    $('manifest').textContent = JSON.stringify(state.manifest, null, 2);
    $('manifest-download').disabled = false;
  } else {
    $('manifest').textContent = 'Add this brief to the log (tab 1) to export its render manifest.';
  }
}

function sceneAt(t) {
  const scenes = state.current.brief.scenes;
  return scenes.find((s) => t >= s.start && t < s.end) ?? scenes[scenes.length - 1];
}

function drawTimeline() {
  const brief = state.current.brief;
  const active = sceneAt(state.t);
  $('timeline').innerHTML = brief.scenes.map((s) => `
    <button class="seg ${s === active ? 'on' : ''}" style="flex:${s.seconds}" data-start="${s.start}" title="${esc(s.beat)}">${esc(s.beat.replaceAll('_', ' '))} ${s.seconds}s</button>`).join('')
    + `<div class="playhead" style="left:${(state.t / brief.seconds) * 100}%"></div>`;
  $('phone-beat').textContent = `${active.index}/${brief.scenes.length}  ${active.beat}`;
  $('phone-shot').textContent = active.shot;
  $('phone-caption').textContent = active.caption;
  $('clock').textContent = `${state.t.toFixed(1)}s / ${brief.seconds}s`;
  $('scene-detail').innerHTML = `<p><strong>VO:</strong> ${esc(active.vo)}</p><p class="muted small mono">${esc(active.visual_prompt)}</p>`;
}

let raf = null;
let last = 0;
function tick(now) {
  state.t += (now - last) / 1000;
  last = now;
  if (state.t >= state.current.brief.seconds) {
    state.t = 0;
    stop();
  }
  drawTimeline();
  if (state.playing) raf = requestAnimationFrame(tick);
}
function play() {
  state.playing = true;
  $('play').textContent = 'Pause';
  last = performance.now();
  raf = requestAnimationFrame(tick);
}
function stop() {
  state.playing = false;
  $('play').textContent = 'Play';
  cancelAnimationFrame(raf);
}

const nameFields = ['date', 'format', 'angle', 'hook', 'creator', 'seconds', 'ratio', 'version'];

function renderNamer() {
  const b = state.current.brief;
  const values = { date: state.current.created_at ?? new Date().toISOString().slice(0, 10), format: b.format, angle: b.angle, hook: b.hook, creator: b.lead, seconds: b.seconds, ratio: b.ratio, version: 1 };
  const parsed = parseName(state.current.meta_name);
  if (parsed) Object.assign(values, parsed);
  $('namer').innerHTML = nameFields.map((f) => `<label>${f}<input data-field="${f}" value="${esc(values[f])}"></label>`).join('');
  updateName();
}

function updateName() {
  const v = Object.fromEntries([...document.querySelectorAll('#namer input')].map((i) => [i.dataset.field, i.value.trim()]));
  const clean = (s) => s.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  $('name-out').textContent = `${v.date.replaceAll('-', '').slice(2)}_${clean(v.format)}_${clean(v.angle)}_H${v.hook}_${clean(v.creator)}_${v.seconds}s_${v.ratio}_v${v.version}`;
}

// Mirrors src/naming.js parseName so the page can explain any ad name without a round trip.
function parseName(name) {
  const m = String(name).trim().match(/^(\d{6})_([A-Z]+)_([A-Z]+)_H(\d+)_([A-Z0-9-]+)_(\d+)s_(\d+x\d+)_v(\d+)$/);
  if (!m) return null;
  return { date: `20${m[1].slice(0, 2)}-${m[1].slice(2, 4)}-${m[1].slice(4, 6)}`, format: m[2], angle: m[3], hook: Number(m[4]), creator: m[5], seconds: Number(m[6]), ratio: m[7], version: Number(m[8]) };
}

// Saves only inputProps: that object is the file `remotion render --props` expects.
function downloadProps() {
  if (!state.manifest) return;
  const blob = new Blob([JSON.stringify(state.manifest.inputProps, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${state.manifest.inputProps.meta_name}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* Tab 3: performance log */
const verdicts = ['all', 'winner', 'winner_weak_hook', 'fatigued', 'watch', 'learning', 'loser', 'not_live'];

async function loadLog() {
  const [creatives, learn] = await Promise.all([api('/api/creatives'), api('/api/learnings')]);
  state.creatives = creatives;
  const t = learn.targets;
  $('rules').textContent = `Rules, in order: under $${t.min_spend} spend is learning. ROAS down ${t.fatigue_drop * 100}% or more from the first half of the run to the second is fatigued. ROAS at least ${t.roas} with CPA at most $${t.cpa} is a winner, and a weak-hook winner if thumbstop is under ${t.thumbstop * 100}%. Within 25% of target ROAS is watch. Everything else is a loser.`;
  renderSummary();
  renderFilters();
  renderTable();
  renderLearnings(learn);
  if (state.selected) renderDetail(state.selected);
}

function renderSummary() {
  const live = state.creatives.filter((c) => c.metrics.spend > 0);
  const spend = live.reduce((s, c) => s + c.metrics.spend, 0);
  const revenue = live.reduce((s, c) => s + c.metrics.revenue, 0);
  const count = (v) => state.creatives.filter((c) => c.verdict === v).length;
  const stats = [
    [money(spend), 'spend in log'],
    [num(spend ? revenue / spend : null), 'blended ROAS'],
    [count('winner') + count('winner_weak_hook'), 'winners'],
    [count('fatigued'), 'fatigued'],
    [new Set(live.map((c) => c.format)).size, 'formats with spend'],
    [state.creatives.filter((c) => c.status === 'briefed').length, 'briefed, not live'],
  ];
  $('summary').innerHTML = stats.map(([v, l]) => `<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
}

function renderFilters() {
  $('filters').innerHTML = verdicts.map((v) => {
    const n = v === 'all' ? state.creatives.length : state.creatives.filter((c) => c.verdict === v).length;
    return `<button data-filter="${v}" aria-pressed="${state.filter === v}">${esc(v.replaceAll('_', ' '))} (${n})</button>`;
  }).join('');
}

function renderTable() {
  const rows = state.creatives.filter((c) => state.filter === 'all' || c.verdict === state.filter);
  $('log-table').innerHTML = `
    <thead><tr><th>ID</th><th>Ad name</th><th>Made by</th><th>Status</th><th class="num">Spend</th><th class="num">ROAS</th><th class="num">CPA</th><th class="num">Thumbstop</th><th class="num">Hold</th><th>Verdict</th></tr></thead>
    <tbody>${rows.map((c) => `
      <tr data-id="${esc(c.id)}" class="${c.id === state.selected ? 'selected' : ''} ${state.fresh.has(c.id) ? 'fresh' : ''}">
        <td class="mono">${esc(c.id)}</td>
        <td class="mono small">${esc(c.meta_name)}</td>
        <td class="small">${esc(c.made_by)}</td>
        <td class="small">${esc(c.status)}</td>
        <td class="num">${money(c.metrics.spend)}</td>
        <td class="num">${num(c.metrics.roas)}</td>
        <td class="num">${money(c.metrics.cpa)}</td>
        <td class="num">${pct(c.metrics.thumbstop_rate)}</td>
        <td class="num">${pct(c.metrics.hold_rate)}</td>
        <td>${badge(c.verdict)}</td>
      </tr>`).join('')}</tbody>`;
}

function learnTable(rows, label) {
  return `<thead><tr><th>${label}</th><th class="num">Ads</th><th class="num">Winning</th><th class="num">Fatigued</th><th class="num">Spend</th><th class="num">ROAS</th><th class="num">Stop</th></tr></thead>
    <tbody>${rows.map((r) => `<tr><td class="mono">${esc(r.key)}</td><td class="num">${r.creatives}</td><td class="num">${r.winners}</td><td class="num">${r.fatigued}</td><td class="num">${money(r.spend)}</td><td class="num">${num(r.roas)}</td><td class="num">${pct(r.thumbstop_rate)}</td></tr>`).join('')}</tbody>`;
}

function renderLearnings(learn) {
  $('by-format').innerHTML = learnTable(learn.by_format, 'Format');
  $('by-angle').innerHTML = learnTable(learn.by_angle, 'Angle');
}

function sparkline(daily) {
  if (daily.length < 2) return '';
  const values = daily.map((d) => (d.spend ? d.revenue / d.spend : 0));
  const max = Math.max(...values, 2);
  const w = 260;
  const h = 48;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * h}`).join(' ');
  const target = h - (1.8 / max) * h;
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Daily ROAS">
    <line x1="0" x2="${w}" y1="${target}" y2="${target}" stroke="currentColor" stroke-opacity="0.25" stroke-dasharray="3 3"/>
    <polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${points}"/></svg>
    <p class="muted small">Daily ROAS, ${esc(daily[0].date)} to ${esc(daily[daily.length - 1].date)}. Dashed line is the 1.8 target.</p>`;
}

const ITERABLE = new Set(['winner', 'winner_weak_hook', 'fatigued', 'watch']);

function iterationCard(c) {
  const n = c.iteration_note;
  const scope = n.variables?.length > 1 ? `changes ${n.variables.length} variables` : 'one variable';
  return `<div class="iteration">
    <p><strong>${esc(c.id)} ${esc(n.test)}</strong> <span class="muted small">(${esc(scope)})</span> <span class="mono small">${esc(c.meta_name)}</span></p>
    <p><strong>Changed:</strong> ${esc(n.changed)}</p>
    <p><strong>Kept:</strong> ${esc(n.kept)}</p>
    <p class="muted">${esc(n.hypothesis)}</p>
  </div>`;
}

function renderDetail(id) {
  const c = state.creatives.find((x) => x.id === id);
  if (!c) return;
  const children = state.creatives.filter((x) => x.parent_id === c.id);
  const parentNote = c.iteration_note ? `<p class="small">Iteration of <strong>${esc(c.parent_id)}</strong>. ${esc(c.iteration_note.test)}: kept ${esc(c.iteration_note.kept)}, changed ${esc(c.iteration_note.changed)}.</p>` : '';
  $('detail').innerHTML = `
    <div class="brief-head"><h2>${esc(c.id)} ${esc(c.brief.format_name)}, ${esc(c.brief.angle_label)}</h2>${badge(c.verdict)}</div>
    <p class="mono small">${esc(c.meta_name)}</p>
    <p>${esc(c.reason)}</p>
    <p><strong>Next:</strong> ${esc(c.next_action)}</p>
    <p class="muted small">Hook: "${esc(c.brief.rewritten_hook_line ?? c.brief.hook_line)}"${c.brief.rewritten_hook_line ? ` (model rewrite of ${esc(c.angle)} H${esc(c.hook)})` : ''} Lead: ${esc(c.brief.cast[0].name)}. Made by ${esc(c.made_by)}.</p>
    ${parentNote}
    ${sparkline(c.daily)}
    <div class="row">
      <button id="iterate" class="primary" ${ITERABLE.has(c.verdict) ? '' : 'disabled'}>Generate next 3 iterations</button>
      <button id="open-timeline">Open in timeline</button>
    </div>
    <p id="iterate-out" class="small muted">${ITERABLE.has(c.verdict) ? '' : 'Iterations come from winners, weak-hook winners, fatigued or watch creatives.'}</p>
    ${children.length ? `<h2>Iterations briefed from this creative</h2>${children.map(iterationCard).join('')}` : ''}`;
}

async function iterate() {
  const id = state.selected;
  $('iterate').disabled = true;
  try {
    const out = await api(`/api/creatives/${id}/iterations`, { method: 'POST' });
    state.fresh = new Set(out.created.map((c) => c.id));
    await loadLog();
    const skipped = (out.skipped ?? []).map((s) => `${s.test} skipped: ${s.why}`).join(' ');
    if (out.pending.length) {
      $('iterate-out').textContent = `This creative already has ${out.pending.length} iterations waiting to launch. Launch or drop those first.`;
    } else if (out.created.length) {
      $('iterate-out').textContent = `Briefed ${out.created.map((c) => c.id).join(', ')}. They are in the log as briefed, marked in amber. ${skipped}`.trim();
    } else {
      $('iterate-out').textContent = `Nothing new to test from this creative. ${skipped}`.trim();
    }
  } catch (error) {
    $('iterate-out').textContent = error.message;
  }
}

async function importCsv(text) {
  try {
    const out = await api('/api/import', { method: 'POST', body: { csv: text } });
    const misses = out.unmatched.map((u) => `line ${u.line} "${esc(u.name)}": ${esc(u.why)}`).join('; ');
    state.fresh = new Set(out.updated_creatives);
    await loadLog();
    $('import-out').innerHTML = `Imported ${out.matched} of ${out.rows} rows into ${out.updated_creatives.length} creatives (${esc(out.updated_creatives.join(', '))}).${misses ? ` Not matched: ${misses}.` : ''}`;
  } catch (error) {
    $('import-out').innerHTML = `<span class="warning">${esc(error.message)}</span>`;
  }
}

/* Wiring */
function wire() {
  document.querySelector('.tabs').addEventListener('click', (e) => e.target.dataset.tab && showTab(e.target.dataset.tab));
  $('format-list').addEventListener('click', (e) => {
    const card = e.target.closest('[data-format]');
    if (!card) return;
    state.format = card.dataset.format;
    renderFormats();
    generate();
  });
  $('angle').addEventListener('change', renderHooks);
  $('generate').addEventListener('click', generate);
  $('add-brief').addEventListener('click', addBrief);
  $('claims-run').addEventListener('click', runClaims);
  $('timeline-pick').addEventListener('change', (e) => selectTimeline(e.target.value));
  $('play').addEventListener('click', () => (state.playing ? stop() : play()));
  $('timeline').addEventListener('click', (e) => {
    const seg = e.target.closest('[data-start]');
    if (!seg) return;
    state.t = Number(seg.dataset.start);
    drawTimeline();
  });
  $('namer').addEventListener('input', updateName);
  $('name-parse').addEventListener('input', (e) => {
    const parsed = parseName(e.target.value);
    $('name-parsed').textContent = e.target.value ? (parsed ? JSON.stringify(parsed, null, 2) : 'Does not follow YYMMDD_FORMAT_ANGLE_H#_CREATOR_##s_RATIO_v#') : '';
  });
  $('manifest-copy').addEventListener('click', () => navigator.clipboard.writeText($('manifest').textContent));
  $('manifest-download').addEventListener('click', downloadProps);
  $('filters').addEventListener('click', (e) => {
    if (!e.target.dataset.filter) return;
    state.filter = e.target.dataset.filter;
    renderFilters();
    renderTable();
  });
  $('log-table').addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-id]');
    if (!row) return;
    state.selected = row.dataset.id;
    renderTable();
    renderDetail(state.selected);
  });
  $('detail').addEventListener('click', (e) => {
    if (e.target.id === 'iterate') iterate();
    if (e.target.id === 'open-timeline') {
      state.current = state.creatives.find((c) => c.id === state.selected);
      showTab('timeline');
    }
  });
  $('csv-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (file) importCsv(await file.text());
    e.target.value = '';
  });
  $('csv-sample').addEventListener('click', async () => importCsv(await (await fetch('samples/meta-export-sample.csv')).text()));
  const confirmReset = (open) => {
    $('reset').hidden = open;
    $('reset-confirm').hidden = !open;
  };
  $('reset').addEventListener('click', () => confirmReset(true));
  $('reset-no').addEventListener('click', () => confirmReset(false));
  $('reset-yes').addEventListener('click', async () => {
    confirmReset(false);
    try {
      await api('/api/reset', { method: 'POST', body: { confirm: 'reset' } });
    } catch (error) {
      $('import-out').innerHTML = `<span class="warning">${esc(error.message)}</span>`;
      return;
    }
    state.selected = null;
    state.fresh = new Set();
    $('import-out').textContent = 'Demo data restored.';
    $('detail').innerHTML = '<p class="empty">Click a row to see why it got its verdict.</p>';
    loadLog();
  });
}

async function init() {
  const [catalog, health] = await Promise.all([api('/api/catalog'), api('/api/health')]);
  state.catalog = catalog;
  $('product-line').textContent = `Demo product: ${catalog.product.brand} ${catalog.product.name}, ${catalog.product.key_fact}. Fictional brand, generated numbers.`;
  $('mode').textContent = health.mode === 'offline' ? 'Offline templates, no API key needed' : `Live copy: ${health.mode}`;
  $('angle').innerHTML = catalog.angles.map((a) => `<option value="${esc(a.id)}">${esc(a.label)} (${esc(a.id)})</option>`).join('');
  $('angle').value = 'SKEPTIC';
  renderHooks();
  renderFormats();
  wire();
  generate();
  const start = location.hash.slice(1);
  if (['timeline', 'log'].includes(start)) showTab(start);
}

init().catch((error) => showError($('brief'), error));
