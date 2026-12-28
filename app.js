const SUPABASE_URL = "https://yspqmhytupnzwyahattq.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable__t-dQqbmCObAWx2DAt_dCw_3EydoJ4q";
const COACH_SECRET = "COACH2026";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null, currentProfile = null, isReg = false, allDrills = [], activeDrill = null, stimTimer = null;

function getCW() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
  const y = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return d.getUTCFullYear() + '-W' + String(Math.ceil((((d - y) / 86400000) + 1) / 7)).padStart(2, '0');
}

function renderAuth() {
  document.getElementById('root').innerHTML = `
    <header>
      <div class="flex"><span style="font-size:20px">⚽</span><h1 style="font-weight:800;font-size:18px">Soccer<span class="text-green-400">Train</span></h1></div>
    </header>
    <main style="margin-top:24px">
      <div class="bg-[#131b2e]">
        <h2 style="font-size:20px;font-weight:700;text-align:center;margin-bottom:8px">${isReg ? 'Neuen Account erstellen' : 'Team-Login'}</h2>
        <input id="a-email" type="email" placeholder="E-Mail-Adresse" />
        <input id="a-pass" type="password" placeholder="Passwort (min. 6 Zeichen)" />
        ${isReg ? `
          <input id="r-name" type="text" placeholder="Dein Vorname" />
          <div class="grid">
            <select id="r-p1">
              <option value="TW">TW (Torwart)</option><option value="IV">IV (Innenvert.)</option><option value="AV">AV (Außenvert.)</option>
              <option value="MF" selected>MF (Mittelfeld)</option><option value="AS">AS (Außenspieler)</option><option value="ST">ST (Sturm)</option>
            </select>
            <select id="r-p2">
              <option value="">Keine Nebenpos.</option><option value="TW">TW</option><option value="IV">IV</option>
              <option value="AV">AV</option><option value="MF">MF</option><option value="AS">AS</option><option value="ST">ST</option>
            </select>
          </div>
          <input id="r-code" type="text" placeholder="Optional: Trainer-Code" />
        ` : ''}
        <button id="btn-submit" type="button" class="bg-green-500">${isReg ? 'Registrieren & Starten' : 'Einloggen'}</button>
        <p id="a-err" class="text-red-400 hidden" style="font-size:12px;text-align:center;margin-top:8px"></p>
        <button id="btn-toggle" type="button" style="width:100%;background:transparent;color:#94a3b8;text-decoration:underline;font-size:12px">${isReg ? 'Schon registriert? Zum Login' : 'Noch keinen Account? Registrieren'}</button>
      </div>
    </main>
  `;
  document.getElementById('btn-toggle').onclick = () => { isReg = !isReg; renderAuth(); };
  document.getElementById('btn-submit').onclick = submitAuth;
}

async function submitAuth() {
  const email = document.getElementById('a-email').value.trim();
  const password = document.getElementById('a-pass').value;
  const err = document.getElementById('a-err');
  err.classList.add('hidden');
  if (isReg) {
    const name = document.getElementById('r-name').value.trim() || 'Spieler';
    const primary_position = document.getElementById('r-p1').value;
    const secondary_position = document.getElementById('r-p2').value || null;
    const role = (document.getElementById('r-code').value.trim() === COACH_SECRET) ? 'coach' : 'player';
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) { err.innerText = error.message; err.classList.remove('hidden'); return; }
    if (data.user) {
      await sb.from('profiles').insert({ id: data.user.id, name, role, primary_position, secondary_position });
      startApp(data.user);
    }
  } else {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { err.innerText = error.message; err.classList.remove('hidden'); return; }
    startApp(data.user);
  }
}

async function startApp(user) {
  currentUser = user;
  await sb.from('profiles').update({ last_active_at: new Date().toISOString() }).eq('id', user.id);
  const { data: prof } = await sb.from('profiles').select('*').eq('id', user.id).single();
  currentProfile = prof;
  renderShell();
  switchView('home');
}

