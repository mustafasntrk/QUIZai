/* Üye girişi, kullanım süresi kaydı ve yapımcı paneli (Supabase) */
(function () {
  const C = window.OQ_CONFIG || {};
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const main = $('appMain');
  if (!C.url || !C.key || !window.supabase) { main.classList.remove('hidden'); return; }

  const sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ozetquiz-auth' } });
  let me = null;

  const TR = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'İ': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
  const slug = u => u.trim().toLocaleLowerCase('tr').replace(/[çğıİöşüâîû]/g, c => TR[c] || c).replace(/[^a-z0-9._-]/g, '');
  const mail = u => slug(u) + '@uye.ozetquiz.app';
  const fmt = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} sa ${m} dk` : m ? `${m} dk` : `${s % 60} sn`; };
  const ago = d => { if (!d) return 'hiç'; const s = (Date.now() - new Date(d)) / 1000; if (s < 120) return 'şimdi aktif'; if (s < 3600) return Math.round(s / 60) + ' dk önce'; if (s < 86400) return Math.round(s / 3600) + ' sa önce'; return new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) + ' ' + new Date(d).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); };

  /* ---------- giriş ekranı ---------- */
  let mode = 'in';
  function showAuth(msg) {
    main.classList.add('hidden'); document.body.classList.remove('adm'); $('admin').classList.add('hidden'); $('ubar').classList.add('hidden');
    $('auth').classList.remove('hidden');
    $('aErr').textContent = msg || ''; $('aErr').classList.toggle('hidden', !msg);
  }
  function setMode(m) {
    mode = m;
    $('tabIn').classList.toggle('on', m === 'in'); $('tabUp').classList.toggle('on', m === 'up');
    $('aGo').textContent = m === 'in' ? 'Giriş yap' : 'Kayıt ol';
    $('aPass').autocomplete = m === 'in' ? 'current-password' : 'new-password';
    $('aErr').classList.add('hidden');
  }
  $('tabIn').onclick = () => setMode('in'); $('tabUp').onclick = () => setMode('up');
  $('aForm').onsubmit = async e => {
    e.preventDefault();
    const u = $('aUser').value.trim(), p = $('aPass').value;
    const err = t => { $('aErr').textContent = t; $('aErr').classList.remove('hidden'); };
    if (slug(u).length < 3) return err('Kullanıcı adı en az 3 harf veya rakam olmalı.');
    if (p.length < 6) return err('Şifre en az 6 karakter olmalı.');
    $('aGo').disabled = true; $('aGo').textContent = 'Bekle...';
    try {
      if (mode === 'up') {
        const { error } = await sb.auth.signUp({ email: mail(u), password: p, options: { data: { username: u } } });
        if (error) throw error;
        const s = await sb.auth.getSession();
        if (!s.data.session) { const r = await sb.auth.signInWithPassword({ email: mail(u), password: p }); if (r.error) throw r.error; }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: mail(u), password: p });
        if (error) throw error;
      }
      $('aPass').value = '';
      await enter();
    } catch (x) {
      const m = String(x && x.message || x);
      err(/already|registered|exists/i.test(m) ? 'Bu kullanıcı adı alınmış.' : /invalid login|credentials/i.test(m) ? 'Kullanıcı adı veya şifre yanlış.' : /confirm/i.test(m) ? 'Hesap onayı bekleniyor. Yapımcı e-posta onayını kapatmalı.' : /fetch|network/i.test(m) ? 'İnternet bağlantısı yok. Giriş için internet gerekli.' : 'Olmadı: ' + m);
    }
    $('aGo').disabled = false; setMode(mode);
  };
  $('logout').onclick = async () => { await flush(true); stopTrack(); await sb.auth.signOut(); me = null; setMode('in'); showAuth(); };

  async function enter() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return showAuth();
    const { data: prof, error } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
    if (error || !prof) return showAuth('Profil bulunamadı. Yapımcı veritabanı kurulumunu tamamlamalı.');
    if (prof.blocked) { await sb.auth.signOut(); return showAuth('Hesabın yapımcı tarafından durduruldu.'); }
    me = prof;
    $('auth').classList.add('hidden'); main.classList.remove('hidden');
    $('ubar').classList.remove('hidden'); $('uname').textContent = prof.username;
    $('urol').textContent = prof.rol || ''; $('urol').classList.toggle('hidden', !prof.rol);
    $('adminBtn').classList.toggle('hidden', !prof.is_admin);
    startTrack();
  }

  /* ---------- süre kaydı ---------- */
  let sid = null, secs = 0, tick = null, lastTick = 0, lastSave = 0, hiddenAt = 0, saving = false;
  async function newSession() {
    secs = 0; sid = null;
    const { data, error } = await sb.from('sessions').insert({ seconds: 0 }).select('id').single();
    if (!error) sid = data.id;
  }
  async function flush(force) {
    if (!me || saving) return;
    if (!sid) { await newSession(); if (!sid) return; }
    if (!force && Date.now() - lastSave < 30000) return;
    saving = true;
    const { error } = await sb.from('sessions').update({ seconds: Math.round(secs), last_seen: new Date().toISOString() }).eq('id', sid);
    if (!error) lastSave = Date.now();
    saving = false;
  }
  function startTrack() {
    stopTrack(); lastTick = Date.now(); newSession();
    tick = setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === 'visible') secs += Math.min(15, (now - lastTick) / 1000);
      lastTick = now; flush(false);
    }, 5000);
  }
  function stopTrack() { clearInterval(tick); tick = null; }
  document.addEventListener('visibilitychange', () => {
    if (!me) return;
    if (document.visibilityState === 'hidden') { secs += Math.min(15, (Date.now() - lastTick) / 1000); lastTick = Date.now(); hiddenAt = Date.now(); flush(true); }
    else { lastTick = Date.now(); if (hiddenAt && Date.now() - hiddenAt > 5 * 60000) newSession(); }
  });
  window.addEventListener('pagehide', () => { if (me) flush(true); });

  window.OQ = { log: (kind, detail) => { if (me) sb.from('events').insert({ kind, detail }).then(() => {}, () => {}); } };

  /* ---------- yapımcı paneli ---------- */
  let stats = [];
  const KIND = { ozet: 'Özet çıkardı', quiz: 'Quiz çözdü', video: 'Video yaptı' };
  async function loadAdmin() {
    $('adList').innerHTML = '<div class="status"><div class="spin"></div><div>Yükleniyor...</div></div>';
    await flush(true);
    const { data, error } = await sb.from('member_stats').select('*').order('last_seen', { ascending: false, nullsFirst: false });
    if (error) { $('adList').innerHTML = `<div class="err-box">${esc(error.message)}</div>`; return; }
    stats = data;
    const sum = k => data.reduce((a, x) => a + (x[k] || 0), 0);
    const active = data.filter(x => x.last_seen && Date.now() - new Date(x.last_seen) < 120000).length;
    $('adKpi').innerHTML = [['Üye', data.length], ['Şu an aktif', active], ['Bugün toplam', fmt(sum('today_seconds'))], ['Son 7 gün', fmt(sum('week_seconds'))]]
      .map(([l, v]) => `<div><small>${l}</small><b>${esc(v)}</b></div>`).join('');
    const max = Math.max(1, ...data.map(x => x.week_seconds));
    $('adList').innerHTML = data.map((x, i) => `<button class="mem" data-m="${i}">
      <span class="mh"><b>${esc(x.username)}</b>${x.rol ? `<em class="rol">${esc(x.rol)}</em>` : ''}${x.is_admin ? '<em>Yapımcı</em>' : ''}${x.blocked ? '<em class="bl">Durduruldu</em>' : ''}<span class="note">${esc(ago(x.last_seen))}</span></span>
      <span class="mbar"><i style="width:${(x.week_seconds / max * 100).toFixed(1)}%"></i></span>
      <span class="mnums"><span>Bugün <b>${fmt(x.today_seconds)}</b></span><span>7 gün <b>${fmt(x.week_seconds)}</b></span><span>Toplam <b>${fmt(x.total_seconds)}</b></span></span>
    </button>`).join('') || '<p class="note">Henüz üye yok.</p>';
    $('adDet').classList.add('hidden'); $('adList').classList.remove('hidden');
  }
  async function detail(x) {
    $('adList').classList.add('hidden'); $('adDet').classList.remove('hidden');
    $('dName').textContent = x.username;
    $('dMeta').textContent = `Üyelik: ${new Date(x.created_at).toLocaleDateString('tr-TR')} · ${x.session_count} oturum · toplam ${fmt(x.total_seconds)} · son görülme ${ago(x.last_seen)}`;
    $('dBlock').textContent = x.blocked ? 'Erişimi aç' : 'Erişimi durdur';
    $('dAdmin').textContent = x.is_admin ? 'Yapımcılığı kaldır' : 'Yapımcı yap';
    $('dRol').textContent = x.rol ? `Özel rolü kaldır (${x.rol})` : 'Özel rol ver';
    const self = x.id === me.id; $('dBlock').disabled = self; $('dAdmin').disabled = self; $('dDel').disabled = self; $('dWipe').disabled = false;
    $('dRol').dataset.id = $('dDel').dataset.id = $('dWipe').dataset.id = $('dBlock').dataset.id = $('dAdmin').dataset.id = x.id;
    $('dSes').innerHTML = $('dEv').innerHTML = '<li class="note">Yükleniyor...</li>';
    const since = new Date(Date.now() - 13 * 86400000); since.setHours(0, 0, 0, 0);
    const [ses, ev, days] = await Promise.all([
      sb.from('sessions').select('*').eq('user_id', x.id).order('started_at', { ascending: false }).limit(30),
      sb.from('events').select('*').eq('user_id', x.id).order('at', { ascending: false }).limit(40),
      sb.from('sessions').select('started_at,seconds').eq('user_id', x.id).gte('started_at', since.toISOString()).limit(2000)
    ]);
    const byDay = {}; for (const s of days.data || []) { const k = new Date(s.started_at).toLocaleDateString('tr-TR'); byDay[k] = (byDay[k] || 0) + s.seconds; }
    const dl = []; for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000); dl.push({ k: d.toLocaleDateString('tr-TR'), l: d.toLocaleDateString('tr-TR', { weekday: 'short' }), d: d.getDate() }); }
    const mx = Math.max(60, ...dl.map(d => byDay[d.k] || 0));
    $('dDays').innerHTML = dl.map(d => `<div title="${esc(d.k)}: ${fmt(byDay[d.k] || 0)}"><i style="height:${((byDay[d.k] || 0) / mx * 100).toFixed(1)}%"></i><small>${d.d}</small></div>`).join('');
    $('dSes').innerHTML = (ses.data || []).map(s => `<li><span>${new Date(s.started_at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span><b>${fmt(s.seconds)}</b></li>`).join('') || '<li class="note">Oturum yok.</li>';
    $('dEv').innerHTML = (ev.data || []).map(e => { const d = e.detail || {}; return `<li><span>${esc(KIND[e.kind] || e.kind)}${d.name ? ': ' + esc(d.name) : ''}${d.score != null ? ` · %${esc(d.score)} (${esc(d.n)} soru)` : ''}</span><span class="note">${new Date(e.at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></li>`; }).join('') || '<li class="note">Henüz etkinlik yok.</li>';
  }
  $('adList').onclick = e => { const b = e.target.closest('[data-m]'); if (b) detail(stats[+b.dataset.m]); };
  $('dBack').onclick = loadAdmin;
  $('adRef').onclick = loadAdmin;
  const upd = async (id, patch) => { const { error } = await sb.from('profiles').update(patch).eq('id', id); if (error) alert(error.message); };
  $('dBlock').onclick = async e => { const x = stats.find(s => s.id === e.target.dataset.id); await upd(x.id, { blocked: !x.blocked }); await loadAdmin(); detail(stats.find(s => s.id === x.id)); };
  $('dAdmin').onclick = async e => { const x = stats.find(s => s.id === e.target.dataset.id); if (!x.is_admin && !confirm(x.username + ' de yapımcı olsun mu? Tüm üyeleri görebilir.')) return; await upd(x.id, { is_admin: !x.is_admin }); await loadAdmin(); detail(stats.find(s => s.id === x.id)); };
  $('dRol').onclick = async e => {
    const x = stats.find(s => s.id === e.target.dataset.id); if (!x) return;
    let rol = null;
    if (!x.rol) { rol = (prompt(x.username + ' için özel rol adı (yalnızca bir kişiye verilebilir):', 'Karım') || '').trim().slice(0, 24); if (!rol) return; }
    const { error } = await sb.from('profiles').update({ rol }).eq('id', x.id);
    if (error) { alert(/rol/.test(error.message) && /column|schema/i.test(error.message) ? 'Önce Supabase\'de supabase-rol.sql dosyasını çalıştırman gerekiyor.' : /duplicate|unique/i.test(error.message) ? 'Bu rol zaten başka birine verilmiş. Her rol yalnızca bir kişiye verilebilir.' : error.message); return; }
    await loadAdmin(); detail(stats.find(s => s.id === x.id));
  };
  $('dWipe').onclick = async e => { const id = e.target.dataset.id; if (!confirm('Bu üyenin süre ve etkinlik kayıtları silinsin mi?')) return; await sb.from('sessions').delete().eq('user_id', id); await sb.from('events').delete().eq('user_id', id); await loadAdmin(); };
  $('dDel').onclick = async e => { const id = e.target.dataset.id; if (!confirm('Üye ve tüm kayıtları silinsin mi? Bu geri alınamaz.')) return; const { error } = await sb.from('profiles').delete().eq('id', id); if (error) alert(error.message); await loadAdmin(); };
  $('adminBtn').onclick = () => { main.classList.add('hidden'); document.body.classList.add('adm'); $('admin').classList.remove('hidden'); window.scrollTo(0, 0); loadAdmin(); };
  $('adClose').onclick = () => { $('admin').classList.add('hidden'); document.body.classList.remove('adm'); main.classList.remove('hidden'); };

  sb.auth.getSession().then(({ data }) => data.session ? enter().catch(() => showAuth()) : showAuth());
})();
