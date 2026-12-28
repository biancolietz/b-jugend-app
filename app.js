const SUPABASE_URL = "https://yspqmhytupnzwyahattq.supabase.co/";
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
    <header class="sticky top-0 bg-[#090d16] border-b border-slate-800 px-4 py-3 flex items-center gap-2">
      <span class="text-xl">⚽</span><h1 class="font-extrabold text-lg">Soccer<span class="text-green-400">Train</span></h1>
    </header>
    <main class="p-4 max-w-md mx-auto mt-6">
      <div class="bg-[#131b2e] border border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 class="text-xl font-bold text-center">${isReg ? 'Neuen Account erstellen' : 'Team-Login'}</h2>
        <input id="a-email" type="email" placeholder="E-Mail-Adresse" class="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
        <input id="a-pass" type="password" placeholder="Passwort (min. 6 Zeichen)" class="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
        ${isReg ? `
          <input id="r-name" type="text" placeholder="Dein Vorname" class="w-full p-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white" />
          <div class="grid grid-cols-2 gap-2">
            <select id="r-p1" class="p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
              <option value="TW">TW (Torwart)</option><option value="IV">IV (Innenvert.)</option><option value="AV">AV (Außenvert.)</option>
              <option value="MF" selected>MF (Mittelfeld)</option><option value="AS">AS (Außenspieler)</option><option value="ST">ST (Sturm)</option>
            </select>
            <select id="r-p2" class="p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white">
              <option value="">Keine Nebenpos.</option><option value="TW">TW</option><option value="IV">IV</option>
              <option value="AV">AV</option><option value="MF">MF</option><option value="AS">AS</option><option value="ST">ST</option>
            </select>
          </div>
          <input id="r-code" type="text" placeholder="Optional: Trainer-Code" class="w-full p-2.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white" />
        ` : ''}
        <button id="btn-submit" type="button" class="w-full py-3 rounded-xl bg-green-500 text-slate-950 font-bold text-sm cursor-pointer">${isReg ? 'Registrieren & Starten' : 'Einloggen'}</button>
        <p id="a-err" class="text-xs text-red-400 text-center hidden"></p>
        <button id="btn-toggle" type="button" class="w-full text-xs text-slate-400 underline cursor-pointer">${isReg ? 'Schon registriert? Zum Login' : 'Noch keinen Account? Registrieren'}</button>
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
    <header class="sticky top-0 z-30 bg-[#090d16] border-b border-slate-800 px-4 py-3 flex justify-between items-center">
      <div class="flex items-center gap-2"><span class="text-xl">⚽</span><h1 class="font-extrabold text-lg">Soccer<span class="text-green-400">Train</span></h1></div>
      <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-slate-800 text-green-400">${currentProfile.name} • ${currentProfile.primary_position}</span>
    </header>
    <main id="view" class="max-w-md mx-auto p-4 space-y-4"></main>
    <nav class="fixed bottom-0 inset-x-0 bg-[#0f172a] border-t border-slate-800 px-2 py-2 flex justify-around z-40 text-[10px] font-bold">
      <button onclick="switchView('home')" class="flex flex-col items-center text-green-400"><span class="text-lg">🏠</span>Home</button>
      <button onclick="switchView('drills')" class="flex flex-col items-center text-slate-300"><span class="text-lg">⚽</span>Training</button>
      <button onclick="switchView('sessions')" class="flex flex-col items-center text-slate-300"><span class="text-lg">🤝</span>Bolzplatz</button>
      <button onclick="switchView('profile')" class="flex flex-col items-center text-slate-300"><span class="text-lg">👤</span>Profil</button>
      ${currentProfile.role === 'coach' ? `<button onclick="switchView('coach')" class="flex flex-col items-center text-yellow-400"><span class="text-lg">📋</span>Trainer</button>` : ''}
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
      <div onclick="openCat('Warm-up & Prävention')" class="bg-gradient-to-r from-emerald-950 to-slate-900 border border-emerald-500/40 rounded-2xl p-4 cursor-pointer flex justify-between items-center">
        <div><span class="text-[10px] uppercase font-bold text-emerald-400">Prävention & Lauf-ABC</span><h3 class="font-bold text-base">Vor jedem Training: Warm-up</h3><p class="text-xs text-slate-300">12 Min. FIFA 11+ starten →</p></div><span class="text-2xl">⚡</span>
      </div>
      <div class="bg-[#131b2e] border border-slate-800 rounded-2xl p-4 space-y-3">
        <div class="flex justify-between"><span class="text-xs font-bold text-blue-400 uppercase">Wochenaufgabe</span><span class="text-[11px] bg-slate-800 px-2 py-0.5 rounded">${cw}</span></div>
        <h3 class="font-bold text-base">${wc.title}</h3>
        <div class="flex gap-3">${Array.from({ length: wc.total_required }).map((_, i) => `<div class="w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs border-2 ${i < wComps.length ? 'bg-green-500 border-green-400 text-slate-950' : 'border-slate-700 text-slate-500'}">${i < wComps.length ? '✓' : (i < wc.position_required ? 'POS' : i + 1)}</div>`).join('')}</div>
        <p class="text-xs text-slate-400">Erledigt: ${wComps.length}/${wc.total_required} (davon ${posDone}/${wc.position_required} für deine Position)</p>
      </div>
      <div class="bg-[#131b2e] border border-slate-800 rounded-2xl p-4 space-y-2">
        <h3 class="font-bold text-sm">🏆 Geschütztes Podium (Top 3 / Opt-in)</h3>
        ${top3.length ? top3.map((p, i) => `<div class="flex justify-between bg-slate-900 px-3 py-2 rounded-xl text-sm"><span>${['🥇','🥈','🥉'][i]} <b>${p.n}</b> (${p.p})</span><span class="font-bold text-green-400">${p.c} Einh.</span></div>`).join('') : '<p class="text-xs text-slate-400">Noch keine freigegebenen Ergebnisse diese Woche.</p>'}
      </div>
      <button onclick="openMyPos()" class="w-full bg-[#131b2e] border border-slate-800 rounded-2xl p-3.5 text-left flex justify-between items-center">
        <div><p class="text-xs text-slate-400">DFB-Individualtraining</p><p class="font-bold text-sm text-green-400">Übungen für meine Position (${currentProfile.primary_position})</p></div><span>🎯</span>
      </button>
    `;
  }

  if (v === 'drills') {