function renderShell() {
  document.getElementById('root').innerHTML = `
    <header>
      <div class="flex"><span style="font-size:20px">⚽</span><h1 style="font-weight:800;font-size:18px">Soccer<span class="text-green-400">Train</span></h1></div>
      <span class="text-green-400" style="font-size:12px;font-weight:700;background:#1e293b;padding:4px 10px;border-radius:99px">${currentProfile.name} • ${currentProfile.primary_position}</span>
    </header>
    <main id="view"></main>
    <nav>
      <button onclick="switchView('home')">🏠<br>Home</button>
      <button onclick="switchView('drills')">⚽<br>Training</button>
      <button onclick="switchView('sessions')">🤝<br>Bolzplatz</button>
      <button onclick="switchView('profile')">👤<br>Profil</button>
      ${currentProfile.role === 'coach' ? `<button onclick="switchView('coach')" style="color:#facc15">📋<br>Trainer</button>` : ''}
    </nav>
  `;
}
async function switchView(v) {
  if (stimTimer) { clearInterval(stimTimer); stimTimer = null; }
  const view = document.getElementById('view');
  const cw = getCW();

  if (v === 'home') {
    const { data: wcList } = await sb.from('weekly_challenges').select('*').limit(1);
    const wc = (wcList && wcList[0]) ? wcList[0] : { title: 'Wochenziel: 1x Position + 2x Frei', total_required: 3, position_required: 1 };
    const { data: comps } = await sb.from('completions').select('*, drills(target_positions)').eq('user_id', currentUser.id).eq('calendar_week', cw);
    const wComps = comps || [];
    const posDone = wComps.filter(c => (c.drills?.target_positions || []).includes(currentProfile.primary_position)).length;

    const { data: allC } = await sb.from('completions').select('user_id, profiles(name, primary_position, share_stats_opt_in)').eq('calendar_week', cw);
    const map = {};
    (allC || []).forEach(c => { if (c.profiles?.share_stats_opt_in) { map[c.user_id] = map[c.user_id] || { n: c.profiles.name, p: c.profiles.primary_position, c: 0 }; map[c.user_id].c++; } });
    const top3 = Object.values(map).sort((a, b) => b.c - a.c).slice(0, 3);

    view.innerHTML = `
      <div onclick="openCat('Warm-up & Prävention')" class="bg-[#131b2e]" style="border-color:#10b981;cursor:pointer;display:flex;justify-content:space-between;align-items:center">
        <div><span class="text-green-400" style="font-size:10px;font-weight:700;text-transform:uppercase">Prävention & Lauf-ABC</span><h3 style="font-size:16px;margin:2px 0">Vor jedem Training: Warm-up</h3><p class="text-slate-400">12 Min. FIFA 11+ starten →</p></div><span style="font-size:24px">⚡</span>
      </div>
      <div class="bg-[#131b2e]">
        <div class="flex justify-between"><span class="text-blue-400" style="font-size:11px;font-weight:700;text-transform:uppercase">Wochenaufgabe</span><span class="text-slate-400">${cw}</span></div>
        <h3 style="font-size:16px;margin:6px 0">${wc.title}</h3>
        <div class="flex" style="margin:10px 0">${Array.from({ length: wc.total_required }).map((_, i) => `<div style="width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;border:2px solid ${i < wComps.length ? '#22c55e' : '#334155'};background:${i < wComps.length ? '#22c55e' : 'transparent'};color:${i < wComps.length ? '#052e16' : '#64748b'}">${i < wComps.length ? '✓' : (i < wc.position_required ? 'POS' : i + 1)}</div>`).join('')}</div>
        <p class="text-slate-400">Erledigt: ${wComps.length}/${wc.total_required} (davon ${posDone}/${wc.position_required} für deine Position)</p>
      </div>
      <div class="bg-[#131b2e]">
        <h3 style="font-size:14px;margin-bottom:8px">🏆 Geschütztes Podium (Top 3 / Opt-in)</h3>
        ${top3.length ? top3.map((p, i) => `<div class="bg-slate-900 flex justify-between" style="margin-top:6px;font-size:13px"><span>${['🥇','🥈','🥉'][i]} <b>${p.n}</b> (${p.p})</span><span class="text-green-400" style="font-weight:700">${p.c} Einh.</span></div>`).join('') : '<p class="text-slate-400">Noch keine freigegebenen Ergebnisse diese Woche.</p>'}
      </div>
      <button onclick="openMyPos()" class="bg-[#131b2e]" style="width:100%;text-align:left;display:flex;justify-content:space-between;align-items:center">
        <div><p class="text-slate-400">DFB-Individualtraining</p><p class="text-green-400" style="font-weight:700;font-size:14px">Übungen für meine Position (${currentProfile.primary_position})</p></div><span>🎯</span>
      </button>
    `;
  }

  if (v === 'drills') {
    const { data } = await sb.from('drills').select('*').order('created_at', { ascending: false });
    allDrills = data || [];
    renderDrillList('ALLE', 'ALLE');
  }

  if (v === 'sessions') {
    const { data } = await sb.from('sessions').select('*, profiles(name)').order('session_time', { ascending: true });
    view.innerHTML = `
      <div class="flex justify-between" style="margin-bottom:10px"><h2 style="font-size:16px">Bolzplatz-Sessions</h2><button onclick="document.getElementById('s-form').classList.toggle('hidden')" class="bg-green-500" style="width:auto;padding:8px 12px;font-size:12px">+ Neue Session</button></div>
      <div id="s-form" class="hidden bg-[#131b2e]">
        <input id="s-loc" type="text" placeholder="Ort (z. B. Käfig)" />
        <input id="s-time" type="datetime-local" />
        <input id="s-foc" type="text" placeholder="Fokus (z. B. 2v2 Minitore)" />
        <button onclick="saveSession()" class="bg-green-500">Veröffentlichen</button>
      </div>
      ${(data || []).map(s => `<div class="bg-[#131b2e] flex justify-between"><div><h4 style="font-size:14px">${s.focus}</h4><p class="text-slate-400">📍 ${s.location} • ${(s.participants || []).length} dabei</p></div><button onclick="joinSess('${s.id}')" class="bg-green-500" style="width:auto;padding:8px 12px;font-size:12px">Beitreten</button></div>`).join('') || '<p class="text-slate-400">Keine offenen Sessions.</p>'}
    `;
  }

  if (v === 'profile') {
    const { data: comps } = await sb.from('completions').select('*').eq('user_id', currentUser.id);
    view.innerHTML = `
      <div class="bg-[#131b2e]">
        <h2 style="font-size:18px;margin-bottom:10px">${currentProfile.name}</h2>
        <div class="bg-slate-900" style="text-align:center;margin-bottom:10px"><p class="text-green-400" style="font-size:24px;font-weight:900">${(comps || []).length}</p><p class="text-slate-400">Absolvierte Einheiten gesamt</p></div>
        <div class="grid">
          <select id="p-pos1">${['TW','IV','AV','MF','AS','ST'].map(p => `<option value="${p}" ${currentProfile.primary_position === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
          <select id="p-pos2"><option value="">Keine</option>${['TW','IV','AV','MF','AS','ST'].map(p => `<option value="${p}" ${currentProfile.secondary_position === p ? 'selected' : ''}>${p}</option>`).join('')}</select>
        </div>
        <label class="flex" style="margin-top:12px;font-size:12px"><input id="p-opt" type="checkbox" style="width:auto;margin:0" ${currentProfile.share_stats_opt_in ? 'checked' : ''} /> Meine Werte für Top-3-Podium freigeben</label>
        <button onclick="updateProf()" class="bg-green-500">Speichern</button>
        <button onclick="sb.auth.signOut().then(() => location.reload())" class="bg-slate-800 text-red-400" style="width:100%">Ausloggen</button>
      </div>
    `;
  }

  if (v === 'coach') {
    const { data: players } = await sb.from('profiles').select('*').order('name');
    const { data: comps } = await sb.from('completions').select('*');
    view.innerHTML = `
      <h2 class="text-green-400" style="font-size:16px;margin-bottom:10px">📋 Trainer-Cockpit</h2>
      <div class="bg-[#131b2e]">
        <h3 class="text-slate-400" style="margin-bottom:8px">Team-Aktivität</h3>
        ${(players || []).map(p => `<div class="bg-slate-900 flex justify-between" style="margin-top:6px;font-size:12px"><span><b>${p.name}</b> (${p.primary_position})</span><span class="text-green-400">${(comps || []).filter(c => c.user_id === p.id).length} Einh.</span></div>`).join('')}
      </div>
      <div class="bg-[#131b2e]">
        <h3 class="text-slate-400">Neue Wochenaufgabe</h3>
        <input id="wc-t" type="text" placeholder="Titel (z. B. 1x Position + 2x Frei)" />
        <div class="grid"><input id="wc-tot" type="number" value="3" /><input id="wc-pos" type="number" value="1" /></div>
        <button onclick="saveWC()" class="bg-green-500">Aktivieren</button>
      </div>
      <div class="bg-[#131b2e]">
        <h3 class="text-slate-400">Neue Übung</h3>
        <input id="d-t" type="text" placeholder="Titel" />
        <input id="d-v" type="text" placeholder="YouTube-Link" />
        <select id="d-c"><option>Technik</option><option>Individualtaktik</option><option>Warm-up & Prävention</option><option>Fokus & Kognition</option><option>Athletik</option></select>
        <div class="flex" style="flex-wrap:wrap;margin-top:8px;font-size:12px">${['TW','IV','AV','MF','AS','ST'].map(p => `<label class="flex"><input type="checkbox" class="d-p" value="${p}" style="width:auto;margin:0" checked> ${p}</label>`).join('')}</div>
        <textarea id="d-pts" rows="3" placeholder="Coaching-Punkte..."></textarea>
        <button onclick="addDrill()" class="bg-green-500">Übung speichern</button>
      </div>
    `;
  }
}

function openCat(c) { switchView('drills').then(() => renderDrillList('ALLE', c)); }
function openMyPos() { switchView('drills').then(() => renderDrillList(currentProfile.primary_position, 'ALLE')); }

function renderDrillList(pos = 'ALLE', cat = 'ALLE') {
  const filtered = allDrills.filter(d => (pos === 'ALLE' || (d.target_positions || []).includes(pos)) && (cat === 'ALLE' || d.category === cat));
  document.getElementById('view').innerHTML = `
    <div class="flex" style="overflow-x:auto;padding-bottom:4px">${['ALLE','TW','IV','AV','MF','AS','ST'].map(p => `<button onclick="renderDrillList('${p}', '${cat}')" style="margin:0;padding:6px 12px;font-size:12px;background:${pos === p ? '#22c55e' : '#1e293b'};color:${pos === p ? '#052e16' : '#cbd5e1'}">${p === 'ALLE' ? 'Alle' : p}</button>`).join('')}</div>
    <select onchange="renderDrillList('${pos}', this.value)" style="margin-bottom:12px">
      ${['ALLE','Warm-up & Prävention','Technik','Individualtaktik','Fokus & Kognition','Athletik'].map(c => `<option value="${c}" ${cat === c ? 'selected' : ''}>${c === 'ALLE' ? 'Alle Schwerpunkte' : c}</option>`).join('')}
    </select>
    ${filtered.map(d => `<div onclick="openDetail('${d.id}')" class="bg-[#131b2e]" style="cursor:pointer"><div class="flex justify-between"><span class="text-green-400" style="font-size:11px;font-weight:700">${d.category}</span><span class="text-slate-400">⏱ ${d.duration_minutes} Min.</span></div><h4 style="font-size:15px;margin-top:4px">${d.title}</h4></div>`).join('') || '<p class="text-slate-400" style="text-align:center;padding:16px">Keine Übungen gefunden.</p>'}
  `;
}

async function openDetail(id) {
  activeDrill = allDrills.find(d => d.id === id);
  const { data: qa } = await sb.from('drill_qa').select('*, profiles(name)').eq('drill_id', id).order('created_at');
  document.getElementById('view').innerHTML = `
    <button onclick="switchView('drills')" style="background:transparent;color:#4ade80;padding:0;margin-bottom:10px">← Zurück</button>
    <div class="bg-[#131b2e]">
      <h2 style="font-size:18px">${activeDrill.title}</h2>
      <div style="margin-top:8px"><a href="${activeDrill.video_url}" target="_blank" style="color:#4ade80;text-decoration:underline;font-size:13px">▶ Übungsvideo auf YouTube öffnen</a></div>
      <div class="bg-slate-900" style="margin-top:10px;font-size:13px;white-space:pre-line">${activeDrill.coaching_points || ''}</div>
      <div class="bg-slate-900" style="margin-top:10px;border:1px solid #2563eb">
        <div class="flex justify-between"><span class="text-blue-400" style="font-size:12px;font-weight:700">🧠 Reiz-Generator (Schulterblick)</span><button id="st-btn" onclick="toggleStim()" class="bg-blue-600" style="margin:0;padding:4px 10px;font-size:12px">Starten</button></div>
        <div id="st-box" class="hidden" style="height:100px;border-radius:12px;margin-top:8px;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:900">BEREIT</div>
      </div>
      <button onclick="completeDrill()" class="bg-green-500">Einheit abgeschlossen ✓</button>
    </div>
    <div class="bg-[#131b2e]">
      <h3 style="font-size:14px;margin-bottom:8px">💬 Fragen & Feedback (Q&A)</h3>
      ${(qa || []).map(q => `<div class="bg-slate-900" style="margin-bottom:6px;font-size:12px"><b class="text-green-400">${q.profiles?.name || ''}:</b> ${q.message}</div>`).join('') || '<p class="text-slate-400">Noch keine Fragen.</p>'}
      <input id="qa-m" type="text" placeholder="Frage stellen..." />
      <button onclick="sendQA()" class="bg-slate-800 text-green-400" style="width:100%">Senden</button>
    </div>
  `;
}

function toggleStim() {
  const box = document.getElementById('st-box'), btn = document.getElementById('st-btn');
  if (stimTimer) { clearInterval(stimTimer); stimTimer = null; box.classList.add('hidden'); btn.innerText = 'Starten'; return; }
  box.classList.remove('hidden'); btn.innerText = 'Stopp';
  const items = [{ t: 'ROT • 1', c: '#dc2626' }, { t: 'BLAU • 2', c: '#2563eb' }, { t: 'GELB • 3', c: '#ca8a04' }, { t: 'GRÜN • 4', c: '#16a34a' }];
  const run = () => { const p = items[Math.floor(Math.random() * items.length)]; box.innerText = p.t; box.style.backgroundColor = p.c; };
  run(); stimTimer = setInterval(run, 3500);
}

async function completeDrill() {
  const rpe = prompt('Wie anstrengend war die Einheit? (1 = locker bis 5 = maximal)', '3');
  if (!rpe) return;
  await sb.from('completions').insert({ user_id: currentUser.id, drill_id: activeDrill.id, calendar_week: getCW(), rpe_intensity: Math.min(5, Math.max(1, parseInt(rpe) || 3)) });
  alert('Stark! Einheit gespeichert 💪');
  switchView('home');
}

async function sendQA() {
  const message = document.getElementById('qa-m').value.trim();
  if (!message) return;
  await sb.from('drill_qa').insert({ drill_id: activeDrill.id, user_id: currentUser.id, message });
  openDetail(activeDrill.id);
}

async function saveSession() {
  await sb.from('sessions').insert({ creator_id: currentUser.id, location: document.getElementById('s-loc').value, session_time: document.getElementById('s-time').value, focus: document.getElementById('s-foc').value, participants: [currentUser.id] });
  switchView('sessions');
}

async function joinSess(id) {
  const { data } = await sb.from('sessions').select('participants').eq('id', id).single();
  const list = data.participants || [];
  if (!list.includes(currentUser.id)) { list.push(currentUser.id); await sb.from('sessions').update({ participants: list }).eq('id', id); switchView('sessions'); }
}

async function updateProf() {
  await sb.from('profiles').update({ primary_position: document.getElementById('p-pos1').value, secondary_position: document.getElementById('p-pos2').value || null, share_stats_opt_in: document.getElementById('p-opt').checked }).eq('id', currentUser.id);
  alert('Gespeichert!'); startApp(currentUser);
}

async function saveWC() {
  await sb.from('weekly_challenges').upsert({ calendar_week: getCW(), title: document.getElementById('wc-t').value, total_required: parseInt(document.getElementById('wc-tot').value || 3), position_required: parseInt(document.getElementById('wc-pos').value || 1) }, { onConflict: 'calendar_week' });
  alert('Wochenziel aktiv!');
}

async function addDrill() {
  const target_positions = Array.from(document.querySelectorAll('.d-p:checked')).map(c => c.value);
  await sb.from('drills').insert({ title: document.getElementById('d-t').value, video_url: document.getElementById('d-v').value, category: document.getElementById('d-c').value, coaching_points: document.getElementById('d-pts').value, target_positions });
  alert('Übung erstellt!');
}

sb.auth.getSession().then(({ data }) => { if (data.session) startApp(data.session.user); else renderAuth(); });
