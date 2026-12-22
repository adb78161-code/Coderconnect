const C = window.CC_CONFIG;
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast = m => { $('#toast-body').textContent = m; bootstrap.Toast.getOrCreateInstance($('#toast')).show(); };
const fail = (e, m) => { console.error(e); toast(/^(Slow down|Blocked)/.test(e?.message || '') ? e.message : (m || e?.message || 'Something went wrong')); };

if (!C || C.SUPABASE_URL.includes('YOUR-PROJECT')) {
  app.innerHTML = '<div class="cardx"><h3>Connect your backend</h3><p class="mb-0">Open <code>config.js</code> and paste your Supabase URL and anon key, then run <code>schema.sql</code> in the Supabase SQL Editor.</p></div>';
  throw new Error('Supabase not configured');
}
const sb = supabase.createClient(new URL(C.SUPABASE_URL.trim()).origin, C.SUPABASE_ANON_KEY.trim());
let recovering = location.hash.includes('type=recovery');
const EMB = new URLSearchParams(location.search).get('embed') || '';
if (EMB) document.documentElement.classList.add('embed');
let me = null, profile = null, view = 'discover', openChat = null, postChan = null, msgChan = null;

// ---------- helpers ----------
async function nameMap(ids) {
  ids = [...new Set(ids)];
  if (!ids.length) return {};
  const { data } = await sb.from('public_profiles').select('id,name,username,avatar_url').in('id', ids);
  return Object.fromEntries((data || []).map(p => [p.id, p]));
}
function resizeImg(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { const s = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256); URL.revokeObjectURL(img.src); c.toBlob(b => b ? res(b) : rej(new Error('Image failed')), 'image/jpeg', 0.8); };
    img.onerror = () => rej(new Error('That file is not a valid image'));
    img.src = URL.createObjectURL(file);
  });
}
const skillTags = a => (a || []).map(s => `<span class="skill">${esc(s)}</span>`).join('');
const time = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

// ---------- auth ----------
function renderAuth(mode = 'in') {
  $('#nav').classList.add('d-none'); $('#out').classList.add('d-none'); document.body.classList.remove('authed'); recovering = false;
  const lg = (k, t) => `<button type="button" class="btn btn-link p-0 align-baseline small" data-act="legal" data-k="${k}">${t}</button>`;
  app.innerHTML = mode === 'up' ? `<button class="btn btn-sm btn-outline-secondary mt-3" data-act="authmode" data-m="in">Back to sign in</button>
  <h2 class="mt-3">Create your account</h2>
  <form data-form="signup" class="cardx">
    <div class="form-floating mb-2"><input class="form-control" id="su_email" name="email" type="email" placeholder="Email" required autocomplete="email"><label for="su_email">Email</label></div>
    <div class="form-floating mb-2 pwwrap"><input class="form-control" id="su_pw" name="password" type="password" placeholder="Password (min 8 characters)" minlength="8" required autocomplete="new-password"><label for="su_pw">Password (min 8 characters)</label><button type="button" class="pwtog" aria-label="Show password" tabindex="-1">Show</button></div>
    <div class="form-floating mb-3 pwwrap"><input class="form-control" id="su_pw2" name="password2" type="password" placeholder="Repeat password" minlength="8" required autocomplete="new-password"><label for="su_pw2">Repeat password</label><button type="button" class="pwtog" aria-label="Show password" tabindex="-1">Show</button></div>
    <div class="form-check mb-3"><input class="form-check-input" type="checkbox" name="terms" id="terms" required>
    <label class="form-check-label small" for="terms">I have read and agree to the ${lg('terms', 'Terms')}, the ${lg('privacy', 'Privacy Policy')} and the ${lg('deletion', 'Account Deletion Policy')}.</label></div>
    <button class="btn btn-primary w-100">Create account</button></form>`
  : mode === 'reset' ? `<button class="btn btn-sm btn-outline-secondary mt-3" data-act="authmode" data-m="in">Back to sign in</button>
  <h2 class="mt-3">Reset your password</h2><p class="text-secondary">Enter your email and we will send you a link to choose a new password.</p>
  <form data-form="reset" class="cardx"><div class="form-floating mb-3"><input class="form-control" id="rs_email" name="email" type="email" placeholder="Email" required autocomplete="email"><label for="rs_email">Email</label></div><button class="btn btn-primary w-100">Send reset link</button></form>`
  : `<h2 class="mt-3">Find developers to build with</h2>
  <p class="text-secondary">Match by skills, join communities, chat and share what you build.</p>
  <form data-form="signin" class="cardx">
    <div class="form-floating mb-2"><input class="form-control" id="si_email" name="email" type="email" placeholder="Email" required autocomplete="email"><label for="si_email">Email</label></div>
    <div class="form-floating mb-2 pwwrap"><input class="form-control" id="si_pw" name="password" type="password" placeholder="Password" required autocomplete="current-password"><label for="si_pw">Password</label><button type="button" class="pwtog" aria-label="Show password" tabindex="-1">Show</button></div>
    <button class="btn btn-primary w-100 mb-2">Sign in</button>
    <div class="d-flex justify-content-between"><button type="button" class="btn btn-link p-0 small" data-act="authmode" data-m="reset">Forgot password?</button><button type="button" class="btn btn-link p-0 small" data-act="authmode" data-m="up">Create account</button></div>
  </form>`;
}
function renderNewPass() {
  $('#nav').classList.add('d-none'); $('#out').classList.add('d-none'); document.body.classList.remove('authed');
  app.innerHTML = `<h2 class="mt-3">Choose a new password</h2><form data-form="newpass" class="cardx">
    <div class="form-floating mb-2 pwwrap"><input class="form-control" id="np_pw" name="password" type="password" placeholder="New password (min 8 characters)" minlength="8" required autocomplete="new-password"><label for="np_pw">New password (min 8 characters)</label><button type="button" class="pwtog" aria-label="Show password" tabindex="-1">Show</button></div>
    <div class="form-floating mb-3 pwwrap"><input class="form-control" id="np_pw2" name="password2" type="password" placeholder="Repeat new password" minlength="8" required autocomplete="new-password"><label for="np_pw2">Repeat new password</label><button type="button" class="pwtog" aria-label="Show password" tabindex="-1">Show</button></div><button class="btn btn-primary w-100">Save password</button></form>`;
}

function renderSetup() {
  app.innerHTML = `<h2 class="mt-3">Create your profile</h2>
  <form data-form="setup" class="cardx">
    <label class="form-label">Username</label>
    <input class="form-control mb-2" name="username" pattern="[a-z0-9_]{3,20}" placeholder="lowercase letters, numbers, _" required>
    <label class="form-label">Display name</label>
    <input class="form-control mb-3" name="display_name" maxlength="40">
    <button class="btn btn-primary w-100">Save and continue</button>
  </form>`;
}

async function boot() {
  if (await checkMaintenance()) return;
  const { data: { session } } = await sb.auth.getSession();
  if (recovering && session) return renderNewPass();
  if (!session) return renderAuth();
  me = session.user;
  const { data } = await sb.from('profiles').select('*').eq('id', me.id).maybeSingle();
  profile = data;
  if (!profile) return renderSetup();
  $('#nav').classList.remove('d-none'); $('#out').classList.remove('d-none'); document.body.classList.add('authed');
  if (!EMB) { subscribeMessages(); startPresence(); notifInit(); } await adminInit(); if (ADMIN && !EMB) maintBanner();
  if (EMB) { const E = { feed: () => go('discover'), friends: () => go('friends'), groups: () => go('communities'), profile: () => go('profile'), play: () => { PG.s = 'ed'; go('play'); }, learn: () => { PG.s = 'learn'; go('play'); }, tools: () => { PG.s = 'tools'; go('play'); }, gallery: () => { PG.s = 'gal'; go('play'); }, mine: () => { PG.s = 'mine'; go('play'); }, notifs: () => { go('discover'); setTimeout(openNotifs, 400); } }; return (E[EMB] || E.feed)(); }
  location.hash.startsWith('#p=') ? openShared(location.hash.slice(3)) : location.hash.startsWith('#u=') ? go('user', location.hash.slice(3)) : location.hash.startsWith('#f=') ? go('post', location.hash.slice(3)) : location.hash.startsWith('#c=') ? joinFromHash() : go('discover');
}
sb.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') { recovering = true; renderNewPass(); } if (ev === 'SIGNED_OUT') { me = null; try { NOTE.chan && sb.removeChannel(NOTE.chan); } catch { } NOTE.chan = null; setBell(0); renderAuth(); } });

// ---------- navigation ----------
function go(v, arg) {
  view = v; openChat = null; app.classList.remove('view'); void app.offsetWidth; app.classList.add('view'); app.classList.toggle('wide', v === 'play'); document.body.classList.toggle('pf-on', ['profile', 'user', 'edit'].includes(v)); if (v === 'friends' || v === 'chat') setUnread(0); app.innerHTML = '<div class="sk"></div><div class="sk"></div><div class="sk"></div>';
  if (postChan) { sb.removeChannel(postChan); postChan = null; }
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  ({ discover: vDiscover, friends: vFriends, communities: vCommunities, profile: vProfile, play: vPlay, user: vUser, edit: vEditProfile, chat: vChat, community: vCommunity, post: vPost, review: vReview })[v](arg);
}

// ---------- discover ----------
let homeTab = 'feed', feedMode = 'all', feedTag = '';
async function vDiscover(opts = {}) {
  if (opts.q !== undefined || opts.nearby) homeTab = 'dev';
  app.innerHTML = `<div class="seg"><button data-act="htab" data-t="feed" class="${homeTab === 'feed' ? 'on' : ''}">Feed</button><button data-act="htab" data-t="exp" class="${homeTab === 'exp' ? 'on' : ''}">Explore</button><button data-act="htab" data-t="dev" class="${homeTab === 'dev' ? 'on' : ''}">Developers</button></div><div id="home"></div>`;
  homeTab === 'feed' ? vFeed() : homeTab === 'exp' ? vExplore() : vDevs(opts);
}
// ---------- friends ----------
// ---------- private chat ----------

function subscribeMessages() {
  if (msgChan) return;
  msgChan = sb.channel('inbox').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient=eq.${me.id}` }, p => {
    const inv = /#c=([a-z0-9]{8})\b/.exec(p.new.body || '');
    if (inv && Date.now() - new Date(p.new.created_at).getTime() < 10 * 60e3) { showInvite(p.new.sender, inv[1]); if (!(view === 'chat' && openChat === p.new.sender)) setUnread(unread + 1); }
    if (view === 'chat' && openChat === p.new.sender) pushBubble(p.new); else if (!inv) { toast('New message received'); setUnread(unread + 1); }
  }).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friendships', filter: `addressee=eq.${me.id}` }, () => { toast('New friend request'); setUnread(unread + 1); })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, p => { const id = p.old?.id; if (id != null) document.querySelector(`[data-mid="${CSS.escape(String(id))}"]`)?.remove(); }).subscribe();
}

// ---------- communities ----------
async function vCommunities() {
  app.innerHTML = `<div class="seg"><button data-act="ctab" data-t="groups" class="${commTab === 'groups' ? 'on' : ''}">Groups</button><button data-act="ctab" data-t="reviews" class="${commTab === 'reviews' ? 'on' : ''}">Code reviews</button></div><div id="cbody"><div class="text-secondary">Loading…</div></div>`;
  if (commTab === 'reviews') return vReviews();
  const [{ data: cs, error }, { data: ms }] = await Promise.all([
    sb.from('communities').select('*').order('created_at', { ascending: false }), sb.from('community_members').select('community_id,user_id')]);
  if (error) return fail(error);
  const mine = new Set((ms || []).filter(m => m.user_id === me.id).map(m => m.community_id));
  const count = id => (ms || []).filter(m => m.community_id === id).length;
  $('#cbody').innerHTML = `<form data-form="newcomm" class="cardx"><b>Start a community</b> <span class="small text-secondary">You become its admin</span>
    <input class="form-control my-2" name="name" placeholder="Name (e.g. Rust beginners)" minlength="3" maxlength="40" required>
    <input class="form-control mb-2" name="description" placeholder="What is it about?" maxlength="140">
    <button class="btn btn-primary btn-sm">Create community</button></form>
    ${cs.map(c => `<div class="cardx irow d-flex justify-content-between align-items-center gap-2"><div class="d-flex align-items-center gap-2"><div class="av gav" style="--h:${hue(c.name || '')}">${esc((c.name || '?')[0].toUpperCase())}</div><div><b>${esc(c.name)}</b>${c.created_by === me.id ? ' <span class="badge text-bg-warning">Admin</span>' : ''}
      <div class="small text-secondary">${esc(c.description)} · ${count(c.id)} members</div></div></div><div class="d-flex gap-1">
      ${mine.has(c.id) ? `<button class="btn btn-sm btn-primary" data-act="opencomm" data-id="${c.id}">Open</button>` : `<button class="btn btn-sm btn-outline-primary" data-act="join" data-id="${c.id}">Join</button>`}
      ${c.created_by === me.id ? `<button class="btn btn-sm btn-outline-danger" data-act="delcomm" data-id="${c.id}">Delete</button>` : ''}</div></div>`).join('') || '<p class="text-secondary">No communities yet. Start the first one above.</p>'}`;
}

async function vCommunity(id) {
  const [{ data: c, error: e1 }, { data: posts, error }, { data: ms }] = await Promise.all([
    sb.from('communities').select('*').eq('id', id).single(),
    sb.from('community_posts').select('*').eq('community_id', id).order('created_at', { ascending: false }).limit(60),
    sb.from('community_members').select('user_id').eq('community_id', id)]);
  if (error || e1) return fail(error || e1);
  posts.reverse();
  const adm = c.created_by === me.id;
  const names = await nameMap([...posts.map(p => p.author), ...(ms || []).map(m => m.user_id), c.created_by]);
  const post = p => `<div class="bub ${p.author === me.id ? 'me' : ''}"><small>${esc(names[p.author]?.name || 'Developer')}${adm ? ` · <button class="btn btn-link p-0 text-reset" style="font-size:.7rem" data-act="delpost" data-pid="${p.id}" data-id="${id}">remove</button>` : ''}</small>${esc(p.body)}</div>`;
  app.innerHTML = `<div class="d-flex justify-content-between align-items-center mb-2">
    <button class="btn btn-sm btn-outline-secondary" data-act="nav" data-v="communities">Back</button><b>${esc(c.name)}</b>
    ${adm ? `<button class="btn btn-sm btn-outline-danger" data-act="delcomm" data-id="${id}">Delete</button>` : `<button class="btn btn-sm btn-outline-danger" data-act="leave" data-id="${id}">Leave</button>`}</div>
    <div class="small text-secondary mb-2">${esc(c.description)} · Admin: ${esc(names[c.created_by]?.name || 'Developer')}</div>
    ${adm ? `<details class="cardx"><summary>Manage group</summary><button class="btn btn-sm btn-outline-primary my-2" data-act="editcomm" data-id="${id}" data-n="${esc(c.name)}" data-d="${esc(c.description)}">Rename or edit description</button>
      ${(ms || []).filter(m => m.user_id !== me.id).map(m => `<div class="d-flex justify-content-between align-items-center py-1"><span>${esc(names[m.user_id]?.name || 'Developer')}</span><button class="btn btn-sm btn-outline-danger" data-act="kick" data-id="${id}" data-uid="${m.user_id}">Remove</button></div>`).join('') || '<div class="small text-secondary">No other members yet.</div>'}</details>` : ''}
    <div class="chat" id="chat">${posts.map(post).join('')}</div>
    <form data-form="post" data-id="${id}" class="d-flex gap-2 mt-2"><input class="form-control" name="body" placeholder="Share something" maxlength="2000" autocomplete="off" required><button class="btn btn-primary">Post</button></form>`;
  const el = $('#chat'); el.scrollTop = el.scrollHeight;
  postChan = sb.channel('c' + id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_posts', filter: `community_id=eq.${id}` }, async p => {
    if (!names[p.new.author]) Object.assign(names, await nameMap([p.new.author]));
    if (p.new.author !== me.id) { el.insertAdjacentHTML('beforeend', post(p.new)); el.scrollTop = el.scrollHeight; }
  }).subscribe();
}

// ---------- profile ----------
function getCoords() {
  return new Promise((res, rej) => navigator.geolocation
    ? navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => rej(new Error('Location permission denied. Enable it in your browser settings to search nearby.')), { timeout: 10000 })
    : rej(new Error('Location is not available on this device.')));
}

// ---------- events ----------
const acts = {
  nav: d => go(d.v),
  logout: () => sb.auth.signOut(),
  chat: d => go('chat', d.id),
  opencomm: d => go('community', d.id),
  add: async d => { const { error } = await sb.from('friendships').insert({ requester: me.id, addressee: d.id }); error ? fail(error, 'Could not send request') : (toast('Friend request sent'), vDiscover()); },
  accept: async d => { await sb.from('friendships').update({ status: 'accepted' }).eq('id', d.fid); vFriends(); },
  decline: async d => { await sb.from('friendships').delete().eq('id', d.fid); vFriends(); },
  join: async d => { const { error } = await sb.from('community_members').insert({ community_id: +d.id, user_id: me.id }); error ? fail(error) : vCommunities(); },
  leave: async d => { await sb.from('community_members').delete().eq('community_id', +d.id).eq('user_id', me.id); go('communities'); },
  nearby: async () => { try { toast('Asking for your location…'); vDiscover({ nearby: await getCoords() }); } catch (e) { fail(e); } },
  github: async () => { const { error } = await sb.auth.linkIdentity({ provider: 'github', options: { redirectTo: location.href } }); if (error) fail(error, 'Enable GitHub in Supabase > Authentication > Providers first'); }
};
document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (t) acts[t.dataset.act]?.(t.dataset); });

const forms = {
  setup: async f => {
    const { error } = await sb.from('profiles').insert({ id: me.id, username: f.username.value.trim().toLowerCase(), display_name: f.display_name.value.trim() || null });
    error ? fail(error, error.code === '23505' ? 'That username is taken' : error.message) : boot();
  },
  search: (f) => vDiscover({ q: f.q.value }),
  send: async f => {
    const body = f.body.value.trim(); if (!body) return;
    const { data, error } = await sb.from('messages').insert({ sender: me.id, recipient: openChat, body }).select().single();
    if (error) return fail(error, 'Message not sent'); f.reset(); pushBubble(data);
  },
  newcomm: async f => {
    const { data, error } = await sb.from('communities').insert({ name: f.name.value.trim(), description: f.description.value.trim(), created_by: me.id }).select().single();
    if (error) return fail(error, error.code === '23505' ? 'That name is taken' : error.message);
    await sb.from('community_members').insert({ community_id: data.id, user_id: me.id }); vCommunities();
  },
  post: async f => {
    const body = f.body.value.trim(); if (!body) return;
    const { data, error } = await sb.from('community_posts').insert({ community_id: +f.dataset.id, author: me.id, body }).select().single();
    if (error) return fail(error); f.reset();
    const el = $('#chat'); el.insertAdjacentHTML('beforeend', `<div class="bub me">${esc(data.body)}</div>`); el.scrollTop = el.scrollHeight;
  },

};
document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); const b = e.submitter; if (b) b.disabled = true; Promise.resolve(forms[f.dataset.form](f, e)).finally(() => { if (b) b.disabled = false; }); });

// ---------- home hero and featured communities ----------
const hue = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
function hero() {
  const nudge = profile && !(profile.skills || []).length ? '<div class="cardx d-flex justify-content-between align-items-center mt-3"><span>Add your skills to get better matches.</span><button class="btn btn-sm btn-primary" data-act="nav" data-v="profile">Add skills</button></div>' : '';
  return `<div class="hero"><div><small>Creative Playground</small><h2>Small projects, big fun</h2><p>Change colours, add a wall, open a door. Learn HTML, CSS and JavaScript one tiny step at a time.</p>
    <button class="btn btn-light btn-sm" data-act="nav" data-v="play">Open the playground</button></div><div class="orb"></div></div>${nudge}
    <div class="sec">Featured communities</div><div id="strip" class="strip"></div>`;
}
async function fillStrip() {
  const { data } = await sb.from('communities').select('*').order('created_at', { ascending: false }).limit(8);
  const el = $('#strip'); if (!el) return;
  el.innerHTML = (data || []).map(c => `<div class="ccard" data-act="nav" data-v="communities" style="--h:${hue(c.name)}"><div class="top"></div>
    <div class="in"><b>${esc(c.name)}</b><small>${esc(c.description)}</small></div></div>`).join('') || '<div class="text-secondary small">No communities yet. Start one in Groups.</div>';
}

let unread = 0;
function setUnread(n) { unread = n; document.querySelector('[data-v=friends]')?.classList.toggle('dot', n > 0); }
Object.assign(acts, {
  share: () => navigator.clipboard?.writeText(location.href.split('#')[0]).then(() => toast('App link copied'))
});

// =====================================================================
// Creative Playground + premium Profile (added). Needs the SQL section 5-9.
// =====================================================================
const imgOk = u => typeof u === 'string' && /^https:\/\//i.test(u);
const httpOk = u => /^https?:\/\//i.test(u || '');
const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { toast('Browser storage is full or blocked'); } };
const online = new Set();
const dl = (name, data, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };

// ---------- ZIP (store-only writer, no library) ----------
const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function makeZip(files) {
  const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  for (const f of files) {
    const nb = enc.encode(f.n), db = enc.encode(f.d), c = crc32(db);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint32(14, c, true); h.setUint32(18, db.length, true); h.setUint32(22, db.length, true); h.setUint16(26, nb.length, true);
    const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint32(16, c, true); e.setUint32(20, db.length, true); e.setUint32(24, db.length, true); e.setUint16(28, nb.length, true); e.setUint32(42, off, true);
    parts.push(h.buffer, nb, db); cd.push(e.buffer, nb); off += 30 + nb.length + db.length;
  }
  const size = cd.reduce((a, b) => a + b.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cd, end.buffer], { type: 'application/zip' });
}

// ---------- templates ----------
const gen = b => {
  let f = ''; for (let i = 0; i < b.floors; i++) { const g = i === b.floors - 1; f += `    <div class="floor">${'<i class="win"></i>'.repeat(b.win)}${g && b.door ? '<i class="door"></i>' : ''}${!g && b.balc ? '<i class="balc"></i>' : ''}</div>\n`; }
  const R = { gable: [70, 'polygon(50% 0,100% 100%,0 100%)', 14], hip: [50, 'polygon(20% 0,80% 0,100% 100%,0 100%)', 12], flat: [14, 'none', 6], none: [0, 'none', 0] }[b.roof];
  return {
    html: `<div class="scene">\n  <div class="house" title="Click to switch day and night">\n    <div class="roof"></div>\n${f}  </div>\n  <div class="ground"></div>\n</div>`,
    css: `body{margin:0;min-height:100vh;display:flex;align-items:flex-end;background:${b.bg};transition:background .5s;overflow:hidden;font-family:sans-serif}\nbody.night{background:#0b1030}\n.scene{width:100%;display:flex;flex-direction:column;align-items:center}\n.house{width:${b.w}px;max-width:88vw;filter:drop-shadow(0 ${Math.round(b.sh / 2)}px ${b.sh}px rgba(0,0,0,.45));cursor:pointer}\n.roof{height:${R[0]}px;background:${b.rc};clip-path:${R[1]};margin:0 -${R[2]}px}\n.floor{height:${b.h}px;background:${b.wall};display:flex;justify-content:space-evenly;align-items:center;position:relative;border-top:2px solid #0002;box-sizing:border-box}\n.win{width:32px;height:${Math.min(46, b.h - 30)}px;background:${b.light ? '#ffe27a' : '#9fd3ff'};border:3px solid #fff;box-sizing:border-box${b.light ? ';box-shadow:0 0 16px #ffd34d' : ''};transition:.4s}\nbody.night .win{background:#ffe27a;box-shadow:0 0 18px #ffd34d}\n.door{width:38px;height:64px;background:#7a4a2b;align-self:flex-end;border-radius:4px 4px 0 0}\n.balc{position:absolute;left:8%;right:8%;bottom:0;height:8px;background:#0007}\n.ground{height:44px;width:100%;background:#4c9a4c}`,
    js: `// Click the building to switch between day and night\ndocument.querySelector('.house').addEventListener('click', () => document.body.classList.toggle('night'));`
  };
};
const B0 = { floors: 1, w: 220, h: 110, wall: '#e8c9a0', roof: 'gable', rc: '#b4533c', bg: '#bfe3f5', win: 2, door: 1, balc: 0, light: 0, sh: 20 };
const TPL = {
  'Simple House': () => gen(B0),
  'Modern Villa': () => gen({ ...B0, floors: 2, w: 320, h: 90, wall: '#f2f2f2', roof: 'flat', rc: '#333', bg: '#ffd9b8', win: 3, balc: 1, light: 1, sh: 30 }),
  'Two-Storey Building': () => gen({ ...B0, floors: 2, w: 250, h: 100, wall: '#c9d6e8', roof: 'hip', rc: '#4a5a78', win: 3 }),
  'Skyscraper': () => gen({ ...B0, floors: 10, w: 130, h: 56, wall: '#6b7fa3', roof: 'flat', rc: '#223', bg: '#0f1a33', win: 2, light: 1, sh: 10 }),
  'Bridge': () => ({
    html: `<svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMax meet">\n  <rect class="water" y="150" width="400" height="50"/>\n  <rect class="tower" x="90" y="40" width="10" height="115"/><rect class="tower" x="300" y="40" width="10" height="115"/>\n  <path class="cable" d="M0 105 Q45 105 95 40 Q200 120 305 40 Q355 105 400 105"/>\n  <g class="hang"></g>\n  <rect class="deck" y="104" width="400" height="8"/>\n</svg>`,
    css: `body{margin:0;height:100vh;background:linear-gradient(#9ed0f5,#f6e6d0);display:flex;align-items:flex-end}\nsvg{width:100%;max-height:100vh}\n.water{fill:#2f7fb8;animation:wave 3s ease-in-out infinite alternate}\n.tower{fill:#b03a2e}.deck{fill:#444}.cable{fill:none;stroke:#b03a2e;stroke-width:3}\n.hang line{stroke:#b03a2e;stroke-width:1}\n@keyframes wave{to{transform:translateY(4px)}}\nbody.night{background:linear-gradient(#0b1030,#2c3e6b)}`,
    js: `// Draw the hanging cables, click to toggle night\nconst g = document.querySelector('.hang');\nfor (let x = 110; x < 300; x += 14) { const t = (x - 95) / 210, y = 40 + 4 * t * (1 - t) * 80; g.insertAdjacentHTML('beforeend', '<line x1="' + x + '" y1="' + y + '" x2="' + x + '" y2="104"/>'); }\ndocument.body.onclick = () => document.body.classList.toggle('night');`
  }),
  'Modern Room': () => ({
    html: `<div class="room">\n  <div class="window"></div><div class="lamp" id="lamp"><i></i></div>\n  <div class="sofa"></div><div class="rug"></div>\n  <div class="floor"></div>\n</div>\n<p>Tap the lamp</p>`,
    css: `body{margin:0;height:100vh;background:#222;display:grid;place-items:center;font-family:sans-serif;color:#aaa}\n.room{position:relative;width:min(92vw,520px);height:320px;background:#dcd3c6;overflow:hidden;border-radius:10px;transition:filter .4s}\n.room.dim{filter:brightness(.45)}\n.floor{position:absolute;bottom:0;left:0;right:0;height:70px;background:#8a6a4a}\n.window{position:absolute;left:30px;top:40px;width:110px;height:120px;background:linear-gradient(#8ecbff,#d9f0ff);border:6px solid #fff}\n.sofa{position:absolute;left:170px;bottom:60px;width:210px;height:80px;background:#3f5d7a;border-radius:16px 16px 6px 6px}\n.rug{position:absolute;left:150px;bottom:14px;width:250px;height:30px;background:#b5524a;border-radius:50%}\n.lamp{position:absolute;right:40px;bottom:60px;width:8px;height:140px;background:#333;cursor:pointer}\n.lamp i{position:absolute;left:-22px;top:-14px;width:52px;height:34px;background:#ffe27a;border-radius:6px 6px 26px 26px;box-shadow:0 0 40px 14px #ffd34d88;transition:.3s}\n.lamp.off i{background:#777;box-shadow:none}`,
    js: `const lamp = document.getElementById('lamp'), room = document.querySelector('.room');\nlamp.onclick = () => { lamp.classList.toggle('off'); room.classList.toggle('dim'); };`
  }),
  'Tree House': () => ({
    html: `<div class="scene">\n  <div class="crown"></div><div class="trunk"></div>\n  <div class="hut"><div class="roof"></div><div class="wall"><i></i></div></div>\n  <div class="ladder"></div><div class="ground"></div>\n</div>`,
    css: `body{margin:0;height:100vh;background:#cfeedd;overflow:hidden}\n.scene{position:relative;height:100%;max-width:520px;margin:auto}\n.trunk{position:absolute;left:50%;bottom:50px;width:56px;height:55%;margin-left:-28px;background:#7a5230;border-radius:8px}\n.crown{position:absolute;left:50%;top:6%;width:300px;height:240px;margin-left:-150px;background:#3f9a4a;border-radius:50%;box-shadow:-70px 40px 0 -20px #358a40,70px 40px 0 -20px #358a40;animation:sway 4s ease-in-out infinite alternate;transform-origin:50% 100%}\n.hut{position:absolute;left:50%;bottom:36%;margin-left:-60px;width:120px}\n.roof{height:44px;background:#b4533c;clip-path:polygon(50% 0,100% 100%,0 100%)}\n.wall{height:60px;background:#e8c9a0;position:relative}.wall i{position:absolute;left:44px;top:14px;width:30px;height:30px;background:#ffe27a;border:3px solid #fff;box-sizing:border-box}\n.ladder{position:absolute;left:50%;bottom:50px;margin-left:46px;width:16px;height:36%;background:repeating-linear-gradient(#a0703a 0 4px,transparent 4px 18px);border:3px solid #a0703a;border-width:0 3px}\n.ground{position:absolute;bottom:0;left:-100vw;right:-100vw;height:50px;background:#4c9a4c}\n@keyframes sway{to{transform:rotate(2deg)}}`,
    js: `// Click the tree to speed up the breeze\nconst c = document.querySelector('.crown');\nc.onclick = () => { c.style.animationDuration = c.style.animationDuration === '1s' ? '4s' : '1s'; };`
  }),
  'Custom Structure': () => ({
    html: `<div class="tower" id="tower"></div>\n<button id="add">Add a floor</button>`,
    css: `body{margin:0;min-height:100vh;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:12px;padding-bottom:24px;font-family:sans-serif;background:#eef3ff}\n.tower{display:flex;flex-direction:column-reverse;width:160px}\n.tower div{height:40px;border:2px solid #fff;background:#5b7fd6}\nbutton{padding:8px 16px;border:0;border-radius:8px;background:#222;color:#fff}`,
    js: `// Build anything you like. This starter adds floors to a tower.\nlet n = 0;\ndocument.getElementById('add').onclick = () => {\n  const f = document.createElement('div');\n  f.style.background = 'hsl(' + (++n * 30) + ' 60% 60%)';\n  document.getElementById('tower').append(f);\n};`
  })
};
const TINY = {
  'Change the Colour': () => ({
    html: `<div class="box" id="box"></div>\n<div class="row">\n  <button data-c="tomato">Red</button>\n  <button data-c="gold">Yellow</button>\n  <button data-c="seagreen">Green</button>\n  <button data-c="royalblue">Blue</button>\n</div>`,
    css: `body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;font-family:sans-serif;background:#f3f4f8}\n.box{width:160px;height:160px;border-radius:16px;background:tomato;transition:background .3s}\n.row{display:flex;gap:8px}\nbutton{padding:10px 14px;border:0;border-radius:8px;background:#222;color:#fff}`,
    js: `// Click a button to change the colour of the box.\n// Try it: change "tomato" in the CSS, or add a new button in the HTML.\nconst box = document.getElementById('box');\ndocument.querySelectorAll('button').forEach(b => {\n  b.onclick = () => { box.style.background = b.dataset.c; };\n});`
  }),
  'Paint the Wall': () => ({
    html: `<div class="house">\n  <div class="roof"></div>\n  <div class="wall" id="wall"><i class="win"></i><i class="door"></i></div>\n</div>\n<label>Wall colour <input type="color" id="pick" value="#e8c9a0"></label>`,
    css: `body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;font-family:sans-serif;background:#cfeaf7}\n.house{width:240px}\n.roof{height:80px;background:#b4533c;clip-path:polygon(50% 0,100% 100%,0 100%);margin:0 -14px}\n.wall{height:130px;background:#e8c9a0;display:flex;justify-content:space-evenly;align-items:center;transition:background .3s}\n.win{width:44px;height:44px;background:#9fd3ff;border:4px solid #fff;box-sizing:border-box}\n.door{width:44px;height:80px;background:#7a4a2b;align-self:flex-end;border-radius:4px 4px 0 0}\nlabel{background:#fff;padding:10px 14px;border-radius:10px}`,
    js: `// Pick a colour to paint the wall.\n// Try it: paint the roof too (the .roof element).\nconst wall = document.getElementById('wall');\ndocument.getElementById('pick').oninput = e => { wall.style.background = e.target.value; };`
  }),
  'Build a Wall': () => ({
    html: `<div class="wall" id="wall"></div>\n<div class="row">\n  <button id="add">Add a brick</button>\n  <button id="row">Add a row</button>\n  <button id="clear">Clear</button>\n</div>`,
    css: `body{margin:0;min-height:100vh;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:16px;padding-bottom:24px;font-family:sans-serif;background:#cfeaf7}\n.wall{display:flex;flex-wrap:wrap-reverse;align-content:flex-start;width:240px;border-bottom:6px solid #4c9a4c}\n.wall i{width:56px;height:24px;margin:2px;background:#b4533c;border-radius:3px}\n.row{display:flex;gap:8px}\nbutton{padding:10px 14px;border:0;border-radius:8px;background:#222;color:#fff}`,
    js: `// Click the buttons to build a wall.\n// Try it: change #b4533c in the CSS to paint the bricks another colour.\nconst wall = document.getElementById('wall');\nconst add = n => { for (let i = 0; i < n; i++) wall.append(document.createElement('i')); };\ndocument.getElementById('add').onclick = () => add(1);\ndocument.getElementById('row').onclick = () => add(4);\ndocument.getElementById('clear').onclick = () => { wall.innerHTML = ''; };`
  }),
  'Door and Window': () => ({
    html: `<div class="wall">\n  <div class="window" id="win"></div>\n  <div class="door" id="door"></div>\n</div>\n<p>Tap the window and the door</p>`,
    css: `body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:16px;font-family:sans-serif;background:#cfeaf7}\n.wall{position:relative;width:260px;height:170px;background:#e8c9a0}\n.window{position:absolute;left:28px;top:30px;width:90px;height:80px;background:#9fd3ff;border:6px solid #fff;box-sizing:border-box;cursor:pointer;transition:.3s}\n.window.on{background:#ffe27a;box-shadow:0 0 24px #ffd34d}\n.door{position:absolute;right:30px;bottom:0;width:70px;height:120px;background:#7a4a2b;border-radius:6px 6px 0 0;cursor:pointer;transition:.3s}\n.door.open{background:#2b1a0e;width:44px}`,
    js: `// Tap the window to switch the light on. Tap the door to open it.\n// Try it: change the door colour #7a4a2b in the CSS.\ndocument.getElementById('win').onclick = e => e.target.classList.toggle('on');\ndocument.getElementById('door').onclick = e => e.target.classList.toggle('open');`
  }),
  'Change the Size': () => ({
    html: `<div class="house" id="house">\n  <div class="roof"></div>\n  <div class="wall"></div>\n</div>\n<label>Size <input type="range" id="size" min="50" max="150" value="100"></label>`,
    css: `body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:24px;padding-bottom:28px;font-family:sans-serif;background:#cfeaf7}\n.house{width:200px;transform-origin:bottom center;transition:transform .15s}\n.roof{height:70px;background:#b4533c;clip-path:polygon(50% 0,100% 100%,0 100%);margin:0 -12px}\n.wall{height:110px;background:#e8c9a0}\nlabel{background:#fff;padding:10px 14px;border-radius:10px}`,
    js: `// Move the slider to make the house bigger or smaller.\n// Try it: change min and max in the HTML slider.\nconst house = document.getElementById('house');\ndocument.getElementById('size').oninput = e => { house.style.transform = 'scale(' + e.target.value / 100 + ')'; };`
  })
};
Object.assign(TPL, TINY);
const LOOK = ['Coding friends', 'Study partners', 'Project collaborators', 'Open-source contributors'];

// ---------- playground state ----------
const PG = Object.assign({ s: 'ed', tab: 'html', dev: 'desktop', tpl: 'Change the Colour', title: 'My first project', id: null, cloudId: null, b: { ...B0 } }, lsGet('cc_pg_draft', {}), { s: 'ed', dev: 'desktop' });
if (!PG.html && !PG.css && !PG.js) Object.assign(PG, TPL['Change the Colour']());
const saveDraft = () => lsSet('cc_pg_draft', { tab: PG.tab, tpl: PG.tpl, title: PG.title, id: PG.id, cloudId: PG.cloudId, html: PG.html, css: PG.css, js: PG.js, b: PG.b });

// ---------- loop guard: an endless loop in your code stops with a message instead of freezing the page ----------
const LOOPGUARD = '<script>var __n=0;function __lg(){if(++__n>1e7)throw new Error("A loop ran too long and was stopped")}setInterval(function(){__n=0},400);(function(){function s(a){try{return typeof a==="object"?JSON.stringify(a):String(a)}catch(e){return String(a)}}["log","info","warn","error"].forEach(function(k){var o=console[k];console[k]=function(){parent.postMessage({ccLog:[k,[].slice.call(arguments).map(s).join(" ").slice(0,500)]},"*");try{o.apply(console,arguments)}catch(e){}}})})()<\/script>';
function guardJs(src) {
  let out = '', i = 0; const n = src.length, ws = ch => /\s/.test(ch || ''), idc = ch => /[A-Za-z0-9_$.]/.test(ch || '');
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const j = src.indexOf('\n', i), e = j < 0 ? n : j; out += src.slice(i, e); i = e; continue; }
    if (c === '/' && d === '*') { const j = src.indexOf('*/', i + 2), e = j < 0 ? n : j + 2; out += src.slice(i, e); i = e; continue; }
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < n && src[j] !== c) { if (src[j] === '\\') j++; j++; } out += src.slice(i, j + 1); i = j + 1; continue; }
    if (/[A-Za-z_$]/.test(c) && !idc(src[i - 1])) {
      let j = i; while (j < n && /[A-Za-z0-9_$]/.test(src[j])) j++; const w = src.slice(i, j);
      if (w === 'for' || w === 'while') {
        let k = j; while (ws(src[k])) k++;
        if (src[k] === '(') {
          let depth = 0, m = k;
          for (; m < n; m++) { const ch = src[m]; if (ch === '(') depth++; else if (ch === ')') { if (--depth === 0) break; } else if (ch === '"' || ch === "'" || ch === '`') { m++; while (m < n && src[m] !== ch) { if (src[m] === '\\') m++; m++; } } }
          let b = m + 1; while (ws(src[b])) b++;
          if (src[b] === '{') { out += src.slice(i, b + 1) + '__lg();'; i = b + 1; continue; }
        }
      } else if (w === 'do') { let b = j; while (ws(src[b])) b++; if (src[b] === '{') { out += src.slice(i, b + 1) + '__lg();'; i = b + 1; continue; } }
      out += w; i = j; continue;
    }
    out += c; i++;
  }
  return out;
}
const guardHtml = h => String(h).replace(/(<script(?![^>]*\bsrc\s*=)[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, o, b, c) => o + guardJs(b) + c);
const pgDoc = (h, c, j, scripts = true) => {
  const head = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:"><style>${String(c).replace(/<\/style/gi, '<\\/style')}</style>${scripts ? LOOPGUARD : ''}</head><body>${scripts ? guardHtml(h) : h}`;
  if (!scripts) return head + '</body></html>';
  const off = head.split('\n').length - 1;      // lines before the learner's JavaScript, so error line numbers match their own code
  return head + `<script>onerror=function(m,s,l){var u=l-${off};parent.postMessage({ccErr:m+(u>0?' (line '+u+')':'')},'*')};addEventListener('unhandledrejection',function(e){parent.postMessage({ccErr:String(e.reason)},'*')})<\/script><script>${guardJs(String(j)).replace(/<\/script/gi, '<\\/script')}<\/script></body></html>`;
};
const slug = t => (t || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
const exportFiles = () => [{ n: 'index.html', d: `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${esc(PG.title)}</title>\n<link rel="stylesheet" href="style.css">\n</head>\n<body>\n${PG.html}\n<script src="script.js"><\/script>\n</body>\n</html>\n` }, { n: 'style.css', d: PG.css }, { n: 'script.js', d: PG.js }];
const shareUrl = id => `${location.origin}${location.pathname}#p=${id}`;

function pgShow(s) {
  PG.s = s; app.classList.toggle('wide', s === 'ed');
  document.querySelectorAll('[data-act=pgs]').forEach(b => b.classList.toggle('on', b.dataset.s === s));
  ({ ed: pgEditor, mine: pgMine, gal: pgGallery, tools: pgTools, learn: pgLearn })[s]();
}
function vPlay() {
  app.innerHTML = `<div class="seg"><button data-act="pgs" data-s="ed">Editor</button><button data-act="pgs" data-s="mine">Mine</button><button data-act="pgs" data-s="gal">Gallery</button><button data-act="pgs" data-s="learn">Learn</button><button data-act="pgs" data-s="tools">Tools</button></div><div id="pgbody"></div>`;
  pgShow(PG.s);
}
PG.auto = lsGet('cc_pg_auto', true) !== false;
function pgEditor() {
  const b = PG.b, rng = (k, l, mn, mx) => `<label class="small">${l}<input type="range" class="form-range" data-b="${k}" min="${mn}" max="${mx}" value="${b[k]}"></label>`, col = (k, l) => `<label class="small d-block">${l}<input type="color" class="form-control form-control-color w-100" data-b="${k}" value="${b[k]}"></label>`, chk = (k, l) => `<label class="small me-3"><input type="checkbox" class="form-check-input" data-b="${k}" ${b[k] ? 'checked' : ''}> ${l}</label>`;
  $('#pgbody').innerHTML = `<div class="d-flex gap-2 mb-2"><input class="form-control" data-pgtitle value="${esc(PG.title)}" maxlength="60" aria-label="Project name"><select class="form-select w-auto" data-pgtpl aria-label="Template">${[['Tiny starters', Object.keys(TINY)], ['Bigger builds', Object.keys(TPL).filter(k => !(k in TINY))]].map(([g, a]) => `<optgroup label="${g}">${a.map(k => `<option ${k === PG.tpl ? 'selected' : ''}>${k}</option>`).join('')}</optgroup>`).join('')}</select></div>
  <div class="pgprim"><button class="btn btn-primary" data-act="pgrun">▶ Run</button><button class="btn btn-primary" data-act="pgsave">Save</button><button class="btn btn-outline-primary" data-act="pgpublish">Publish</button></div><div class="d-flex gap-1 flex-wrap mb-2 tbar tbar1 align-items-center"><button class="btn btn-sm btn-outline-secondary" data-act="pgfs">Fullscreen</button><button class="btn btn-sm btn-outline-secondary" data-act="pgcollab">Collaborate</button><button class="btn btn-sm btn-outline-secondary" data-act="pghist">History</button><details class="pgmore"><summary class="btn btn-sm btn-outline-secondary">More ▾</summary><div class="pgmorebox"><button class="btn btn-sm btn-outline-secondary" data-act="pgreset">Reset</button><button class="btn btn-sm btn-outline-secondary" data-act="pgclear">Clear</button><button class="btn btn-sm btn-outline-secondary" data-act="pgtidy">Tidy</button><button class="btn btn-sm btn-outline-secondary" data-act="pgbuild">Visual builder</button><button class="btn btn-sm btn-outline-secondary" data-act="pghelp">Helper</button>
  <select class="form-select form-select-sm w-auto" data-pgexp aria-label="Export"><option value="">Download…</option><option value="html">HTML file</option><option value="css">CSS file</option><option value="js">JS file</option><option value="zip">ZIP (all 3)</option></select></div></details><span class="chip align-self-center" id="streak"></span></div>
  <div id="chbar"></div><div id="pghist" class="cardx mb-2" hidden></div><div id="pghelp" class="cardx" hidden></div><div id="pgcollab" class="cardx" hidden></div>
  <div id="pgbuilder" class="cardx" hidden><div class="small text-secondary mb-2">Moving a control rewrites the HTML and CSS below. Your edits in the code editor are kept until you move a control again.</div><div class="row g-2"><div class="col-6 col-md-3">${col('wall', 'Walls')}</div><div class="col-6 col-md-3">${col('rc', 'Roof')}</div><div class="col-6 col-md-3">${col('bg', 'Background')}</div>
  <div class="col-6 col-md-3"><label class="small">Roof<select class="form-select form-select-sm" data-b="roof">${['gable', 'hip', 'flat', 'none'].map(r => `<option ${b.roof === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label></div>
  <div class="col-6 col-md-3">${rng('w', 'Width', 100, 380)}</div><div class="col-6 col-md-3">${rng('h', 'Floor height', 60, 150)}</div><div class="col-6 col-md-3">${rng('floors', 'Floors', 1, 12)}</div><div class="col-6 col-md-3">${rng('win', 'Windows per floor', 0, 4)}</div><div class="col-6 col-md-3">${rng('sh', 'Shadow', 0, 60)}</div>
  <div class="col-12 col-md-9 pt-3">${chk('door', 'Door')}${chk('balc', 'Balconies')}${chk('light', 'Lights on')}</div></div></div>
  <div class="pgwrap" id="pgwrap"><div class="pgprev" id="pgprev"><div class="d-flex gap-1 mb-2 flex-wrap tbar">${['mobile', 'tablet', 'desktop'].map(d => `<button class="btn btn-sm btn-outline-secondary" data-act="pgdev" data-d="${d}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('')}<button class="btn btn-sm btn-outline-secondary" data-act="pgrun">Refresh</button><button class="btn btn-sm btn-outline-secondary" data-act="pgauto" id="pgautob"></button></div>
  <div class="pgbox" id="pgbox"><iframe id="pgf" sandbox="allow-scripts" title="Live preview"></iframe></div><div id="pgerr"></div><div id="pgconw" class="pgconw" hidden><div class="d-flex justify-content-between align-items-center"><b class="small">Console</b><button type="button" class="btn btn-sm btn-link p-0" data-act="concl">Clear</button></div><div id="pgcon" class="pgcon" aria-live="polite"></div></div></div>
  <div class="seg" id="pgtabs">${[['html', 'HTML'], ['css', 'CSS'], ['js', 'JavaScript']].map(([k, l]) => `<button data-act="pgtab" data-t="${k}">${l}</button>`).join('')}</div>
  <div id="pged">${['html', 'css', 'js'].map(k => `<textarea class="code" data-pgcode="${k}" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="${k} code">${esc(PG[k])}</textarea>`).join('')}<div class="symbar" id="pgsym"></div></div></div>`;
  pgTab(PG.tab); pgDev(PG.dev); autoBtn(); streakChip(); chBar(); pgRun();
}
function autoBtn() { const b = $('#pgautob'); if (b) { b.textContent = 'Auto-run: ' + (PG.auto === false ? 'off' : 'on'); b.classList.toggle('active', PG.auto !== false); } }
function pgTab(t) {
  if (!['html', 'css', 'js'].includes(t)) t = 'html'; PG.tab = t;
  document.querySelectorAll('[data-pgcode]').forEach(x => x.hidden = x.dataset.pgcode !== t);
  document.querySelectorAll('#pgtabs button').forEach(x => x.classList.toggle('on', x.dataset.t === t));
  const w = $('#pgwrap'); if (w) w.dataset.t = t; pgSyms(); fitEditor();
}
function pgDev(d) { PG.dev = d; const f = $('#pgf'); if (f) f.style.width = { mobile: '375px', tablet: '768px', desktop: '100%' }[d]; document.querySelectorAll('[data-act=pgdev]').forEach(x => x.classList.toggle('active', x.dataset.d === d)); }
function pgRun() { const f = $('#pgf'); if (!f) return; $('#pgerr').innerHTML = ''; conClear(); f.srcdoc = pgDoc(PG.html, PG.css, PG.js); saveDraft(); }
function conClear() { const w = $('#pgconw'); if (w) { w.hidden = true; $('#pgcon').innerHTML = ''; } }
function conAdd(level, text) {
  const w = $('#pgconw'), b = $('#pgcon'); if (!w || !b) return; w.hidden = false;
  const d = document.createElement('div'); d.className = 'conl ' + level; d.textContent = text; b.append(d); while (b.children.length > 200) b.firstChild.remove(); b.scrollTop = b.scrollHeight;
}
window.addEventListener('message', e => { const pf = $('#pgf'); if (pf && e.source === pf.contentWindow && Array.isArray(e.data?.ccLog)) conAdd(String(e.data.ccLog[0]), String(e.data.ccLog[1])); });
window.addEventListener('message', e => { const f = $('#pgf') || $('#pgvf'); if (f && e.source === f.contentWindow && typeof e.data?.ccErr === 'string') { const o = $('#pgerr'); if (o) o.innerHTML = `<div class="pgerr">JavaScript error: ${esc(e.data.ccErr.slice(0, 300))}</div>`; conAdd('error', e.data.ccErr.slice(0, 300)); } });
function pgSyncEditors() { document.querySelectorAll('[data-pgcode]').forEach(x => x.value = PG[x.dataset.pgcode]); }
function pgLoadTpl(name) { histSnap('Before template'); Object.assign(PG, TPL[name](), { tpl: name }); pgSyncEditors(); pgRun(); colState(); }

// local projects
const lp = () => lsGet('cc_pg_projects', []);
function pgMine() {
  const ps = lp();
  $('#pgbody').innerHTML = ps.length ? ps.map(p => `<div class="cardx d-flex justify-content-between align-items-center gap-2"><div><b>${esc(p.title)}</b>${p.cloudId ? ' <span class="badge text-bg-success">published</span>' : ''}<div class="small text-secondary">${esc(p.tpl)} · saved ${new Date(p.at).toLocaleDateString()}</div></div>
  <div class="d-flex gap-1 flex-wrap justify-content-end"><button class="btn btn-sm btn-primary" data-act="pgopenl" data-id="${p.id}">Open</button><button class="btn btn-sm btn-outline-primary" data-act="pgrename" data-id="${p.id}">Rename</button>${p.cloudId ? `<button class="btn btn-sm btn-outline-primary" data-act="pgcopy" data-id="${p.cloudId}">Link</button><button class="btn btn-sm btn-outline-secondary" data-act="pgunpub" data-id="${p.id}">Unpublish</button>` : ''}<button class="btn btn-sm btn-outline-danger" data-act="pgdel" data-id="${p.id}">Delete</button></div></div>`).join('') : '<div class="empty">No saved projects yet.<br>Build something and press Save.<br><button class="btn btn-primary btn-sm mt-2" data-act="pgs" data-s="ed">Open the editor</button></div>';
}
async function pgGallery() {
  $('#pgbody').innerHTML = '<div class="sk"></div><div class="sk"></div>';
  const [{ data, error }, { data: mine }, { data: fl }] = await Promise.all([sb.from('playground_gallery').select('*').order('created_at', { ascending: false }).limit(30), sb.from('playground_likes').select('project_id').eq('user_id', me.id), sb.from('follows').select('followee').eq('follower', me.id)]);
  if (error) return fail(error, 'Could not load the gallery. Run the SQL first.');
  const liked = new Set((mine || []).map(x => x.project_id));
  $('#pgbody').innerHTML = data.length ? `<div class="row g-3">${data.map(g => `<div class="col-12 col-md-6 col-lg-4"><div class="cardx h-100"><div class="thumb mb-2" data-act="pgopen" data-id="${g.id}" role="button"><iframe sandbox="" tabindex="-1" title="" srcdoc="${esc(pgDoc(g.html, g.css, '', false))}"></iframe></div>
  <b>${esc(g.title)}</b><div class="small text-secondary mb-2" role="button" data-act="user" data-id="${g.owner}">by ${esc(g.owner_name)}</div><div class="d-flex gap-1"><button class="btn btn-sm ${liked.has(g.id) ? 'btn-primary' : 'btn-outline-primary'}" data-act="pglike" data-id="${g.id}" data-liked="${liked.has(g.id) ? 1 : 0}">♥ ${g.likes}</button><button class="btn btn-sm btn-outline-secondary" data-act="pgopen" data-id="${g.id}">${g.comments} comments</button><button class="btn btn-sm btn-outline-primary" data-act="pgopen" data-id="${g.id}">Open</button></div></div></div>`).join('')}</div>` : '<div class="empty">Nothing published yet.<br>Publish your first build from the editor.</div>';
}
async function openShared(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return go('discover');
  view = 'play'; PG.s = 'gal'; app.classList.remove('wide'); document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === 'play'));
  app.innerHTML = '<div class="sk"></div><div class="sk"></div>';
  const { data: g } = await sb.from('playground_gallery').select('*').eq('id', id).maybeSingle();
  if (!g) { app.innerHTML = '<div class="empty">This project is private or no longer exists.<br><button class="btn btn-primary btn-sm mt-2" data-act="nav" data-v="play">Open the Playground</button></div>'; return; }
  const [{ data: cm }, { data: lk }, { data: fw }] = await Promise.all([sb.from('playground_comments').select('*').eq('project_id', id).order('created_at').limit(100), sb.from('playground_likes').select('project_id').eq('project_id', id).eq('user_id', me.id), sb.from('follows').select('followee').eq('follower', me.id).eq('followee', g.owner)]);
  const names = await nameMap((cm || []).map(c => c.author)), liked = !!lk?.length, fol = !!fw?.length; PGV = g;
  app.innerHTML = `<div class="d-flex justify-content-between align-items-center mb-2"><button class="btn btn-sm btn-outline-secondary" data-act="nav" data-v="play">Back</button><b>${esc(g.title)}</b><span></span></div>
  <div class="small text-secondary mb-2" role="button" data-act="user" data-id="${g.owner}">by ${esc(g.owner_name)}</div>
  <div class="pgbox"><iframe id="pgvf" sandbox="allow-scripts" title="Project preview" srcdoc="${esc(pgDoc(g.html, g.css, g.js))}"></iframe></div><div id="pgerr"></div>
  <div class="d-flex gap-1 flex-wrap my-3"><button class="btn btn-sm ${liked ? 'btn-primary' : 'btn-outline-primary'}" data-act="pglike" data-id="${id}" data-liked="${liked ? 1 : 0}">♥ ${g.likes}</button><button class="btn btn-sm btn-outline-primary" data-act="pgdup">Duplicate to my workspace</button><button class="btn btn-sm btn-outline-primary" data-act="pgcopy" data-id="${id}">Share link</button>${g.owner !== me.id ? `<button class="btn btn-sm ${fol ? 'btn-primary' : 'btn-outline-primary'}" data-act="follow" data-id="${g.owner}" data-on="${fol ? 1 : 0}" data-back="${id}">${fol ? 'Following' : 'Follow creator'}</button>` : ''}</div>
  <div class="sec">Comments</div>${(cm || []).map(c => `<div class="cardx py-2"><small class="text-secondary" role="button" data-act="user" data-id="${c.author}">${esc(names[c.author]?.name || 'Developer')}</small><div>${esc(c.body)}</div></div>`).join('') || '<p class="text-secondary">No comments yet.</p>'}
  <form data-form="pgcomment" data-id="${id}" class="d-flex gap-2"><input class="form-control" name="body" maxlength="500" placeholder="Say something kind" required autocomplete="off"><button class="btn btn-primary">Post</button></form>`;
}
let PGV = null;

Object.assign(acts, {
  user: d => go('user', d.id),
  pgs: d => pgShow(d.s),
  pgrun: () => pgRun(),
  pgtab: d => pgTab(d.t),
  pgauto: () => { PG.auto = PG.auto === false; lsSet('cc_pg_auto', PG.auto); autoBtn(); toast('Auto-run ' + (PG.auto ? 'on' : 'off')); if (PG.auto) pgRun(); },
  pgdev: d => pgDev(d.d),
  pgfs: () => ($('#pgbox')?.requestFullscreen?.() || Promise.reject()).catch(() => toast('Fullscreen is not available on this browser')),
  pgbuild: () => { const p = $('#pgbuilder'); p.hidden = !p.hidden; },
  pgreset: () => { pgLoadTpl(PG.tpl); toast('Reset to the ' + PG.tpl + ' template'); },
  pgclear: () => { if (!confirm('Clear HTML, CSS and JavaScript?')) return; Object.assign(PG, { html: '', css: '', js: '' }); pgSyncEditors(); pgRun(); },
  pgsave: () => {
    const ps = lp(), rec = { id: PG.id || 'l' + Date.now(), title: PG.title || 'Untitled', tpl: PG.tpl, html: PG.html, css: PG.css, js: PG.js, cloudId: PG.cloudId, at: Date.now() };
    PG.id = rec.id; histSnap('Saved'); const i = ps.findIndex(p => p.id === rec.id); i < 0 ? ps.unshift(rec) : (ps[i] = rec); lsSet('cc_pg_projects', ps); saveDraft(); toast('Project saved on this device');
  },
  pgopenl: d => { const p = lp().find(x => x.id === d.id); if (!p) return; Object.assign(PG, { id: p.id, title: p.title, tpl: p.tpl, html: p.html, css: p.css, js: p.js, cloudId: p.cloudId || null }); saveDraft(); pgShow('ed'); },
  pgrename: d => { const t = prompt('Project name', lp().find(p => p.id === d.id)?.title || ''); if (!t?.trim()) return; const ps = lp(); ps.find(p => p.id === d.id).title = t.trim().slice(0, 60); lsSet('cc_pg_projects', ps); if (PG.id === d.id) { PG.title = t.trim().slice(0, 60); saveDraft(); } pgMine(); },
  pgdel: d => { if (!confirm('Delete this project from this device?')) return; lsSet('cc_pg_projects', lp().filter(p => p.id !== d.id)); if (PG.id === d.id) { PG.id = null; saveDraft(); } pgMine(); },
  pgpublish: async () => {
    if (!PG.html.trim() && !PG.css.trim() && !PG.js.trim()) return toast('Add some code before publishing');
    acts.pgsave(); const row = { title: PG.title || 'Untitled', template: PG.tpl, html: PG.html, css: PG.css, js: PG.js, is_public: true, updated_at: new Date().toISOString() };
    const r = PG.cloudId ? await sb.from('playground_projects').update(row).eq('id', PG.cloudId).select('id').single() : await sb.from('playground_projects').insert({ ...row, owner: me.id }).select('id').single();
    if (r.error) return fail(r.error, 'Could not publish. Check the project is under 100 KB per file.');
    PG.cloudId = r.data.id; acts.pgsave(); navigator.clipboard?.writeText(shareUrl(PG.cloudId)).catch(() => {}); toast('Published to Made in Playground. Link copied');
  },
  pgunpub: async d => { const p = lp().find(x => x.id === d.id); const { error } = await sb.from('playground_projects').update({ is_public: false }).eq('id', p.cloudId); if (error) return fail(error); const ps = lp(); ps.find(x => x.id === d.id).cloudId = null; lsSet('cc_pg_projects', ps); if (PG.id === d.id) PG.cloudId = null; toast('Project is private again'); pgMine(); },
  pgcopy: d => navigator.clipboard?.writeText(shareUrl(d.id)).then(() => toast('Project link copied'), () => toast(shareUrl(d.id))),
  pgopen: d => openShared(d.id),
  pgdup: () => { Object.assign(PG, { id: null, cloudId: null, title: ('Copy of ' + PGV.title).slice(0, 60), tpl: 'Custom Structure', html: PGV.html, css: PGV.css, js: PGV.js, s: 'ed' }); saveDraft(); toast('Copied to your workspace'); go('play'); },
  pglike: async d => {
    const on = d.liked === '1', r = on ? await sb.from('playground_likes').delete().eq('project_id', d.id).eq('user_id', me.id) : await sb.from('playground_likes').insert({ project_id: d.id, user_id: me.id });
    if (r.error) return fail(r.error); $('#pgvf') ? openShared(d.id) : pgGallery();
  },
  follow: async d => {
    const r = d.on === '1' ? await sb.from('follows').delete().eq('follower', me.id).eq('followee', d.id) : await sb.from('follows').insert({ follower: me.id, followee: d.id });
    if (r.error) return fail(r.error); toast(d.on === '1' ? 'Unfollowed' : 'Following'); d.back ? openShared(d.back) : go('user', d.id);
  },
  pfadd: async d => { const { error } = await sb.from('friendships').insert({ requester: me.id, addressee: d.id }); error ? fail(error, 'Could not send request') : (toast('Friend request sent'), go('user', d.id)); },
  pfunfriend: async d => { if (!confirm('Remove this friend or request?')) return; const { error } = await sb.from('friendships').delete().eq('id', d.fid); error ? fail(error, 'Could not remove') : go('user', d.id); },
  pfmsg: d => d.ok === '1' ? go('chat', d.id) : toast('You can message developers once you are friends'),
  pfanon: async () => { const { error } = await sb.from('profiles').update({ is_anonymous: !profile.is_anonymous }).eq('id', me.id); if (error) return fail(error); profile.is_anonymous = !profile.is_anonymous; toast(profile.is_anonymous ? 'Anonymous mode is on' : 'Your profile is public'); go('profile'); },
  pfedit: () => go('edit'),
  pfurl: d => navigator.clipboard?.writeText(`${location.origin}${location.pathname}#u=${d.id}`).then(() => toast('Profile URL copied'), () => toast('Could not copy. Copy the address bar link.')),
  pfshare: async d => { const url = `${location.origin}${location.pathname}#u=${d.id}`; try { navigator.share ? await navigator.share({ title: 'CoderConnect profile', url }) : (await navigator.clipboard.writeText(url), toast('Profile link copied')); } catch { } }
});
Object.assign(forms, {
  pgcomment: async f => { const { error } = await sb.from('playground_comments').insert({ project_id: f.dataset.id, author: me.id, body: f.body.value.trim() }); error ? fail(error) : openShared(f.dataset.id); },
  editprofile: async f => {
    const csv = s => [...new Set(s.split(',').map(x => x.trim()).filter(Boolean))].slice(0, 20);
    const url = (v, n) => { v = v.trim(); if (v && !httpOk(v)) throw new Error(n + ' must start with https://'); return v || null; };
    try {
      const social = {}; ['instagram', 'x', 'linkedin', 'portfolio'].forEach(k => { const v = url(f['s_' + k].value, k); if (v) social[k] = v; });
      const projects = [0, 1, 2].map(i => ({ n: i + 1, title: f['pt' + i].value.trim(), desc: f['pd' + i].value.trim(), stack: csv(f['ps' + i].value), repo: url(f['pr' + i].value, 'Project ' + (i + 1) + ' GitHub link'), demo: url(f['pl' + i].value, 'Project ' + (i + 1) + ' demo link') }))
        .filter(p => { if (p.title) return true; if (p.desc || p.stack.length || p.repo || p.demo) throw new Error('Project ' + p.n + ' needs a title. Add one or tap Remove.'); return false; }).map(({ n, ...p }) => p);
      const upd = { display_name: f.display_name.value.trim() || null, bio: f.bio.value.trim() || null, location_text: f.location_text.value.trim() || null, intro: f.intro.value.trim() || null, goals: f.goals.value.trim() || null, interests: csv(f.interests.value), skills: csv(f.skills.value), github_username: f.github_username.value.trim().replace(/^@/, '') || null, cover_url: url(f.cover_url.value, 'Cover URL'), social, projects, looking: LOOK.filter((_, i) => f['look' + i].checked) };
      if (avBlob) { const blob = avBlob, path = `${me.id}/avatar.jpg`; const up = await sb.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' }); if (up.error) throw up.error; upd.avatar_url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now(); }
      const { error } = await sb.from('profiles').update(upd).eq('id', me.id); if (error) throw error;
      Object.assign(profile, upd); toast('Profile saved'); go('profile');
    } catch (e) { fail(e, e.message); }
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.pgcode) { PG[t.dataset.pgcode] = t.value; clearTimeout(PG.tm); PG.tm = setTimeout(saveDraft, 400); colSend(t.dataset.pgcode); if (PG.auto !== false) { clearTimeout(PG.ta); PG.ta = setTimeout(pgRun, 800); } }
  else if (t.dataset.pgtitle !== undefined) { PG.title = t.value; saveDraft(); }
  else if (t.dataset.b) { PG.b[t.dataset.b] = t.type === 'checkbox' ? +t.checked : t.type === 'range' ? +t.value : t.value; clearTimeout(PG.tb); PG.tb = setTimeout(() => { const o = gen(PG.b); PG.html = o.html; PG.css = o.css; PG.js = o.js; PG.tpl = 'Custom Structure'; const s = $('[data-pgtpl]'); if (s) s.value = 'Custom Structure'; pgSyncEditors(); pgRun(); colState(); }, 120); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.pgtpl !== undefined) { if ((PG.html || PG.css || PG.js) && !confirm('Load this template? It replaces the code in the editors.')) { t.value = PG.tpl; return; } pgLoadTpl(t.value); }
  else if (t.dataset.chatimg !== undefined) sendChatImage(t);
  else if (t.dataset.postimg !== undefined) pickPostImg(t);
  else if (t.name === 'avatar' && t.type === 'file') { const f = t.files[0]; t.value = ''; adjustAvatar(f); }
  else if (t.dataset.pgexp !== undefined) {
    const v = t.value; t.value = ''; if (!v) return; const base = slug(PG.title);
    v === 'zip' ? dl(base + '.zip', makeZip(exportFiles())) : dl({ html: 'index.html', css: 'style.css', js: 'script.js' }[v], v === 'html' ? exportFiles()[0].d : PG[v], 'text/plain');
  }
});
document.addEventListener('keydown', e => { const t = e.target; if (t.dataset?.pgcode && e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); const s = t.selectionStart; t.setRangeText('  ', s, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); } });

// ---------- profile ----------
const pfScore = p => { let s = 0; if (imgOk(p.avatar_url)) s += 15; if (p.bio) s += 10; if ((p.skills || []).length >= 3) s += 15; if (p.github_username) s += 10; if (p.intro) s += 10; if (p.goals) s += 5; if ((p.interests || []).length) s += 5; if (Object.values(p.social || {}).some(Boolean)) s += 10; if ((p.projects || []).length) s += 15; if ((p.looking || []).length) s += 5; return Math.min(100, s); };
const kfmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n || 0);
const chips = (a, c = 'pf-chip') => (a || []).length ? a.map(x => `<span class="${c}">${esc(x)}</span>`).join('') : '<span class="pf-empty">Nothing added yet.</span>';
const vProfile = () => pfPage(profile, true);
async function vUser(id) {
  if (id === me.id) return pfPage(profile, true);
  const { data, error } = await sb.from('public_profiles').select('*').eq('id', id).maybeSingle();
  if (error || !data) { app.innerHTML = '<div class="pf"><div class="pfc p-4 text-center"><h3>Profile not found</h3><p>This developer may have left or the link is wrong.</p><button class="pill on" data-act="nav" data-v="discover">Back to Home</button></div></div>'; return; }
  pfPage(data, false);
}
async function pfPage(p, own) {
  const id = p.id, q = [sb.from('creator_stats').select('*').eq('id', id).maybeSingle(), sb.from('follows').select('follower').eq('followee', id)];
  if (!own) { q.push(sb.from('friendships').select('*').or(`and(requester.eq.${me.id},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${me.id})`).maybeSingle()); q.push(sb.from('user_seen').select('seen_at').eq('user_id', id).maybeSingle()); sb.rpc('bump_profile_views', { p_id: id }).then(() => { }); }
  const [a, b, c, dd] = await Promise.all(q), st = a.data || {}, fol = (b.data || []).some(x => x.follower === me.id), fr = c?.data, folN = (b.data || []).length;
  const anon = !!p.is_anonymous, name = own ? (p.display_name || p.username) : p.name, sc = pfScore(p), isOn = own || (!p.is_anonymous && !!dd?.data?.seen_at && Date.now() - new Date(dd.data.seen_at) < 6 * 60e3);
  const soc = { ...(p.social || {}) }; if (p.github_username && !soc.github) soc.github = 'https://github.com/' + p.github_username;
  const L = { github: 'GitHub', instagram: 'Instagram', x: 'X', linkedin: 'LinkedIn', portfolio: 'Portfolio' };
  const links = Object.keys(L).filter(k => httpOk(soc[k])).map(k => `<a href="${esc(soc[k])}" target="_blank" rel="noopener noreferrer">${L[k]}</a>`).join('');
  const frOk = fr?.status === 'accepted';
  const btns = own ? `<button class="pill pri" data-act="pfedit">Edit profile</button><button class="pill ${anon ? 'on' : ''}" data-act="pfanon">${anon ? 'Anonymous on' : 'Go anonymous'}</button><button class="pill" data-act="pfurl" data-id="${id}">Copy URL</button>`
    : `<button class="pill pri" ${fr ? `data-act="pfunfriend" data-fid="${fr.id}"` : 'data-act="pfadd"'} data-id="${id}">${frOk ? 'Friends · Remove' : fr ? 'Pending · Cancel' : 'Add friend'}</button><button class="pill" data-act="pfmsg" data-id="${id}" data-ok="${frOk ? 1 : 0}">Message</button>${soc.github && httpOk(soc.github) ? `<a class="pill" href="${esc(soc.github)}" target="_blank" rel="noopener noreferrer">GitHub profile</a>` : ''}<button class="pill" data-act="pfshare" data-id="${id}">Share</button><button class="pill" data-act="pfurl" data-id="${id}">Copy URL</button>`;
  const sk = p.skills || [], pj = p.projects || [];
  app.innerHTML = `<div class="pf"><section class="pfc"><div class="pfcover">${imgOk(p.cover_url) ? `<img src="${esc(p.cover_url)}" alt="" onerror="this.remove()">` : ''}<div class="pfact">${own ? `<button class="pill ico" data-act="pfshare" data-id="${id}" aria-label="Share profile">⇪</button>` : `<button class="pill ${fol ? 'on' : ''}" data-act="follow" data-id="${id}" data-on="${fol ? 1 : 0}">${fol ? 'Following' : 'Follow +'}</button>`}</div></div>
  <div class="pfhead pfig"><div class="pfrow"><div class="ring" style="--t:${sc}" data-bs-toggle="tooltip" data-bs-title="Experience score ${sc}%. Based on profile completeness, skills, projects and links." tabindex="0">${avatar(name, p.avatar_url).replace('class="av"', 'class="av pfav"')}<span class="score">${sc}%</span></div>
  <div class="pfstats"><div role="button" tabindex="0" data-act="pfposts"><b>${kfmt(st.posts)}</b><span>Posts</span></div><div role="button" tabindex="0" data-act="folist" data-id="${id}" data-k="followers"><b>${kfmt(st.followers ?? folN)}</b><span>Followers</span></div><div role="button" tabindex="0" data-act="folist" data-id="${id}" data-k="following"><b>${kfmt(st.following)}</b><span>Following</span></div><div><b>${kfmt(st.likes)}</b><span>Likes</span></div></div></div>
  <h1>${esc(name)}</h1><div class="pf-m">${p.username ? '@' + esc(p.username) : '@anonymous'}</div>
  ${anon ? `<span class="pf-anon">Anonymous profile${own ? ': others see an alias' : ''}</span>` : ''}
  <p class="pf-bio">${esc(p.bio || (own ? 'Add a short bio in Edit profile.' : 'No bio yet.'))}</p>
  <div class="pf-m"><span class="pf-dot ${isOn ? 'on' : ''}"></span>${isOn ? 'Online' : 'Offline'}${p.location_text ? ' · ' + esc(p.location_text) : ''} · ${kfmt(st.views)} view${st.views === 1 ? '' : 's'}</div>
  <div class="pfbtns">${btns}</div></div>
  ${links ? `<div class="pfsoc">${links}</div>` : ''}</section>
  <section class="pfc pfsec"><h2 class="d-flex justify-content-between align-items-center">Posts <span class="gtog"><button type="button" data-act="pgrid" data-m="list" aria-label="List view">☰</button><button type="button" data-act="pgrid" data-m="grid" aria-label="Grid view">▦</button></span></h2><div id="pfposts"><div class="sk"></div></div></section>
  <section class="pfc pfsec"><h2>About me</h2><p>${esc(p.intro || (own ? 'Tell people who you are in Edit profile.' : 'No introduction yet.'))}</p><h3>Programming interests</h3><div>${chips(p.interests)}</div><h3>Current goals</h3><p>${esc(p.goals || 'No goals added yet.')}</p></section>
  <section class="pfc pfsec"><h2>Technical skills</h2><div>${chips(sk, 'pf-chip s')}</div></section>
  ${own ? badgesHtml(st) : ''}
  <section class="pfc pfsec"><h2>My projects</h2>${pj.length ? pj.map(x => `<div class="pfproj"><div class="th" style="--h:${hue(x.title || '')}"></div><div><h4>${esc(x.title)}</h4><p>${esc(x.desc)}</p><div class="mb-1">${chips(x.stack)}</div>${httpOk(x.repo) ? `<a href="${esc(x.repo)}" target="_blank" rel="noopener noreferrer">Repository</a>` : ''}${httpOk(x.demo) ? `<a href="${esc(x.demo)}" target="_blank" rel="noopener noreferrer">Live demo</a>` : ''}</div></div>`).join('') : `<span class="pf-empty">No projects yet.${own ? ' Add one in Edit profile.' : ''}</span>`}</section>
  <section class="pfc pfsec"><h2>Looking for</h2><div>${chips(p.looking)}</div></section>${own ? `<section class="pfc pfsec"><h2>Privacy and account</h2><div class="pfbtns" style="justify-content:flex-start;margin:0"><button class="pill" data-act="legal" data-k="privacy">Privacy Policy</button><button class="pill" data-act="legal" data-k="terms">Terms</button><button class="pill" data-act="pfexport">Download my data</button><button class="pill" style="color:#c0263f" data-act="pfdelete">Delete account</button></div></section>` : ''}</div>`;
  app.querySelectorAll('[data-bs-toggle=tooltip]').forEach(el => new bootstrap.Tooltip(el));
  loadPosts(q => q.eq('author', id)).then(h => { const el = $('#pfposts'); if (el) { el.innerHTML = h || '<span class="pf-empty">No posts yet.</span>'; hydrateImgs(); } })
    .catch(() => { const el = $('#pfposts'); if (el) el.innerHTML = '<span class="pf-empty">Posts are not available yet.</span>'; });
  pfExtras(p, own);
}
function vEditProfile() {
  avBlob = avFile = null;
  const p = profile, pj = p.projects || [], v = x => esc(x ?? ''), j = a => v((a || []).join(', ')), s = p.social || {};
  app.innerHTML = `<div class="pf"><form data-form="editprofile" class="pfc pfsec"><div class="d-flex justify-content-between align-items-center mb-3"><h2 class="m-0">Edit profile</h2><button type="button" class="pill" data-act="nav" data-v="profile">Cancel</button></div>
  <div class="edphoto"><div id="avprev">${avatar(p.display_name || p.username, p.avatar_url).replace('class="av"', 'class="av avbig"')}</div><label class="edchange mb-0">Change profile photo<input type="file" name="avatar" accept="image/*" hidden></label><button type="button" class="edchange" id="avadj" data-act="avadjust" hidden>Adjust photo</button></div>
  <label class="form-label">Display name</label><input class="form-control mb-3" name="display_name" maxlength="40" value="${v(p.display_name)}">
  <label class="form-label">Short bio</label><input class="form-control mb-3" name="bio" maxlength="160" value="${v(p.bio)}">
  <label class="form-label">Location (optional)</label><input class="form-control mb-3" name="location_text" maxlength="60" value="${v(p.location_text)}">
  <h3 class="edh">About you</h3>
  <label class="form-label">Introduction</label><textarea class="form-control mb-3" name="intro" rows="3" maxlength="600" placeholder="Tell people who you are and what you build">${v(p.intro)}</textarea>
  <label class="form-label">Skills <span class="fmut small">languages, frameworks, tools (separate with commas)</span></label><input class="form-control mb-3" name="skills" placeholder="JavaScript, Python, React" value="${j(p.skills)}">
  <label class="form-label">Programming interests <span class="fmut small">(separate with commas)</span></label><input class="form-control mb-3" name="interests" placeholder="Web, AI, games" value="${j(p.interests)}">
  <label class="form-label">Current goals</label><textarea class="form-control mb-3" name="goals" rows="2" maxlength="400">${v(p.goals)}</textarea>
  <label class="form-label d-block">Looking for</label><div class="mb-3 edlook">${LOOK.map((l, i) => `<label><input type="checkbox" class="form-check-input" name="look${i}" ${(p.looking || []).includes(l) ? 'checked' : ''}> ${l}</label>`).join('')}</div>
  <h3 class="edh">Links</h3>
  <label class="form-label">GitHub username</label><input class="form-control mb-3" name="github_username" maxlength="39" placeholder="octocat" value="${v(p.github_username)}">
  ${['portfolio', 'linkedin', 'instagram', 'x'].map(k => `<label class="form-label">${k === 'x' ? 'X (Twitter)' : k[0].toUpperCase() + k.slice(1)} link</label><input class="form-control mb-3" name="s_${k}" type="url" placeholder="https://" value="${v(s[k])}">`).join('')}
  <label class="form-label">Cover image link <span class="fmut small">(https address of a picture)</span></label><input class="form-control mb-3" name="cover_url" type="url" placeholder="https://" value="${v(p.cover_url)}">
  <h3 class="edh">Projects <span class="fmut small">up to 3</span></h3>
  <div id="projlist">${[0, 1, 2].map(i => { const x = pj[i] || {}, has = !!(x.title || x.desc || x.repo || x.demo || (x.stack || []).length); return `<div class="edproj${has ? '' : ' edempty'}" data-i="${i}"><div class="edprojh"><b>Project ${i + 1}</b><button type="button" class="edclear" data-act="clearproj" data-i="${i}">Remove</button></div>
    <label class="form-label">Title</label><input class="form-control mb-2" name="pt${i}" placeholder="My weather app" maxlength="60" value="${v(x.title)}">
    <label class="form-label">What it does</label><input class="form-control mb-2" name="pd${i}" placeholder="One short line" maxlength="200" value="${v(x.desc)}">
    <label class="form-label">Tech used <span class="fmut small">(commas)</span></label><input class="form-control mb-2" name="ps${i}" placeholder="HTML, CSS, JavaScript" value="${j(x.stack)}">
    <label class="form-label">GitHub link</label><input class="form-control mb-2" name="pr${i}" type="url" placeholder="https://github.com/…" value="${v(x.repo)}">
    <label class="form-label">Live demo link</label><input class="form-control" name="pl${i}" type="url" placeholder="https://" value="${v(x.demo)}"></div>`; }).join('')}</div>
  <button type="button" class="pill w-100 mb-3" id="addproj" data-act="addproj">+ Add a project</button>
  <div class="edsave"><button class="pill pri w-100">Save changes</button></div></form></div>`;
}

// =====================================================================
// Round 2: legal pages, auth flows, account deletion, chat pictures, group admin, symbol bar
// =====================================================================
const LEGAL = {
  terms: ['Terms of Use', `<p>By creating an account you agree to these terms.</p><ul><li>Be respectful. No harassment, hate, threats, abusive language or adult (18+) content, in messages, pictures, groups, comments or the Playground.</li><li>Only share pictures and code you have the right to share. Do not publish malicious code.</li><li>You are responsible for your account and password.</li><li>We may remove content and suspend accounts that break these rules. Reports are reviewed by the moderators.</li><li>Playground code runs in a sandbox on your device. Other people's projects run in the same sandbox.</li><li>The service is provided as is, and we may change it or these terms. We will tell you about important changes.</li></ul>`],
  privacy: ['Privacy Policy', `<p>We collect only what the app needs.</p><ul><li><b>What we store:</b> your email, username, the profile details you add, your messages and pictures, community posts, Playground projects you publish, and counts such as profile views.</li><li><b>Who sees what:</b> your email is never shown. Profiles show only the fields you fill in. In anonymous mode other people see only an alias, with no photo, links or location.</li><li><b>Pictures in chats</b> are stored privately and can be opened only by you and the person you sent them to. Location data and other metadata are removed before upload.</li><li><b>Location:</b> used only if you choose "Find developers near me".</li><li><b>No ads, no selling of data.</b></li><li><b>Safety:</b> messages are checked automatically for abusive language, and anyone can report a message or picture.</li><li><b>Your control:</b> you can edit your profile, switch to anonymous mode, download your data and delete your account at any time.</li></ul>`],
  deletion: ['Account Deletion Policy', `<p>You can delete your account from Profile, then Privacy and account.</p><ul><li>Deleted right away and permanently: your account, profile and photo, messages and pictures you sent or received, friendships, follows, posts, published projects, likes and comments.</li><li>Groups you administer: ownership passes to another member. If nobody else is in the group, it is deleted.</li><li>Safety reports about content may be kept without your identity.</li><li>Backups kept by our hosting provider can hold copies for a short time before they expire.</li><li>This cannot be undone. You must enter your password and confirm to delete.</li></ul>`]
};
Object.assign(acts, {
  legal: d => { $('#legalT').textContent = LEGAL[d.k][0]; $('#legalB').innerHTML = LEGAL[d.k][1]; bootstrap.Modal.getOrCreateInstance($('#legal')).show(); },
  authmode: d => renderAuth(d.m),
  report: async d => { if (!confirm('Report this to the moderators?')) return; const { error } = await sb.from('reports').insert({ message_id: String(d.id), reason: 'user report' }); error ? fail(error, 'Could not send report') : toast('Thanks. The moderators will review it.'); },
  delcomm: async d => {
    if (!confirm('Delete this group and all of its messages for everyone? This cannot be undone.')) return;
    const id = +d.id, a = await sb.from('community_posts').delete().eq('community_id', id), b = await sb.from('community_members').delete().eq('community_id', id), c = await sb.from('communities').delete().eq('id', id);
    const e = a.error || b.error || c.error; e ? fail(e, 'Only the group admin can delete a group') : (toast('Group deleted'), go('communities'));
  },
  editcomm: async d => { const n = prompt('Group name', d.n); if (n === null) return; const ds = prompt('Description', d.d); if (ds === null) return; const { error } = await sb.from('communities').update({ name: n.trim(), description: ds.trim() }).eq('id', +d.id); error ? fail(error) : go('community', d.id); },
  kick: async d => { if (!confirm('Remove this member from the group?')) return; const { error } = await sb.from('community_members').delete().eq('community_id', +d.id).eq('user_id', d.uid); error ? fail(error) : go('community', d.id); },
  delpost: async d => { const { error } = await sb.from('community_posts').delete().eq('id', d.pid); error ? fail(error) : go('community', d.id); },
  pgsym: d => {
    const it = SYM[PG.tab]?.[+d.i], ta = document.querySelector(`[data-pgcode="${PG.tab}"]`); if (!it || !ta) return;
    ta.focus(); const s = ta.selectionStart; ta.setRangeText(it[1], s, ta.selectionEnd, 'end'); const p = s + it[1].length - it[2]; ta.setSelectionRange(p, p); ta.dispatchEvent(new Event('input', { bubbles: true }));
  },
  pfexport: async () => {
    const q = t => sb.from(t[0]).select('*').or(t[1]);
    const [pf, fr, po, pj, fo, ms, fp] = await Promise.all([sb.from('profiles').select('*').eq('id', me.id), q(['friendships', `requester.eq.${me.id},addressee.eq.${me.id}`]), sb.from('community_posts').select('*').eq('author', me.id), sb.from('playground_projects').select('*').eq('owner', me.id), q(['follows', `follower.eq.${me.id},followee.eq.${me.id}`]), q(['messages', `sender.eq.${me.id},recipient.eq.${me.id}`]), sb.from('feed_posts').select('*').eq('author', me.id)]);
    dl('my-coderconnect-data.json', JSON.stringify({ exported_at: new Date().toISOString(), email: me.email, profile: pf.data, friendships: fr.data, follows: fo.data, community_posts: po.data, playground_projects: pj.data, messages: ms.data, feed_posts: fp.data }, null, 2), 'application/json'); toast('Your data was downloaded');
  },
  pfdelete: () => {
    app.innerHTML = `<div class="pf"><form data-form="delacct" class="pfc pfsec"><h2>Delete your account</h2><p>Your profile, messages, pictures, friendships, posts and projects will be permanently deleted. This cannot be undone.</p>
    <div class="form-check my-3"><input class="form-check-input" type="checkbox" name="agree" id="agree" required><label class="form-check-label small" for="agree">I have read the <button type="button" class="btn btn-link p-0 align-baseline small" data-act="legal" data-k="deletion">Account Deletion Policy</button> and the <button type="button" class="btn btn-link p-0 align-baseline small" data-act="legal" data-k="terms">Terms</button>.</label></div>
    <label class="form-label">Your password</label><input class="form-control mb-3" type="password" name="password" required autocomplete="current-password">
    <label class="form-label">Type DELETE to confirm</label><input class="form-control mb-3" name="confirm" pattern="DELETE" required autocomplete="off">
    <button class="pill" style="background:#c0263f;color:#fff">Delete my account</button> <button type="button" class="pill" data-act="nav" data-v="profile">Cancel</button></form></div>`;
  }
});
Object.assign(forms, {
  signin: async f => { const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value }); error ? fail(error) : boot(); },
  signup: async f => {
    if (!f.terms.checked) return toast('Please accept the Terms, Privacy Policy and Account Deletion Policy');
    if (f.password.value !== f.password2.value) return toast('Passwords do not match');
    const { data, error } = await sb.auth.signUp({ email: f.email.value.trim(), password: f.password.value, options: { emailRedirectTo: location.origin + location.pathname, data: { terms_accepted_at: new Date().toISOString(), terms_version: '2026-12' } } });
    if (error) return fail(error); data.session ? boot() : (toast('Check your email to confirm, then sign in'), renderAuth('in'));
  },
  reset: async f => { await sb.auth.resetPasswordForEmail(f.email.value.trim(), { redirectTo: location.origin + location.pathname }); toast('If that email has an account, a reset link is on its way'); renderAuth('in'); },
  newpass: async f => {
    if (f.password.value !== f.password2.value) return toast('Passwords do not match');
    const { error } = await sb.auth.updateUser({ password: f.password.value }); if (error) return fail(error);
    recovering = false; history.replaceState(null, '', location.pathname); toast('Password updated'); boot();
  },
  delacct: async f => {
    if (!f.agree.checked || f.confirm.value !== 'DELETE') return toast('Tick the box and type DELETE');
    try {
      const v = await sb.auth.signInWithPassword({ email: me.email, password: f.password.value }); if (v.error) throw new Error('That password is not correct');
      for (const b of ['avatars', 'chat-images', 'post-images']) { const { data: l } = await sb.storage.from(b).list(me.id, { limit: 1000 }); if (l?.length) await sb.storage.from(b).remove(l.map(x => `${me.id}/${x.name}`)); }
      const { error } = await sb.rpc('delete_my_account'); if (error) throw error;
      ['cc_pg_draft', 'cc_pg_projects'].forEach(k => localStorage.removeItem(k));
      await sb.auth.signOut().catch(() => { }); me = profile = null; renderAuth('in'); toast('Your account has been deleted');
    } catch (e) { fail(e, e.message); }
  }
});

// ---------- chat pictures ----------

// ---------- Playground symbol bar: [label, text to insert, characters to move the cursor back] ----------
const SYM_ALL = [['<', '<', 0], ['>', '>', 0], [',', ',', 0], [':', ':', 0], [';', ';', 0], ['{}', '{}', 1], ['""', '""', 1], ['#', '#', 0], ['.', '.', 0], ['=', '=', 0], ['[]', '[]', 1], ['/', '/', 0], ['()', '()', 1]];
const SYM = { html: SYM_ALL, css: SYM_ALL, js: SYM_ALL };
function pgSyms() { const el = $('#pgsym'); if (!el) return; const a = SYM[PG.tab]; el.hidden = !a; if (a) el.innerHTML = a.map((x, i) => `<button type="button" data-act="pgsym" data-i="${i}" aria-label="Insert ${esc(x[0])}">${esc(x[0])}</button>`).join(''); }
document.addEventListener('mousedown', e => { if (e.target.closest('.symbar')) e.preventDefault(); }); // keep the keyboard open while tapping symbols

// =====================================================================
// Round 3: post feed, chat delete and zoom, profile picture adjustment. Needs round3.sql.
// =====================================================================

// ---------- feed ----------
let postFile = null, postUrl = null, avBlob = null, avFile = null;
const ago = t => { const s = (Date.now() - new Date(t)) / 1000; return s < 60 ? 'now' : s < 3600 ? Math.floor(s / 60) + 'm' : s < 86400 ? Math.floor(s / 3600) + 'h' : new Date(t).toLocaleDateString(); };

async function vPost(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return go('discover');
  const [{ data: p }, { data: cm }] = await Promise.all([sb.from('feed').select('*').eq('id', id).maybeSingle(), sb.from('feed_comments').select('*').eq('post_id', id).order('created_at').limit(200)]);
  if (!p) { app.innerHTML = '<div class="empty">This post no longer exists.<br><button class="btn btn-primary btn-sm mt-2" data-act="nav" data-v="discover">Back to Home</button></div>'; return; }
  const [names, lk] = await Promise.all([nameMap([p.author, ...(cm || []).map(c => c.author)]), sb.from('feed_likes').select('post_id').eq('post_id', id).eq('user_id', me.id)]);
  app.innerHTML = `<div class="mb-2"><button class="btn btn-sm btn-outline-secondary" data-act="nav" data-v="discover">Back</button></div>${postCard(p, names, new Set((lk.data || []).map(x => x.post_id)))}
  <div class="sec">Comments</div><div class="cmlist">${(cm || []).map(c => { const n = names[c.author] || {}; return `<div class="cmrow">${avatar(n.name, n.avatar_url)}<div class="cmbody"><div><b role="button" data-act="user" data-id="${c.author}">${esc(n.name || 'Developer')}</b> ${rich(c.body)}</div><div class="small fmut">${ago(c.created_at)}${c.author === me.id ? ` · <button class="fact cmdel" data-act="pcdel" data-id="${c.id}" data-pid="${id}">Delete</button>` : ''}</div></div></div>`; }).join('') || '<p class="text-secondary">No comments yet. Start the conversation.</p>'}</div>
  <form data-form="pcomment" data-id="${id}" class="cmform">${avatar(profile?.display_name || profile?.username || 'Me', profile?.avatar_url)}<input class="form-control" name="body" maxlength="500" placeholder="Add a comment…" required autocomplete="off"><button class="cmpost">Post</button></form>`;
  hydrateImgs();
}

Object.assign(acts, {
  htab: d => { homeTab = d.t; vDiscover(); },
  finddev: () => { homeTab = 'dev'; go('discover'); },
  fmode: d => { feedMode = d.m; document.querySelectorAll('[data-act=fmode]').forEach(b => b.classList.toggle('on', b.dataset.m === feedMode)); $('#feed').innerHTML = '<div class="sk"></div><div class="sk"></div>'; refreshFeed(); },
  pnoimg: () => { postFile = null; showPostPrev(); },
  popen: d => go('post', d.id),
  pshare: async d => { const url = `${location.origin}${location.pathname}#f=${d.id}`; try { navigator.share ? await navigator.share({ title: 'CoderConnect post', url }) : (await navigator.clipboard.writeText(url), toast('Post link copied')); } catch { } },
  preport: async d => { if (!confirm('Report this post to the moderators?')) return; const { error } = await sb.from('reports').insert({ message_id: 'post:' + d.id, reason: 'user report' }); error ? fail(error, 'Could not send report') : toast('Thanks. The moderators will review it.'); },
  pdel: async d => {
    if (!confirm('Delete this post?')) return;
    const { data, error } = await sb.from('feed_posts').delete().eq('id', d.id).select('id');
    if (error || !data?.length) return fail(error, 'Could not delete the post');
    if (d.path) sb.storage.from('post-images').remove([d.path]);
    document.querySelectorAll(`[data-post="${d.id}"]`).forEach(x => x.remove()); toast('Post deleted');
    if (view === 'post') go('discover');
  },
  plike: async d => {
    const on = d.liked === '1', r = on ? await sb.from('feed_likes').delete().eq('post_id', d.id).eq('user_id', me.id) : await sb.from('feed_likes').insert({ post_id: d.id, user_id: me.id });
    if (r.error) return fail(r.error);
    document.querySelectorAll(`[data-act=plike][data-id="${d.id}"]`).forEach(b => { const s = b.querySelector('span'); s.textContent = Math.max(0, +s.textContent + (on ? -1 : 1)); b.dataset.liked = on ? 0 : 1; b.classList.toggle('on', !on); });
  },
  pcdel: async d => { const { error } = await sb.from('feed_comments').delete().eq('id', d.id); error ? fail(error) : vPost(d.pid); },
  folist: async d => {
    const followers = d.k === 'followers', col = followers ? 'followee' : 'follower', other = followers ? 'follower' : 'followee';
    const { data, error } = await sb.from('follows').select(other).eq(col, d.id).limit(200); if (error) return fail(error);
    const names = await nameMap((data || []).map(x => x[other]));
    $('#legalT').textContent = followers ? 'Followers' : 'Following';
    $('#legalB').innerHTML = (data || []).length ? data.map(x => { const n = names[x[other]] || {}; return `<div class="d-flex align-items-center gap-2 py-2" role="button" data-act="user" data-id="${x[other]}" data-bs-dismiss="modal">${avatar(n.name, n.avatar_url)}<b>${esc(n.name || 'Developer')}</b></div>`; }).join('') : '<p class="mb-0">Nobody yet.</p>';
    bootstrap.Modal.getOrCreateInstance($('#legal')).show();
  },
  delmsg: d => deleteMsg(d.id, d.path),
  avadjust: () => avFile && adjustAvatar(avFile)
});
Object.assign(forms, {
  newpost: async f => {
    const body = f.body.value.trim(); if (!body && !postFile) return toast('Write something or add a picture');
    let path = null;
    try {
      if (postFile) { toast('Posting…'); const blob = await shrinkImg(postFile); path = `${me.id}/${crypto.randomUUID()}.jpg`; const up = await sb.storage.from('post-images').upload(path, blob, { contentType: 'image/jpeg' }); if (up.error) throw up.error; }
      const { error } = await sb.from('feed_posts').insert({ author: me.id, body, image_path: path });
      if (error) { if (path) await sb.storage.from('post-images').remove([path]); throw error; }
      f.reset(); postFile = null; showPostPrev(); refreshFeed();
    } catch (e) { fail(e, e.message); }
  },
  pcomment: async f => { const { error } = await sb.from('feed_comments').insert({ post_id: f.dataset.id, author: me.id, body: f.body.value.trim() }); error ? fail(error, error.message) : vPost(f.dataset.id); }
});

// ---------- chat: delete a message or picture ----------
async function deleteMsg(id, path) {
  if (!confirm('Delete this for everyone in the chat?')) return;
  const { data, error } = await sb.from('messages').delete().eq('id', id).eq('sender', me.id).select('id');
  if (error || !data?.length) return fail(error, 'Could not delete. Run round3.sql first.');
  if (path) sb.storage.from('chat-images').remove([path, thumbOf(path)]);
  document.querySelector(`[data-mid="${CSS.escape(String(id))}"]`)?.remove(); closeLb(); toast('Deleted');
}

// ---------- picture viewer: zoom in, zoom out, drag, pinch, delete (own chat pictures) ----------
const LB = { s: 1, x: 0, y: 0, p: new Map(), d: 0, s0: 1, moved: false, del: null };
const lbApply = () => { const i = $('#lbimg'); if (i) i.style.transform = `translate(${LB.x}px,${LB.y}px) scale(${LB.s})`; };
const lbSet = v => { LB.s = Math.min(6, Math.max(1, v)); if (LB.s === 1) LB.x = LB.y = 0; lbApply(); };
function closeLb() { const el = $('#lb'); if (!el || el.hidden) return; el.hidden = true; $('#lbimg').removeAttribute('src'); LB.p.clear(); document.body.style.overflow = ''; }
function lbEl() {
  let el = $('#lb'); if (el) return el;
  el = document.createElement('div'); el.id = 'lb'; el.hidden = true;
  el.innerHTML = `<div class="lbbar"><button type="button" data-lb="out" aria-label="Zoom out">−</button><button type="button" data-lb="in" aria-label="Zoom in">+</button><button type="button" data-lb="reset">Reset</button><button type="button" data-lb="del" hidden>Delete</button><button type="button" data-lb="close">Close</button></div><div class="lbstage"><img id="lbimg" alt="Picture" draggable="false"></div>`;
  document.body.append(el);
  const st = el.querySelector('.lbstage');
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-lb]');
    if (b) { const k = b.dataset.lb; if (k === 'in') lbSet(LB.s * 1.4); else if (k === 'out') lbSet(LB.s / 1.4); else if (k === 'reset') lbSet(1); else if (k === 'close') closeLb(); else if (k === 'del' && LB.del) deleteMsg(LB.del.id, LB.del.path); }
    else if (e.target === st && !LB.moved) closeLb();
  });
  st.addEventListener('pointerdown', e => { LB.p.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { st.setPointerCapture(e.pointerId); } catch { } LB.moved = false; if (LB.p.size === 2) { const [a, b] = [...LB.p.values()]; LB.d = Math.hypot(a.x - b.x, a.y - b.y); LB.s0 = LB.s; } });
  st.addEventListener('pointermove', e => {
    const o = LB.p.get(e.pointerId); if (!o) return; const n = { x: e.clientX, y: e.clientY };
    if (LB.p.size === 2) { LB.p.set(e.pointerId, n); const [a, b] = [...LB.p.values()]; lbSet(LB.s0 * Math.hypot(a.x - b.x, a.y - b.y) / (LB.d || 1)); LB.moved = true; }
    else if (LB.s > 1) { LB.x += n.x - o.x; LB.y += n.y - o.y; LB.p.set(e.pointerId, n); LB.moved = true; lbApply(); }
  });
  const up = e => LB.p.delete(e.pointerId); st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('wheel', e => { e.preventDefault(); lbSet(LB.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
  st.addEventListener('dblclick', () => lbSet(LB.s > 1 ? 1 : 2.5));
  return el;
}
function openLightbox(im) {
  const el = lbEl(), mine = im.closest('.bub.me'), d = el.querySelector('[data-lb=del]');
  LB.del = mine && im.classList.contains('chatimg') ? { id: mine.dataset.mid, path: im.dataset.full || im.dataset.path } : null; d.hidden = !LB.del;
  LB.s = 1; LB.x = LB.y = 0; $('#lbimg').src = im.src; lbApply(); el.hidden = false; document.body.style.overflow = 'hidden';
  const full = im.dataset.full; if (full) (im.dataset.bucket === 'post-images' ? Promise.resolve(pubUrl(full)) : signedUrl('chat-images', full)).then(u => { if (u && !el.hidden) $('#lbimg').src = u; });
}
document.addEventListener('click', e => { const im = e.target.closest('img.chatimg, img.postimg'); if (im && im.src) openLightbox(im); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLb(); });

// ---------- profile picture: drag to move, slider to zoom, then save a square crop ----------
function openCropper(file) {
  return new Promise(res => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); toast('That file is not a valid image'); res(null); };
    img.onload = () => {
      const V = Math.min(280, innerWidth - 90), OUT = 400, base = Math.max(V / img.width, V / img.height); let z = 1, x = 0, y = 0, drag = null;
      const ov = document.createElement('div'); ov.className = 'cropov';
      ov.innerHTML = `<div class="cropcard"><b>Adjust your photo</b><div class="small fmut mb-3">Drag to move. Use the slider to zoom.</div><div class="cropbox" style="width:${V}px;height:${V}px"><img alt="" draggable="false"></div><input type="range" class="form-range my-3" min="1" max="4" step="0.01" value="1" aria-label="Zoom"><div class="d-flex gap-2"><button type="button" class="btn btn-outline-secondary flex-fill" data-c="no">Cancel</button><button type="button" class="btn btn-primary flex-fill" data-c="ok">Use photo</button></div></div>`;
      document.body.append(ov);
      const im = ov.querySelector('img'), rg = ov.querySelector('input'), box = ov.querySelector('.cropbox');
      im.src = url;
      const lay = () => { const w = img.width * base * z, h = img.height * base * z, mx = (w - V) / 2, my = (h - V) / 2; x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); im.style.cssText = `width:${w}px;height:${h}px;left:${V / 2 + x - w / 2}px;top:${V / 2 + y - h / 2}px`; };
      lay();
      rg.oninput = () => { z = +rg.value; lay(); };
      box.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY }; try { box.setPointerCapture(e.pointerId); } catch { } };
      box.onpointermove = e => { if (!drag) return; x += e.clientX - drag.x; y += e.clientY - drag.y; drag = { x: e.clientX, y: e.clientY }; lay(); };
      box.onpointerup = box.onpointercancel = () => { drag = null; };
      box.onwheel = e => { e.preventDefault(); z = Math.min(4, Math.max(1, z * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); rg.value = z; lay(); };
      const done = b => { ov.remove(); URL.revokeObjectURL(url); res(b); };
      ov.onclick = e => {
        const k = e.target.dataset?.c; if (k === 'no') return done(null);
        if (k === 'ok') {
          const kk = base * z, w = img.width * kk, h = img.height * kk, sx = (w / 2 - V / 2 - x) / kk, sy = (h / 2 - V / 2 - y) / kk, c = document.createElement('canvas');
          c.width = c.height = OUT; c.getContext('2d').drawImage(img, sx, sy, V / kk, V / kk, 0, 0, OUT, OUT); c.toBlob(b => done(b), 'image/jpeg', 0.85);
        }
      };
    };
    img.src = url;
  });
}
async function adjustAvatar(file) {
  if (!file) return;
  if (!/^image\//.test(file.type)) return toast('Please choose a picture');
  if (file.size > 15e6) return toast('That picture is too large (max 15 MB)');
  const b = await openCropper(file); if (!b) return;
  avFile = file; avBlob = b;
  const el = $('#avprev'); if (el) el.innerHTML = `<div class="av avbig"><img src="${URL.createObjectURL(b)}" alt=""></div>`;
  const a = $('#avadj'); if (a) a.hidden = false;
}

// =====================================================================
// Round 4 (part 1): scale fixes, thumbnails, code posts, chat paging, code reviews. Needs round4.sql.
// =====================================================================
const APP_VERSION = '2026-12-22.3';
const PAGE = 15;
let commTab = 'groups', LP = { n: 0, last: null }, chatMore = false;
const CODE = {};                       // post id -> { lang, code }, used by Run / Fork / Copy

// ---------- pictures: small thumbnail for lists, full picture in the viewer, cached URLs ----------
const thumbOf = p => String(p || '').replace(/\.jpg$/, '_t.jpg');
const pubUrl = p => sb.storage.from('post-images').getPublicUrl(p).data.publicUrl;
const SIGN = new Map();                // "bucket/path" -> { url, exp }
async function signedUrls(bucket, paths) {
  const now = Date.now(), need = [...new Set(paths)].filter(p => !(SIGN.get(bucket + '/' + p)?.exp > now));
  if (need.length) {
    const { data } = await sb.storage.from(bucket).createSignedUrls(need, 3600);
    (data || []).forEach(x => { if (x.signedUrl) SIGN.set(bucket + '/' + x.path, { url: x.signedUrl, exp: now + 50 * 60e3 }); });
  }
  return Object.fromEntries(paths.map(p => [p, SIGN.get(bucket + '/' + p)?.url]));
}
const signedUrl = async (bucket, p) => (await signedUrls(bucket, [p]))[p];
async function hydrateImgs() {
  const els = [...document.querySelectorAll('img[data-path]:not([src])')]; if (!els.length) return;
  const by = {}; els.forEach(el => (by[el.dataset.bucket || 'chat-images'] ||= []).push(el));
  for (const [b, list] of Object.entries(by)) {
    const m = await signedUrls(b, list.map(e => e.dataset.path));
    for (const el of list) { const u = m[el.dataset.path] || (el.dataset.full && await signedUrl(b, el.dataset.full)); if (u) el.src = u; }
  }
}
// If a thumbnail does not exist (older pictures), fall back to the full picture
document.addEventListener('error', async e => {
  const el = e.target; if (el.tagName !== 'IMG' || !el.dataset.full || el.dataset.fb) return; el.dataset.fb = '1';
  el.src = el.dataset.bucket === 'post-images' ? pubUrl(el.dataset.full) : (await signedUrl(el.dataset.bucket || 'chat-images', el.dataset.full)) || '';
}, true);

function shrinkImg(file, max = 1080, q = 0.78) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); c.toBlob(b => b ? res(b) : rej(new Error('Image failed')), 'image/jpeg', q); }; // redrawing removes EXIF and GPS data
    img.onerror = () => rej(new Error('That file is not a valid image')); img.src = URL.createObjectURL(file);
  });
}
async function uploadPair(bucket, file) {
  const id = crypto.randomUUID(), path = `${me.id}/${id}.jpg`, opt = { contentType: 'image/jpeg', cacheControl: '31536000' };
  const [full, thumb] = await Promise.all([shrinkImg(file, 1080, 0.78), shrinkImg(file, 420, 0.7)]);
  const up = await sb.storage.from(bucket).upload(path, full, opt); if (up.error) throw up.error;
  await sb.storage.from(bucket).upload(thumbOf(path), thumb, opt).catch(() => { });
  return path;
}
async function sendChatImage(input) {
  const file = input.files[0]; input.value = ''; if (!file || !openChat) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast('Only JPG, PNG or WebP pictures');
  if (file.size > 12e6) return toast('That picture is too large (max 12 MB)');
  let path;
  try {
    toast('Sending picture…'); path = await uploadPair('chat-images', file);
    const { data, error } = await sb.from('messages').insert({ sender: me.id, recipient: openChat, body: '📷 Photo', image_path: path }).select().single();
    if (error) { await sb.storage.from('chat-images').remove([path, thumbOf(path)]); throw error; } pushBubble(data);
  } catch (e) { fail(e, 'Picture not sent'); }
}

// ---------- avatars and errors ----------
const avatar = (name, url) => imgOk(url) ? `<div class="av"><img src="${esc(url)}" alt="" loading="lazy" decoding="async"></div>` : `<div class="av">${esc((name || '?')[0])}</div>`;

// ---------- developers: pages of 20 ----------
const DEV = { opts: {}, from: 0, fs: [] };
const devCard = (p, fs) => {
  const f = fs.find(x => x.requester === p.id || x.addressee === p.id);
  const btn = !f ? `<button class="btn btn-sm btn-primary" data-act="add" data-id="${p.id}">Add friend</button>` : `<span class="badge text-bg-light border">${f.status === 'accepted' ? 'Friends' : 'Pending'}</span>`;
  return `<div class="cardx"><div class="d-flex justify-content-between align-items-start">
      <div class="d-flex gap-2 align-items-center" role="button" data-act="user" data-id="${p.id}">${avatar(p.name, p.avatar_url)}<div><b>${esc(p.name)}</b> ${p.is_anonymous ? '<span class="badge text-bg-secondary">anonymous</span>' : ''}
      <div class="small text-secondary">${p.username ? '@' + esc(p.username) : ''}${p.github_username ? ' · github.com/' + esc(p.github_username) : ''}${p.distance_km != null ? ' · ~' + p.distance_km + ' km away' : ''}</div></div></div>${btn}</div>
      ${p.bio ? `<p class="my-2">${esc(p.bio)}</p>` : ''}<div>${skillTags(p.skills)}</div></div>`;
};
async function vDevs(opts = {}) {
  queueMicrotask(fillStrip);
  $('#home').innerHTML = hero() + `<div class="sec">Developers</div><form data-form="search" class="d-flex gap-2 mb-2">
    <input class="form-control" name="q" placeholder="Search by name or skill (e.g. rust)" value="${esc(opts.q || '')}">
    <button class="btn btn-primary">Search</button></form>
    <button class="btn btn-sm btn-outline-primary mb-3" data-act="nearby">Find developers near me</button>
    <div id="list"><div class="text-secondary">Loading…</div></div><div id="devmore" class="mt-2"></div>`;
  Object.assign(DEV, { opts, from: 0, fs: [] });
  const { data } = await sb.from('friendships').select('*').or(`requester.eq.${me.id},addressee.eq.${me.id}`).limit(500);
  DEV.fs = data || []; devPage(true);
}
async function devPage(first) {
  const o = DEV.opts; let rows = [], full = false;
  if (o.nearby) {
    const { data, error } = await sb.rpc('nearby', { p_lat: o.nearby.lat, p_lng: o.nearby.lng, p_radius_km: 100 });
    if (error) return fail(error); rows = data || [];
  } else {
    let q = sb.from('public_profiles').select('*').neq('id', me.id).order('id').range(DEV.from, DEV.from + 19);
    if (o.q) { const t = o.q.trim().toLowerCase().replace(/[%,(){}]/g, ''); q = q.or(`name.ilike.%${t}%,skills.cs.{${t}}`); }
    const { data, error } = await q; if (error) return fail(error);
    rows = data || []; full = rows.length === 20; DEV.from += 20;
  }
  const el = $('#list'); if (!el) return;
  const h = rows.map(p => devCard(p, DEV.fs)).join('');
  if (first) el.innerHTML = h || '<div class="empty">No developers found yet.<br>Try another skill, or invite a friend.<br><button class="btn btn-outline-primary btn-sm mt-2" data-act="share">Copy app link</button></div>'; else el.insertAdjacentHTML('beforeend', h);
  $('#devmore').innerHTML = full ? '<button class="btn btn-outline-primary w-100" data-act="devmore">Load more</button>' : '';
}

// ---------- friends: only my own rows ----------
async function vFriends() {
  app.innerHTML = '<div class="text-secondary">Loading…</div>';
  const { data: fs, error } = await sb.from('friendships').select('*').or(`requester.eq.${me.id},addressee.eq.${me.id}`).limit(300);
  if (error) return fail(error);
  const names = await nameMap(fs.flatMap(f => [f.requester, f.addressee]));
  const other = f => f.requester === me.id ? f.addressee : f.requester;
  const incoming = fs.filter(f => f.status === 'pending' && f.addressee === me.id);
  const sent = fs.filter(f => f.status === 'pending' && f.requester === me.id);
  const friends = fs.filter(f => f.status === 'accepted');
  const nm = id => esc(names[id]?.name || 'Developer');
  app.innerHTML = `<h3>Requests</h3>${incoming.length ? incoming.map(f => `<div class="cardx irow d-flex justify-content-between align-items-center">
      <div class="d-flex align-items-center gap-2">${avatar(names[f.requester]?.name, names[f.requester]?.avatar_url)}<b>${nm(f.requester)}</b></div><div class="d-flex gap-1"><button class="btn btn-sm btn-primary" data-act="accept" data-fid="${f.id}">Accept</button>
      <button class="btn btn-sm btn-outline-secondary" data-act="decline" data-fid="${f.id}">Decline</button></div></div>`).join('') : '<p class="text-secondary">No pending requests.</p>'}
    ${sent.length ? `<p class="small text-secondary">Waiting on: ${sent.map(f => nm(other(f))).join(', ')}</p>` : ''}
    <h3 class="mt-3">Friends</h3>${friends.length ? friends.map(f => { const id = other(f); return `<div class="cardx irow irf d-flex justify-content-between align-items-center gap-2">
      <div class="d-flex align-items-center gap-2 irfn" role="button" data-act="user" data-id="${id}">${avatar(names[id]?.name, names[id]?.avatar_url)}<div><b>${nm(id)}</b>${names[id]?.username ? `<div class="small fmut">@${esc(names[id].username)}</div>` : ''}</div></div><div class="d-flex gap-1 irfb">
      <button class="btn btn-sm btn-outline-primary" data-act="codewith" data-id="${id}" aria-label="Code together">&lt;/&gt; Code</button><button class="btn btn-sm btn-primary" data-act="chat" data-id="${id}">Message</button></div></div>`; }).join('') : '<div class="empty">No friends yet.<br><button class="btn btn-primary btn-sm mt-2" data-act="finddev">Find developers</button></div>'}`;
}

// ---------- chat: newest 50 first, older on demand ----------
const bodyHtml = t => { const x = /#c=([a-z0-9]{8})\b/.exec(t || ''); return x ? `${esc(t.replace(x[0], '').trim())}<div><button class="btn btn-sm btn-primary mt-1" data-act="coljoin" data-room="${x[1]}">Join live coding</button></div>` : esc(t); };
const bubble = m => `<div class="bub ${m.sender === me.id ? 'me' : ''}" data-mid="${esc(m.id)}" data-ts="${esc(m.created_at)}"${m.read_at ? ` data-rd="${esc(m.read_at)}"` : ''}${m.reply_to ? ` data-rt="${esc(m.reply_to)}"` : ''}>${m.image_path ? `<img class="chatimg" loading="lazy" data-path="${esc(thumbOf(m.image_path))}" data-full="${esc(m.image_path)}" alt="Picture">` : bodyHtml(m.body)}<small>${time(m.created_at)}${m.sender !== me.id ? ` · <button class="btn btn-link p-0 text-reset" style="font-size:.7rem" data-act="report" data-id="${esc(m.id)}">Report</button>` : ` · <button class="btn btn-link p-0 text-reset" style="font-size:.7rem" data-act="delmsg" data-id="${esc(m.id)}" data-path="${esc(m.image_path || '')}">Delete</button>`}</small></div>`;
const chatQuery = (id, before) => { let q = sb.from('messages').select('*').or(`and(sender.eq.${me.id},recipient.eq.${id}),and(sender.eq.${id},recipient.eq.${me.id})`).order('created_at', { ascending: false }).limit(50); return before ? q.lt('created_at', before) : q; };
async function vChat(id) {
  openChat = id;
  const names = await nameMap([id]);
  const { data, error } = await chatQuery(id);
  if (error) return fail(error);
  chatMore = data.length === 50; const rows = [...data].reverse();
  const cn = names[id] || {};
  app.innerHTML = `<div class="chathead"><button type="button" class="chback" data-act="nav" data-v="friends" aria-label="Back to friends">‹</button><div class="d-flex align-items-center gap-2" role="button" data-act="user" data-id="${id}">${avatar(cn.name, cn.avatar_url)}<div><b>${esc(cn.name || 'Developer')}</b>${cn.username ? `<div class="small fmut">@${esc(cn.username)}</div>` : ''}</div></div></div>
    <div class="chat" id="chat"><div id="chatolder" ${chatMore ? '' : 'hidden'} class="text-center"><button class="btn btn-sm btn-outline-secondary" data-act="chatolder">Load older messages</button></div>${rows.map(bubble).join('')}</div>
    <form data-form="send" class="d-flex gap-2 mt-2 chform"><label class="btn btn-outline-primary mb-0" aria-label="Send a picture">Photo<input type="file" accept="image/jpeg,image/png,image/webp" hidden data-chatimg></label><input class="form-control" name="body" placeholder="Message" maxlength="2000" autocomplete="off" required><button class="btn btn-primary">Send</button></form>
    <div class="small text-secondary mt-2">Pictures only, no voice or video. Keep it work-safe: abusive language and adult content are blocked and can be reported. Location data is removed from pictures.</div>`;
  const c = $('#chat'); c.scrollTop = c.scrollHeight; hydrateImgs();
}
function pushBubble(m) { const c = $('#chat'); if (!c) return; c.insertAdjacentHTML('beforeend', bubble(m)); c.scrollTop = c.scrollHeight; hydrateImgs(); }

// ---------- feed ----------
function postCard(p, names, liked, saved = new Set()) {
  const n = names[p.author] || {}, mine = p.author === me.id, lk = liked.has(p.id), sv = saved.has(p.id);
  if (p.code) CODE[p.id] = { lang: p.code_lang, code: p.code };
  const lines = p.code ? p.code.split('\n') : [], long = lines.length > 12;
  const nm = esc(n.name || 'Developer');
  return `<div class="fpost" data-post="${p.id}"${mine ? ` data-raw="${esc(p.body || '')}"` : ''}><div class="d-flex justify-content-between align-items-center mb-2 phead">
    <div class="d-flex align-items-center gap-2" role="button" data-act="user" data-id="${p.author}">${avatar(n.name, n.avatar_url)}<div><b>${nm}</b><div class="small fmut">${n.username ? '@' + esc(n.username) + ' · ' : ''}${ago(p.created_at)}${p.edited_at ? ' · edited' : ''}${profile && profile.pinned_post === p.id ? ' · 📌 pinned' : ''}</div></div></div>
    <button class="fact pmore" data-act="pmenu" data-id="${p.id}" aria-label="More options" aria-expanded="false">⋯</button></div>
    <div class="pmenu" hidden>${mine ? `<button class="fact" data-act="pedit" data-id="${p.id}">Edit</button><button class="fact" data-act="ppin" data-id="${p.id}">${profile && profile.pinned_post === p.id ? 'Unpin' : 'Pin to profile'}</button><button class="fact" data-act="pdel" data-id="${p.id}" data-path="${esc(p.image_path || '')}">Delete</button>` : `<button class="fact" data-act="preport" data-id="${p.id}">Report this post</button>`}</div>
    ${p.image_path ? `<img class="postimg" loading="lazy" decoding="async" src="${esc(pubUrl(thumbOf(p.image_path)))}" data-full="${esc(p.image_path)}" data-bucket="post-images" alt="Post picture">` : ''}
    ${p.code ? `<div class="codewrap"><div class="codehead"><span>${{ html: 'HTML', css: 'CSS', js: 'JavaScript' }[p.code_lang] || ''}</span><span><button class="fact" data-act="prun" data-id="${p.id}">Run</button><button class="fact" data-act="pfork" data-id="${p.id}">Fork to Playground</button><button class="fact" data-act="pcopy" data-id="${p.id}">Copy</button><button class="fact" data-act="psnip" data-id="${p.id}">Save</button></span></div><pre class="codeblk${long ? ' clip' : ''}"><code>${hl(p.code, p.code_lang)}</code></pre>${long ? `<button class="fact" data-act="pexpand">Show all ${lines.length} lines</button>` : ''}<div class="runbox" hidden></div></div>` : ''}
    <div class="pact"><button class="fact ${lk ? 'on' : ''}" data-act="plike" data-id="${p.id}" data-liked="${lk ? 1 : 0}" aria-label="Like"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7.500-4.600-9.500-9.200C1.200 8.600 3 5.500 6.200 5.500c1.900 0 3.200 1 3.800 2.100.6-1.100 1.900-2.100 3.800-2.100 3.200 0 5 3.100 3.700 6.300C19.500 16.400 12 21 12 21z"/></svg><span>${p.likes}</span></button><button class="fact" data-act="popen" data-id="${p.id}" aria-label="Comments"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.500 7.200L4 20l1-4.600A8 8 0 1 1 21 12z"/></svg><span>${p.comments}</span></button><button class="fact" data-act="pshare" data-id="${p.id}" aria-label="Share"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4z"/></svg></button><button class="fact ms-auto ${sv ? 'on' : ''}" data-act="psave" data-id="${p.id}" data-saved="${sv ? 1 : 0}" aria-label="${sv ? 'Saved' : 'Save'}"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg></button></div>
    ${p.body ? `<div class="fbody"><b class="cap" data-act="user" data-id="${p.author}" role="button">${nm}</b> ${rich(p.body)}</div>` : ''}
    ${p.comments > 0 ? `<button class="vall" data-act="popen" data-id="${p.id}">View ${p.comments > 1 ? 'all ' + p.comments + ' comments' : '1 comment'}</button>` : ''}</div>`;
}
async function loadPosts(filter, before) {
  let q = sb.from('feed').select('*').order('created_at', { ascending: false }).limit(PAGE);
  if (before) q = q.lt('created_at', before);
  const { data, error } = await filter(q);
  if (error) throw error;
  LP = { n: data.length, last: data[data.length - 1]?.created_at };
  const ids = data.map(p => p.id);
  const [names, lk, sv] = await Promise.all([nameMap(data.map(p => p.author)), ids.length ? sb.from('feed_likes').select('post_id').eq('user_id', me.id).in('post_id', ids) : { data: [] }, ids.length ? sb.from('saved_posts').select('post_id').in('post_id', ids) : { data: [] }]);
  const liked = new Set((lk.data || []).map(x => x.post_id)), saved = new Set((sv.data || []).map(x => x.post_id));
  return data.map(p => postCard(p, names, liked, saved)).join('');
}
async function feedFilter() {
  const base = await feedFilter0(); if (!feedTag) return base;
  return q => base(q).ilike('body', '%#' + feedTag.replace(/_/g, '\\_') + '%');
}
async function feedFilter0() {
  if (feedMode === 'saved') { const { data } = await sb.from('saved_posts').select('post_id').order('created_at', { ascending: false }).limit(200); const ids = (data || []).map(x => x.post_id); return q => q.in('id', ids); }
  if (feedMode !== 'following') return q => q;
  const { data } = await sb.from('follows').select('followee').eq('follower', me.id).order('created_at', { ascending: false }).limit(200); // newest 200 followed people
  const ids = [me.id, ...(data || []).map(x => x.followee)]; return q => q.in('author', ids);
}
const moreBtn = () => LP.n === PAGE ? `<button class="btn btn-outline-primary w-100 mb-3" data-act="fmore" data-before="${esc(LP.last)}">Load more</button>` : '';
async function vFeed() {
  postFile = null;
  $('#home').innerHTML = ``+`<form data-form="newpost" class="cardx"><textarea class="form-control mb-2" name="body" rows="3" maxlength="1000" placeholder="Share your opinion, a tip or what you are building"></textarea><div id="pprev"></div>
    <div id="codebox" hidden class="mb-2"><select class="form-select form-select-sm mb-2 w-auto" name="code_lang" aria-label="Code language"><option value="html">HTML</option><option value="css">CSS</option><option value="js">JavaScript</option></select><textarea class="form-control code tsm" name="code" rows="6" maxlength="4000" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Paste or type your code (max 4000 characters)"></textarea></div>
    <div class="d-flex justify-content-between align-items-center gap-2 flex-wrap"><span class="d-flex gap-2"><label class="btn btn-sm btn-outline-primary mb-0">Add picture<input type="file" accept="image/jpeg,image/png,image/webp" hidden data-postimg></label><button type="button" class="btn btn-sm btn-outline-primary" data-act="ptogcode">Add code</button></span><button class="btn btn-sm btn-primary">Post</button></div></form>
    <div class="seg"><button data-act="fmode" data-m="all" class="${feedMode === 'all' ? 'on' : ''}">Everyone</button><button data-act="fmode" data-m="following" class="${feedMode === 'following' ? 'on' : ''}">Following</button><button data-act="fmode" data-m="saved" class="${feedMode === 'saved' ? 'on' : ''}">Saved</button></div>
    ${feedTag ? `<div class="mb-2"><span class="chip">Showing #${esc(feedTag)}</span> <button class="btn btn-sm btn-link" data-act="tagclr">Show everything</button></div>` : ''}<div id="feed"><div class="sk"></div><div class="sk"></div></div>`;
  { const d = lsGet('cc_postdraft', ''); if (d && $('#home [name=body]')) $('#home [name=body]').value = d; }
  refreshFeed();
}
async function refreshFeed() {
  const el = $('#feed'); if (!el) return;
  try {
    const h = await loadPosts(await feedFilter());
    el.innerHTML = (h || `<div class="empty">${feedMode === 'saved' ? 'Tap Save under a post and it will be kept here for you.' : feedMode === 'following' ? 'Follow developers to see their posts here.' : 'No posts yet. Be the first to share something.'}</div>`) + `<div id="fmorebox">${moreBtn()}</div>`;
    hydrateImgs();
  } catch (e) { fail(e, 'Could not load posts. Run round3.sql and round4.sql first.'); el.innerHTML = ''; }
}
function showPostPrev() {
  const el = $('#pprev'); if (!el) return;
  el.innerHTML = postFile ? `<div class="d-flex align-items-center gap-2 mb-2"><img class="pthumb" src="${postUrl}" alt=""><button type="button" class="fact" data-act="pnoimg">Remove picture</button></div>` : '';
}
function pickPostImg(t) {
  const file = t.files[0]; t.value = ''; if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast('Only JPG, PNG or WebP pictures');
  if (file.size > 12e6) return toast('That picture is too large (max 12 MB)');
  if (postUrl) URL.revokeObjectURL(postUrl);
  postFile = file; postUrl = URL.createObjectURL(file); showPostPrev();
}

// ---------- syntax colours (HTML, CSS, JavaScript only) ----------
const HLRE = {
  js: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\b(const|let|var|function|return|if|else|for|while|do|new|class|import|export|async|await|try|catch|throw|true|false|null|undefined|this|of|in|switch|case|break|continue|default|typeof)\b|\b(\d+(?:\.\d+)?)\b|(\b[A-Za-z_$][\w$]*(?=\())/g,
  css: /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(@[\w-]+)|([\w-]+(?=\s*:))|(#[0-9a-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|em|rem|%|vh|vw|s|ms|deg)?\b)/g,
  html: /(<!--[\s\S]*?-->)|("[^"\n]*"|'[^'\n]*')|(<\/?[a-zA-Z][\w-]*|\/?>)|([\w-]+(?==))/g
};
const HLC = { js: ['c', 's', 'k', 'n', 'f'], css: ['c', 's', 'k', 'p', 'n'], html: ['c', 's', 't', 'a'] };
function hl(code, lang) {
  const re = HLRE[lang]; if (!re) return esc(code);
  let out = '', last = 0;
  for (const m of String(code).matchAll(new RegExp(re.source, 'g'))) {
    out += esc(code.slice(last, m.index));
    const gi = m.findIndex((x, i) => i > 0 && x !== undefined);
    out += `<span class="tk-${HLC[lang][gi - 1]}">${esc(m[0])}</span>`; last = m.index + m[0].length;
  }
  return out + esc(code.slice(last));
}
const CON = "var __o=document.getElementById('out');console.log=function(){__o.textContent+=[].slice.call(arguments).map(function(a){try{return typeof a==='object'?JSON.stringify(a):String(a)}catch(e){return String(a)}}).join(' ')+'\\n'};";
const SAMPLE = '<h1>Heading</h1>\n<p>Paragraph text</p>\n<button>Button</button>\n<div class="box">Box</div>';
function codeDoc(lang, code) {
  if (lang === 'html') return pgDoc(code, '', '');
  if (lang === 'css') return pgDoc(SAMPLE, code, '');
  return pgDoc('<pre id="out"></pre>', 'body{font-family:monospace;padding:10px}pre{white-space:pre-wrap}', CON + code);
}
function backupDraft() {
  if (!(PG.html || PG.css || PG.js)) return;
  const ps = lp(); ps.unshift({ id: 'l' + Date.now(), title: ('Backup: ' + (PG.title || 'project')).slice(0, 60), tpl: PG.tpl, html: PG.html, css: PG.css, js: PG.js, cloudId: null, at: Date.now() });
  lsSet('cc_pg_projects', ps.slice(0, 30));
}
function forkCode(lang, code, title) {
  backupDraft();
  const b = lang === 'html' ? { html: code, css: '', js: '' } : lang === 'css' ? { html: SAMPLE, css: code, js: '' } : { html: '<div id="app"></div>', css: 'body{font-family:sans-serif;padding:16px}', js: code };
  Object.assign(PG, b, { id: null, cloudId: null, title: String(title || 'Forked code').slice(0, 60), tpl: 'Custom Structure', s: 'ed' }); saveDraft(); toast('Copied to your Playground. Your old project was saved in My projects.'); go('play');
}
window.addEventListener('message', e => {
  if (typeof e.data?.ccErr !== 'string') return;
  document.querySelectorAll('iframe.runf').forEach(f => { if (f.contentWindow === e.source) { const o = f.parentElement.querySelector('.runerr'); if (o) o.textContent = 'JavaScript error: ' + e.data.ccErr.slice(0, 300); } });
});

Object.assign(acts, {
  devmore: () => devPage(false),
  chatolder: async () => {
    const c = $('#chat'), first = c.querySelector('.bub'); if (!first) return;
    const { data, error } = await chatQuery(openChat, first.dataset.ts); if (error) return fail(error);
    const h = c.scrollHeight; $('#chatolder').insertAdjacentHTML('afterend', [...data].reverse().map(bubble).join('')); $('#chatolder').hidden = data.length < 50;
    c.scrollTop = c.scrollHeight - h; hydrateImgs();
  },
  fmore: async d => {
    try { const h = await loadPosts(await feedFilter(), d.before); const box = $('#fmorebox'); box.insertAdjacentHTML('beforebegin', h); box.innerHTML = moreBtn(); hydrateImgs(); } catch (e) { fail(e); }
  },
  ptogcode: () => { const b = $('#codebox'); b.hidden = !b.hidden; if (!b.hidden) b.querySelector('textarea').focus(); },
  pexpand: e => { },
  prun: d => {
    const card = document.querySelector(`[data-post="${d.id}"]`), box = card?.querySelector('.runbox'), c = CODE[d.id]; if (!box || !c) return;
    if (!box.hidden) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = `<iframe class="runf" sandbox="allow-scripts" title="Code output" srcdoc="${esc(codeDoc(c.lang, c.code))}"></iframe><div class="runerr"></div>`; box.hidden = false;
  },
  pfork: d => { const c = CODE[d.id]; if (c) forkCode(c.lang, c.code, 'Forked ' + c.lang.toUpperCase()); },
  pcopy: d => { const c = CODE[d.id]; c && navigator.clipboard?.writeText(c.code).then(() => toast('Code copied'), () => toast('Could not copy')); }
});
document.addEventListener('click', e => { const b = e.target.closest('[data-act=pexpand]'); if (b) { b.previousElementSibling.classList.remove('clip'); b.remove(); } });
Object.assign(forms, {
  newpost: async f => {
    const body = f.body.value.trim(), code = f.code.value.trim();
    if (!body && !code && !postFile) return toast('Write something, add code or add a picture');
    let path = null;
    try {
      if (postFile) { toast('Posting…'); path = await uploadPair('post-images', postFile); }
      const { error } = await sb.from('feed_posts').insert({ author: me.id, body, image_path: path, code: code || null, code_lang: code ? f.code_lang.value : null });
      if (error) { if (path) await sb.storage.from('post-images').remove([path, thumbOf(path)]); throw error; }
      f.reset(); lsSet('cc_postdraft', ''); $('#codebox').hidden = true; postFile = null; showPostPrev(); refreshFeed();
    } catch (e) { fail(e, e.message); }
  }
});

// ---------- code reviews (inside the Groups tab) ----------
const RV = { id: null };
async function vReviews() {
  const { data: mem } = await sb.from('community_members').select('community_id').eq('user_id', me.id).limit(200);
  const gids = (mem || []).map(m => m.community_id);
  const [{ data: gs }, { data: rs, error }] = await Promise.all([gids.length ? sb.from('communities').select('id,name').in('id', gids) : { data: [] }, sb.from('review_requests').select('id,author,title,lang,status,comments_count,group_id,created_at').order('created_at', { ascending: false }).limit(30)]);
  if (error) return fail(error, 'Could not load reviews. Run round4.sql first.');
  const names = await nameMap((rs || []).map(r => r.author)), gname = Object.fromEntries((gs || []).map(g => [g.id, g.name]));
  $('#cbody').innerHTML = `<form data-form="newreview" class="cardx"><b>Ask for a code review</b><span class="small text-secondary"> Share a small piece of code and let others comment on single lines.</span>
    <input class="form-control my-2" name="title" placeholder="Title (e.g. Why does my button not work?)" minlength="3" maxlength="80" required>
    <div class="d-flex gap-2 mb-2 flex-wrap"><select class="form-select w-auto" name="lang" aria-label="Language"><option value="js">JavaScript</option><option value="html">HTML</option><option value="css">CSS</option></select>
    <select class="form-select w-auto" name="group" aria-label="Who can see it"><option value="">Everyone</option>${(gs || []).map(g => `<option value="${g.id}">Only ${esc(g.name)}</option>`).join('')}</select></div>
    <input class="form-control mb-2" name="note" maxlength="300" placeholder="What should reviewers look at? (optional)">
    <textarea class="form-control code tsm mb-2" name="code" rows="7" maxlength="6000" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="Paste your code (max 6000 characters)" required></textarea>
    <button class="btn btn-primary btn-sm">Request review</button></form>
    ${(rs || []).map(r => `<div class="cardx irow d-flex gap-2 align-items-start" role="button" data-act="rvopen" data-id="${r.id}">${avatar(names[r.author]?.name, names[r.author]?.avatar_url)}<div class="flex-grow-1 min-w-0"><div class="d-flex justify-content-between gap-2"><b>${esc(r.title)}</b><span class="badge ${r.status === 'resolved' ? 'text-bg-success' : 'text-bg-secondary'}">${r.status}</span></div>
      <div class="small text-secondary">${{ html: 'HTML', css: 'CSS', js: 'JavaScript' }[r.lang]} · by ${esc(names[r.author]?.name || 'Developer')} · ${r.group_id ? 'only ' + esc(gname[r.group_id] || 'a group') : 'everyone'} · ${r.comments_count} comment${r.comments_count === 1 ? '' : 's'} · ${ago(r.created_at)}</div></div></div>`).join('') || '<p class="text-secondary">No review requests yet. Be the first.</p>'}`;
}
async function vReview(id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return go('communities');
  const [{ data: r }, { data: cs }] = await Promise.all([sb.from('review_requests').select('*').eq('id', id).maybeSingle(), sb.from('review_comments').select('*').eq('request_id', id).order('created_at').limit(300)]);
  if (!r) { app.innerHTML = '<div class="empty">This review does not exist, or it is private to a group you are not in.<br><button class="btn btn-primary btn-sm mt-2" data-act="nav" data-v="communities">Back</button></div>'; return; }
  RV.id = id; const mine = r.author === me.id, names = await nameMap([r.author, ...(cs || []).map(c => c.author)]);
  const cm = c => `<div class="rvc"><div class="d-flex justify-content-between align-items-center"><small class="text-secondary" role="button" data-act="user" data-id="${c.author}">${esc(names[c.author]?.name || 'Developer')} · ${ago(c.created_at)}</small>${c.author === me.id || mine ? `<button class="fact" data-act="rvcdel" data-id="${c.id}">Delete</button>` : ''}</div><div class="fbody mb-0">${esc(c.body)}</div></div>`;
  const by = {}; (cs || []).filter(c => c.line).forEach(c => (by[c.line] ||= []).push(c));
  const lines = r.code.split('\n');
  app.innerHTML = `<div class="d-flex justify-content-between align-items-center mb-2"><button class="btn btn-sm btn-outline-secondary" data-act="ctab" data-t="reviews">Back</button><span class="badge ${r.status === 'resolved' ? 'text-bg-success' : 'text-bg-secondary'}">${r.status}</span></div>
    <h3 class="mb-1">${esc(r.title)}</h3><div class="small text-secondary mb-2">${{ html: 'HTML', css: 'CSS', js: 'JavaScript' }[r.lang]} · by ${esc(names[r.author]?.name || 'Developer')} · ${ago(r.created_at)}</div>
    ${r.note ? `<p>${esc(r.note)}</p>` : ''}
    <div class="d-flex gap-1 flex-wrap mb-2"><button class="btn btn-sm btn-outline-primary" data-act="rvfork">Open in Playground</button>${mine ? `<button class="btn btn-sm btn-outline-primary" data-act="rvstatus" data-s="${r.status === 'open' ? 'resolved' : 'open'}">${r.status === 'open' ? 'Mark resolved' : 'Reopen'}</button><button class="btn btn-sm btn-outline-danger" data-act="rvdel">Delete</button>` : ''}</div>
    <div class="small text-secondary mb-1">Tap a line number to comment on that line.</div>
    <div class="rvcode">${lines.map((ln, i) => `<div class="cl"><button class="ln" data-act="rvline" data-n="${i + 1}" aria-label="Comment on line ${i + 1}">${i + 1}</button><code>${hl(ln, r.lang) || ' '}</code></div>${(by[i + 1] || []).map(cm).join('')}<div id="rvf${i + 1}"></div>`).join('')}</div>
    <div class="sec">Comments</div>${(cs || []).filter(c => !c.line).map(cm).join('') || '<p class="text-secondary">No general comments yet.</p>'}
    <form data-form="rvcomment" data-id="${id}" class="d-flex gap-2 mt-2"><input class="form-control" name="body" maxlength="500" placeholder="Write a comment" required autocomplete="off"><button class="btn btn-primary">Post</button></form>`;
  RV.r = r;
}
Object.assign(acts, {
  ctab: d => { commTab = d.t; go('communities'); },
  rvopen: d => go('review', d.id),
  rvline: d => {
    const el = $('#rvf' + d.n); if (!el) return;
    if (el.innerHTML) { el.innerHTML = ''; return; }
    el.innerHTML = `<form data-form="rvcomment" data-id="${RV.id}" data-line="${d.n}" class="d-flex gap-2 my-1"><input class="form-control form-control-sm" name="body" maxlength="500" placeholder="Comment on line ${d.n}" required autocomplete="off"><button class="btn btn-sm btn-primary">Add</button></form>`; el.querySelector('input').focus();
  },
  rvfork: () => RV.r && forkCode(RV.r.lang, RV.r.code, RV.r.title),
  rvstatus: async d => { const { error } = await sb.from('review_requests').update({ status: d.s }).eq('id', RV.id); error ? fail(error) : vReview(RV.id); },
  rvdel: async () => { if (!confirm('Delete this review request and its comments?')) return; const { error } = await sb.from('review_requests').delete().eq('id', RV.id); error ? fail(error) : (toast('Deleted'), commTab = 'reviews', go('communities')); },
  rvcdel: async d => { const { error } = await sb.from('review_comments').delete().eq('id', d.id); error ? fail(error) : vReview(RV.id); }
});
Object.assign(forms, {
  newreview: async f => {
    const { data, error } = await sb.from('review_requests').insert({ author: me.id, title: f.title.value.trim(), note: f.note.value.trim() || null, lang: f.lang.value, code: f.code.value.replace(/\s+$/, ''), group_id: f.group.value ? +f.group.value : null }).select('id').single();
    error ? fail(error, error.message) : go('review', data.id);
  },
  rvcomment: async f => {
    const { error } = await sb.from('review_comments').insert({ request_id: f.dataset.id, author: me.id, line: f.dataset.line ? +f.dataset.line : null, body: f.body.value.trim() });
    error ? fail(error, error.message) : vReview(f.dataset.id);
  }
});

// =====================================================================
// Round 4 (part 2): Dev tools, offline coding helper, live collaboration (all free, all in the browser)
// =====================================================================

// ---------- Dev tools ----------
const TOOLS = ['JSON', 'Colour', 'Regex', 'Base64', 'JWT', 'Gradient', 'Focus', 'Cheats'];
let toolTab = 'JSON';
function pgTools() {
  $('#pgbody').innerHTML = `<div class="d-flex gap-1 flex-wrap mb-3">${TOOLS.map(t => `<button class="btn btn-sm ${t === toolTab ? 'btn-primary' : 'btn-outline-primary'}" data-act="tool" data-t="${t}">${t}</button>`).join('')}</div><div id="toolbody" class="cardx"></div>`;
  toolRender();
}
const TA = (id, rows, ph = '') => `<textarea id="${id}" data-tin class="form-control code tsm" rows="${rows}" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${ph}"></textarea>`;
const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = [...h].map(x => x + x).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgb2hex = (r, g, b) => '#' + [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
function rgb2hsl(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; } return [h, s * 100, l * 100]; }
function hsl2hex(h, s, l) { h = ((h % 360) + 360) % 360; s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); return rgb2hex(f(0) * 255, f(8) * 255, f(4) * 255); }
const b64enc = (t, url) => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 8000) s += String.fromCharCode(...b.subarray(i, i + 8000)); let o = btoa(s); return url ? o.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : o; };
const b64dec = t => { t = t.trim().replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(t), c => c.charCodeAt(0))); };
const toolOut = (id, h) => { const e = $('#' + id); if (e) e.innerHTML = h; };

function toolRender() {
  const b = $('#toolbody'); if (!b) return;
  const H = {
    JSON: `<div class="small text-secondary mb-2">Paste JSON to check it. Nothing leaves your device.</div>${TA('j_in', 8, '{"name":"CoderConnect"}')}<div class="d-flex gap-1 flex-wrap my-2"><button class="btn btn-sm btn-primary" data-act="tjson" data-m="format">Format</button><button class="btn btn-sm btn-outline-primary" data-act="tjson" data-m="minify">Minify</button><button class="btn btn-sm btn-outline-primary" data-act="tjson" data-m="sort">Sort keys</button><button class="btn btn-sm btn-outline-secondary" data-act="tcopy" data-from="j_in">Copy</button></div><div id="t_out" class="small"></div>`,
    Colour: `<div class="d-flex gap-2 align-items-center mb-3"><input type="color" id="c_pick" data-tin class="form-control form-control-color" value="#7c5cff"><input id="c_hex" data-tin class="form-control" value="#7c5cff" maxlength="7" spellcheck="false" style="max-width:140px"></div><div id="t_out"></div>`,
    Regex: `<div class="d-flex gap-2 mb-2"><input id="r_pat" data-tin class="form-control" placeholder="Pattern, e.g. \\b\\w+@\\w+\\.com\\b" spellcheck="false" autocapitalize="off"><input id="r_fl" data-tin class="form-control" value="g" maxlength="6" style="max-width:80px" aria-label="Flags"></div>${TA('r_txt', 6, 'Text to test')}<div id="t_out" class="mt-2"></div>`,
    Base64: `${TA('b_in', 5, 'Text or Base64')}<div class="d-flex gap-2 align-items-center flex-wrap my-2"><button class="btn btn-sm btn-primary" data-act="tb64" data-m="enc">Encode</button><button class="btn btn-sm btn-outline-primary" data-act="tb64" data-m="dec">Decode</button><label class="small"><input type="checkbox" id="b_url" class="form-check-input"> URL-safe</label><button class="btn btn-sm btn-outline-secondary" data-act="tcopy" data-from="b_out">Copy result</button></div><textarea id="b_out" class="form-control code tsm" rows="5" readonly></textarea><div id="t_out" class="small mt-1"></div>`,
    JWT: `<div class="small text-secondary mb-2">Decodes a token in your browser. The signature is NOT verified. Never paste real production tokens anywhere you do not trust.</div>${TA('w_in', 4, 'eyJhbGciOi...')}<div id="t_out" class="mt-2"></div>`,
    Gradient: `<div class="row g-2 mb-2"><div class="col-4"><label class="small">Colour 1<input type="color" id="g_a" data-tin class="form-control form-control-color w-100" value="#7c5cff"></label></div><div class="col-4"><label class="small">Colour 2<input type="color" id="g_b" data-tin class="form-control form-control-color w-100" value="#f0529c"></label></div><div class="col-4"><label class="small">Colour 3<input type="color" id="g_c" data-tin class="form-control form-control-color w-100" value="#2bc4c4"></label></div></div>
      <div class="d-flex gap-2 align-items-center mb-2 flex-wrap"><select id="g_t" data-tin class="form-select form-select-sm w-auto"><option value="linear">Linear</option><option value="radial">Radial</option></select><label class="small flex-fill">Angle <input type="range" id="g_ang" data-tin class="form-range" min="0" max="360" value="120"></label><label class="small"><input type="checkbox" id="g_3" data-tin class="form-check-input" checked> 3 colours</label></div><div id="g_prev" style="height:120px;border-radius:12px"></div><div id="t_out" class="mt-2"></div>`
  };
  b.innerHTML = H[toolTab] ?? extraTool(toolTab); toolUpdate();
}
const jsonSorted = v => Array.isArray(v) ? v.map(jsonSorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, jsonSorted(v[k])])) : v;
let rxWorker = null, rxSeq = 0;
function toolUpdate() {
  const g = id => document.getElementById(id);
  if (toolTab === 'Cheats') return cheatUpdate();
  if (toolTab === 'Focus') return;
  if (toolTab === 'JSON') { const t = g('j_in')?.value.trim(); if (!t) return toolOut('t_out', '<span class="text-secondary">Waiting for JSON…</span>'); try { const v = JSON.parse(t); toolOut('t_out', `<span class="ok">Valid JSON</span> · ${Array.isArray(v) ? v.length + ' items' : typeof v === 'object' && v ? Object.keys(v).length + ' keys' : typeof v}`); } catch (e) { toolOut('t_out', `<span class="bad">${esc(e.message)}</span>`); } }
  else if (toolTab === 'Colour') {
    let h = (g('c_hex').value || '').trim(); if (!h.startsWith('#')) h = '#' + h;
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(h)) return toolOut('t_out', '<span class="bad">Enter a colour like #7c5cff</span>');
    const [r, gg, b] = hex2rgb(h), [hh, s, l] = rgb2hsl(r, gg, b), sw = (hx, label) => `<button class="swatch" style="background:${hx}" data-act="tcopy" data-v="${hx}" title="${label || hx}: tap to copy"><span>${hx}</span></button>`;
    toolOut('t_out', `<div class="mb-2"><code>${rgb2hex(r, gg, b)}</code> · <code>rgb(${r}, ${gg}, ${b})</code> · <code>hsl(${Math.round(hh)}, ${Math.round(s)}%, ${Math.round(l)}%)</code></div>
      <div class="small text-secondary">Shades</div><div class="swrow">${[90, 75, 60, 45, 30, 15].map(x => sw(hsl2hex(hh, s, x))).join('')}</div>
      <div class="small text-secondary mt-2">Complementary</div><div class="swrow">${sw(rgb2hex(r, gg, b))}${sw(hsl2hex(hh + 180, s, l))}</div>
      <div class="small text-secondary mt-2">Analogous</div><div class="swrow">${sw(hsl2hex(hh - 30, s, l))}${sw(rgb2hex(r, gg, b))}${sw(hsl2hex(hh + 30, s, l))}</div>
      <div class="small text-secondary mt-2">Triad</div><div class="swrow">${sw(rgb2hex(r, gg, b))}${sw(hsl2hex(hh + 120, s, l))}${sw(hsl2hex(hh + 240, s, l))}</div>`);
  }
  else if (toolTab === 'Regex') {
    const pat = g('r_pat').value, fl = g('r_fl').value.replace(/[^dgimsuvy]/g, ''), txt = g('r_txt').value.slice(0, 5000);
    if (!pat) return toolOut('t_out', '<span class="text-secondary">Type a pattern.</span>');
    rxWorker?.terminate(); const my = ++rxSeq;
    rxWorker = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>{try{const d=e.data,re=new RegExp(d.p,d.f.includes("g")?d.f:d.f+"g"),o=[];for(const m of d.t.matchAll(re)){o.push({i:m.index,t:m[0],g:[...m].slice(1)});if(o.length>=200)break}postMessage({ok:o})}catch(x){postMessage({err:x.message})}}'])));
    const kill = setTimeout(() => { if (my === rxSeq) { rxWorker.terminate(); toolOut('t_out', '<span class="bad">Too slow. This pattern may loop forever (catastrophic backtracking).</span>'); } }, 1500);
    rxWorker.onmessage = e => {
      clearTimeout(kill); if (my !== rxSeq) return;
      if (e.data.err) return toolOut('t_out', `<span class="bad">${esc(e.data.err)}</span>`);
      const ms = e.data.ok; let h = '', last = 0; ms.forEach(m => { if (m.i < last) return; h += esc(txt.slice(last, m.i)) + `<mark>${esc(m.t)}</mark>`; last = m.i + m.t.length; }); h += esc(txt.slice(last));
      toolOut('t_out', `<div class="mb-2"><b>${ms.length}</b> match${ms.length === 1 ? '' : 'es'}${ms.length >= 200 ? ' (showing the first 200)' : ''}</div><div class="rxres">${h || '&nbsp;'}</div>${ms.some(m => m.g.length) ? `<div class="small mt-2">${ms.slice(0, 10).map((m, i) => `#${i + 1}: ${m.g.map((x, j) => `<code>$${j + 1}=${esc(x ?? 'undefined')}</code>`).join(' ')}`).join('<br>')}</div>` : ''}`);
    };
    rxWorker.postMessage({ p: pat, f: fl, t: txt });
  }
  else if (toolTab === 'JWT') {
    const t = g('w_in').value.trim(); if (!t) return toolOut('t_out', '<span class="text-secondary">Waiting for a token…</span>');
    const p = t.split('.'); if (p.length < 2) return toolOut('t_out', '<span class="bad">A JWT has three parts separated by dots.</span>');
    try {
      const h = JSON.parse(b64dec(p[0])), pl = JSON.parse(b64dec(p[1])), dt = k => pl[k] ? `<div class="small">${k}: ${new Date(pl[k] * 1000).toLocaleString()}${k === 'exp' ? (pl.exp * 1000 < Date.now() ? ' <span class="bad">(expired)</span>' : ' <span class="ok">(valid)</span>') : ''}</div>` : '';
      toolOut('t_out', `<div class="small text-secondary">Header</div><pre class="rxres">${esc(JSON.stringify(h, null, 2))}</pre><div class="small text-secondary">Payload</div><pre class="rxres">${esc(JSON.stringify(pl, null, 2))}</pre>${dt('iat')}${dt('nbf')}${dt('exp')}`);
    } catch { toolOut('t_out', '<span class="bad">Could not decode this token.</span>'); }
  }
  else if (toolTab === 'Gradient') {
    const a = g('g_a').value, b = g('g_b').value, c = g('g_c').value, three = g('g_3').checked, ang = g('g_ang').value, rad = g('g_t').value === 'radial';
    const css = `background: ${rad ? 'radial-gradient(circle' : `linear-gradient(${ang}deg`}, ${a}, ${b}${three ? ', ' + c : ''});`;
    g('g_prev').style.cssText = 'height:120px;border-radius:12px;' + css; toolOut('t_out', `<code>${esc(css)}</code> <button class="btn btn-sm btn-outline-secondary ms-1" data-act="tcopy" data-v="${esc(css)}">Copy</button>`);
  }
}
Object.assign(acts, {
  tool: d => { toolTab = d.t; pgTools(); },
  tcopy: d => { const v = d.v ?? document.getElementById(d.from)?.value ?? ''; navigator.clipboard?.writeText(v).then(() => toast('Copied'), () => toast('Could not copy')); },
  tjson: d => { const e = $('#j_in'); try { const v = JSON.parse(e.value); e.value = d.m === 'minify' ? JSON.stringify(v) : JSON.stringify(d.m === 'sort' ? jsonSorted(v) : v, null, 2); toolUpdate(); } catch (x) { toolOut('t_out', `<span class="bad">${esc(x.message)}</span>`); } },
  tb64: d => { const i = $('#b_in').value, o = $('#b_out'); try { o.value = d.m === 'enc' ? b64enc(i, $('#b_url').checked) : b64dec(i); toolOut('t_out', '<span class="ok">Done</span>'); } catch { o.value = ''; toolOut('t_out', '<span class="bad">That is not valid Base64 text.</span>'); } }
});
document.addEventListener('input', e => {
  const t = e.target; if (t.id === 'c_pick') { $('#c_hex').value = t.value; } if (t.dataset?.tin !== undefined && $('#toolbody')) toolUpdate();
});

// ---------- Offline coding helper (rules, not an AI model: works with no server and no cost) ----------
const HELP = { undo: null };
const NAMED = ['red', 'green', 'blue', 'yellow', 'orange', 'purple', 'pink', 'black', 'white', 'gray', 'grey', 'brown', 'gold', 'silver', 'teal', 'navy', 'cyan', 'magenta', 'lime', 'maroon', 'tomato', 'coral', 'violet', 'indigo', 'beige', 'crimson', 'turquoise', 'skyblue', 'salmon', 'olive'];
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; };
const nearestU = (w, list) => { const d = list.map(x => [lev(w.toLowerCase(), x.toLowerCase()), x]).sort((a, b) => a[0] - b[0]); return d[0][0] <= 2 && (!d[1] || d[1][0] > d[0][0]) ? d[0][1] : null; };
const nearest = (w, list, max = 2) => { let best = null, bd = max + 1; for (const x of list) { const d = lev(w.toLowerCase(), x.toLowerCase()); if (d < bd) { bd = d; best = x; } } return best; };
const CSSPROPS = ['color', 'background', 'background-color', 'width', 'height', 'min-height', 'max-width', 'margin', 'padding', 'border', 'border-radius', 'display', 'position', 'top', 'left', 'right', 'bottom', 'font-size', 'font-family', 'font-weight', 'text-align', 'line-height', 'opacity', 'transform', 'transition', 'animation', 'box-shadow', 'overflow', 'z-index', 'cursor', 'gap', 'flex', 'flex-direction', 'flex-wrap', 'align-items', 'justify-content', 'align-self', 'grid-template-columns', 'clip-path', 'filter', 'content', 'letter-spacing', 'text-decoration', 'outline', 'visibility', 'box-sizing', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'padding-top', 'padding-bottom', 'padding-left', 'padding-right', 'border-top', 'border-bottom', 'background-image', 'object-fit', 'place-items', 'place-content'];
const DOMNAMES = ['getElementById', 'querySelector', 'querySelectorAll', 'addEventListener', 'removeEventListener', 'createElement', 'appendChild', 'innerHTML', 'textContent', 'innerText', 'classList', 'setAttribute', 'getAttribute', 'removeChild', 'preventDefault', 'stopPropagation', 'forEach', 'setTimeout', 'setInterval', 'clearInterval', 'clearTimeout', 'parseInt', 'parseFloat', 'toString', 'insertAdjacentHTML', 'getElementsByClassName', 'toggle', 'dataset', 'localStorage', 'JSON'];
const DOMLOW = Object.fromEntries(DOMNAMES.map(n => [n.toLowerCase(), n]));
const balance = (s, o, c) => (s.split(o).length - 1) - (s.split(c).length - 1);
function helpCheck() {
  const out = [], add = (lvl, msg) => out.push({ lvl, msg });
  const html = PG.html, css = PG.css, js = PG.js, doc = new DOMParser().parseFromString(html, 'text/html');
  // HTML
  const stack = [], VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']), OPT = new Set(['p', 'li', 'dt', 'dd', 'tr', 'td', 'th', 'option', 'thead', 'tbody', 'tfoot', 'body', 'html', 'head']);
  const src = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
  for (const m of src.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    const tag = m[2].toLowerCase();
    if (m[1]) { const i = stack.lastIndexOf(tag); if (i < 0) add('error', `HTML: </${tag}> has no opening <${tag}>.`); else { if (i !== stack.length - 1 && !OPT.has(stack[stack.length - 1])) add('error', `HTML: <${stack[stack.length - 1]}> is not closed before </${tag}>.`); stack.length = i; } }
    else { if (tag === 'img' && !/\balt\s*=/i.test(m[3])) add('warn', 'HTML: an <img> has no alt text. Add alt="..." so screen readers can describe it.'); if (!VOID.has(tag) && !m[4]) stack.push(tag); }
  }
  stack.filter(t => !OPT.has(t)).forEach(t => add('error', `HTML: <${t}> is never closed. Add </${t}>.`));
  const ids = {}; doc.querySelectorAll('[id]').forEach(e => ids[e.id] = (ids[e.id] || 0) + 1); Object.entries(ids).filter(([, n]) => n > 1).forEach(([i]) => add('error', `HTML: id "${i}" is used more than once. Ids must be unique.`));
  // CSS
  if (balance(css, '{', '}') !== 0) add('error', `CSS: ${Math.abs(balance(css, '{', '}'))} ${balance(css, '{', '}') > 0 ? 'missing }' : 'extra }'}.`);
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim();
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':'); if (i < 0) { if (d.trim()) add('error', `CSS: "${d.trim().slice(0, 30)}" in ${sel} has no colon.`); continue; }
      const p = d.slice(0, i).trim(), v = d.slice(i + 1).replace(/!important/i, '').trim(); if (!p || p.startsWith('--')) continue;
      if (!CSS.supports(p, 'initial')) { const n = nearest(p, CSSPROPS); add('error', `CSS: "${p}" is not a known property in ${sel}.${n ? ` Did you mean "${n}"?` : ''}`); }
      else if (v && !CSS.supports(p, v) && !/var\(/.test(v)) { const n = /color|background/.test(p) ? nearest(v, NAMED) : null; add('error', `CSS: "${v}" is not a valid value for ${p} in ${sel}.${n ? ` Did you mean "${n}"?` : ''}`); }
    }
    if (!sel.startsWith('@') && !/[:\[%]|keyframes/.test(sel) && !/^(from|to)$/.test(sel)) { const bare = sel.split(',').map(s => s.trim()); bare.forEach(s => { let hit = true; try { hit = !!doc.querySelector(s) || /^(html|body|\*)$/.test(s); } catch { } const w = s.replace(/^[.#]/, '').split(/[\s.#>+~]/).pop(); if (!hit && w && !js.includes(w)) add('tip', `CSS: "${s}" does not match anything in your HTML.`); }); }
  }
  // JavaScript
  try { new Function(js); } catch (e) { add('error', `JavaScript: ${e.message}.`); }
  [['{', '}'], ['(', ')'], ['[', ']']].forEach(([o, c]) => { const b = balance(js.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, ''), o, c); if (b) add('error', `JavaScript: ${Math.abs(b)} ${b > 0 ? 'missing ' + c : 'extra ' + c}.`); });
  for (const m of js.matchAll(/getElementById\(\s*(['"`])([^'"`]+)\1\s*\)/g)) if (!doc.getElementById(m[2])) add('warn', `JavaScript looks for id "${m[2]}" but your HTML has no element with that id (fine only if your JS creates it later).`);
  for (const m of js.matchAll(/querySelector(?:All)?\(\s*(['"`])([^'"`]+)\1\s*\)/g)) { let hit = true; try { hit = !!doc.querySelector(m[2]); } catch { add('error', `JavaScript: "${m[2]}" is not a valid selector.`); continue; } if (!hit && !/[:]/.test(m[2])) add('warn', `JavaScript looks for "${m[2]}" but your HTML has nothing that matches.`); }
  for (const m of js.matchAll(/\.([A-Za-z_]\w*)/g)) { const c = DOMLOW[m[1].toLowerCase()]; if (c && c !== m[1]) add('error', `JavaScript: "${m[1]}" should be "${c}" (capital letters matter).`); }
  if (/\bif\s*\([^)=!<>]*[^=!<>]=[^=][^)]*\)/.test(js)) add('warn', 'JavaScript: an if uses a single = (assigns). To compare, use ===.');
  if (/\bvar\s/.test(js)) add('tip', 'JavaScript: prefer let or const instead of var.');
  return [...new Map(out.map(o => [o.msg, o])).values()];
}
function helpFix() {
  let n = 0;
  PG.js = PG.js.replace(/\.([A-Za-z_]\w*)/g, (s, w) => { const c = DOMLOW[w.toLowerCase()]; if (c && c !== w) { n++; return '.' + c; } return s; });
  PG.css = PG.css.replace(/(^|[{;]\s*)([A-Za-z-]+)(\s*:)/g, (s, a, p, b) => { if (p.startsWith('--') || CSS.supports(p, 'initial')) return s; const x = nearestU(p, CSSPROPS); if (x) { n++; return a + x + b; } return s; });
  // pictures without alt text
  PG.html = PG.html.replace(/<img\b(?![^>]*\balt\s*=)([^>]*?)(\/?)>/gi, (x, a, sl) => { n++; return `<img${a.replace(/\s+$/, '')} alt=""${sl}>`; });
  // tags that were opened but never closed
  { const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']), OPT = new Set(['p', 'li', 'dt', 'dd', 'tr', 'td', 'th', 'option', 'thead', 'tbody', 'tfoot', 'html', 'head', 'body']), st = [];
    const src = PG.html.replace(/<!--[\s\S]*?-->/g, m => ' '.repeat(m.length)).replace(/<(script|style)[\s\S]*?<\/\1>/gi, m => ' '.repeat(m.length));
    for (const m of src.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) { const t = m[2].toLowerCase(); if (m[1]) { const i = st.lastIndexOf(t); if (i >= 0) st.length = i; } else if (!VOID.has(t) && !m[4]) st.push(t); }
    const miss = st.filter(t => !OPT.has(t)).reverse();
    if (miss.length) { const close = miss.map(t => `</${t}>`).join(''); n += miss.length; PG.html = /<\/body>/i.test(PG.html) ? PG.html.replace(/<\/body>/i, close + '\n</body>') : PG.html.replace(/\s*$/, '') + '\n' + close; } }
  // missing closing braces
  const bal = (t, o, c) => (t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '').split(o).length - 1) - (t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '').split(c).length - 1);
  { const b = bal(PG.css, '{', '}'); if (b > 0) { PG.css = PG.css.replace(/\s*$/, '') + '\n' + '}'.repeat(b); n += b; } }
  { const b = bal(PG.js, '{', '}'); if (b > 0) { PG.js = PG.js.replace(/\s*$/, '') + '\n' + '}'.repeat(b); n += b; } }
  { const b = bal(PG.js, '(', ')'); if (b > 0) { PG.js = PG.js.replace(/\s*$/, '') + ')'.repeat(b); n += b; } }
  return n;
}
const EXPL_HTML = { div: 'a box (container)', span: 'a small piece of text', p: 'a paragraph', h1: 'a big heading', h2: 'a heading', h3: 'a small heading', button: 'a button you can click', input: 'a field to type or pick something', img: 'a picture', a: 'a link', ul: 'a list', li: 'a list item', i: 'a small decoration box', label: 'a label for a field', svg: 'a drawing', select: 'a drop-down list', textarea: 'a big text box', section: 'a section of the page', header: 'the top part', footer: 'the bottom part', nav: 'a menu', canvas: 'a drawing area' };
const EXPL_CSS = { background: 'paints the background', 'background-color': 'paints the background', color: 'sets the text colour', width: 'sets how wide it is', height: 'sets how tall it is', margin: 'adds space outside it', padding: 'adds space inside it', border: 'draws a line around it', 'border-radius': 'rounds the corners', display: 'chooses how it is laid out', position: 'chooses how it is placed', 'font-size': 'sets the text size', 'font-family': 'sets the font', 'text-align': 'aligns the text', opacity: 'makes it see-through', transform: 'moves, turns or scales it', transition: 'makes changes smooth instead of sudden', animation: 'plays an animation', 'box-shadow': 'adds a shadow', overflow: 'decides what happens to extra content', cursor: 'changes the mouse pointer', gap: 'adds space between children', 'align-items': 'lines children up across', 'justify-content': 'spreads children along', 'clip-path': 'cuts it into a shape', filter: 'applies an effect (blur, brightness)', 'min-height': 'sets the smallest height', 'z-index': 'decides what is in front', 'flex-direction': 'chooses row or column', 'flex-wrap': 'lets children go to the next line', content: 'text added by CSS' };
function helpExplain(tab) {
  const o = [];
  if (tab === 'html') { const doc = new DOMParser().parseFromString(PG.html, 'text/html'), walk = (n, d) => { [...n.children].forEach(el => { if (o.length > 60) return; const t = el.tagName.toLowerCase(), k = el.className && typeof el.className === 'string' ? ` called "${el.className}"` : el.id ? ` with id "${el.id}"` : ''; o.push(`${'&nbsp;&nbsp;'.repeat(d)}<code>&lt;${t}&gt;</code> is ${EXPL_HTML[t] || 'an element'}${esc(k)}${el.children.length ? ', and it holds ' + el.children.length + ' thing' + (el.children.length > 1 ? 's' : '') : ''}.`); walk(el, d + 1); }); }; walk(doc.body, 0); }
  else if (tab === 'css') { for (const m of PG.css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) { const sel = m[1].trim(); if (sel.startsWith('@')) { o.push(`<b>${esc(sel)}</b> is a special rule.`); continue; } const parts = m[2].split(';').filter(x => x.includes(':')).map(x => { const [p, ...v] = x.split(':'), pn = p.trim(), val = v.join(':').trim(); return `${esc(pn)}: ${esc(val.slice(0, 40))} <span class="text-secondary">(${EXPL_CSS[pn] || 'a style'})</span>`; }); o.push(`<b>${esc(sel)}</b><br>&nbsp;&nbsp;${parts.join('<br>&nbsp;&nbsp;')}`); if (o.length > 40) break; } }
  else {
    const R = [[/document\.getElementById\(\s*['"`](.+?)['"`]\s*\)/, m => `finds the element with id "${m[1]}"`], [/document\.querySelectorAll\(\s*['"`](.+?)['"`]\s*\)/, m => `finds all elements that match "${m[1]}"`], [/document\.querySelector\(\s*['"`](.+?)['"`]\s*\)/, m => `finds the first element that matches "${m[1]}"`], [/\.addEventListener\(\s*['"`](\w+)['"`]/, m => `runs code when the "${m[1]}" event happens`], [/\.on(click|input|change|keydown|mouseover)\s*=/, m => `runs code when ${m[1]} happens`], [/\.classList\.toggle\(\s*['"`](.+?)['"`]/, m => `switches the class "${m[1]}" on or off`], [/\.classList\.(add|remove)\(\s*['"`](.+?)['"`]/, m => `${m[1]}s the class "${m[2]}"`], [/\.style\.(\w+)\s*=\s*(.+?);?$/, m => `changes the ${m[1]} style to ${m[2]}`], [/\.(textContent|innerHTML|innerText)\s*=/, m => `changes the content (${m[1]})`], [/document\.createElement\(\s*['"`](\w+)['"`]/, m => `creates a new <${m[1]}>`], [/\.(append|appendChild)\(/, () => 'adds an element inside another one'], [/setInterval\(/, () => 'repeats code again and again'], [/setTimeout\(/, () => 'runs code after a delay'], [/console\.log\(/, () => 'writes a message for developers'], [/^\s*for\s*\(/, () => 'starts a loop (repeats code)'], [/\.forEach\(/, () => 'does something for every item'], [/^\s*if\s*\(/, () => 'checks a condition'], [/^\s*else/, () => 'otherwise'], [/^\s*(?:const|let|var)\s+(\w+)\s*=/, m => `creates a variable named ${m[1]}`], [/^\s*function\s+(\w+)/, m => `defines a function named ${m[1]}`], [/=>/, () => 'a short function']];
    const L = PG.js.split('\n'); L.forEach((ln, i) => { if (o.length > 60 || !ln.trim() || /^[\s{}();,]*$/.test(ln)) return; if (ln.trim().startsWith('//')) return o.push(`<span class="text-secondary">${esc(ln.trim())}</span>`); const r = R.find(([re]) => re.test(ln)); o.push(`<span class="text-secondary">line ${i + 1}</span> <code>${esc(ln.trim().slice(0, 60))}</code> ${r ? '→ ' + esc(r[1](ln.match(r[0]))) : ''}`); });
  }
  return o.length ? o : ['Nothing to explain here yet.'];
}
// ---- plain-words commands ----
const SEL_WORDS = { background: 'body', page: 'body', screen: 'body', sky: 'body', everything: 'body', body: 'body' };
function findSel(phrase) {
  const doc = new DOMParser().parseFromString(PG.html, 'text/html'), words = phrase.toLowerCase().replace(/\b(the|a|an|my|of|colour|color)\b/g, '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null; const last = words[words.length - 1];
  if (SEL_WORDS[last] || SEL_WORDS[words[0]]) return 'body';
  const cls = new Set(), ids = new Set(), tags = new Set(); doc.body.querySelectorAll('*').forEach(e => { e.classList.forEach(c => cls.add(c)); if (e.id) ids.add(e.id); tags.add(e.tagName.toLowerCase()); });
  const SYN = { heading: ['h1', 'h2', 'h3'], title: ['h1', 'h2'], header: ['header', 'h1'], paragraph: ['p'], text: ['p'], link: ['a'], picture: ['img'], image: ['img'], photo: ['img'], list: ['ul', 'ol'], button: ['button'], input: ['input'], footer: ['footer'] };
  for (const w of [last, ...words]) { const syn = SYN[w.replace(/s$/, '')]; const hit = syn && syn.find(t => tags.has(t)); if (hit) return hit; }
  for (const w of [last, ...words]) { const w1 = w.replace(/s$/, ''); for (const c of cls) if (c === w || c === w1) return '.' + c; for (const i of ids) if (i === w || i === w1) return '#' + i; for (const t of tags) if (t === w || t === w1) return t; }
  for (const w of [last, ...words]) for (const c of cls) if (c.includes(w) || w.includes(c)) return '.' + c;
  return null;
}
function setDecl(sel, prop, val) {
  const css = PG.css; let done = false;
  const out = css.replace(/([^{}]+)\{([^{}]*)\}/g, (all, s, body) => {
    if (done || s.trim() !== sel) return all;
    done = true; const re = new RegExp('(^|;|\\s)(' + (prop === 'background' && /background-color\s*:/.test(body) && !/(^|[;\s])background\s*:/.test(body) ? 'background-color' : prop) + ')\\s*:[^;]*(;|$)', 'i');
    return s + '{' + (re.test(body) ? body.replace(re, (x, a, p) => a + p + ':' + val + ';') : body.replace(/\s*$/, '') + (body.trim() && !body.trim().endsWith(';') ? ';' : '') + prop + ':' + val + ';') + '}';
  });
  PG.css = done ? out : css.replace(/\s*$/, '') + `\n${sel}{${prop}:${val}}`;
}
const getDecl = (sel, prop) => { for (const m of PG.css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (m[1].trim() === sel) { const r = m[2].match(new RegExp('(?:^|;|\\s)' + prop + '\\s*:\\s*([^;]+)', 'i')); if (r) return r[1].trim(); } return null; };
const KF = { spin: ['spin', '@keyframes spin{to{transform:rotate(360deg)}}', 'spin 3s linear infinite'], bounce: ['bounce', '@keyframes bounce{50%{transform:translateY(-20px)}}', 'bounce 1s ease infinite'], pulse: ['pulse', '@keyframes pulse{50%{transform:scale(1.1)}}', 'pulse 1.5s ease infinite'], fade: ['fade', '@keyframes fade{50%{opacity:.2}}', 'fade 2s ease infinite'], shake: ['shake', '@keyframes shake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}', 'shake .4s ease infinite'], float: ['float', '@keyframes float{50%{transform:translateY(-12px)}}', 'float 3s ease-in-out infinite'] };
function helpDo(text) {
  const t = text.toLowerCase().trim().replace(/[.!?]+$/, ''); let m;
  const snap = { html: PG.html, css: PG.css, js: PG.js }, need = (ph) => { const s = findSel(ph); if (!s) throw new Error(`I cannot find "${ph.trim()}" in your HTML. I can see: ${[...new Set([...PG.html.matchAll(/class="([^"]+)"/g)].flatMap(x => x[1].split(/\s+/)))].slice(0, 8).map(x => '.' + x).join(', ') || 'no classes yet'}.`); return s; };
  let msg;
  if ((m = t.match(/^(?:add|put)\s+(?:a|an)?\s*(button|heading|title|paragraph|text)\s*(?:that says|saying|with text|called|named|:)?\s*["']?(.*?)["']?$/)) && m[2]) {
    const tag = { button: 'button', heading: 'h1', title: 'h1', paragraph: 'p', text: 'p' }[m[1]], txt = text.match(/(?:says|saying|text|called|named|:)\s*["']?(.+?)["']?\s*$/i)?.[1] || m[2]; PG.html = PG.html.replace(/\s*$/, '') + `\n<${tag}>${esc(txt)}</${tag}>`; msg = `Added a ${m[1]} that says "${txt}".`;
  } else if ((m = t.match(/(?:make|paint|colou?r|change|turn|set)\s+(?:the\s+)?(.+?)\s+(?:colou?r\s+)?(?:to\s+|into\s+)?(#[0-9a-f]{3,8}|[a-z]+)$/)) && (/^#/.test(m[2]) || CSS.supports('color', m[2])) && !/(bigger|larger|taller|wider|smaller|shorter|narrower|round|spin|bounce|pulse|fade|shake|float|hidden|invisible)/.test(m[2])) {
    const ph = m[1].replace(/^(background|text)\s+(of\s+)?/, '$1 '), sel = need(/\btext\b/.test(ph) && !SEL_WORDS[ph.split(' ').pop()] ? ph.replace(/\btext\b/, '').trim() || 'body' : ph), prop = /\b(text|words|font)\b/.test(m[1]) ? 'color' : 'background';
    setDecl(sel, prop, m[2]); msg = `Set the ${prop === 'color' ? 'text colour' : 'colour'} of ${sel} to ${m[2]}.`;
  } else if ((m = t.match(/make\s+(?!(?:the\s+)?(?:text|words|font|letters|writing)\b)(?:the\s+)?(.+?)\s+(bigger|larger|taller|wider|smaller|shorter|narrower)$/))) {
    const sel = need(m[1]), up = /bigger|larger|taller|wider/.test(m[2]), f = up ? 1.25 : 0.8, props = /taller|shorter/.test(m[2]) ? ['height'] : /wider|narrower/.test(m[2]) ? ['width'] : ['width', 'height']; let did = false;
    for (const p of props) { const v = getDecl(sel, p), r = v && v.match(/^(-?[\d.]+)(px|%|vh|vw|em|rem)$/); if (r) { setDecl(sel, p, (Math.round(parseFloat(r[1]) * f * 10) / 10) + r[2]); did = true; } }
    if (!did) { const cur = getDecl(sel, 'transform'), k = cur && cur.match(/scale\(([\d.]+)\)/); setDecl(sel, 'transform', `scale(${Math.round((k ? parseFloat(k[1]) : 1) * f * 100) / 100})`); }
    msg = `Made ${sel} ${m[2]}.`;
  } else if ((m = t.match(/make\s+(?:the\s+)?(.+?)\s+(round|circle|circular)$/))) { const sel = need(m[1]); setDecl(sel, 'border-radius', '50%'); msg = `Made ${sel} round.`; }
  else if ((m = t.match(/round\s+(?:the\s+)?(?:corners\s+of\s+)?(?:the\s+)?(.+)$/))) { const sel = need(m[1].replace(/^corners of\s+/, '')); setDecl(sel, 'border-radius', '16px'); msg = `Rounded the corners of ${sel}.`; }
  else if ((m = t.match(/add\s+(?:a\s+)?shadow\s+(?:to|on|for)\s+(?:the\s+)?(.+)$/))) { const sel = need(m[1]); setDecl(sel, 'box-shadow', '0 8px 20px rgba(0,0,0,.35)'); msg = `Added a shadow to ${sel}.`; }
  else if ((m = t.match(/^(hide|show)\s+(?:the\s+)?(.+)$/))) { const sel = need(m[2]); if (m[1] === 'hide') setDecl(sel, 'display', 'none'); else PG.css = PG.css.replace(new RegExp('(' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{[^}]*?)\\s*display\\s*:\\s*none\\s*;?', 'i'), '$1'); msg = `${m[1] === 'hide' ? 'Hid' : 'Showed'} ${sel}.`; }
  else if ((m = t.match(/make\s+(?:the\s+)?(.+?)\s+(spin|bounce|pulse|fade|shake|float)$/))) { const sel = need(m[1]), k = KF[m[2]]; if (!PG.css.includes('@keyframes ' + k[0])) PG.css = PG.css.replace(/\s*$/, '') + '\n' + k[1]; setDecl(sel, 'animation', k[2]); msg = `Now ${sel} will ${m[2]}.`; }
  else if ((m = t.match(/^(?:center|centre)\s+(?:the\s+)?(.+)$/))) { const sel = need(m[1]); setDecl(sel, 'text-align', 'center'); if (sel !== 'body') { setDecl(sel, 'margin-left', 'auto'); setDecl(sel, 'margin-right', 'auto'); } msg = `Centred ${sel}.`; }
  else if ((m = t.match(/^make\s+(?:the\s+)?(.+?)\s+(bold|italic|underlined|uppercase)$/))) { const sel = need(m[1]), W = { bold: ['font-weight', '700'], italic: ['font-style', 'italic'], underlined: ['text-decoration', 'underline'], uppercase: ['text-transform', 'uppercase'] }[m[2]]; setDecl(sel, W[0], W[1]); msg = `Made ${sel} ${m[2]}.`; }
  else if ((m = t.match(/^make\s+(?:the\s+)?(?:text|words|font|letters|writing)(?:\s+(?:of|in|on)\s+(?:the\s+)?(.+?))?\s+(bigger|larger|smaller)$/))) { const sel = m[1] ? need(m[1]) : 'body', cur = getDecl(sel, 'font-size'), r = cur && cur.match(/^(-?[\d.]+)(px|em|rem|%)$/), f = m[2] === 'smaller' ? 0.85 : 1.2; setDecl(sel, 'font-size', r ? (Math.round(parseFloat(r[1]) * f * 100) / 100) + r[2] : (m[2] === 'smaller' ? '14px' : '20px')); msg = `Made the text of ${sel} ${m[2]}.`; }
  else if ((m = t.match(/^(?:add|put)\s+(?:a\s+)?border\s+(?:to|on|around|for)\s+(?:the\s+)?(.+)$/))) { const sel = need(m[1]); setDecl(sel, 'border', '3px solid #333'); msg = `Added a border to ${sel}.`; }
  else if ((m = t.match(/^(?:change|set|make)\s+(?:the\s+)?font\s+(?:to|into)\s+(.+)$/))) { const F = { serif: 'Georgia, serif', 'sans-serif': 'system-ui, sans-serif', sans: 'system-ui, sans-serif', monospace: 'ui-monospace, Consolas, monospace', mono: 'ui-monospace, Consolas, monospace', cursive: 'cursive', fancy: 'cursive' }[m[1].trim()] || `"${m[1].trim().replace(/["<>;{}]/g, '')}", sans-serif`; setDecl('body', 'font-family', F); msg = `Changed the font to ${m[1].trim()}.`; }
  else if ((m = t.match(/^(?:add|put)\s+(?:a\s+|an\s+)?(link|image|picture|list)(?:\s+(?:that says|saying|called|named|with text|:))?\s*["']?(.*?)["']?$/))) {
    const k = m[1], txt = (text.match(/(?:says|saying|called|named|text|:)\s*["']?(.+?)["']?\s*$/i)?.[1] || m[2] || '').replace(/[<>]/g, '');
    PG.html = PG.html.replace(/\s*$/, '') + '\n' + (k === 'link' ? `<a href="#">${esc(txt || 'Click me')}</a>` : k === 'list' ? '<ul>\n  <li>First</li>\n  <li>Second</li>\n  <li>Third</li>\n</ul>' : '<img src="https://picsum.photos/300/200" alt="' + esc(txt || 'A random picture') + '">'); msg = `Added a ${k === 'picture' ? 'image' : k}.`;
  }
  else throw new Error('I did not understand that. Try: "make the wall red", "make the roof taller", "round the box", "add a shadow to the house", "hide the door", "make the box spin", "add a button that says Hello", "centre the heading", "make the text bigger", "add a border to the box" or "change the font to serif".');
  HELP.undo = snap; return msg;
}
function helpPanel() {
  const el = $('#pghelp'); if (!el) return;
  el.innerHTML = `<div class="small text-secondary mb-2"><b>Coding helper.</b> It uses simple rules, not an AI model, so it works offline and costs nothing. It understands short commands and checks your code.</div>
    <form data-form="helpdo" class="d-flex gap-2 mb-2"><input class="form-control form-control-sm" name="q" placeholder='Tell me what to change, e.g. "make the wall red"' autocomplete="off" required><button class="btn btn-sm btn-primary">Do it</button></form>
    <div class="helpchips mb-2">${['make the page blue', 'make the text bigger', 'centre the heading', 'add a button that says Hello', 'add a border to the box', 'change the font to serif'].map(q => `<button type="button" class="chip" data-act="helpex" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div class="d-flex gap-1 flex-wrap mb-2"><button class="btn btn-sm btn-outline-primary" data-act="helpcheck">Check my code</button><button class="btn btn-sm btn-outline-primary" data-act="helpexplain">Explain this tab</button><button class="btn btn-sm btn-outline-secondary" data-act="helpundo" id="helpundo" ${HELP.undo ? '' : 'disabled'}>Undo last change</button></div><div id="helpout" class="small"></div>`;
}
function helpApplied() { pgSyncEditors(); pgRun(); colState(); const u = $('#helpundo'); if (u) u.disabled = !HELP.undo; }
Object.assign(acts, {
  pghelp: () => { const p = $('#pghelp'); p.hidden = !p.hidden; if (!p.hidden) helpPanel(); },
  helpcheck: () => { const r = helpCheck(), fixable = r.some(x => /should be|Did you mean|never closed|missing|no alt text/.test(x.msg)); $('#helpout').innerHTML = r.length ? r.map(x => `<div class="hl-${x.lvl}">${{ error: 'Problem', warn: 'Check', tip: 'Tip' }[x.lvl]}: ${esc(x.msg)}</div>`).join('') + (fixable ? '<button class="btn btn-sm btn-primary mt-2" data-act="helpfix">Fix what I can automatically</button>' : '') : '<span class="ok">No problems found. Nice work.</span>'; },
  helpfix: () => { HELP.undo = { html: PG.html, css: PG.css, js: PG.js }; const n = helpFix(); helpApplied(); $('#helpout').innerHTML = n ? `<span class="ok">Fixed ${n} problem${n > 1 ? 's' : ''}.</span> Press "Check my code" again, or "Undo" to go back.` : 'Nothing could be fixed automatically.'; },
  helpexplain: () => { $('#helpout').innerHTML = `<div class="mb-1"><b>${{ html: 'HTML', css: 'CSS', js: 'JavaScript' }[PG.tab] || 'HTML'}</b></div>` + helpExplain(['html', 'css', 'js'].includes(PG.tab) ? PG.tab : 'html').map(x => `<div class="mb-1">${x}</div>`).join(''); },
  helpex: d => { const i = $('#pghelp [name=q]'); if (i) { i.value = d.q; i.focus(); } },
  helpundo: () => { if (!HELP.undo) return; Object.assign(PG, HELP.undo); HELP.undo = null; helpApplied(); $('#helpout').innerHTML = 'Undone.'; }
});
Object.assign(forms, { colsay: f => { const t = f.t.value.trim().slice(0, 200); if (!t || !COL.ch) return; COL.ch.send({ type: 'broadcast', event: 'say', payload: { n: colName(), t } }); COL.log.push({ n: 'You', t, me: true }); COL.log = COL.log.slice(-40); f.reset(); colChatRender(); } });
Object.assign(forms, { helpdo: f => { try { const msg = helpDo(f.q.value); helpApplied(); $('#helpout').innerHTML = `<span class="ok">${esc(msg)}</span>`; f.reset(); } catch (e) { $('#helpout').innerHTML = `<span class="bad">${esc(e.message)}</span>`; } } });

// ---------- Live collaboration (Supabase Realtime broadcast, free) ----------
const COL = { log: [], ch: null, room: null, base: {}, timers: {}, last: 0, need: false, peers: {} };
const colName = () => profile?.is_anonymous ? (profile.anon_alias || 'Anonymous dev') : (profile?.display_name || profile?.username || 'Developer');
const colHash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; };
const colFiles = () => ({ html: PG.html, css: PG.css, js: PG.js });
function colHead() {
  const names = Object.values(COL.peers).flat().map(p => esc(p.n || 'Developer'));
  return `<div class="d-flex flex-wrap align-items-center gap-2"><b>Live session</b><span class="chip">${names.length ? names.join(', ') : 'Just you so far'}</span><button class="btn btn-sm btn-primary" data-act="colcopy">Copy invite link</button><button class="btn btn-sm btn-outline-danger" data-act="colleave">Leave</button></div>`;
}
function colChatRender() {
  const b = $('#colchat'); if (!b) return;
  b.innerHTML = COL.log.length ? COL.log.map(m => `<div class="colmsg${m.me ? ' me' : ''}"><b>${esc(m.n)}</b> ${esc(m.t)}</div>`).join('') : '<div class="small text-secondary">Session chat. Messages are not saved and disappear when everyone leaves.</div>';
  b.scrollTop = b.scrollHeight;
}
function colPanel() {
  const el = $('#pgcollab'); if (!el) return;
  if (COL.room && el.dataset.room === COL.room && $('#colhead')) { $('#colhead').innerHTML = colHead(); return; }
  el.dataset.room = COL.room || '';
  el.innerHTML = COL.room ? `<div id="colhead">${colHead()}</div><div class="mt-2"><b class="small">Invite a friend</b><div id="colfr" class="d-flex flex-wrap gap-2 mt-1"></div></div><div id="colchat" class="colchat mt-2"></div><form data-form="colsay" class="d-flex gap-1 mt-1"><input name="t" class="form-control form-control-sm" maxlength="200" placeholder="Say something to the session" autocomplete="off" aria-label="Session chat message"><button class="btn btn-sm btn-primary">Send</button></form><div class="small text-secondary mt-2">Anyone with the link can edit these files at the same time. It works best when people edit different files or different parts of a file. Your own project was saved in My projects before joining.</div>`
    : `<div class="small text-secondary mb-2">Start a live session and send the link to a friend. You both edit the same project at the same time.</div><button class="btn btn-sm btn-primary" data-act="colstart">Start live session</button><div class="mt-3"><b class="small">Or invite a friend now</b><div id="colfr" class="d-flex flex-wrap gap-2 mt-1"></div></div>`;
  colFriends(); if (COL.room) colChatRender();
}
async function colFriends() {
  const box = $('#colfr'); if (!box) return;
  if (COL.frHtml) { box.innerHTML = COL.frHtml; return; }
  box.innerHTML = '<span class="small text-secondary">Loading friends…</span>';
  try {
    const { data: fs, error } = await sb.from('friendships').select('requester,addressee').eq('status', 'accepted').or(`requester.eq.${me.id},addressee.eq.${me.id}`).limit(300); if (error) throw error;
    const ids = fs.map(f => f.requester === me.id ? f.addressee : f.requester), names = await nameMap(ids);
    COL.frHtml = ids.length ? ids.map(id => `<button class="btn btn-sm btn-outline-primary" data-act="colinvite" data-id="${esc(id)}">${esc(names[id]?.name || 'Developer')}</button>`).join('') : '<span class="small text-secondary">Add friends first, then invite them here.</span>';
    const b2 = $('#colfr'); if (b2) b2.innerHTML = COL.frHtml;
    setTimeout(() => { COL.frHtml = null; }, 120e3);
  } catch (e) { box.textContent = 'Could not load friends.'; }
}
async function colInvite(id) {
  if (!COL.room) { colStart(); colPanel(); }
  const { error } = await sb.from('messages').insert({ sender: me.id, recipient: id, body: '💻 Live coding invite. Tap to join: #c=' + COL.room });
  if (error) return fail(error); toast('Invite sent in chat');
}
async function showInvite(from, room) {
  const nm = (await nameMap([from]))[from]?.name || 'A friend';
  banner(nm + ' invites you to code together', 'Join', () => { unbanner('invbanner'); location.hash = '#c=' + room; joinFromHash(); }, 'invbanner');
  const el = document.getElementById('invbanner'); if (el) { const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Later'; x.style.background = '#ffffff22'; x.onclick = () => unbanner('invbanner'); el.append(x); }
  setTimeout(() => unbanner('invbanner'), 60e3);
}
function colStart() {
  const a = new Uint8Array(8); crypto.getRandomValues(a); const room = [...a].map(x => (x % 36).toString(36)).join('');
  colJoin(room, true); history.replaceState(null, '', location.pathname + '#c=' + room); return room;
}
function colJoin(room, host) {
  lsSet('cc_collab', true);
  colLeave(true); COL.room = room; COL.base = colFiles(); COL.need = !host; COL.first = !host;
  const ch = sb.channel('pg-' + room, { config: { broadcast: { self: false }, presence: { key: me.id } } });
  ch.on('broadcast', { event: 'edit' }, ({ payload }) => colRecv(payload))
    .on('broadcast', { event: 'state' }, ({ payload }) => colAdopt(payload))
    .on('broadcast', { event: 'say' }, ({ payload }) => { if (payload && typeof payload.t === 'string') { COL.log.push({ n: String(payload.n || 'Developer').slice(0, 40), t: payload.t.slice(0, 200), me: false }); COL.log = COL.log.slice(-40); colChatRender(); if ($('#pgcollab')?.hidden) toast(String(payload.n || 'Friend').slice(0, 40) + ': ' + payload.t.slice(0, 60)); } })
    .on('broadcast', { event: 'cur' }, ({ payload }) => colCur(payload))
    .on('broadcast', { event: 'need' }, () => colState(false))
    .on('broadcast', { event: 'sync' }, ({ payload }) => colCheck(payload))
    .on('presence', { event: 'sync' }, () => { COL.peers = ch.presenceState(); colPanel(); })
    .subscribe(async s => { if (s === 'SUBSCRIBED') { await ch.track({ n: colName() }); if (!host) ch.send({ type: 'broadcast', event: 'need', payload: {} }); } });
  COL.ch = ch; clearInterval(COL.iv);
  COL.iv = setInterval(() => { if (COL.ch && Date.now() - COL.last > 1500) { const f = colFiles(); COL.ch.send({ type: 'broadcast', event: 'sync', payload: { id: me.id, h: { html: colHash(f.html), css: colHash(f.css), js: colHash(f.js) } } }); } }, 5000);
  colPanel();
}
function colLeave(quiet) { COL.log = []; const pc = $('#pgcollab'); if (pc) pc.dataset.room = ''; clearInterval(COL.iv); if (COL.ch) sb.removeChannel(COL.ch); COL.ch = null; COL.room = null; COL.peers = {}; COL.cur = {}; $('#colstrip')?.remove(); if (!quiet) { toast('Left the live session'); colPanel(); history.replaceState(null, '', location.pathname); } }
function colSend(k) {
  if (!COL.ch) return; COL.last = Date.now(); clearTimeout(COL.timers[k]);
  COL.timers[k] = setTimeout(() => {
    const b = COL.base[k] ?? '', c = PG[k]; if (b === c) return;
    let p = 0; const mx = Math.min(b.length, c.length); while (p < mx && b[p] === c[p]) p++;
    let s = 0; while (s < mx - p && b[b.length - 1 - s] === c[c.length - 1 - s]) s++;
    COL.ch.send({ type: 'broadcast', event: 'edit', payload: { k, p, pre: b.slice(Math.max(0, p - 12), p), del: b.slice(p, b.length - s), ins: c.slice(p, c.length - s), post: b.slice(b.length - s, b.length - s + 12) } });
    COL.base[k] = c;
  }, 120);
}
function colState(force = true) { if (!COL.ch) return; COL.ch.send({ type: 'broadcast', event: 'state', payload: { f: force ? 1 : 0, title: PG.title, files: colFiles() } }); COL.base = colFiles(); }
function colLocate(text, pay) {
  const needle = pay.pre + pay.del + pay.post, target = pay.p - pay.pre.length; let best = -1, bd = 1e9, i = text.indexOf(needle);
  while (i >= 0) { const d = Math.abs(i - target); if (d < bd) { bd = d; best = i; } i = text.indexOf(needle, i + 1); }
  return best;
}
function colApply(text, pay) { const i = colLocate(text, pay); if (i < 0) return null; const at = i + pay.pre.length; return { text: text.slice(0, at) + pay.ins + text.slice(at + pay.del.length), at, d: pay.del.length, n: pay.ins.length }; }
function colRecv(pay) {
  const k = pay.k; if (!['html', 'css', 'js'].includes(k)) return;
  const r = colApply(PG[k], pay);
  if (!r) { COL.ch?.send({ type: 'broadcast', event: 'need', payload: {} }); return; }
  const ta = document.querySelector(`[data-pgcode="${k}"]`), caret = ta ? ta.selectionStart : 0;
  PG[k] = r.text; const rb = colApply(COL.base[k] ?? '', pay); COL.base[k] = rb ? rb.text : r.text;
  if (ta) { ta.value = r.text; if (document.activeElement === ta) { const c = caret <= r.at ? caret : caret >= r.at + r.d ? caret + r.n - r.d : r.at + r.n; ta.setSelectionRange(c, c); } }
  clearTimeout(COL.run); COL.run = setTimeout(() => { pgRun(); }, 300);
}
function colAdopt(p) {
  if (!p?.files) return;
  if (!p.f) { if (!COL.need) return; if (COL.first) { COL.first = false; backupDraft(); } } else if (Date.now() - COL.last < 600 && !COL.need) { return; }
  COL.need = false; Object.assign(PG, p.files, { title: p.title || PG.title }); COL.base = colFiles(); pgSyncEditors(); const t = $('[data-pgtitle]'); if (t) t.value = PG.title; pgRun();
}
function colCheck(p) { if (!p || p.id >= me.id || Date.now() - COL.last < 1500) return; const f = colFiles(); if (p.h.html !== colHash(f.html) || p.h.css !== colHash(f.css) || p.h.js !== colHash(f.js)) COL.ch?.send({ type: 'broadcast', event: 'need', payload: {} }), COL.need = true; }
Object.assign(acts, {
  pgcollab: () => { const p = $('#pgcollab'); p.hidden = !p.hidden; if (!p.hidden) colPanel(); },
  colstart: () => { colStart(); toast('Live session started. Invite a friend below.'); },
  colinvite: d => colInvite(d.id),
  coljoin: d => { location.hash = '#c=' + d.room; joinFromHash(); },
  codewith: async d => { PG.s = 'ed'; go('play'); await new Promise(r => setTimeout(r, 400)); if (!COL.room) colStart(); const p = $('#pgcollab'); if (p) { p.hidden = false; colPanel(); } await colInvite(d.id); },
  colcopy: () => navigator.clipboard?.writeText(location.origin + location.pathname + '#c=' + COL.room).then(() => toast('Invite link copied'), () => toast('Could not copy')),
  colleave: () => colLeave()
});
function joinFromHash() {
  const room = location.hash.slice(3).toLowerCase(); if (!/^[a-z0-9]{8}$/.test(room)) return go('discover');
  if (COL.room === room) return go('play');
  if ((PG.html || PG.css || PG.js) && !confirm('Join this live coding session? Your current project is saved to My projects first, then replaced by the shared one.')) return go('discover');
  PG.s = 'ed'; go('play'); colJoin(room, false); setTimeout(() => { const p = $('#pgcollab'); if (p) { p.hidden = false; colPanel(); } }, 300);
}

// =====================================================================
// Round 4 (part 3): themes, command palette, shortcuts, maintenance, error log, updates, offline app
// =====================================================================

// ---------- themes: Dark and Light (first run follows the phone setting) ----------
const THEMES = [['dark', 'Dark'], ['light', 'Light']];
const curTheme = () => document.documentElement.getAttribute('data-ui') === 'light' ? 'light' : 'dark';
function applyTheme(t) {
  t = t === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-ui', t); document.documentElement.setAttribute('data-bs-theme', t);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', t === 'light' ? '#f5f6f8' : '#0f1115'); lsSet('cc_ui3', t);
}
const cycleTheme = () => { const n = curTheme() === 'light' ? 'dark' : 'light'; applyTheme(n); toast('Theme: ' + (n === 'light' ? 'Light' : 'Dark')); };
applyTheme(curTheme());


// ---------- snippets (HTML, CSS and JavaScript only) ----------
const SNIP = [
  ['Centre anything with flexbox', 'css', '.center {\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  min-height: 100vh;\n}\n'],
  ['Responsive card grid', 'css', '.grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));\n  gap: 12px;\n}\n'],
  ['Glowing neon button', 'css', '.glow {\n  background: #111;\n  color: #0ff;\n  border: 2px solid #0ff;\n  border-radius: 10px;\n  padding: 10px 18px;\n  box-shadow: 0 0 12px #0ff;\n}\n'],
  ['Smooth hover grow', 'css', '.hover-grow {\n  transition: transform .2s;\n}\n.hover-grow:hover {\n  transform: scale(1.08);\n}\n'],
  ['Spinning animation', 'css', '@keyframes spin {\n  to { transform: rotate(360deg); }\n}\n.spin {\n  animation: spin 2s linear infinite;\n}\n'],
  ['Button that counts clicks', 'html', '<button id="count">Clicked 0 times</button>\n'],
  ['Click counter (JS for the button)', 'js', 'let n = 0;\nconst btn = document.getElementById("count");\nbtn.onclick = () => {\n  n++;\n  btn.textContent = "Clicked " + n + " times";\n};\n'],
  ['Random colour on click', 'js', 'document.body.onclick = () => {\n  const h = Math.floor(Math.random() * 360);\n  document.body.style.background = "hsl(" + h + ", 70%, 55%)";\n};\n'],
  ['Simple card', 'html', '<div class="card">\n  <h2>Title</h2>\n  <p>Write something here.</p>\n</div>\n'],
  ['Digital clock (JS)', 'js', 'const t = document.createElement("h1");\ndocument.body.append(t);\nsetInterval(() => { t.textContent = new Date().toLocaleTimeString(); }, 1000);\n']
];
function insertSnippet(i) {
  const [n, k, c] = SNIP[i], ta = document.querySelector(`[data-pgcode="${k}"]`); if (!ta) return;
  pgTab(k); const at = ta.selectionStart ?? ta.value.length, v = ta.value; ta.value = v.slice(0, at) + c + v.slice(ta.selectionEnd ?? at);
  ta.dispatchEvent(new Event('input', { bubbles: true })); ta.focus(); ta.selectionStart = ta.selectionEnd = at + c.length; toast('Added: ' + n);
}

// ---------- command palette (press / or Ctrl+K, or tap Commands) ----------
const CMD = { items: [], sel: 0 };
function cmdList() {
  const play = view === 'play' && PG.s === 'ed', L = [
    ['Notifications', () => openNotifs()], ...(ADMIN ? [['Owner dashboard', () => openAdmin()]] : []), ['Blocked people', () => openBlocked()], ['Coding challenges', () => { PG.s = 'learn'; go('play'); }], ['Daily challenge', () => chStart(CH[dailyIdx()].id)], ['Focus timer', () => { toolTab = 'Focus'; PG.s = 'tools'; go('play'); }], ['Cheat sheet (HTML, CSS, JS)', () => { toolTab = 'Cheats'; PG.s = 'tools'; go('play'); }], ['Saved posts', () => { homeTab = 'feed'; feedMode = 'saved'; go('discover'); }], ['Home feed', () => { homeTab = 'feed'; go('discover'); }], ['Write a post', () => { homeTab = 'feed'; go('discover'); setTimeout(() => $('[name=body]')?.focus(), 500); }],
    ['Find developers', () => { homeTab = 'dev'; go('discover'); }], ['Friends', () => go('friends')], ['Groups', () => { commTab = 'groups'; go('communities'); }], ['Code reviews', () => { commTab = 'reviews'; go('communities'); }],
    ['Playground editor', () => { PG.s = 'ed'; go('play'); }], ['My projects', () => { PG.s = 'mine'; go('play'); }], ['Made in Playground', () => { PG.s = 'gal'; go('play'); }],
    ...TOOL_CMDS(), ['My profile', () => go('profile')], ['Edit profile', () => go('edit')],
    ['Sound on/off', () => toast(window.fxToggleSound?.() ? 'Sound on' : 'Sound off')], ['Install app', installApp], ['Check for updates', () => checkVersion(true)], [document.documentElement.hasAttribute('data-fit') ? 'Screen fit: turn off (page looks too big or small)' : 'Screen fit: fit the page to my phone screen', () => setFit(document.documentElement.hasAttribute('data-fit') ? 'off' : 'force')], ['Switch theme (Dark, Light, Neon)', cycleTheme], ['Keyboard shortcuts', showShortcuts], ['Sign out', () => sb.auth.signOut()]];
  if (play) L.unshift(['Run code', () => pgRun()], ['Save project', () => acts.pgsave()], ['Open coding helper', () => { const p = $('#pghelp'); if (p.hidden) acts.pghelp(); }], ['Check my code', () => { const p = $('#pghelp'); if (p.hidden) acts.pghelp(); acts.helpcheck(); }], ['Start or manage live session', () => { const p = $('#pgcollab'); if (p.hidden) acts.pgcollab(); }]);
  if (play) SNIP.forEach(([n, k], i) => L.push(['Snippet: ' + n + ' (' + k.toUpperCase() + ')', () => insertSnippet(i)]));
  return L;
}
function cmdRender() {
  const q = $('#cmdq').value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  CMD.items = cmdList().filter(([n]) => q.every(w => n.toLowerCase().includes(w))).concat(CMD.xq === $('#cmdq').value.trim() ? CMD.extra || [] : []); CMD.sel = Math.min(CMD.sel, Math.max(0, CMD.items.length - 1));
  $('#cmdl').innerHTML = CMD.items.map(([n], i) => `<button type="button" class="${i === CMD.sel ? 'on' : ''}" data-ci="${i}">${esc(n)}</button>`).join('') || '<div class="p-3 text-secondary">Nothing matches.</div>';
}
function openCmd() {
  if (!me) return; let el = $('#cmdk');
  if (!el) {
    el = document.createElement('div'); el.id = 'cmdk'; el.hidden = true;
    el.innerHTML = '<div class="cmdcard" role="dialog" aria-label="Command palette"><input id="cmdq" class="form-control" placeholder="Search people, posts, snippets or commands…" autocomplete="off" spellcheck="false"><div id="cmdl"></div><div class="cmdhint">↑ ↓ to move, Enter to open, Esc to close</div></div>';
    document.body.append(el);
    el.addEventListener('mousedown', e => { if (e.target === el) closeCmd(); });
    el.addEventListener('click', e => { const b = e.target.closest('[data-ci]'); if (b) runCmd(+b.dataset.ci); });
    $('#cmdq').addEventListener('input', () => { CMD.sel = 0; cmdRender(); cmdFind(); });
    $('#cmdq').addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); CMD.sel = Math.min(CMD.items.length - 1, CMD.sel + 1); cmdRender(); $('#cmdl .on')?.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); CMD.sel = Math.max(0, CMD.sel - 1); cmdRender(); $('#cmdl .on')?.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter') { e.preventDefault(); runCmd(CMD.sel); } else if (e.key === 'Escape') closeCmd();
    });
  }
  el.hidden = false; $('#cmdq').value = ''; CMD.extra = []; CMD.xq = ''; CMD.sel = 0; cmdRender(); $('#cmdq').focus();
}
const closeCmd = () => { const el = $('#cmdk'); if (el) { el.hidden = true; $('#cmdq')?.blur(); } };
function runCmd(i) { const c = CMD.items[i]; closeCmd(); if (c) c[1](); }
function showShortcuts() {
  $('#legalT').textContent = 'Keyboard shortcuts';
  $('#legalB').innerHTML = [['/  or  Ctrl+K', 'Open the command palette'], ['Ctrl+Enter', 'Run code in the Playground'], ['Ctrl+S', 'Save the Playground project'], ['Esc', 'Close a picture, palette or window'], ['?', 'Show this list'], ['Tab (in code)', 'Insert two spaces']].map(([k, d]) => `<div class="d-flex justify-content-between gap-3 py-2 border-bottom"><kbd>${esc(k)}</kbd><span class="text-end">${esc(d)}</span></div>`).join('');
  bootstrap.Modal.getOrCreateInstance($('#legal')).show();
}
Object.assign(acts, { cmd: () => openCmd(), theme: cycleTheme, retry: () => location.reload() });
document.addEventListener('keydown', e => {
  const t = e.target, typing = !!t.closest?.('input,textarea,select,[contenteditable=true]');
  if (e.key === 'Escape') { closeCmd(); return; }
  if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey)) { if (me) { e.preventDefault(); openCmd(); } return; }
  if (e.key === '?' && !typing && me) { e.preventDefault(); showShortcuts(); return; }
  if ((e.ctrlKey || e.metaKey) && view === 'play' && PG.s === 'ed') {
    if (e.key === 'Enter') { e.preventDefault(); bumpStreak(); pgRun(); toast('Running'); } else if (e.key.toLowerCase() === 's') { e.preventDefault(); acts.pgsave(); }
  }
});


// ---------- install as an app ----------
let deferredInstall = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function instBtn() { const b = $('#instbtn'); if (b) b.classList.toggle('d-none', isStandalone() || !(deferredInstall || isIOS() || (lsGet('cc_inst_hint', 0) < 3 && 'serviceWorker' in navigator))); }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; instBtn(); });
addEventListener('appinstalled', () => { deferredInstall = null; instBtn(); toast('CoderConnect installed'); });
async function installApp() {
  if (deferredInstall) { deferredInstall.prompt(); try { await deferredInstall.userChoice; } catch { } deferredInstall = null; instBtn(); return; }
  $('#legalT').textContent = 'Install CoderConnect';
  $('#legalB').innerHTML = isIOS()
    ? '<ol class="ps-3"><li class="mb-2">Open this page in <b>Safari</b>.</li><li class="mb-2">Tap the <b>Share</b> button.</li><li class="mb-2">Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>'
    : '<ol class="ps-3"><li class="mb-2">Open the browser menu (the three dots).</li><li class="mb-2">Tap <b>Install app</b> or <b>Add to Home screen</b>.</li><li class="mb-2">If you do not see it, open the site in Chrome or Edge over https and try again.</li></ol>';
  bootstrap.Modal.getOrCreateInstance($('#legal')).show(); lsSet('cc_inst_hint', lsGet('cc_inst_hint', 0) + 1);
}
Object.assign(acts, { install: installApp });
instBtn(); addEventListener('load', instBtn);

// ---------- last seen (replaces the live presence channel) ----------
let pingTimer = null;
function startPresence() {
  const ping = () => { if (document.visibilityState === 'visible' && me) sb.rpc('ping_seen').then(() => { }, () => { }); };
  ping(); clearInterval(pingTimer); pingTimer = setInterval(ping, 4 * 60e3);
  if (!startPresence.on) { startPresence.on = true; document.addEventListener('visibilitychange', ping); }
}

// ---------- banners: new version, offline ----------
function banner(msg, btn, fn, id = 'banner') {
  let el = document.getElementById(id); if (!el) { el = document.createElement('div'); el.id = id; el.className = 'appbanner'; document.body.append(el); }
  el.innerHTML = `<span>${esc(msg)}</span>${btn ? `<button type="button">${esc(btn)}</button>` : ''}`; if (btn) el.querySelector('button').onclick = fn;
}
const unbanner = id => document.getElementById(id)?.remove();
let verNag = null;
async function freshStart(v) {
  // clear saved copies of the app so the reload really fetches the new files
  try { sessionStorage.setItem('cc_vtry', v || '1'); } catch { }
  try { const rs = await navigator.serviceWorker?.getRegistrations?.(); await Promise.all((rs || []).map(r => r.unregister())); } catch { }
  try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch { }
  location.reload();
}
// Updates: a fingerprint of index.html + app.js on the server is compared with the one saved on this device.
// Upload new files to GitHub and every device updates itself; nothing has to be edited by hand.
const sigGet = () => { try { return localStorage.getItem('cc_sig') || ''; } catch { return ''; } };
const sigSet = v => { try { localStorage.setItem('cc_sig', v); } catch { } };
async function serverSig() {
  try {
    const parts = await Promise.all(['app.js', 'index.html', 'fx.js'].map(async f => {
      const r = await fetch(f + '?s=' + Date.now(), { method: 'HEAD', cache: 'no-store' }); if (!r.ok) return '';
      return r.headers.get('etag') || ((r.headers.get('last-modified') || '') + '|' + (r.headers.get('content-length') || ''));
    }));
    return parts.every(Boolean) ? parts.join('~') : '';
  } catch { return ''; }
}
const editing = () => { const a = document.activeElement; return !!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && (a.value || '').length > 0; };
async function checkVersion(manual) {
  if (EMB) return;
  try {
    const sig = await serverSig(); let newer = false, tag = null;
    if (sig) {
      const mine = sigGet();
      if (!mine) { sigSet(sig); }                       // first run on this device: what is loaded now is current
      else if (mine !== sig) { newer = true; tag = sig; }
    } else {                                            // server does not give fingerprints: fall back to version.json
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) { const j = await r.json(); if (j.v && j.v !== APP_VERSION) { newer = true; tag = j.v; } }
    }
    if (!newer) { if (manual) toast('You have the latest version (' + APP_VERSION + ')'); return; }
    let last = 0; try { last = +localStorage.getItem('cc_autoup') || 0; } catch { }
    const recent = Date.now() - last < 60e3;            // never reload more than once a minute
    const apply = () => { if (sig) sigSet(sig); try { localStorage.setItem('cc_autoup', String(Date.now())); } catch { } freshStart(tag); };
    if (manual || (!editing() && !recent && view !== 'play')) return apply();   // idle: update quietly
    if (verNag === tag) return;
    banner('An update is ready.', 'Update now', apply, 'banner');
    const el = document.getElementById('banner'); if (el) { const x = document.createElement('button'); x.type = 'button'; x.textContent = 'Later'; x.style.background = '#ffffff22'; x.onclick = () => { verNag = tag; unbanner('banner'); }; el.append(x); }
  } catch { }
}
setInterval(checkVersion, 10 * 60e3); setTimeout(checkVersion, 4e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(checkVersion, 600); });
addEventListener('offline', () => banner('You are offline. Saved pages still open; posting and chat wait for the connection.', null, null, 'offbanner'));
addEventListener('online', () => unbanner('offbanner'));
if (!navigator.onLine) addEventListener('load', () => banner('You are offline. Saved pages still open; posting and chat wait for the connection.', null, null, 'offbanner'));

// ---------- maintenance mode (switch it in Supabase, see round4.sql) ----------
async function maintBanner() {   // owner only: a red bar while maintenance is on, with a one-tap Turn off
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', 'maintenance').maybeSingle(); if (!data?.value?.on) return;
    banner('Maintenance mode is ON. Everyone else sees the “upgrading” page.', 'Turn off', async () => { const { error } = await sb.rpc('admin_maintenance', { _on: false, _msg: data.value.msg || '' }); if (error) return fail(error, 'Could not turn it off. Run round6.sql, or use the SQL line.'); unbanner('banner'); toast('Maintenance is off. Everyone can use the app again.'); }, 'banner');
  } catch { }
}
let mtTimer = 0;
async function checkMaintenance() {
  try {
    const { data } = await sb.from('app_settings').select('value').eq('key', 'maintenance').maybeSingle();
    if (!data?.value?.on) return false;
    try { const { data: { session } } = await sb.auth.getSession(); if (session) { const { data: adm } = await sb.rpc('is_admin'); if (adm === true) return false; } } catch { }   // only a signed-in owner gets past
    maintPage(data.value.msg || '');
    return true;
  } catch { }
  return false;
}
function maintPage(msg) {
  $('#nav').classList.add('d-none'); $('#out').classList.add('d-none'); document.body.classList.remove('authed');
  const owner = /#owner/i.test(location.hash);     // the owner sign-in only appears if you open the app address with #owner at the end
  app.innerHTML = `<div class="mtpage"><div class="mtcard"><div class="mtlogo" aria-hidden="true"></div><div class="sec">Scheduled upgrade</div>
    <h1>We are making CoderConnect <em>better</em></h1><p class="mtmsg">${esc(msg || 'We will be back in a few minutes. Your posts, chats and projects are safe.')}</p>
    <div class="mtbar" aria-hidden="true"><i></i></div>
    <div class="mtact"><button class="btn btn-primary" data-act="retry">Check again</button></div>
    <div class="small fmut mt-2" id="mtnote">We check automatically every 20 seconds.</div>
    ${owner ? `<div class="mtowner"><div class="sec">Owner sign in</div><input id="mo_e" class="form-control mb-2" type="email" placeholder="Owner email" autocomplete="username"><input id="mo_p" class="form-control mb-2" type="password" placeholder="Password" autocomplete="current-password"><button class="btn btn-outline-secondary w-100" data-act="ownerlogin">Sign in as owner</button><div id="mo_x" class="small mt-2" role="alert"></div></div>` : ''}
  </div></div>`;
  clearInterval(mtTimer);
  mtTimer = setInterval(async () => { try { const { data } = await sb.from('app_settings').select('value').eq('key', 'maintenance').maybeSingle(); if (!data?.value?.on) { clearInterval(mtTimer); location.hash = ''; location.reload(); } } catch { } }, 20000);
}
Object.assign(acts, {
  mtpre: d => { const i = $('#mtmsg'); if (i) i.value = d.t; },
  ownerlogin: async () => {
    const x = $('#mo_x'), say = (t, bad) => { x.textContent = t; x.className = 'small mt-2 ' + (bad ? 'text-danger' : 'text-success'); };
    const e = $('#mo_e').value.trim(), p = $('#mo_p').value; if (!e || !p) return say('Enter your email and password.', true);
    say('Checking…');
    try {
      const { error } = await sb.auth.signInWithPassword({ email: e, password: p }); if (error) return say('That email or password is not correct.', true);
      const { data: adm } = await sb.rpc('is_admin');
      if (adm !== true) { await sb.auth.signOut(); return say('This door is for the owner only.', true); }
      location.hash = ''; location.reload();
    } catch { say('Could not check. Try again.', true); }
  }
});

// ---------- error log (your own free table, no third-party service) ----------
let errCount = 0;
function reportError(msg, src) {
  if (!me || errCount >= 5 || /ResizeObserver|Script error|Load failed|NetworkError|Failed to fetch/i.test(String(msg))) return; errCount++;
  sb.from('client_errors').insert({ user_id: me.id, msg: String(msg).slice(0, 400), src: String(src || '').slice(0, 300), ver: APP_VERSION, ua: navigator.userAgent.slice(0, 200) }).then(() => { }, () => { });
}
addEventListener('error', e => reportError(e.message, (e.filename || '').split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', e => reportError('Promise: ' + (e.reason?.message || e.reason), ''));

// ---------- installable offline app ----------
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));


// =====================================================================
// Round 5: notifications, saved posts, coding streak, screen-fit hint
// =====================================================================

// ---------- saved posts ----------
Object.assign(acts, {
  psave: async (d, el) => {
    const on = d.saved === '1'; el = el || document.querySelector(`[data-act=psave][data-id="${CSS.escape(d.id)}"]`);
    const r = on ? await sb.from('saved_posts').delete().eq('post_id', d.id) : await sb.from('saved_posts').insert({ post_id: d.id });
    if (r.error) return fail(r.error, 'Could not save. Run round5.sql first.');
    if (el) { el.dataset.saved = on ? '0' : '1'; el.setAttribute('aria-label', on ? 'Save' : 'Saved'); el.classList.toggle('on', !on); }
    toast(on ? 'Removed from saved' : 'Saved. Find it under Feed, Saved');
    if (on && feedMode === 'saved') el?.closest('.fpost')?.remove();
  }
});

// ---------- coding streak (kept on this device) ----------
const dayKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function streakInfo() {
  const s = lsGet('cc_streak', { last: '', n: 0, best: 0 }), today = dayKey(), yest = dayKey(Date.now() - 864e5);
  return { n: s.last === today || s.last === yest ? s.n : 0, best: s.best, today: s.last === today };
}
function bumpStreak() {
  const s = lsGet('cc_streak', { last: '', n: 0, best: 0 }), today = dayKey(); if (s.last === today) return;
  s.n = s.last === dayKey(Date.now() - 864e5) ? s.n + 1 : 1; s.last = today; s.best = Math.max(s.best || 0, s.n); lsSet('cc_streak', s);
  if (s.n > 1) toast('🔥 ' + s.n + '-day coding streak'); streakChip();
}
function streakChip() { const el = $('#streak'); if (!el) return; const s = streakInfo(); el.textContent = s.n ? '🔥 ' + s.n + '-day streak' : 'Run or save code to start a streak'; el.title = 'Best: ' + Math.max(s.best, s.n) + ' days'; }
{ const _run = acts.pgrun, _save = acts.pgsave; acts.pgrun = (...x) => { bumpStreak(); return _run(...x); }; acts.pgsave = (...x) => { bumpStreak(); return _save(...x); }; }

// ---------- notifications ----------
const NOTE = { n: 0, chan: null, items: [] };
const noteText = { like: 'liked your post', comment: 'commented on your post', follow: 'started following you', friend_request: 'sent you a friend request', friend_accept: 'accepted your friend request', review: 'commented on your code review', mention: 'mentioned you' };
function setBell(n) {
  NOTE.n = Math.max(0, n); const b = $('#bellbadge'); if (b) { b.textContent = NOTE.n > 99 ? '99+' : NOTE.n; b.hidden = !NOTE.n; }
  try { NOTE.n ? navigator.setAppBadge?.(NOTE.n) : navigator.clearAppBadge?.(); } catch { }
}
async function notifInit() {
  if (NOTE.chan || !me) return;
  try { const { data } = await sb.from('notifications').select('id').eq('read', false).limit(100); setBell((data || []).length); } catch { }
  NOTE.chan = sb.channel('notif-' + me.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${me.id}` }, async p => {
    const r = p.new, nm = (await nameMap([r.actor]))[r.actor]?.name || 'Someone', txt = nm + ' ' + (noteText[r.kind] || 'sent you an update');
    setBell(NOTE.n + 1); if (r.kind !== 'friend_request') toast(txt);
    sysNotify('CoderConnect', txt + (r.preview ? ': ' + r.preview : ''), 'n-' + r.id);
    if ($('#legal')?.classList.contains('show') && $('#legalT')?.textContent === 'Notifications') openNotifs();
  }).subscribe();
}
async function sysNotify(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !lsGet('cc_alerts', false) || document.visibilityState === 'visible') return;
  try { const reg = await navigator.serviceWorker?.ready; if (reg?.showNotification) return reg.showNotification(title, { body, tag, icon: 'icon-192.png', badge: 'icon-192.png', data: { url: location.pathname } }); } catch { }
  try { new Notification(title, { body, tag, icon: 'icon-192.png' }); } catch { }
}
async function openNotifs() {
  $('#legalT').textContent = 'Notifications';
  const box = $('#legalB'); if (!$('#legal').classList.contains('show')) box.innerHTML = '<div class="sk"></div><div class="sk"></div>';
  bootstrap.Modal.getOrCreateInstance($('#legal')).show();
  const { data, error } = await sb.from('notifications').select('id,actor,kind,ref,preview,read,created_at').order('created_at', { ascending: false }).limit(40);
  if (error) { box.innerHTML = '<div class="empty">Could not load. Run round5.sql first.</div>'; return; }
  NOTE.items = data || []; const names = await nameMap([...new Set(NOTE.items.map(x => x.actor).filter(Boolean))]);
  const alerts = lsGet('cc_alerts', false) && 'Notification' in window && Notification.permission === 'granted';
  box.innerHTML = `<div class="d-flex flex-wrap gap-2 mb-2"><button class="btn btn-sm btn-outline-primary" data-act="nalerts">Phone alerts: ${alerts ? 'on' : 'off'}</button>${NOTE.items.length ? '<button class="btn btn-sm btn-outline-secondary" data-act="nclear">Clear all</button>' : ''}</div>`
    + (NOTE.items.length ? NOTE.items.map((x, i) => `<button type="button" class="nitem ${x.read ? '' : 'unread'}" data-act="nopen" data-i="${i}">${avatar(names[x.actor]?.name, names[x.actor]?.avatar_url)}<div class="flex-grow-1 text-start"><b>${esc(names[x.actor]?.name || 'Someone')}</b> ${esc(noteText[x.kind] || 'sent an update')}${x.preview ? `<div class="small fmut">${esc(x.preview)}</div>` : ''}</div><small class="fmut">${ago(x.created_at)}</small></button>`).join('') : '<div class="empty">Nothing yet. Likes, comments, follows and friend requests show up here.</div>')
    + `<div class="small text-secondary mt-3">Alerts appear while CoderConnect is open or running in the background. When the app is fully closed, nothing can reach you without a paid push server.</div>`;
  if (NOTE.items.some(x => !x.read)) { await sb.rpc('notif_read_all'); setBell(0); }
}
Object.assign(acts, {
  bell: () => openNotifs(),
  nopen: d => {
    const x = NOTE.items[+d.i]; if (!x) return; bootstrap.Modal.getOrCreateInstance($('#legal')).hide();
    if ((x.kind === 'like' || x.kind === 'comment' || x.kind === 'mention') && x.ref) go('post', x.ref); else if (x.kind === 'review' && x.ref) go('review', x.ref);
    else if (x.kind === 'friend_request') go('friends'); else if (x.actor) go('user', x.actor);
  },
  nclear: async () => { if (!confirm('Clear all notifications?')) return; const { error } = await sb.from('notifications').delete().eq('user_id', me.id); if (error) return fail(error); NOTE.items = []; setBell(0); openNotifs(); },
  nalerts: async () => {
    if (!('Notification' in window)) return toast('This browser cannot show alerts. Install the app from the browser menu.');
    if (lsGet('cc_alerts', false) && Notification.permission === 'granted') { lsSet('cc_alerts', false); toast('Phone alerts off'); return openNotifs(); }
    let perm = Notification.permission; if (perm === 'default') perm = await Notification.requestPermission();
    if (perm === 'granted') { lsSet('cc_alerts', true); toast('Phone alerts on'); sysNotify('CoderConnect', 'Alerts are on', 'test'); } else toast('Alerts are blocked. Allow notifications for this site in your browser settings.');
    openNotifs();
  }
});

// ---------- screen fit hint: phones showing the desktop version of the page ----------
function fitMode() { return lsGet('cc_fit', ''); }
function setFit(m) { lsSet('cc_fit', m); location.reload(); }
function dskHint() {
  try {
    if (lsGet('cc_dsk_hint', false) || document.documentElement.hasAttribute('data-fit')) return;
    if (matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches && innerWidth >= 800 && fitMode() !== 'off') {
      banner('This phone is showing the desktop version of the page.', 'Fit to screen', () => setFit('force'), 'dskbanner');
      const el = document.getElementById('dskbanner'); if (el) { const x = document.createElement('button'); x.type = 'button'; x.textContent = 'No thanks'; x.style.background = '#ffffff22'; x.onclick = () => { lsSet('cc_dsk_hint', true); unbanner('dskbanner'); }; el.append(x); }
    }
  } catch { }
}
addEventListener('load', () => setTimeout(dskHint, 2500));

// =====================================================================
// Round 6: coding challenges, version history, badges, focus timer, cheat sheet
// =====================================================================
const doneMap = () => lsGet('cc_done', {});
const doneCount = () => Object.keys(doneMap()).filter(k => CH.some(c => c.id === k)).length;
const dailyIdx = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5) % CH.length;

// ---------- challenges (HTML, CSS and JavaScript only; checked on your device) ----------
const CH = [
  { id: 'red-heading', t: 'Make the heading red', lvl: 'Easy', lang: 'css', goal: 'Use CSS so the h1 text is red.', hint: 'h1 { color: red; }',
    html: '<h1>Hello coder</h1>\n', css: '/* style the h1 here */\n', js: '',
    test: function () { const h = document.querySelector('h1'); if (!h) return 'Keep the h1 element.'; const m = getComputedStyle(h).color.match(/\d+/g).map(Number); return (m[0] > 200 && m[1] < 80 && m[2] < 80) || 'The heading is not red yet.'; } },
  { id: 'make-list', t: 'Build a list', lvl: 'Easy', lang: 'html', goal: 'Make a bullet list (ul) with at least 3 items (li) that have text.', hint: '<ul><li>One</li><li>Two</li><li>Three</li></ul>',
    html: '<h2>My favourite things</h2>\n<!-- add your list below -->\n', css: '', js: '',
    test: function () { const l = [...document.querySelectorAll('ul li')].filter(x => x.textContent.trim()); return l.length >= 3 || 'Add at least 3 filled li items inside a ul.'; } },
  { id: 'round-pic', t: 'Make a circle', lvl: 'Easy', lang: 'css', goal: 'Turn the square .pic into a perfect circle.', hint: 'border-radius: 50%;',
    html: '<div class="pic"></div>\n', css: '.pic {\n  width: 120px;\n  height: 120px;\n  background: #7c5cff;\n}\n', js: '',
    test: function () { const p = document.querySelector('.pic'); if (!p) return 'Keep the .pic element.'; const s = getComputedStyle(p), w = parseFloat(s.width), br = s.borderTopLeftRadius, v = parseFloat(br); return (br.indexOf('%') > -1 ? v >= 50 : v >= w / 2 - 0.5) || 'It is still a square or a rounded square.'; } },
  { id: 'centre-box', t: 'Centre the box', lvl: 'Medium', lang: 'css', goal: 'Put the .box exactly in the middle of the screen, across and down.', hint: 'On body: display: flex; align-items: center; justify-content: center;',
    html: '<div class="box">Hi</div>\n', css: 'body {\n  margin: 0;\n  height: 100vh;\n}\n.box {\n  width: 100px;\n  height: 100px;\n  background: #f0529c;\n}\n', js: '',
    test: function () { const b = document.querySelector('.box'); if (!b) return 'Keep the .box element.'; const r = b.getBoundingClientRect(); return (Math.abs(r.left + r.width / 2 - innerWidth / 2) < 6 && Math.abs(r.top + r.height / 2 - innerHeight / 2) < 6) || 'The box is not in the exact centre yet.'; } },
  { id: 'three-cols', t: 'Three columns', lvl: 'Medium', lang: 'css', goal: 'Make .grid show its boxes in exactly 3 equal columns using CSS grid.', hint: 'display: grid; grid-template-columns: repeat(3, 1fr);',
    html: '<div class="grid">\n  <div>1</div><div>2</div><div>3</div>\n  <div>4</div><div>5</div><div>6</div>\n</div>\n', css: '.grid {\n}\n.grid div {\n  background: #7c5cff;\n  color: #fff;\n  padding: 16px;\n  text-align: center;\n}\n', js: '',
    test: function () { const g = document.querySelector('.grid'); if (!g) return 'Keep the .grid element.'; const s = getComputedStyle(g); return (s.display === 'grid' && s.gridTemplateColumns.trim().split(/\s+/).length === 3) || 'Make .grid a grid with 3 columns.'; } },
  { id: 'counter', t: 'Click counter', lvl: 'Easy', lang: 'js', goal: 'Each click on the button adds 1 to the number.', hint: 'let n = 0; btn.onclick = () => { n++; num.textContent = n; };',
    html: '<button id="btn">Click me</button>\n<p>Clicks: <span id="n">0</span></p>\n', css: '', js: '// use document.getElementById("btn") and "n"\n',
    test: function () { const b = document.getElementById('btn'), n = document.getElementById('n'); if (!b || !n) return 'Keep #btn and #n.'; b.click(); b.click(); b.click(); return n.textContent.trim() === '3' || 'After 3 clicks #n should show 3.'; } },
  { id: 'dark-toggle', t: 'Dark mode switch', lvl: 'Medium', lang: 'js', goal: 'One click adds the class "dark" to the body, the next click removes it.', hint: 'btn.onclick = () => document.body.classList.toggle("dark");',
    html: '<button id="t">Switch theme</button>\n<p>Dark mode test</p>\n', css: 'body.dark { background: #111; color: #fff; }\n', js: '',
    test: function () { const b = document.getElementById('t'); if (!b) return 'Keep #t.'; const has = () => document.body.classList.contains('dark') || document.documentElement.classList.contains('dark'); b.click(); const on = has(); b.click(); return (on && !has()) || 'One click should turn dark on, the next should turn it off.'; } },
  { id: 'add-item', t: 'Add to a list', lvl: 'Medium', lang: 'js', goal: 'Type something, press Add, and it appears as a new item in the list.', hint: 'const li = document.createElement("li"); li.textContent = input.value; list.append(li);',
    html: '<input id="t" placeholder="New item">\n<button id="add">Add</button>\n<ul id="list"></ul>\n', css: '', js: '// when #add is clicked, add the text of #t to #list\n',
    test: function () { const i = document.getElementById('t'), a = document.getElementById('add'), l = document.getElementById('list'); if (!i || !a || !l) return 'Keep #t, #add and #list.'; i.value = 'milk'; a.click(); const ok = [].some.call(l.children, x => x.textContent.indexOf('milk') > -1); i.value = 'eggs'; a.click(); return (ok && l.children.length === 2) || 'Clicking Add should add the typed text to #list as a new item each time.'; } },
  { id: 'fizzbuzz', t: 'FizzBuzz', lvl: 'Hard', lang: 'js', goal: 'Write 1 to 15 into #out, separated by spaces. Use Fizz for multiples of 3, Buzz for 5, FizzBuzz for both.', hint: 'Loop i from 1 to 15. Check i % 15 first, then i % 3, then i % 5.',
    html: '<p id="out"></p>\n', css: '', js: '// fill the paragraph with the FizzBuzz line\n',
    test: function () { const o = document.getElementById('out'); if (!o) return 'Keep #out.'; const t = o.textContent.replace(/[\s,]+/g, ' ').trim(), want = '1 2 Fizz 4 Buzz Fizz 7 8 Fizz Buzz 11 Fizz 13 14 FizzBuzz'; return t === want || 'Expected: ' + want; } }
];
function pgLearn() {
  const done = doneMap(), d = CH[dailyIdx()], card = (c, daily) => `<div class="cardx mb-2 ${daily ? 'daily' : ''}"><div class="d-flex justify-content-between align-items-start gap-2"><div><b>${done[c.id] ? '✓ ' : ''}${esc(c.t)}</b>${daily ? ' <span class="chip">Today</span>' : ''}<div class="small text-secondary">${esc(c.goal)}</div><div class="mt-1"><span class="chip">${c.lvl}</span> <span class="chip">${c.lang.toUpperCase()}</span></div></div><button class="btn btn-sm ${done[c.id] ? 'btn-outline-primary' : 'btn-primary'}" data-act="chstart" data-id="${c.id}">${done[c.id] ? 'Again' : 'Start'}</button></div></div>`;
  $('#pgbody').innerHTML = `<div class="small text-secondary mb-2">Solved ${doneCount()} of ${CH.length}. Your code is checked right here on your device.</div><h3 class="h6">Daily challenge</h3>${card(d, true)}<h3 class="h6 mt-3">All challenges</h3>${CH.map(c => card(c)).join('')}`;
}
function chStart(id) {
  const c = CH.find(x => x.id === id); if (!c) return;
  if (PG.s !== 'ed' || view !== 'play') { PG.s = 'ed'; go('play'); }
  histSnap('Before challenge');
  Object.assign(PG, { html: c.html, css: c.css, js: c.js, title: c.t, id: null, cloudId: null, chal: c.id });
  pgShow('ed'); pgTab(c.lang); chBar(); toast('Challenge: ' + c.t);
}
function chBar(msg) {
  const el = $('#chbar'); if (!el) return; const c = CH.find(x => x.id === PG.chal);
  if (!c) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="cardx py-2 mb-2 chbar"><div class="d-flex justify-content-between gap-2 flex-wrap"><b>Challenge: ${esc(c.t)}</b><span class="chip">${c.lvl}</span></div><div class="small mb-2">${esc(c.goal)}</div><div id="chres" class="mb-2">${msg || ''}</div><div class="d-flex gap-1 flex-wrap"><button class="btn btn-sm btn-primary" data-act="chcheck">Check my answer</button><button class="btn btn-sm btn-outline-secondary" data-act="chhint">Hint</button><button class="btn btn-sm btn-outline-secondary" data-act="chquit">Close</button></div></div>`;
}
function chRun(c) {
  return new Promise(res => {
    const f = document.createElement('iframe'), nonce = Math.random().toString(36).slice(2); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;left:-9999px;top:0;width:400px;height:400px;border:0;visibility:hidden';
    const chk = `<script>addEventListener('load',function(){setTimeout(function(){var r;try{r=(${c.test.toString()})()}catch(e){r='Your code has an error: '+e.message}parent.postMessage({ccChk:'${nonce}',r:r===true?true:String(r)},'*')},250)})<\/script>`;
    let fin = false; const end = v => { if (fin) return; fin = true; removeEventListener('message', h); clearTimeout(t); f.remove(); res(v); };
    const h = e => { if (e.source === f.contentWindow && e.data?.ccChk === nonce) end(e.data.r); };
    addEventListener('message', h); const t = setTimeout(() => end('Nothing answered. Check your JavaScript for errors or endless loops.'), 4000);
    f.srcdoc = pgDoc(PG.html, PG.css, PG.js).replace(/<\/body><\/html>$/, chk + '</body></html>'); document.body.append(f);
  });
}
Object.assign(acts, {
  chstart: d => chStart(d.id),
  chcheck: async () => {
    const c = CH.find(x => x.id === PG.chal); if (!c) return; const res = $('#chres'); if (res) res.innerHTML = '<span class="text-secondary">Checking…</span>';
    const r = await chRun(c);
    if (r === true) {
      const m = doneMap(), first = !m[c.id]; m[c.id] = Date.now(); lsSet('cc_done', m); bumpStreak(); sb.from('challenge_solves').insert({ user_id: me.id, challenge_id: c.id }).then(() => { }, () => { });
      const nxt = CH.find(x => !m[x.id]);
      chBar(`<div class="ok">Solved! ${first ? 'First time. ' : ''}${doneCount()} of ${CH.length} done.</div>${nxt ? `<button class="btn btn-sm btn-outline-primary mt-1" data-act="chstart" data-id="${nxt.id}">Next: ${esc(nxt.t)}</button>` : '<div class="small">You solved them all. New badge unlocked.</div>'}`);
    } else if ($('#chres')) $('#chres').innerHTML = `<div class="bad">Not yet: ${esc(r)}</div>`;
  },
  chhint: () => { const c = CH.find(x => x.id === PG.chal); if (c && $('#chres')) $('#chres').innerHTML = `<div class="small">Hint: <code>${esc(c.hint)}</code></div>`; },
  chquit: () => { PG.chal = null; chBar(); }
});

// ---------- version history for the Playground (on this device) ----------
const histAll = () => lsGet('cc_pg_hist', {});
function histSnap(note) {
  try {
    if (!PG.html && !PG.css && !PG.js) return; const all = histAll(), k = PG.id || 'draft', L = all[k] || [], s = { at: Date.now(), note, html: PG.html, css: PG.css, js: PG.js };
    if (L[0] && L[0].html === s.html && L[0].css === s.css && L[0].js === s.js) return;
    L.unshift(s); all[k] = L.slice(0, 10); const ks = Object.keys(all); if (ks.length > 25) delete all[ks[0]]; lsSet('cc_pg_hist', all);
  } catch { }
}
function histPanel() {
  const p = $('#pghist'); if (!p) return; const L = histAll()[PG.id || 'draft'] || [];
  p.innerHTML = `<div class="d-flex justify-content-between align-items-center mb-2"><b>Version history</b><button class="btn btn-sm btn-outline-secondary" data-act="histsnap">Save a version now</button></div>` + (L.length ? L.map((s, i) => `<div class="d-flex justify-content-between align-items-center gap-2 py-1 border-bottom"><div class="small"><b>${esc(s.note)}</b> · ${ago(s.at)} · ${(s.html.length + s.css.length + s.js.length).toLocaleString()} characters</div><span class="d-flex gap-1"><button class="btn btn-sm btn-outline-primary" data-act="histrestore" data-i="${i}">Restore</button><button class="btn btn-sm btn-outline-secondary" data-act="histdel" data-i="${i}">Delete</button></span></div>`).join('') : '<div class="small text-secondary">No versions yet. A version is kept each time you press Save, before you load a template, and before a challenge. The last 10 are kept on this device.</div>');
}
Object.assign(acts, {
  pghist: () => { const p = $('#pghist'); if (!p) return; p.hidden = !p.hidden; if (!p.hidden) histPanel(); },
  histsnap: () => { histSnap('Saved by hand'); histPanel(); toast('Version saved'); },
  histrestore: d => { const s = (histAll()[PG.id || 'draft'] || [])[+d.i]; if (!s) return; histSnap('Before restore'); Object.assign(PG, { html: s.html, css: s.css, js: s.js }); pgSyncEditors(); pgRun(); colState(); histPanel(); toast('Version restored'); },
  histdel: d => { const all = histAll(), k = PG.id || 'draft'; (all[k] || []).splice(+d.i, 1); lsSet('cc_pg_hist', all); histPanel(); }
});

// ---------- badges on your profile ----------
const BADGES = [
  ['First post', '✍️', 'Share your first post', s => s.posts >= 1], ['Followed', '👥', 'Get 5 followers', s => s.followers >= 5], ['Loved', '💜', 'Get 10 likes on your posts', s => s.likes >= 10],
  ['On fire', '🔥', 'Reach a 7-day coding streak', () => streakInfo().best >= 7 || streakInfo().n >= 7], ['Solver', '🧩', 'Solve 3 challenges', () => doneCount() >= 3], ['Master', '🏆', 'Solve every challenge', () => doneCount() >= CH.length],
  ['Team coder', '🤝', 'Join or start a live session', () => !!lsGet('cc_collab', false)], ['Focused', '⏱️', 'Finish 4 focus sessions', () => lsGet('cc_focus_total', 0) >= 4]];
function badgesHtml(st) {
  const s = { posts: st?.posts || 0, followers: st?.followers || 0, likes: st?.likes || 0 }, got = BADGES.filter(b => b[3](s)), lock = BADGES.filter(b => !b[3](s));
  return `<section class="pfc pfsec"><h2>Badges <span class="small fmut">${got.length} of ${BADGES.length}</span></h2><div class="badges">${got.map(b => `<span class="bdg on" title="${esc(b[2])}">${b[1]} ${esc(b[0])}</span>`).join('')}${lock.map(b => `<span class="bdg" title="${esc(b[2])}">🔒 ${esc(b[0])}<small>${esc(b[2])}</small></span>`).join('')}</div><div class="small fmut mt-2">Streak, challenge and focus badges are counted on this device.</div></section>`;
}

// ---------- focus timer + cheat sheet (Tools tab) ----------
const TITLE0 = document.title, FOC = { mode: 'Focus', len: 1500, left: 1500, end: 0, run: false, iv: null };
const focFmt = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
function focPaint() { const e = $('#foc_t'); if (e) e.textContent = focFmt(FOC.left); const m = $('#foc_m'); if (m) m.textContent = FOC.mode + (FOC.run ? ' · running' : ' · paused'); const b = $('#foc_go'); if (b) b.textContent = FOC.run ? 'Pause' : 'Start'; const n = $('#foc_n'); if (n) n.textContent = (lsGet('cc_focus_day', { d: '', n: 0 }).d === dayKey() ? lsGet('cc_focus_day').n : 0); document.title = FOC.run ? focFmt(FOC.left) + ' · ' + FOC.mode : TITLE0; }
function focTick() { if (FOC.run) { FOC.left = Math.max(0, Math.round((FOC.end - Date.now()) / 1000)); if (!FOC.left) focDone(); } focPaint(); }
function focDone() {
  FOC.run = false; clearInterval(FOC.iv); FOC.iv = null; FOC.left = FOC.len;
  if (FOC.mode === 'Focus') { const d = lsGet('cc_focus_day', { d: '', n: 0 }), n = (d.d === dayKey() ? d.n : 0) + 1; lsSet('cc_focus_day', { d: dayKey(), n }); lsSet('cc_focus_total', lsGet('cc_focus_total', 0) + 1); bumpStreak(); }
  toast(FOC.mode === 'Focus' ? 'Focus session done. Take a break.' : 'Break over. Back to coding.'); sysNotify('CoderConnect', FOC.mode === 'Focus' ? 'Focus session done' : 'Break over', 'focus');
  try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.setValueAtTime(.15, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .6); o.start(); o.stop(c.currentTime + .6); } catch { }
  focPaint();
}
Object.assign(acts, {
  focgo: () => { if (FOC.run) { FOC.run = false; clearInterval(FOC.iv); FOC.iv = null; } else { FOC.run = true; FOC.end = Date.now() + FOC.left * 1000; clearInterval(FOC.iv); FOC.iv = setInterval(focTick, 1000); if ('Notification' in window && Notification.permission === 'default' && lsGet('cc_alerts', false)) Notification.requestPermission(); } focTick(); },
  focreset: () => { FOC.run = false; clearInterval(FOC.iv); FOC.iv = null; FOC.left = FOC.len; focPaint(); },
  focset: d => { FOC.mode = d.m; FOC.len = FOC.left = +d.min * 60; FOC.run = false; clearInterval(FOC.iv); FOC.iv = null; focPaint(); }
});
const CHEAT = [
  ['HTML', 'Link', '<a href="https://example.com">Text</a>'], ['HTML', 'Image', '<img src="photo.jpg" alt="Description">'], ['HTML', 'Form with input', '<form>\n  <input name="email" placeholder="Email">\n  <button>Send</button>\n</form>'], ['HTML', 'List', '<ul>\n  <li>One</li>\n  <li>Two</li>\n</ul>'], ['HTML', 'Table', '<table>\n  <tr><th>Name</th><th>Score</th></tr>\n  <tr><td>Ann</td><td>10</td></tr>\n</table>'],
  ['CSS', 'Centre with flexbox', 'display: flex;\nalign-items: center;\njustify-content: center;'], ['CSS', 'Grid with 3 columns', 'display: grid;\ngrid-template-columns: repeat(3, 1fr);\ngap: 12px;'], ['CSS', 'Round corners', 'border-radius: 12px;'], ['CSS', 'Shadow', 'box-shadow: 0 4px 14px rgba(0,0,0,.25);'], ['CSS', 'Hover effect', 'button:hover {\n  transform: scale(1.05);\n}'], ['CSS', 'Media query (phones)', '@media (max-width: 600px) {\n  .card { width: 100%; }\n}'], ['CSS', 'Gradient background', 'background: linear-gradient(135deg, #7c5cff, #f0529c);'], ['CSS', 'Transition', 'transition: all .25s ease;'], ['CSS', 'Animation', '@keyframes pulse {\n  50% { transform: scale(1.1); }\n}\n.dot { animation: pulse 1s infinite; }'], ['CSS', 'Variables', ':root { --main: #7c5cff; }\n.btn { background: var(--main); }'],
  ['JS', 'Select an element', 'const el = document.querySelector(".box");'], ['JS', 'Click event', 'el.addEventListener("click", () => {\n  console.log("clicked");\n});'], ['JS', 'Change text', 'el.textContent = "New text";'], ['JS', 'Toggle a class', 'el.classList.toggle("active");'], ['JS', 'Create an element', 'const li = document.createElement("li");\nli.textContent = "Item";\nlist.append(li);'], ['JS', 'Loop', 'for (let i = 0; i < 5; i++) {\n  console.log(i);\n}'], ['JS', 'Array map', 'const doubled = [1, 2, 3].map(n => n * 2);'], ['JS', 'Array filter', 'const big = [1, 5, 9].filter(n => n > 4);'], ['JS', 'Timer', 'setInterval(() => {\n  console.log("tick");\n}, 1000);'], ['JS', 'Save in localStorage', 'localStorage.setItem("name", "Ann");\nconst name = localStorage.getItem("name");'], ['JS', 'Fetch JSON', 'const res = await fetch(url);\nconst data = await res.json();'], ['JS', 'Random number 1 to 10', 'Math.floor(Math.random() * 10) + 1']];
function extraTool(t) {
  if (t === 'Focus') return `<div class="text-center"><div id="foc_t" class="foctime">${focFmt(FOC.left)}</div><div id="foc_m" class="small text-secondary mb-2"></div><div class="d-flex gap-2 justify-content-center flex-wrap mb-3"><button id="foc_go" class="btn btn-primary" data-act="focgo">Start</button><button class="btn btn-outline-secondary" data-act="focreset">Reset</button></div><div class="d-flex gap-1 justify-content-center flex-wrap"><button class="btn btn-sm btn-outline-primary" data-act="focset" data-m="Focus" data-min="25">Focus 25</button><button class="btn btn-sm btn-outline-primary" data-act="focset" data-m="Short break" data-min="5">Break 5</button><button class="btn btn-sm btn-outline-primary" data-act="focset" data-m="Long break" data-min="15">Break 15</button></div><div class="small text-secondary mt-3">Focus sessions finished today: <b id="foc_n">0</b>. The timer keeps running while you use other pages, and the time shows in the tab title.</div></div>${setTimeout(focPaint, 0) && ''}`;
  if (t === 'Cheats') return `<input id="ch_q" data-tin class="form-control mb-2" placeholder="Search, e.g. flex, click, grid" autocomplete="off" spellcheck="false"><div id="t_out"></div>`;
  return '';
}
function cheatUpdate() {
  const q = ($('#ch_q')?.value || '').toLowerCase().trim().split(/\s+/).filter(Boolean), L = CHEAT.filter(([c, t, k]) => q.every(w => (c + ' ' + t + ' ' + k).toLowerCase().includes(w)));
  toolOut('t_out', L.length ? L.map(([c, t, k]) => `<button type="button" class="cheat" data-act="tcopy" data-v="${esc(k)}"><b>${esc(t)}</b> <span class="chip">${c}</span><code>${esc(k)}</code></button>`).join('') + '<div class="small text-secondary">Tap an item to copy it.</div>' : '<div class="small text-secondary">Nothing matches.</div>');
}

// =====================================================================
// Round 7: console panel, tidy code, hashtags and mentions, post drafts, accessibility
// =====================================================================
const rich = t => esc(t)
  .replace(/(^|[\s(])#([A-Za-z][A-Za-z0-9_]{1,29})\b/g, '$1<button type="button" class="tagbtn" data-act="htag" data-t="$2">#$2</button>')
  .replace(/(^|[\s(])@([A-Za-z0-9_]{2,30})\b/g, '$1<button type="button" class="tagbtn" data-act="mention" data-u="$2">@$2</button>');
Object.assign(acts, {
  htag: d => { feedTag = d.t; feedMode = 'all'; homeTab = 'feed'; go('discover'); },
  tagclr: () => { feedTag = ''; vFeed(); },
  mention: async d => {
    const { data } = await sb.from('public_profiles').select('id').eq('username', String(d.u).toLowerCase()).maybeSingle();
    data?.id ? go('user', data.id) : toast('No developer with the username @' + d.u);
  },
  concl: () => conClear()
});
document.addEventListener('input', e => { const t = e.target; if (t.matches?.('textarea[name=body]') && t.form?.querySelector('#codebox')) lsSet('cc_postdraft', t.value.slice(0, 1000)); });

// ---------- tidy: re-indent code without changing what it does ----------
function tidyCss(s) {
  let out = '', depth = 0, par = 0, i = 0, line = '';
  const flush = () => { const t = line.trim(); if (t) out += '  '.repeat(depth) + t + '\n'; line = ''; };
  while (i < s.length) {
    const c = s[i];
    if (c === '/' && s[i + 1] === '*') { const j = s.indexOf('*/', i + 2), e = j < 0 ? s.length : j + 2, standalone = !line.trim(); line += s.slice(i, e); i = e; if (standalone) flush(); continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < s.length && s[j] !== c) { if (s[j] === '\\') j++; j++; } line += s.slice(i, j + 1); i = j + 1; continue; }
    if (c === '(') par++; else if (c === ')') par = Math.max(0, par - 1);
    if (!par && c === '{') { line = line.trim() + ' {'; flush(); depth++; i++; continue; }
    if (!par && c === '}') { flush(); depth = Math.max(0, depth - 1); line = '}'; flush(); if (!depth) out += '\n'; i++; continue; }
    if (!par && c === ';') { line += ';'; flush(); i++; continue; }
    if (/\s/.test(c)) { if (line && !/\s$/.test(line)) line += ' '; i++; continue; }
    line += c; i++;
  }
  flush(); return out.replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
function tidyJs(s) {
  const lines = s.replace(/\t/g, '  ').split('\n'), out = [], stack = []; let inBlock = false, inTpl = false;
  for (const raw of lines) {
    const wasRaw = inTpl || inBlock, t = raw.trim(), br = []; let i = 0;
    while (i < t.length) {
      const c = t[i], d = t[i + 1];
      if (inBlock) { if (c === '*' && d === '/') { inBlock = false; i += 2; continue; } i++; continue; }
      if (inTpl) { if (c === '\\') { i += 2; continue; } if (c === '`') inTpl = false; i++; continue; }
      if (c === '/' && d === '/') break; if (c === '/' && d === '*') { inBlock = true; i += 2; continue; }
      if (c === '"' || c === "'") { let j = i + 1; while (j < t.length && t[j] !== c) { if (t[j] === '\\') j++; j++; } i = j + 1; continue; }
      if (c === '`') { inTpl = true; i++; continue; }
      if ('{[('.includes(c)) br.push(1); else if ('}])'.includes(c)) br.push(-1);
      i++;
    }
    let lead = 0; if (!wasRaw) for (const ch of t) { if ('}])'.includes(ch)) lead++; else break; }
    const pop = n => { while (n > 0) { if (!stack.length) return false; const take = Math.min(n, stack[stack.length - 1]); stack[stack.length - 1] -= take; n -= take; if (!stack[stack.length - 1]) stack.pop(); } return true; };
    if (!pop(lead)) return null;
    out.push(wasRaw ? raw.replace(/\s+$/, '') : t ? '  '.repeat(stack.length) + t : '');
    let u = 0;
    for (let k = wasRaw ? 0 : lead; k < br.length; k++) { if (br[k] > 0) u++; else if (u > 0) u--; else if (!pop(1)) return null; }
    if (u > 0) stack.push(u);
  }
  return !stack.length && !inTpl && !inBlock ? out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n' : null;
}
function tidyHtml(s) {
  const VOID = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i, lines = s.split('\n'), out = []; let depth = 0, raw = null;
  for (const l of lines) {
    const t = l.trim();
    if (raw) { out.push(l.replace(/\s+$/, '')); if (new RegExp('</' + raw + '\\s*>', 'i').test(t)) { raw = null; depth = Math.max(0, depth - 1); } continue; }
    if (!t) { out.push(''); continue; }
    const lead = /^<\/\w/.test(t) ? 1 : 0; let opens = 0, closes = 0;
    for (const m of t.matchAll(/<(\/?)([A-Za-z][\w-]*)[^>]*?(\/?)>/g)) { if (m[1]) closes++; else if (!VOID.test(m[2]) && !m[3]) opens++; }
    const rm = /<(script|style|pre|textarea)\b[^>]*>(?![\s\S]*<\/\1\s*>)/i.exec(t);
    out.push('  '.repeat(Math.max(0, depth - lead)) + t); depth += opens - closes; if (depth < 0) return null; if (rm) { raw = rm[1]; }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}
Object.assign(acts, {
  pgtidy: () => {
    const k = PG.tab, src = PG[k]; if (!src.trim()) return toast('Nothing to tidy here');
    const r = k === 'css' ? tidyCss(src) : k === 'js' ? tidyJs(src) : tidyHtml(src);
    if (r == null) return toast('Could not tidy this safely. Check for a missing bracket.');
    if (r === src) return toast('Already tidy');
    histSnap('Before tidy'); PG[k] = r; pgSyncEditors(); pgRun(); colState(); toast('Tidied the ' + k.toUpperCase() + ' code. History has the old version.');
  }
});

// ---------- accessibility: give every field a name, bigger touch targets ----------
function a11yFix() {
  document.querySelectorAll('input:not([type=hidden]):not([aria-label]),textarea:not([aria-label]),select:not([aria-label])').forEach(e => {
    if (e.closest('label') || e.title || (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`))) return;
    const t = e.placeholder || e.name || e.id; if (t) e.setAttribute('aria-label', String(t).replace(/[_-]+/g, ' '));
  });
}
{ let t = null; new MutationObserver(() => { clearTimeout(t); t = setTimeout(a11yFix, 150); }).observe(document.body, { childList: true, subtree: true }); app.setAttribute('tabindex', '-1'); a11yFix(); }

// =====================================================================
// Round 8: owner dashboard, blocking, edit/pin posts, leaderboard (needs round6.sql)
// =====================================================================
var ADMIN = false;
async function adminInit() { try { const { data } = await sb.rpc('is_admin'); ADMIN = data === true; } catch { ADMIN = false; } }
const dt = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

async function pfExtras(p, own) {
  const bar = document.querySelector('.pfbtns'); if (!bar) return;
  if (own) {
    bar.insertAdjacentHTML('beforeend', '<button class="pill" data-act="blocked">Blocked people</button>' + (ADMIN ? '<button class="pill pri" data-act="admin">Owner dashboard</button>' : ''));
  } else {
    const { data } = await sb.from('blocks').select('blocked').eq('blocked', p.id).maybeSingle();
    if (!document.querySelector('.pfbtns')) return;
    bar.insertAdjacentHTML('beforeend', `<button class="pill" data-act="${data ? 'unblock' : 'block'}" data-id="${p.id}">${data ? 'Unblock' : 'Block'}</button>`);
  }
  let pin = own ? profile.pinned_post : (await sb.from('profile_pins').select('pinned_post').eq('id', p.id).maybeSingle()).data?.pinned_post;
  if (!pin) return;
  const h = await loadPosts(q => q.eq('id', pin)).catch(() => ''); const el = $('#pfposts'); if (!h || !el) return;
  el.insertAdjacentHTML('afterbegin', '<div class="small fmut mb-1">📌 Pinned post</div>' + h.replace(/data-post="/, 'data-pinned="1" data-post="'));
  // the same post appears again in the list below: remove the second copy
  const all = el.querySelectorAll(`[data-post="${pin}"]`); if (all.length > 1) all[all.length - 1].remove();
  hydrateImgs();
}

async function openBlocked() {
  const box = $('#legalB'); $('#legalT').textContent = 'Blocked people'; box.innerHTML = '<div class="sk"></div>';
  bootstrap.Modal.getOrCreateInstance($('#legal')).show();
  const { data, error } = await sb.from('blocks').select('blocked,created_at').order('created_at', { ascending: false });
  if (error) { box.innerHTML = '<div class="empty">Could not load. Run round6.sql first.</div>'; return; }
  const names = await nameMap((data || []).map(x => x.blocked));
  box.innerHTML = (data || []).length ? data.map(x => `<div class="nitem"><div><b>${esc(names[x.blocked]?.name || 'Developer')}</b><div class="small fmut">Blocked ${ago(x.created_at)}</div></div><button class="btn btn-sm btn-outline-primary" data-act="unblock" data-id="${x.blocked}" data-reopen="1">Unblock</button></div>`).join('')
    : '<div class="empty">You have not blocked anyone. Open a profile and tap Block to stop someone seeing your posts or contacting you.</div>';
}

async function openAdmin() {
  const box = $('#legalB'); $('#legalT').textContent = 'Owner dashboard'; box.innerHTML = '<div class="sk"></div><div class="sk"></div>';
  bootstrap.Modal.getOrCreateInstance($('#legal')).show();
  const [a, r, m] = await Promise.all([sb.rpc('admin_stats'), sb.rpc('admin_reports'), sb.rpc('admin_muted')]);
  if (a.error) { box.innerHTML = '<div class="empty">Not available. Run round6.sql and add yourself as owner (see the comments in that file).</div>'; return; }
  const s = a.data, mt = s.maintenance || {}, tile = (n, l) => `<div class="cardx text-center m-0 p-2"><div class="h5 m-0">${kfmt(n)}</div><div class="small fmut">${l}</div></div>`;
  box.innerHTML = `<div class="d-grid gap-2 mb-3" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr))">${tile(s.users, 'People')}${tile(s.new_users_7d, 'New this week')}${tile(s.posts_24h, 'Posts today')}${tile(s.comments_24h, 'Comments today')}${tile(s.messages_24h, 'Messages today')}${tile(s.open_reports, 'Open reports')}${tile(s.hidden_posts, 'Hidden posts')}${tile(s.muted_now, 'Muted now')}</div>
  <h3 class="h6">Reports</h3>${(r.data || []).length ? r.data.map(x => `<div class="cardx"><div class="small fmut">${esc(x.kind)} reported by ${esc(x.reporter_name || 'someone')} · ${dt(x.created_at)}</div><div><b>${esc(x.target_name || 'Unknown')}</b>${x.hidden ? ' <span class="chip">hidden</span>' : ''}</div>${x.preview ? `<div class="small mb-1">${esc(x.preview)}</div>` : ''}<div class="d-flex flex-wrap gap-1">
    ${x.kind === 'post' && !x.hidden ? `<button class="btn btn-sm btn-outline-danger" data-act="adm" data-id="${x.id}" data-a="hide">Hide post</button>` : ''}<button class="btn btn-sm btn-outline-warning" data-act="adm" data-id="${x.id}" data-a="mute1d">Mute 1 day</button><button class="btn btn-sm btn-outline-warning" data-act="adm" data-id="${x.id}" data-a="mute7d">Mute 7 days</button><button class="btn btn-sm btn-outline-secondary" data-act="adm" data-id="${x.id}" data-a="dismiss">Dismiss</button>${x.target ? `<button class="btn btn-sm btn-outline-primary" data-act="user" data-id="${x.target}" data-close="1">Profile</button>` : ''}</div></div>`).join('') : '<div class="empty">No open reports.</div>'}
  <h3 class="h6 mt-3">Muted people</h3>${(m.data || []).length ? m.data.map(x => `<div class="nitem"><div><b>${esc(x.name || 'Developer')}</b><div class="small fmut">until ${dt(x.muted_until)}</div></div><button class="btn btn-sm btn-outline-primary" data-act="admunmute" data-id="${x.user_id}">Unmute</button></div>`).join('') : '<div class="small fmut">Nobody is muted.</div>'}
  <h3 class="h6 mt-3">Maintenance mode</h3><div class="cardx mtadm ${mt.on ? 'on' : ''}"><div class="d-flex align-items-center justify-content-between gap-2"><div><b>${mt.on ? 'Maintenance is ON' : 'App is open for everyone'}</b><div class="small fmut">${mt.on ? 'Everyone except you sees the upgrade page.' : 'Turn on to show everyone else the upgrade page. You keep full access.'}</div></div><button class="btn ${mt.on ? 'btn-success' : 'btn-primary'}" data-act="admmaint" data-on="${mt.on ? 0 : 1}">${mt.on ? 'Turn off' : 'Turn on'}</button></div>
  <input id="mtmsg" class="form-control mt-2" maxlength="200" placeholder="Message shown to people" value="${esc(mt.msg || '')}"><div class="d-flex flex-wrap gap-1 mt-2">${['Back in 15 minutes', 'Back in about an hour', 'Back tonight', 'Back tomorrow'].map(t => `<button type="button" class="chip" data-act="mtpre" data-t="${t}">${t}</button>`).join('')}</div></div>
  <div class="small text-secondary mt-3">Reports include the reported text, so only you can see them. Muting stops a person posting, commenting and messaging until the time ends.</div>`;
}

Object.assign(acts, {
  admin: () => openAdmin(), blocked: () => openBlocked(),
  adm: async d => { const { error } = await sb.rpc('admin_act', { _report: +d.id, _action: d.a }); error ? fail(error, 'Could not do that') : (toast('Done'), openAdmin()); },
  admunmute: async d => { const { error } = await sb.rpc('admin_unmute', { _user: d.id }); error ? fail(error) : openAdmin(); },
  admmaint: async d => { const { error } = await sb.rpc('admin_maintenance', { _on: d.on === '1', _msg: $('#mtmsg')?.value || '' }); error ? fail(error) : (toast(d.on === '1' ? 'Maintenance is ON' : 'Maintenance is off'), openAdmin()); },
  block: async d => { if (!confirm('Block this person? You will no longer see each other\'s posts, and they cannot message you. Any friendship or follow between you ends.')) return; const { error } = await sb.rpc('block_user', { _who: d.id }); error ? fail(error, 'Could not block') : (toast('Blocked'), go('user', d.id)); },
  unblock: async d => { const { error } = await sb.rpc('unblock_user', { _who: d.id }); if (error) return fail(error); toast('Unblocked'); d.reopen ? openBlocked() : go('user', d.id); },
  ppin: async d => {
    const un = profile.pinned_post === d.id, { error } = await sb.from('profiles').update({ pinned_post: un ? null : d.id }).eq('id', me.id);
    if (error) return fail(error, 'Could not pin'); profile.pinned_post = un ? null : d.id; toast(un ? 'Unpinned' : 'Pinned to your profile'); go(view, view === 'post' ? d.id : undefined);
  },
  pedit: d => {
    const card = document.querySelector(`[data-post="${d.id}"]`), body = card?.querySelector('.fbody'); if (!card) return;
    const txt = card.dataset.raw ?? '';
    const box = document.createElement('div'); box.className = 'pedit mb-2';
    box.innerHTML = `<textarea class="form-control mb-1" rows="3" maxlength="2000">${esc(txt)}</textarea><div class="d-flex gap-1"><button class="btn btn-sm btn-primary" data-act="peditsave" data-id="${d.id}">Save</button><button class="btn btn-sm btn-outline-secondary" data-act="peditcancel" data-id="${d.id}">Cancel</button></div>`;
    body ? (body.hidden = true, body.after(box)) : card.querySelector('.d-flex.justify-content-between').after(box); box.querySelector('textarea').focus();
  },
  peditcancel: d => { const card = document.querySelector(`[data-post="${d.id}"]`); card?.querySelector('.pedit')?.remove(); const b = card?.querySelector('.fbody'); if (b) b.hidden = false; },
  peditsave: async d => {
    const card = document.querySelector(`[data-post="${d.id}"]`), v = card?.querySelector('.pedit textarea')?.value.trim() ?? '';
    if (!v && !CODE[d.id] && !card.querySelector('.postimg')) return toast('A post cannot be empty');
    const { data, error } = await sb.from('feed_posts').update({ body: v }).eq('id', d.id).select('body');
    if (error || !data?.length) return fail(error, 'Could not save the edit');
    card.dataset.raw = v; card.querySelector('.pedit')?.remove(); let b = card.querySelector('.fbody');
    if (!b) { b = document.createElement('div'); b.className = 'fbody'; card.querySelector('.d-flex.justify-content-between').after(b); }
    b.innerHTML = rich(v); b.hidden = false; const m = card.querySelector('.fmut'); if (m && !/edited/.test(m.textContent)) m.textContent += ' · edited'; toast('Post updated');
  }
});

// ---------- challenge leaderboard ----------
let LBD = { mode: 'all', who: 'all' };
async function syncSolves() {
  if (lsGet('cc_lb_synced_' + me.id, false)) return;
  const ids = Object.keys(doneMap()); if (!ids.length) return;
  const { error } = await sb.from('challenge_solves').upsert(ids.map(id => ({ user_id: me.id, challenge_id: id })), { onConflict: 'user_id,challenge_id', ignoreDuplicates: true });
  if (!error) lsSet('cc_lb_synced_' + me.id, true);
}
async function lbHtml() {
  let q = sb.from(LBD.mode === 'week' ? 'challenge_board_week' : 'challenge_board').select('id,name,avatar_url,solves').order('solves', { ascending: false }).limit(20);
  if (LBD.who === 'friends') {
    const { data: f } = await sb.from('friendships').select('requester,addressee').eq('status', 'accepted').or(`requester.eq.${me.id},addressee.eq.${me.id}`);
    q = q.in('id', [me.id, ...(f || []).map(x => x.requester === me.id ? x.addressee : x.requester)]);
  }
  const { data, error } = await q; if (error) return '<div class="small fmut">The leaderboard needs round6.sql.</div>';
  return (data || []).length ? data.map((x, i) => `<div class="nitem" role="button" data-act="user" data-id="${x.id}" data-close="1"><div><b>${i + 1}.</b> ${esc(x.name || 'Developer')}${x.id === me.id ? ' (you)' : ''}</div><b>${x.solves}</b></div>`).join('') : '<div class="small fmut">Nobody here yet. Solve a challenge to get on the board.</div>';
}
async function lbRender() {
  const el = $('#lbbox'); if (!el) return;
  el.innerHTML = `<div class="seg mb-2"><button data-act="lbset" data-k="who" data-v="all" class="${LBD.who === 'all' ? 'on' : ''}">Everyone</button><button data-act="lbset" data-k="who" data-v="friends" class="${LBD.who === 'friends' ? 'on' : ''}">Friends</button><button data-act="lbset" data-k="mode" data-v="week" class="${LBD.mode === 'week' ? 'on' : ''}">This week</button><button data-act="lbset" data-k="mode" data-v="all" class="${LBD.mode === 'all' ? 'on' : ''}">All time</button></div><div id="lbrows"><div class="sk"></div></div><div class="small text-secondary mt-1">Challenges are checked on your own device, so this board runs on trust.</div>`;
  const h = await lbHtml(); const r = $('#lbrows'); if (r) r.innerHTML = h;
}
const _user = acts.user; acts.user = d => { try { bootstrap.Modal.getInstance($('#legal'))?.hide(); } catch { } _user(d); };
Object.assign(acts, { lbset: d => { LBD[d.k] = d.v; lbRender(); } });
const _pgLearn = pgLearn;
pgLearn = function () { _pgLearn(); $('#pgbody')?.insertAdjacentHTML('beforeend', '<h3 class="h6 mt-3">Leaderboard</h3><div id="lbbox"></div>'); syncSolves().finally(lbRender); };

// =====================================================================
// Round 9: app-style shell (menu sheet, Back button, editor that fills the screen, offline bar)
// =====================================================================
const zf = () => parseFloat(document.documentElement.style.zoom) || 1;
function fitEditor() {
  const ed = document.querySelector('[data-pgcode]:not([hidden])'); if (!ed || view !== 'play') return;
  const z = zf(), small = innerWidth / z <= 700; if (!small) { ed.style.height = ''; return; }
  const hd = document.querySelector('header')?.offsetHeight || 60, nav = document.getElementById('nav')?.offsetHeight || 60, tabs = (document.getElementById('pgtabs')?.offsetHeight || 50) + 12;
  const h = Math.max(220, Math.floor(innerHeight / z - hd - nav - tabs - 58 - 10)); ed.style.height = h + 'px'; ed.style.minHeight = '0';
}
['resize', 'orientationchange'].forEach(e => addEventListener(e, () => setTimeout(fitEditor, 120)));
if (window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(fitEditor, 60));
document.addEventListener('input', e => { if (e.target.matches?.('[data-pgcode]')) fitEditor(); });
new MutationObserver(() => { if (view === 'play') requestAnimationFrame(fitEditor); }).observe(document.getElementById('app'), { childList: true, subtree: false });

// Back button: every page you open is one step; Back at Home asks you to press again before leaving the app
const _go = go; let navBack = false, navDepth = 0, exitArmed = 0, histReady = false;
go = function (v, arg) {
  if (!navBack && me && histReady && !EMB) { try { history.pushState({ v, arg, d: ++navDepth }, ''); } catch { } }
  navBack = false; _go(v, arg);
};
function histInit() {
  if (EMB) return;   // needs a tap first: phones ignore history entries added without one
  if (histReady) return; histReady = true;
  try { history.replaceState({ root: 1 }, ''); history.pushState({ v: view || 'discover', d: ++navDepth }, ''); } catch { }
}
addEventListener('pointerdown', histInit, { once: true, capture: true });
addEventListener('keydown', histInit, { once: true, capture: true });
addEventListener('popstate', e => {
  if (!me) return; histInit();
  const m = document.getElementById('legal'), cm = document.getElementById('cmdk');
  const reArm = () => { try { history.pushState({ v: view, d: ++navDepth }, ''); } catch { } };
  if (m?.classList.contains('show')) { try { bootstrap.Modal.getOrCreateInstance(m).hide(); } catch { } return reArm(); }
  if (cm && !cm.hidden && cm.isConnected) { try { closeCmd(); } catch { } return reArm(); }
  const st = e.state;
  if (st && st.v) { navBack = true; return _go(st.v, st.arg); }
  // reached the bottom of the stack (Home): ask before leaving
  if (Date.now() - exitArmed < 2500) { exitArmed = 0; try { history.back(); } catch { } return; }
  if (view !== 'discover') { navBack = true; _go('discover'); reArm(); return; }
  exitArmed = Date.now(); toast('Press Back again to leave the app'); reArm();
});

// Menu sheet (phones show one ⋯ button instead of three text buttons)
function openMenu() {
  const dark = document.documentElement.getAttribute('data-ui') !== 'light', snd = !!window.fxSoundOn?.();
  const groups = [
    ['You', [
      ['⚙️', 'Settings', 'Text size, motion, receipts', () => openSettings()],
      ['🔔', 'Notifications', 'Phone alerts and history', () => openNotifs()],
      ['🔖', 'Saved posts', 'Posts you bookmarked', () => acts.savedgo?.()],
      ['🚫', 'Blocked people', 'Manage who you blocked', () => openBlocked()]]],
    ['Tools', [
      ['🔍', 'Search and commands', 'Find people, posts and actions', () => openCmd()],
      ['📌', 'My snippets', 'Your saved code library', () => openSnippets()],
      ['🛠️', 'Developer tools', 'Colour, hash, regex and more', () => { PG.s = 'tools'; go('play'); }],
      ['⌨️', 'Keyboard shortcuts', 'For computers', () => showShortcuts()]]],
    ['App', [
      [dark ? '🌙' : '☀️', dark ? 'Theme: Dark' : 'Theme: Light', 'Tap to switch', () => acts.theme?.({})],
      [snd ? '🔊' : '🔇', snd ? 'Sound: On' : 'Sound: Off', 'Tap to switch', () => toast(window.fxToggleSound?.() ? 'Sound on' : 'Sound off')],
      ['📲', 'Install app', 'Add to your home screen', () => installApp()],
      ['🔄', 'Check for updates', 'You have v' + APP_VERSION, () => checkVersion(true)],
      ...(ADMIN ? [['👑', 'Owner dashboard', 'Maintenance and reports', () => openAdmin()]] : [])]]
  ];
  const flat = []; let h = '';
  const p = profile || {}, nm = p.is_anonymous ? (p.anon_alias || 'Anonymous dev') : (p.display_name || p.username || 'You');
  h += `<button type="button" class="menuhead" data-mi="${flat.length}">${avatar(nm, p.avatar_url)}<span><b>${esc(nm)}</b><small>${p.username ? '@' + esc(p.username) + ' · ' : ''}View your profile</small></span><i aria-hidden="true">›</i></button>`; flat.push(() => go('profile'));
  groups.forEach(([t, list]) => {
    h += `<div class="menusec">${t}</div><div class="menugrp">` + list.map(([ic, n, sub, fn]) => { h += ''; const i = flat.length; flat.push(fn); return `<button type="button" class="menurow" data-mi="${i}"><span class="mi" aria-hidden="true">${ic}</span><span class="mt"><b>${esc(n)}</b><small>${esc(sub)}</small></span><i aria-hidden="true">›</i></button>`; }).join('') + '</div>';
  });
  h += `<div class="menugrp mt-3"><button type="button" class="menurow danger" data-mi="${flat.length}"><span class="mi" aria-hidden="true">🚪</span><span class="mt"><b>Sign out</b></span></button></div>`; flat.push(() => acts.logout?.({}));
  $('#legalT').textContent = 'Menu';
  const box = $('#legalB'); box.innerHTML = h;
  box.onclick = e => { const b = e.target.closest('[data-mi]'); if (!b) return; box.onclick = null; try { bootstrap.Modal.getOrCreateInstance($('#legal')).hide(); } catch { } setTimeout(flat[+b.dataset.mi], 250); };
  bootstrap.Modal.getOrCreateInstance($('#legal')).show();
}
acts.menu = openMenu; acts.update = () => checkVersion(true);

// Offline bar
(function () {
  const bar = document.createElement('div'); bar.id = 'offbar'; bar.setAttribute('role', 'status'); bar.hidden = true; bar.textContent = 'You are offline. Changes will not save until you reconnect.'; document.body.append(bar);
  const up = () => { bar.hidden = navigator.onLine; }; addEventListener('online', up); addEventListener('offline', up); up();
})();

// =====================================================================
// Round 13: seven new tools, saved-while-offline messages, "Start here" guide, shortcuts
// =====================================================================
TOOLS.splice(6, 0, 'Contrast', 'Hash', 'Make', 'Time', 'Text', 'URL', 'Shadow');
const lum = h => { const [r, g, b] = hex2rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const cRatio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const hexOk = h => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test((h || '').trim());
const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const LOREM = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat'.split(' ');
const outBox = (id, v, label) => `<div class="mb-2"><div class="small text-secondary">${label}</div><button type="button" class="cheat" data-act="tcopy" data-v="${esc(v)}"><code>${esc(v)}</code></button></div>`;
const _extraTool = extraTool;
extraTool = function (t) {
  if (t === 'Contrast') return `<div class="row g-2 mb-2"><div class="col-6"><label class="small">Text colour<input type="color" id="k_a" data-tin class="form-control form-control-color w-100" value="#10201f"></label></div><div class="col-6"><label class="small">Background<input type="color" id="k_b" data-tin class="form-control form-control-color w-100" value="#f3f0e7"></label></div></div><div id="t_out"></div>`;
  if (t === 'Hash') return `<div class="small text-secondary mb-2">Fingerprints of any text (SHA). Nothing leaves your device.</div>${TA('h_in', 4, 'Type or paste text')}<div id="t_out" class="mt-2"></div>`;
  if (t === 'Make') return `<div class="d-flex gap-1 flex-wrap mb-2"><button class="btn btn-sm btn-primary" data-act="tmake" data-m="uuid">New UUID</button><button class="btn btn-sm btn-outline-primary" data-act="tmake" data-m="pass">Strong password</button><button class="btn btn-sm btn-outline-primary" data-act="tmake" data-m="lorem">Sample text</button><button class="btn btn-sm btn-outline-primary" data-act="tmake" data-m="color">Random colour</button></div><label class="small d-block mb-2">Length <input type="range" id="m_len" min="8" max="64" value="20" class="form-range d-inline-block align-middle" style="width:60%"> <span id="m_lv">20</span></label><div id="t_out"><span class="text-secondary">Pick one above.</span></div>`;
  if (t === 'Time') return `<div class="d-flex gap-2 mb-2"><input id="tm_in" data-tin class="form-control" placeholder="Unix time or a date, e.g. 1760000000 or 2026-12-25 10:00" spellcheck="false"><button class="btn btn-outline-primary" data-act="tnow">Now</button></div><div id="t_out"></div>`;
  if (t === 'Text') return `${TA('x_in', 7, 'Paste or type text')}<div class="d-flex gap-1 flex-wrap my-2">${[['upper', 'UPPER'], ['lower', 'lower'], ['title', 'Title Case'], ['slug', 'url-slug'], ['camel', 'camelCase'], ['snake', 'snake_case'], ['sort', 'Sort lines'], ['uniq', 'Remove duplicates'], ['rev', 'Reverse lines'], ['trim', 'Trim spaces']].map(([m, n]) => `<button class="btn btn-sm btn-outline-primary" data-act="ttext" data-m="${m}">${n}</button>`).join('')}<button class="btn btn-sm btn-primary" data-act="tcopy" data-from="x_in">Copy</button></div><div id="t_out"></div>`;
  if (t === 'URL') return `${TA('u_in', 3, 'https://example.com/path?name=Ada%20L&lang=js')}<div class="d-flex gap-1 flex-wrap my-2"><button class="btn btn-sm btn-primary" data-act="turl" data-m="enc">Encode</button><button class="btn btn-sm btn-outline-primary" data-act="turl" data-m="dec">Decode</button></div><div id="t_out"></div>`;
  if (t === 'Shadow') return `<div class="row g-2 mb-2">${[['s_x', 'Across', -50, 50, 6], ['s_y', 'Down', -50, 50, 10], ['s_b', 'Blur', 0, 100, 24], ['s_s', 'Spread', -30, 30, 0], ['s_o', 'Strength %', 0, 100, 30]].map(([i, n, a, b, v]) => `<div class="col-6"><label class="small">${n}<input type="range" id="${i}" data-tin min="${a}" max="${b}" value="${v}" class="form-range"></label></div>`).join('')}<div class="col-6"><label class="small">Colour<input type="color" id="s_c" data-tin class="form-control form-control-color w-100" value="#000000"></label></div></div><div id="s_prev" style="height:110px;border-radius:14px;background:var(--s1);margin:14px 0"></div><div id="t_out"></div>`;
  return _extraTool(t);
};
const _toolUpdate = toolUpdate;
toolUpdate = function () {
  const g = id => document.getElementById(id), t = toolTab;
  if (t === 'Contrast') {
    const a = g('k_a')?.value, b = g('k_b')?.value; if (!a) return; const r = cRatio(a, b), p = x => r >= x ? '<span class="ok">Pass</span>' : '<span class="bad">Fail</span>';
    return toolOut('t_out', `<div class="rxres mb-2" style="background:${b};color:${a};font-size:1.1rem">Sample text: <b>The quick brown fox</b> <span style="font-size:1.6rem">Large text</span></div><div class="mb-1"><b>${r.toFixed(2)} : 1</b></div><div class="small">Normal text, AA (4.5): ${p(4.5)} · AAA (7): ${p(7)}</div><div class="small">Large text, AA (3): ${p(3)} · AAA (4.5): ${p(4.5)}</div><div class="small text-secondary mt-1">Aim for AA or better so everyone can read it.</div>`);
  }
  if (t === 'Hash') {
    const v = g('h_in')?.value ?? ''; if (!v) return toolOut('t_out', '<span class="text-secondary">Waiting for text…</span>');
    const my = v; Promise.all(['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map(async n => [n, [...new Uint8Array(await crypto.subtle.digest(n, new TextEncoder().encode(v)))].map(x => x.toString(16).padStart(2, '0')).join('')])).then(R => { if (g('h_in')?.value === my) toolOut('t_out', R.map(([n, h]) => outBox('', h, n)).join('') + '<div class="small text-secondary">Tap a result to copy. Hashes are not encryption and should not be used alone to store passwords.</div>'); }).catch(() => toolOut('t_out', '<span class="bad">Your browser cannot make hashes here.</span>'));
    return;
  }
  if (t === 'Time') {
    const v = (g('tm_in')?.value || '').trim(); if (!v) return toolOut('t_out', '<span class="text-secondary">Type a Unix time or a date, or tap Now.</span>');
    let d = /^-?\d+(\.\d+)?$/.test(v) ? new Date(Math.abs(+v) < 1e11 ? +v * 1000 : +v) : new Date(v); if (isNaN(d)) return toolOut('t_out', '<span class="bad">Could not read that date.</span>');
    const df = Math.round((d - Date.now()) / 1000), ab = Math.abs(df), rel = ab < 60 ? 'just now' : ab < 3600 ? Math.round(ab / 60) + ' minutes' : ab < 86400 ? Math.round(ab / 3600) + ' hours' : Math.round(ab / 86400) + ' days';
    return toolOut('t_out', outBox('', String(Math.floor(d / 1000)), 'Unix seconds') + outBox('', String(+d), 'Unix milliseconds') + outBox('', d.toISOString(), 'ISO (UTC)') + outBox('', d.toLocaleString(), 'Your local time') + `<div class="small text-secondary">${df === 0 ? 'Right now' : (df > 0 ? 'In ' : '') + rel + (df < 0 ? ' ago' : '')}</div>`);
  }
  if (t === 'Text') {
    const v = g('x_in')?.value ?? ''; const w = (v.match(/\S+/g) || []).length;
    return toolOut('t_out', `<div class="small"><b>${v.length}</b> characters · <b>${w}</b> words · <b>${v ? v.split('\n').length : 0}</b> lines · about <b>${Math.max(w ? 1 : 0, Math.round(w / 200))}</b> min to read</div>`);
  }
  if (t === 'URL') {
    const v = (g('u_in')?.value || '').trim(); if (!v) return toolOut('t_out', '<span class="text-secondary">Paste a link to take it apart.</span>');
    try { const u = new URL(v); return toolOut('t_out', `<div class="small">${[['Protocol', u.protocol], ['Host', u.host], ['Path', u.pathname], ['Hash', u.hash]].filter(x => x[1]).map(([k, x]) => `<div><span class="text-secondary">${k}</span> <code>${esc(x)}</code></div>`).join('')}${[...u.searchParams].map(([k, x]) => `<div><span class="text-secondary">?${esc(k)}</span> <code>${esc(x)}</code></div>`).join('')}</div>`); } catch { return toolOut('t_out', '<span class="text-secondary">Not a full link. You can still Encode or Decode it.</span>'); }
  }
  if (t === 'Shadow') {
    const f = i => g(i)?.value; if (!g('s_x')) return; const [r, gg, b] = hex2rgb(f('s_c')), css = `box-shadow: ${f('s_x')}px ${f('s_y')}px ${f('s_b')}px ${f('s_s')}px rgba(${r}, ${gg}, ${b}, ${(f('s_o') / 100).toFixed(2)});`;
    g('s_prev').style.cssText = 'height:110px;border-radius:14px;background:var(--s1);margin:14px 0;' + css;
    return toolOut('t_out', `<code>${esc(css)}</code> <button class="btn btn-sm btn-outline-secondary ms-1" data-act="tcopy" data-v="${esc(css)}">Copy</button>`);
  }
  return _toolUpdate();
};
const caseWords = v => v.replace(/([a-z])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean);
Object.assign(acts, {
  tmake: d => {
    const o = $('#t_out'); let v = '';
    if (d.m === 'uuid') v = crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
    else if (d.m === 'pass') { const n = +($('#m_len')?.value || 20), set = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*-_'; v = Array.from({ length: n }, () => set[rnd(set.length)]).join(''); }
    else if (d.m === 'lorem') { const n = Math.max(1, Math.round(+($('#m_len')?.value || 20) / 8)); v = Array.from({ length: n }, () => { const k = 7 + rnd(8), s = Array.from({ length: k }, () => LOREM[rnd(LOREM.length)]).join(' '); return s[0].toUpperCase() + s.slice(1) + '.'; }).join(' '); }
    else v = '#' + Array.from({ length: 3 }, () => rnd(256).toString(16).padStart(2, '0')).join('');
    o.innerHTML = outBox('', v, d.m === 'pass' ? 'Strong password (made on your device, tap to copy)' : 'Tap to copy') + (d.m === 'color' ? `<div class="rxres" style="background:${v};height:60px"></div>` : '');
  },
  tnow: () => { const i = $('#tm_in'); if (i) { i.value = String(Math.floor(Date.now() / 1000)); toolUpdate(); } },
  ttext: d => {
    const e = $('#x_in'); if (!e) return; const v = e.value, W = caseWords(v);
    const m = { upper: () => v.toUpperCase(), lower: () => v.toLowerCase(), title: () => v.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()), slug: () => v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), camel: () => W.map((x, i) => i ? x[0].toUpperCase() + x.slice(1).toLowerCase() : x.toLowerCase()).join(''), snake: () => W.map(x => x.toLowerCase()).join('_'), sort: () => v.split('\n').sort((a, b) => a.localeCompare(b)).join('\n'), uniq: () => [...new Set(v.split('\n'))].join('\n'), rev: () => v.split('\n').reverse().join('\n'), trim: () => v.split('\n').map(x => x.trim().replace(/\s+/g, ' ')).join('\n') }[d.m];
    if (m) { e.value = m(); toolUpdate(); }
  },
  turl: d => { const e = $('#u_in'); if (!e) return; try { e.value = d.m === 'enc' ? encodeURIComponent(e.value) : decodeURIComponent(e.value.replace(/\+/g, ' ')); } catch { toast('That text cannot be decoded'); } toolUpdate(); }
});
document.addEventListener('input', e => { if (e.target.id === 'm_len') { const v = $('#m_lv'); if (v) v.textContent = e.target.value; } });

// ---- messages written offline (or on a bad connection) are kept and sent later
const OBK = 'cc_outbox';
const obGet = () => { try { return JSON.parse(localStorage.getItem(OBK) || '[]'); } catch { return []; } };
const obSet = a => { try { localStorage.setItem(OBK, JSON.stringify(a.slice(-30))); } catch { } };
const netErr = e => !navigator.onLine || /failed to fetch|networkerror|load failed|network request/i.test(e?.message || String(e || ''));
forms.send = async f => {
  const body = f.body.value.trim(); if (!body) return;
  const keep = () => { obSet([...obGet(), { u: me.id, to: openChat, body, t: Date.now() }]); f.reset(); toast('Saved on your phone. It sends when you are back online.'); };
  if (!navigator.onLine) return keep();
  const rt = REPLY && REPLY.to === openChat ? REPLY.id : null;
  let { data, error } = await sb.from('messages').insert({ sender: me.id, recipient: openChat, body, ...(rt ? { reply_to: rt } : {}) }).select().single();
  if (error && rt && /reply_to/i.test(error.message || '')) ({ data, error } = await sb.from('messages').insert({ sender: me.id, recipient: openChat, body }).select().single());
  if (error) return netErr(error) ? keep() : fail(error, 'Message not sent');
  f.reset(); clearReply(); pushBubble(data);
};
let obBusy = false;
async function obFlush() {
  if (obBusy || !me || !navigator.onLine) return; const all = obGet(), mine = all.filter(x => x.u === me.id); if (!mine.length) return; obBusy = true;
  let sent = 0, left = all.filter(x => x.u !== me.id);
  for (let i = 0; i < mine.length; i++) {
    const x = mine[i]; const { error } = await sb.from('messages').insert({ sender: me.id, recipient: x.to, body: x.body });
    if (error && netErr(error)) { left = left.concat(mine.slice(i)); break; } if (!error) sent++;
  }
  obSet(left); obBusy = false; if (sent) toast(sent === 1 ? 'Your saved message was sent' : sent + ' saved messages were sent');
}
addEventListener('online', () => setTimeout(obFlush, 1200)); setInterval(obFlush, 60000); setTimeout(obFlush, 6000);
let netTold = 0;
addEventListener('unhandledrejection', e => { if (netErr(e.reason) && Date.now() - netTold > 15000) { netTold = Date.now(); toast('Connection problem. Check your internet and try again.'); } });

// ---- "Start here" guide on Home for new people
const STK = 'cc_start', stGet = () => { try { return JSON.parse(localStorage.getItem(STK) || '{}'); } catch { return {}; } };
const stMark = k => { const s = stGet(); if (s[k]) return; s[k] = 1; try { localStorage.setItem(STK, JSON.stringify(s)); } catch { } };
const ST_ITEMS = [['profile', 'Make your profile yours', () => go('edit')], ['friend', 'Find a friend', () => go('friends')], ['post', 'Share your first post', () => { stGo = 'post'; go('discover'); setTimeout(() => $('#home textarea, #home [name=body]')?.focus(), 500); }], ['play', 'Build something in the Playground', () => { PG.s = 'ed'; go('play'); }], ['tool', 'Try a developer tool', () => { PG.s = 'tools'; go('play'); }]];
let stGo = '', stSeen = 0, stGuideOpen = false;
new MutationObserver(() => { const v = document.documentElement.dataset.view; if (v === 'edit') stMark('profile'); if (v === 'friends') stMark('friend'); if (v === 'play') stMark('play'); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-view'] });
document.addEventListener('submit', e => { if (e.target.closest?.('[data-form=newpost]')) stMark('post'); }, true);
const _pgTools = pgTools; pgTools = function () { stMark('tool'); return _pgTools(); };
const _vFeedStart = vFeed;
vFeed = async function () {
  const r = await _vFeedStart.apply(this, arguments);
  try {
    const s = stGet(); if (s.hide || $('#startc')) return r; const done = ST_ITEMS.filter(x => s[x[0]]).length; if (done >= ST_ITEMS.length) return r;
    const box = document.createElement('section'); box.id = 'startc'; box.className = 'cardx startc';
    box.innerHTML = `<div class="d-flex justify-content-between align-items-start gap-2"><div><div class="sec">Start here</div><b>${done} of ${ST_ITEMS.length} done</b></div><button class="btn btn-sm btn-link text-reset" data-act="starthide" aria-label="Hide the guide">Hide</button></div><div class="stbar"><i style="width:${done / ST_ITEMS.length * 100}%"></i></div>${ST_ITEMS.map(([k, n], i) => `<button type="button" class="stitem ${s[k] ? 'done' : ''}" data-act="startgo" data-i="${i}"><span class="stck">${s[k] ? '✓' : ''}</span>${n}</button>`).join('')}`;
    if (!stSeen) { stSeen = (s.v || 0) + 1; try { const t = stGet(); t.v = stSeen; localStorage.setItem(STK, JSON.stringify(t)); } catch { } } if (stSeen > 2 && !stGuideOpen) box.classList.add('stmin');
    box.insertAdjacentHTML('afterbegin', '<button type="button" class="stsum" data-act="stguide" aria-label="Show the guide"><b>Start here</b> <span>' + done + ' of ' + ST_ITEMS.length + ' done</span> <i>Show ▾</i></button>');
    const h = $('#home'), anchor = h?.querySelector('.pkhero'); if (anchor) anchor.after(box); else h?.prepend(box);
  } catch { }
  return r;
};
Object.assign(acts, { stguide: () => { stGuideOpen = true; $('#startc')?.classList.remove('stmin'); }, starthide: () => { stMark('hide'); $('#startc')?.remove(); }, startgo: d => ST_ITEMS[+d.i]?.[2]() });
// shortcuts in the menu and the command palette
const TOOL_CMDS = () => [['Developer tools (all)', () => { PG.s = 'tools'; go('play'); }], ...['Contrast', 'Hash', 'Make', 'Time', 'Text', 'URL', 'Shadow'].map(t => ['Tool: ' + ({ Contrast: 'colour contrast checker', Hash: 'hash text (SHA)', Make: 'password / UUID / sample text', Time: 'Unix time converter', Text: 'text cleaner and counter', URL: 'link encoder and reader', Shadow: 'box-shadow maker' })[t], () => { toolTab = t; PG.s = 'tools'; go('play'); }])];

// =====================================================================
// Round 14: auto "load more" while scrolling, pull down to refresh, back-to-top
// =====================================================================
(() => {
  let io = null, seen = new WeakSet();
  const watch = () => {
    if (!('IntersectionObserver' in window)) return;
    io = io || new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting && !seen.has(en.target) && !en.target.disabled) { seen.add(en.target); en.target.click(); } }), { rootMargin: '300px' });
    document.querySelectorAll('[data-act=fmore],[data-act=devmore]').forEach(b => { if (!seen.has(b)) io.observe(b); });
  };
  new MutationObserver(() => watch()).observe(document.getElementById('app'), { childList: true, subtree: true }); watch();
  // pull down at the top of Home to refresh
  const ind = document.createElement('div'); ind.id = 'ptr'; ind.setAttribute('aria-hidden', 'true'); ind.textContent = '↓ Pull to refresh'; document.body.append(ind);
  let y0 = 0, pull = 0, on = false;
  addEventListener('touchstart', e => { on = view === 'discover' && scrollY <= 0 && e.touches.length === 1 && !e.target.closest('textarea,input,.modal,#legal,[data-pgcode]'); y0 = e.touches[0].clientY; pull = 0; }, { passive: true });
  addEventListener('touchmove', e => { if (!on) return; pull = e.touches[0].clientY - y0; if (pull > 8 && scrollY <= 0) { const k = Math.min(pull, 120); ind.style.transform = `translate(-50%, ${k - 40}px)`; ind.style.opacity = Math.min(1, k / 80); ind.textContent = pull > 80 ? 'Release to refresh' : '↓ Pull to refresh'; } }, { passive: true });
  addEventListener('touchend', () => { if (!on) return; on = false; const go2 = pull > 80; ind.style.transform = ''; ind.style.opacity = 0; pull = 0; if (go2) { toast('Refreshing…'); try { navigator.vibrate?.(8); } catch { } go('discover'); } }, { passive: true });
  // back to top after scrolling down
  const up = document.createElement('button'); up.id = 'totop'; up.type = 'button'; up.setAttribute('aria-label', 'Back to top'); up.textContent = '↑'; up.hidden = true; document.body.append(up);
  up.onclick = () => scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  let tk = 0; addEventListener('scroll', () => { if (tk) return; tk = requestAnimationFrame(() => { tk = 0; up.hidden = scrollY < 900 || !['discover', 'friends', 'communities', 'notifications'].includes(view); }); }, { passive: true });
})();

// =====================================================================
// Round 15: Instagram-style layout (posts, stories row, icon bar, profile header)
// =====================================================================
Object.assign(acts, {
  pmenu: d => { const c = document.querySelector(`[data-post="${CSS.escape(d.id)}"]`), m = c?.querySelector('.pmenu'); if (!m) return; m.hidden = !m.hidden; c.querySelector('.pmore')?.setAttribute('aria-expanded', String(!m.hidden)); }
});
document.addEventListener('click', e => { if (e.target.closest('[data-act=pmenu],.pmenu')) return; document.querySelectorAll('.pmenu:not([hidden])').forEach(m => { m.hidden = true; m.closest('.fpost')?.querySelector('.pmore')?.setAttribute('aria-expanded', 'false'); }); }, true);
const _vFeedIG = vFeed;
vFeed = async function () {
  const r = await _vFeedIG.apply(this, arguments);
  try {
    const h = $('#home'); if (!h || $('#stories')) return r;
    const box = document.createElement('div'); box.id = 'stories'; box.className = 'stories'; box.setAttribute('aria-label', 'People you follow');
    const mine = profile || {}; box.innerHTML = `<button type="button" class="stry me" data-act="nav" data-v="profile"><span class="sring add">${avatar(mine.display_name || mine.username || 'Me', mine.avatar_url)}<i>+</i></span><span class="sname">Your profile</span></button>`;
    h.prepend(box);
    const { data } = await sb.from('follows').select('followee').eq('follower', me.id).order('created_at', { ascending: false }).limit(14);
    const ids = (data || []).map(x => x.followee); if (!ids.length) return r;
    const names = await nameMap(ids);
    box.insertAdjacentHTML('beforeend', ids.map(id => { const n = names[id] || {}; return `<button type="button" class="stry" data-act="user" data-id="${id}"><span class="sring">${avatar(n.name, n.avatar_url)}</span><span class="sname">${esc((n.name || 'Developer').split(' ')[0])}</span></button>`; }).join(''));
  } catch { }
  return r;
};

// ---- double-tap a post picture to like it (heart burst); a single tap still opens the picture after a short wait
(() => {
  let timer = 0;
  document.addEventListener('click', e => {
    const img = e.target.closest('.fpost .postimg'); if (!img) return;
    if (img.__igpass) { img.__igpass = false; return; }
    e.stopPropagation(); e.preventDefault();
    if (timer) {
      clearTimeout(timer); timer = 0;
      const b = img.closest('.fpost').querySelector('[data-act=plike]'); if (b && b.dataset.liked !== '1') b.click();
      const h = document.createElement('div'); h.className = 'hburst'; h.textContent = '♥'; const w = img.parentElement, r = w.getBoundingClientRect(); h.style.left = (e.clientX - r.left) + 'px'; h.style.top = (e.clientY - r.top) + 'px';
      if (getComputedStyle(w).position === 'static') w.style.position = 'relative'; w.appendChild(h); setTimeout(() => h.remove(), 800);
      try { navigator.vibrate?.(10); } catch { } return;
    }
    const x = e.clientX, y = e.clientY;
    timer = setTimeout(() => { timer = 0; img.__igpass = true; img.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: x, clientY: y })); }, 280);
  }, true);
})();

// ---- profile posts: grid or list (like a photo profile)
(() => {
  const set = m => { document.documentElement.classList.toggle('pgrid', m === 'grid'); try { localStorage.setItem('cc_pgrid', m); } catch { } document.querySelectorAll('.gtog button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); };
  try { if (localStorage.getItem('cc_pgrid') === 'grid') document.documentElement.classList.add('pgrid'); } catch { }
  Object.assign(acts, { pgrid: d => set(d.m) });
  new MutationObserver(() => { const m = document.documentElement.classList.contains('pgrid') ? 'grid' : 'list'; document.querySelectorAll('.gtog button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); }).observe(document.getElementById('app'), { childList: true, subtree: true });
  document.addEventListener('click', e => { if (!document.documentElement.classList.contains('pgrid')) return; const f = e.target.closest('#pfposts .fpost'); if (!f) return; e.stopPropagation(); e.preventDefault(); go('post', f.dataset.post); }, true);
})();

// ---- Playground "More" menu closes after a choice or a tap outside
document.addEventListener('click', e => { document.querySelectorAll('details.pgmore[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.pgmorebox button')) d.open = false; }); }, true);

// =====================================================================
// Round 16: safety net, a page that fails to load shows a clear "Try again" instead of staying blank
// =====================================================================
(() => {
  const _go = go; let tok = 0, lastArg;
  const blank = () => { const t = app.innerText.trim(); return !t || /^Loading…?$/.test(t) || (!!app.querySelector('.sk') && t.length < 20 && !app.querySelector('.fpost,.cardx')); };
  const panel = () => { app.innerHTML = `<div class="empty"><div style="font-size:2rem" aria-hidden="true">📡</div><b>This page did not load</b><div class="small text-secondary my-1">Check your internet connection, then try again.</div><button class="btn btn-primary btn-sm mt-2" data-act="retrygo">Try again</button></div>`; };
  go = function (v, a) { const my = ++tok; lastArg = a; const r = _go.apply(this, arguments); setTimeout(() => { if (my === tok && !app.innerText.trim()) panel(); }, 3000); setTimeout(() => { if (my === tok && blank()) panel(); }, 10000); return r; };
  const soon = () => { const my = tok; setTimeout(() => { if (my === tok && blank()) panel(); }, 1500); };
  addEventListener('unhandledrejection', soon); addEventListener('error', soon);
  Object.assign(acts, { retrygo: () => go(view, lastArg) });
})();

// =====================================================================
// Round 17: "+" Create sheet and Search button in the header
// =====================================================================
function openCreate() {
  const focusComposer = () => { go('discover'); setTimeout(() => { const t = $('#home textarea[name=body], #home textarea'); if (t) { t.scrollIntoView({ block: 'center' }); t.focus(); } }, 700); };
  const items = [
    ['✍️  New post', focusComposer],
    ['💻  Share a code snippet', () => { focusComposer(); setTimeout(() => { const b = $('#codebox'); if (b && b.hidden) acts.ptogcode(); }, 1000); }],
    ['📊  Poll', () => acts.pollnew()],
    ['🧪  New project in the Playground', () => { PG.s = 'ed'; go('play'); }],
    ['🔍  Ask for a code review', () => { commTab = 'reviews'; go('communities'); }],
    ['👥  Start a group', () => { commTab = 'groups'; go('communities'); setTimeout(() => $('[data-form=newcomm] [name=name]')?.focus(), 700); }],
    ['🤝  Invite a friend to code together', () => go('friends')]];
  $('#legalT').textContent = 'Create';
  const box = $('#legalB'); box.innerHTML = items.map(([n], i) => `<button type="button" class="menuitem" data-mi="${i}">${esc(n)}</button>`).join('');
  box.onclick = e => { const b = e.target.closest('[data-mi]'); if (!b) return; box.onclick = null; try { bootstrap.Modal.getOrCreateInstance($('#legal')).hide(); } catch { } setTimeout(items[+b.dataset.mi][1], 250); };
  bootstrap.Modal.getOrCreateInstance($('#legal')).show();
}
Object.assign(acts, { create: openCreate, search: () => openCmd() });

// =====================================================================
// Round 18: no browser page menu on long press; message actions sheet; counts you can tap
// =====================================================================
document.addEventListener('contextmenu', e => {
  const t = e.target; if (!t?.closest) return;
  if (t.closest('input,textarea,select,[contenteditable=true],pre,code,.codeblk')) return;      // keep copy and paste where people type or read code
  const b = t.closest('.bub[data-mid]');
  if (b) {                                                  // long press on a message: our own small menu
    e.preventDefault(); const mine = b.classList.contains('me'), id = b.dataset.mid, img = b.querySelector('.chatimg');
    const clone = b.cloneNode(true); clone.querySelectorAll('small').forEach(x => x.remove()); const text = clone.textContent.trim();
    const items = [['Reply', () => setReply(id)], ...(text ? [['Copy message', async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Could not copy'); } }]] : []),
      ...(mine ? [['Delete message', () => acts.delmsg({ id, path: img?.dataset.full || '' })]] : [['Report message', () => acts.report({ id })]])];
    $('#legalT').textContent = 'Message'; const box = $('#legalB');
    box.innerHTML = `<div class="rxrow">${['❤️', '😂', '👍', '😮', '😢', '🔥'].map(e => `<button type="button" class="rxb" data-rx="${e}" aria-label="React ${e}">${e}</button>`).join('')}</div>` + items.map(([n], i) => `<button type="button" class="menuitem" data-mi="${i}">${esc(n)}</button>`).join('');
    box.onclick = ev => { const r = ev.target.closest('[data-rx]'); if (r) { box.onclick = null; try { bootstrap.Modal.getOrCreateInstance($('#legal')).hide(); } catch { } return acts.rxset({ mid: id, e: r.dataset.rx }); } const x = ev.target.closest('[data-mi]'); if (!x) return; box.onclick = null; try { bootstrap.Modal.getOrCreateInstance($('#legal')).hide(); } catch { } setTimeout(items[+x.dataset.mi][1], 250); };
    bootstrap.Modal.getOrCreateInstance($('#legal')).show(); return;
  }
  if (!getSelection()?.toString()) e.preventDefault();      // no "Back / Forward / Reload / Print" page menu inside the app
});
// Posts count: tap to jump to the posts
Object.assign(acts, { pfposts: () => { const el = $('#pfposts'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });

// =====================================================================
// Round 19: message inbox on the Friends page (last message, time, unread dot, newest first)
// =====================================================================
(() => {
  const K = 'cc_seen', get = () => { try { return JSON.parse(localStorage.getItem(K) || '{}'); } catch { return {}; } };
  const seen = id => { const o = get(); o[id] = new Date().toISOString(); try { localStorage.setItem(K, JSON.stringify(o)); } catch { } };
  const _vChat = vChat; vChat = async function (id) { seen(id); const r = await _vChat.apply(this, arguments); seen(id); return r; };
  const _push = pushBubble; pushBubble = function (m) { const r = _push.apply(this, arguments); if (view === 'chat' && openChat) seen(openChat); return r; };
  const short = (t, n) => { t = (t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  const when = iso => { const d = new Date(iso), n = new Date(); if (d.toDateString() === n.toDateString()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); const days = Math.floor((n - d) / 864e5); return days < 7 ? d.toLocaleDateString([], { weekday: 'short' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' }); };
  const _vFriends = vFriends;
  vFriends = async function () {
    const r = await _vFriends.apply(this, arguments);
    try {
      const rows = [...app.querySelectorAll('.irow')].filter(x => x.querySelector('[data-act=chat]')); if (!rows.length) return r;
      const q = cols => sb.from('messages').select(cols).or(`sender.eq.${me.id},recipient.eq.${me.id}`).order('created_at', { ascending: false }).limit(200);
      let { data, error: qe } = await q('sender,recipient,body,image_path,created_at,read_at'); if (qe) ({ data } = await q('sender,recipient,body,image_path,created_at'));
      const last = {}; (data || []).forEach(m => { const o = m.sender === me.id ? m.recipient : m.sender; if (!last[o]) last[o] = m; });
      const sn = get(); let unreadN = 0;
      rows.forEach(row => {
        const id = row.querySelector('[data-act=chat]').dataset.id, m = last[id], info = row.querySelector('[data-act=user] > div:last-child:not(.av)'); row._t = m ? +new Date(m.created_at) : 0;
        if (!m || !info) return;
        const mine = m.sender === me.id, un = !mine && !m.read_at && (!sn[id] || new Date(m.created_at) > new Date(sn[id]));   // read on any device counts as read
        const txt = m.image_path ? '📷 Photo' : (/^(\[?(collab|invite)|💻 Live coding invite)/i.test(m.body || '') ? '💻 Code invite' : short(m.body, 38));
        info.innerHTML = `<b>${info.querySelector('b')?.innerHTML || ''}</b><div class="small ${un ? 'fw-bold' : 'fmut'} inbprev">${mine ? 'You: ' : ''}${esc(txt)} · ${when(m.created_at)}</div>`;
        if (un) { unreadN++; row.classList.add('hasun'); row.querySelector('.av')?.classList.add('unav'); }
      });
      rows.sort((a, b) => b._t - a._t);
      const h = [...app.querySelectorAll('h3')].find(x => /^Friends/.test(x.textContent));
      if (h) { if (unreadN) h.innerHTML = `Friends <span class="badge text-bg-primary">${unreadN} new</span>`; let ref = h; rows.forEach(rw => { ref.after(rw); ref = rw; }); }
    } catch { }
    return r;
  };
})();

// =====================================================================
// Round 20: notifications grouped (New / Today / This week / Earlier) with a Follow back button
// =====================================================================
(() => {
  const _on = openNotifs;
  openNotifs = async function () {
    await _on.apply(this, arguments);
    try {
      const box = $('#legalB'), btns = [...box.querySelectorAll('.nitem')]; if (!btns.length) return;
      const now = Date.now(), grp = x => { if (!x.read) return 'New'; const d = (now - new Date(x.created_at)) / 864e5; return d < 1 ? 'Today' : d < 7 ? 'This week' : 'Earlier'; };
      let last = ''; btns.forEach(b => { const x = NOTE.items[+b.dataset.i]; if (!x) return; const g = grp(x); if (g !== last) { b.insertAdjacentHTML('beforebegin', `<div class="nhead">${g}</div>`); last = g; } });
      const fk = NOTE.items.filter(x => x.kind === 'follow' && x.actor); if (!fk.length) return;
      const { data } = await sb.from('follows').select('followee').eq('follower', me.id).in('followee', [...new Set(fk.map(x => x.actor))]); const have = new Set((data || []).map(r => r.followee));
      btns.forEach(b => { const x = NOTE.items[+b.dataset.i]; if (x?.kind === 'follow' && !have.has(x.actor)) b.insertAdjacentHTML('beforeend', `<span class="nfb" role="button" tabindex="0" data-act="nfollow" data-id="${x.actor}">Follow back</span>`); });
    } catch { }
  };
  Object.assign(acts, {
    nfollow: async d => {
      const el = document.querySelector(`.nfb[data-id="${CSS.escape(d.id)}"]`); if (el) { el.textContent = '…'; el.removeAttribute('data-act'); }
      const { error } = await sb.from('follows').insert({ follower: me.id, followee: d.id });
      if (error) { if (el) { el.textContent = 'Follow back'; el.dataset.act = 'nfollow'; } return fail(error, 'Could not follow'); }
      document.querySelectorAll(`.nfb[data-id="${CSS.escape(d.id)}"]`).forEach(e => { e.textContent = 'Following ✓'; e.classList.add('done'); e.removeAttribute('data-act'); }); toast('Following');
    }
  });
})();


// =====================================================================
// Round 21: Code Stories (24 hours). Needs round11.sql
// =====================================================================
const ST_BG = ['linear-gradient(135deg,#7C5CFF,#F0529C)', 'linear-gradient(135deg,#0f2027,#2c5364)', 'linear-gradient(135deg,#f5a623,#f0529C)', 'linear-gradient(135deg,#11998e,#38ef7d)', 'linear-gradient(135deg,#232526,#414345)', 'linear-gradient(135deg,#1d2b64,#f8cdda)', 'linear-gradient(135deg,#ee0979,#ff6a00)', 'linear-gradient(135deg,#3a1c71,#d76d77,#ffaf7b)'];
let STORIES = [];   // visible, unexpired stories (oldest first)
let STSEEN = new Set();
async function loadStories() {
  try {
    let r = await sb.from('stories').select('id,author,body,code,bg,created_at,audience').order('created_at', { ascending: true }).limit(200);
    if (r.error) r = await sb.from('stories').select('id,author,body,code,bg,created_at').order('created_at', { ascending: true }).limit(200);
    if (r.error) throw r.error; STORIES = r.data || [];
    if (STORIES.length) { const { data: v } = await sb.from('story_views').select('story_id').eq('viewer', me.id).in('story_id', STORIES.map(x => x.id)); STSEEN = new Set((v || []).map(x => x.story_id)); } else STSEEN = new Set();
  } catch { STORIES = []; }
}
function stGroups() {
  const g = {}; STORIES.forEach(s => (g[s.author] = g[s.author] || []).push(s)); return g;
}
function stRing(id, nm, url, label, extra) {
  return `<button type="button" class="stry${extra || ''}" data-act="stopen" data-id="${id}"><span class="sring${extra === ' seen' ? ' seen' : ''}">${avatar(nm, url)}</span><span class="sname">${esc(label)}</span></button>`;
}
async function renderStories() {
  const box = $('#stories'); if (!box) return;
  await loadStories();
  const g = stGroups(), mineS = g[me.id] || [], mp = profile || {};
  const olds = [...box.querySelectorAll('.stry[data-act=user]')].map(b => b.dataset.id);
  const ids = [...new Set([...Object.keys(g).filter(x => x !== me.id), ...olds])];
  const names = ids.length ? await nameMap(ids) : {};
  const unseen = a => (g[a] || []).some(s => !STSEEN.has(s.id));
  const withS = ids.filter(a => g[a]).sort((a, b) => unseen(b) - unseen(a));
  const noS = ids.filter(a => !g[a]);
  const me1 = `<span class="stry me"><button type="button" class="stybtn" data-act="${mineS.length ? 'stopen' : 'stnew'}" data-id="${me.id}" aria-label="${mineS.length ? 'View your story' : 'Add to your story'}"><span class="sring${mineS.length ? '' : ' add'}">${avatar(mp.display_name || mp.username || 'Me', mp.avatar_url)}</span></button>${mineS.length ? '' : '<i class="stplus">+</i>'}<span class="sname">Your story</span>${mineS.length ? '<button type="button" class="stadd" data-act="stnew" aria-label="Add another story">+</button>' : ''}</span>`;
  box.innerHTML = me1 +
    withS.map(a => { const n = names[a] || {}; return stRing(a, n.name, n.avatar_url, (n.name || 'Developer').split(' ')[0], unseen(a) ? '' : ' seen'); }).join('') +
    noS.map(a => { const n = names[a] || {}; return `<button type="button" class="stry" data-act="user" data-id="${a}"><span class="sring seen">${avatar(n.name, n.avatar_url)}</span><span class="sname">${esc((n.name || 'Developer').split(' ')[0])}</span></button>`; }).join('');
  Object.keys(g).forEach(a => {
    if (!g[a].some(x => x.audience === 'close' && (a === me.id || !STSEEN.has(x.id)))) return;
    const r = a === me.id ? box.querySelector('.stry.me .sring') : box.querySelector(`.stry[data-id="${a}"] .sring`); r?.classList.add('cf');
  });
}
const _vFeedST = vFeed;
vFeed = async function () { const r = await _vFeedST.apply(this, arguments); try { await renderStories(); } catch { } return r; };

// ---- create
function stCreate() {
  if ($('#stc')) return;
  const d = document.createElement('div'); d.id = 'stc'; d.className = 'stov'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'New story');
  d.innerHTML = `<div class="stbar"><button type="button" class="stx" data-act="stcclose" aria-label="Close">✕</button><b>New story</b><button type="button" class="stshare" data-act="stshare">Share</button></div>
  <div class="stcanvas" id="stcv" style="background:${ST_BG[0]}"><textarea id="stbody" maxlength="220" placeholder="What are you building today?" aria-label="Story text"></textarea><pre id="stcodeview" hidden></pre></div>
  <div class="stcodebox" id="stcodebox" hidden><textarea id="stcode" maxlength="600" spellcheck="false" placeholder="Paste a small piece of code (optional, max 600 characters)" aria-label="Story code"></textarea></div>
  <div class="stsw" role="radiogroup" aria-label="Background">${ST_BG.map((b, i) => `<button type="button" class="swb${i ? '' : ' on'}" data-act="stbg" data-i="${i}" style="background:${b}" aria-label="Background ${i + 1}"></button>`).join('')}<button type="button" class="stcodebtn" data-act="stcodetog">{ } Code</button></div>
  <div class="stcfrow"><button type="button" class="stcodebtn" id="stcfb" data-act="stcf">Audience: Everyone I follow + friends</button><button type="button" class="stcodebtn" data-act="cflist">💚 Close friends</button></div><div class="stnote">Disappears after 24 hours.</div>`;
  document.body.appendChild(d); d.dataset.bg = '0'; setTimeout(() => $('#stbody')?.focus(), 50);
}
let stBusy = false;
Object.assign(acts, {
  stnew: () => stCreate(),
  stcclose: () => $('#stc')?.remove(),
  stbg: d => { const c = $('#stc'); if (!c) return; c.dataset.bg = d.i; $('#stcv').style.background = ST_BG[+d.i] || ST_BG[0]; c.querySelectorAll('.swb').forEach((b, i) => b.classList.toggle('on', i === +d.i)); },
  stcodetog: () => { const b = $('#stcodebox'); if (!b) return; b.hidden = !b.hidden; if (!b.hidden) $('#stcode').focus(); },
  stshare: async () => {
    if (stBusy) return; const c = $('#stc'); if (!c) return;
    const body = $('#stbody').value.trim(), code = ($('#stcode')?.value || '').trim();
    if (!body) return toast('Write something first.');
    stBusy = true;
    try {
      const { error } = await sb.from('stories').insert({ author: me.id, body, code: code || null, bg: +c.dataset.bg || 0, audience: c.dataset.aud === 'close' ? 'close' : 'all' });
      if (error) throw error; c.remove(); try { localStorage.setItem('cc_story_ok', '1'); } catch { } toast(c.dataset.aud === 'close' ? 'Shared with your close friends for 24 hours.' : 'Story shared for 24 hours.'); await renderStories();
    } catch (e) { fail(e); } finally { stBusy = false; }
  }
});

// ---- viewer
let STV = null;
function stClose() { if (STV) { clearInterval(STV.t); STV.el.remove(); STV = null; } document.body.style.overflow = ''; renderStories(); }
async function stOpen(author) {
  await loadStories();
  const g = stGroups(); let list = g[author] || []; if (!list.length) { if (author === me.id) return stCreate(); return toast('No story right now.'); }
  const order = Object.keys(g).filter(a => a !== me.id).sort((a, b) => ((g[b] || []).some(s => !STSEEN.has(s.id))) - ((g[a] || []).some(s => !STSEEN.has(s.id))));
  const queue = author === me.id ? [me.id] : order.slice(Math.max(0, order.indexOf(author)));
  const names = await nameMap(Object.keys(g).concat([me.id]));
  const el = document.createElement('div'); el.className = 'stov stview'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Story');
  document.body.appendChild(el); document.body.style.overflow = 'hidden';
  STV = { el, queue, qi: 0, i: 0, t: 0, paused: false, names, g, ms: 0 };
  stShow();
}
function stShow() {
  const v = STV; if (!v) return; clearInterval(v.t);
  const a = v.queue[v.qi], list = v.g[a]; let i = v.i;
  // start at the first unseen story of someone else
  if (v.first !== a && a !== me.id) { const f = list.findIndex(s => !STSEEN.has(s.id)); i = v.i = f < 0 ? 0 : f; } v.first = a;
  const s = list[i], n = v.names[a] || {}, own = a === me.id;
  v.el.innerHTML = `<div class="stprog">${list.map((_, k) => `<span><b style="width:${k < i ? 100 : 0}%"></b></span>`).join('')}</div>
  <div class="sthead">${avatar(n.name || 'Me', n.avatar_url)}<div><b>${esc(own ? 'Your story' : (n.name || 'Developer'))}</b><small>${ago(s.created_at)}</small></div><button type="button" class="stx" data-act="stclose" aria-label="Close">✕</button></div>
  <div class="stpage" style="background:${ST_BG[s.bg] || ST_BG[0]}"><div class="sttext">${esc(s.body)}</div>${s.code ? `<pre class="stcode"><code>${esc(s.code)}</code></pre>` : ''}</div>
  <button type="button" class="stnav l" data-act="stprev" aria-label="Previous"></button><button type="button" class="stnav r" data-act="stnext" aria-label="Next"></button>
  <div class="stfoot">${own ? `<button type="button" class="stlink" data-act="stviews" data-id="${s.id}">👁 <span id="stvn">Viewers</span></button><button type="button" class="stlink" data-act="stdel" data-id="${s.id}">Delete</button>` : `<div class="strx">${['❤️', '🔥', '😂', '👏', '😮'].map(e => `<button type="button" class="strb" data-act="strx" data-e="${e}" data-id="${a}" data-sid="${s.id}" aria-label="React ${e}">${e}</button>`).join('')}</div><form class="strep" data-form="strep" data-id="${a}" data-sid="${s.id}"><input name="t" maxlength="300" placeholder="Reply to ${esc((n.name || 'Developer').split(' ')[0])}…" autocomplete="off" aria-label="Reply to story"><button class="stlink">Send</button></form>`}</div>`;
  if (!own && !STSEEN.has(s.id)) { STSEEN.add(s.id); sb.from('story_views').insert({ story_id: s.id, viewer: me.id }).then(() => { }, () => { }); }
  if (own) sb.from('story_views').select('viewer', { count: 'exact', head: true }).eq('story_id', s.id).then(r => { const e = $('#stvn'); if (e) e.textContent = (r.count || 0) + ' viewed'; }, () => { });
  const bar = v.el.querySelectorAll('.stprog span b')[i]; v.ms = 0;
  v.t = setInterval(() => { if (v.paused) return; v.ms += 100; const need = s.code ? 8000 : 5000; if (bar) bar.style.width = Math.min(100, v.ms / need * 100) + '%'; if (v.ms >= need) acts.stnext(); }, 100);
}
Object.assign(acts, {
  stopen: d => stOpen(d.id),
  stclose: () => stClose(),
  stnext: () => { const v = STV; if (!v) return; const list = v.g[v.queue[v.qi]]; if (v.i < list.length - 1) { v.i++; return stShow(); } if (v.qi < v.queue.length - 1) { v.qi++; v.i = 0; return stShow(); } stClose(); },
  stprev: () => { const v = STV; if (!v) return; if (v.i > 0) { v.i--; return stShow(); } if (v.qi > 0) { v.qi--; v.i = 0; v.first = null; return stShow(); } v.i = 0; stShow(); },
  stmsg: d => { stClose(); go('chat', d.id); },
  stdel: async d => {
    if (!confirm('Delete this story?')) return;
    try { const { error } = await sb.from('stories').delete().eq('id', d.id); if (error) throw error; toast('Story deleted.'); await loadStories(); const v = STV; if (!v) return; const list = STORIES.filter(x => x.author === me.id); if (!list.length) return stClose(); v.g[me.id] = list; v.i = Math.min(v.i, list.length - 1); stShow(); } catch (e) { fail(e); }
  },
  stviews: async d => {
    const v = STV; if (!v) return; v.paused = true;
    try {
      const { data } = await sb.from('story_views').select('viewer,seen_at').eq('story_id', d.id).order('seen_at', { ascending: false }).limit(100);
      const ids = (data || []).map(x => x.viewer), nm = ids.length ? await nameMap(ids) : {};
      const p = document.createElement('div'); p.className = 'stviewers';
      p.innerHTML = `<div class="stvh"><b>Viewed by ${ids.length}</b><button type="button" class="stx" data-act="stvclose" aria-label="Close list">✕</button></div>${ids.length ? (data || []).map(x => `<div class="stvr">${avatar((nm[x.viewer] || {}).name, (nm[x.viewer] || {}).avatar_url)}<span>${esc((nm[x.viewer] || {}).name || 'Developer')}</span><small>${ago(x.seen_at)}</small></div>`).join('') : '<div class="empty">No views yet.</div>'}`;
      v.el.appendChild(p);
    } catch (e) { fail(e); v.paused = false; }
  },
  stvclose: () => { $('.stviewers')?.remove(); if (STV) STV.paused = false; }
});
// hold to pause, keyboard
document.addEventListener('pointerdown', e => { if (STV && e.target.closest('.stpage,.stnav')) STV.paused = true; });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { if (STV && !$('.stviewers')) STV.paused = false; }));
document.addEventListener('keydown', e => {
  if (STV) { if (e.key === 'Escape') stClose(); else if (e.key === 'ArrowRight') acts.stnext(); else if (e.key === 'ArrowLeft') acts.stprev(); }
  else if (e.key === 'Escape') $('#stc')?.remove();
});


// =====================================================================
// Round 22: story reactions + replies, Close Friends, Liked by, trending tags, Saved shortcut, live cursors, server streak + badges. Needs round12.sql
// =====================================================================
// ---- story reactions and replies (they arrive as a message in the author's inbox)
async function stSendDM(author, sid, text) {
  const st = STORIES.find(x => x.id === sid), q = st ? ' "' + st.body.replace(/\s+/g, ' ').slice(0, 40) + '"' : '';
  const { error } = await sb.from('messages').insert({ sender: me.id, recipient: author, body: text.replace('{q}', q) });
  if (error) { if (/contact|friend/i.test(error.message || '')) toast('Only friends can reply to stories.'); else fail(error, 'Reply not sent'); return false; }
  return true;
}
Object.assign(acts, {
  strx: async d => { if (await stSendDM(d.id, d.sid, d.e + ' Reacted to your story{q}')) { toast('Sent ' + d.e); try { navigator.vibrate?.(10); } catch { } } }
});
Object.assign(forms, {
  strep: async f => { const t = f.t.value.trim(); if (!t) return; if (await stSendDM(f.dataset.id, f.dataset.sid, '↩ Replied to your story{q}: ' + t)) { f.reset(); toast('Reply sent'); } }
});
document.addEventListener('focusin', e => { if (STV && e.target.closest('.strep')) STV.paused = true; });
document.addEventListener('focusout', e => { if (STV && e.target.closest('.strep') && !$('.stviewers')) STV.paused = false; });

// ---- Close Friends
Object.assign(acts, {
  stcf: () => { const c = $('#stc'); if (!c) return; const on = c.dataset.aud !== 'close'; c.dataset.aud = on ? 'close' : 'all'; const b = $('#stcfb'); b.textContent = on ? '💚 Audience: Close friends only' : 'Audience: Everyone I follow + friends'; b.classList.toggle('cfon', on); },
  cflist: async () => {
    if ($('#cfl')) return;
    const el = document.createElement('div'); el.id = 'cfl'; el.className = 'stov cflist'; el.style.zIndex = 2100; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Close friends');
    el.innerHTML = '<div class="stbar"><button type="button" class="stx" data-act="cfclose" aria-label="Close">✕</button><b>Close friends</b><span style="width:40px"></span></div><div class="cfbody"><div class="small" style="opacity:.7">Loading…</div></div>';
    document.body.appendChild(el);
    try {
      const [fr, fo, cf] = await Promise.all([
        sb.from('friendships').select('requester,addressee').eq('status', 'accepted').or(`requester.eq.${me.id},addressee.eq.${me.id}`).limit(300),
        sb.from('follows').select('followee').eq('follower', me.id).limit(300),
        sb.from('close_friends').select('friend').limit(500)]);
      if (cf.error) throw cf.error;
      const ids = [...new Set([...(fr.data || []).map(f => f.requester === me.id ? f.addressee : f.requester), ...(fo.data || []).map(x => x.followee)])];
      const on = new Set((cf.data || []).map(x => x.friend)), nm = ids.length ? await nameMap(ids) : {};
      el.querySelector('.cfbody').innerHTML = (ids.length ? `<div class="small" style="opacity:.7;margin-bottom:6px">Only these people see stories you mark "Close friends only". They are not told about this list.</div>` + ids.map(id => { const n = nm[id] || {}; return `<div class="stvr">${avatar(n.name, n.avatar_url)}<span>${esc(n.name || 'Developer')}</span><button type="button" class="stlink cfb ${on.has(id) ? 'on' : ''}" data-act="cftog" data-id="${id}" data-on="${on.has(id) ? 1 : 0}">${on.has(id) ? '💚 Added' : 'Add'}</button></div>`; }).join('') : '<div class="empty">Follow people or make friends first, then add them here.</div>');
    } catch (e) { fail(e); el.remove(); }
  },
  cfclose: () => $('#cfl')?.remove(),
  cftog: async d => {
    const on = d.on === '1', r = on ? await sb.from('close_friends').delete().eq('friend', d.id) : await sb.from('close_friends').insert({ owner: me.id, friend: d.id });
    if (r.error) return fail(r.error);
    if (!on) try { localStorage.setItem('cc_cf', '1'); } catch { }
    const b = document.querySelector(`#cfl [data-act=cftog][data-id="${CSS.escape(d.id)}"]`); if (b) { b.dataset.on = on ? 0 : 1; b.classList.toggle('on', !on); b.textContent = on ? 'Add' : '💚 Added'; }
  }
});

// ---- "Liked by" under posts
const _postCardLB = postCard;
postCard = function (p) {
  const h = _postCardLB.apply(this, arguments); if (!p || !(p.likes > 0)) return h;
  const t = `<button type="button" class="likedby" data-act="likers" data-id="${p.id}">${p.likes} ${p.likes === 1 ? 'like' : 'likes'}</button>`;
  return h.includes('<div class="fbody">') ? h.replace('<div class="fbody">', t + '<div class="fbody">') : h.replace(/<\/div>$/, t + '</div>');
};
let LBBUSY = false;
async function fillLikedBy(root) {
  if (LBBUSY) return; const els = [...(root || document).querySelectorAll('.likedby:not([data-f])')]; if (!els.length) return; LBBUSY = true;
  try {
    els.forEach(e => e.dataset.f = '1');
    const ids = [...new Set(els.map(e => e.dataset.id))];
    const { data } = await sb.from('feed_likes').select('post_id,user_id').in('post_id', ids).limit(800);
    const by = {}; (data || []).forEach(x => (by[x.post_id] = by[x.post_id] || []).push(x.user_id));
    const pick = {}; ids.forEach(i => { const l = by[i] || []; pick[i] = l.find(u => u !== me.id) || null; });
    const nm = await nameMap(Object.values(pick).filter(Boolean));
    els.forEach(e => {
      const id = e.dataset.id, n = +(e.closest('.fpost')?.querySelector('[data-act=plike] span')?.textContent || 0), l = by[id] || [], mine = l.includes(me.id), o = pick[id];
      if (!n) { e.hidden = true; return; } e.hidden = false;
      if (o && nm[o]) { const rest = n - 1; e.innerHTML = 'Liked by <b>' + esc((nm[o].name || 'Developer').split(' ')[0]) + '</b>' + (rest > 0 ? ' and <b>' + rest + ' other' + (rest === 1 ? '' : 's') + '</b>' : ''); }
      else if (mine && n === 1) e.innerHTML = 'Liked by <b>you</b>'; else e.textContent = n + (n === 1 ? ' like' : ' likes');
    });
  } catch { } finally { LBBUSY = false; }
}
Object.assign(acts, {
  likers: async d => {
    const { data, error } = await sb.from('feed_likes').select('user_id').eq('post_id', d.id).limit(200); if (error) return fail(error);
    const ids = (data || []).map(x => x.user_id), nm = ids.length ? await nameMap(ids) : {};
    $('#legalT').textContent = 'Likes';
    $('#legalB').innerHTML = ids.length ? ids.map(id => { const n = nm[id] || {}; return `<div class="d-flex align-items-center gap-2 py-2" role="button" data-act="user" data-id="${id}" data-bs-dismiss="modal">${avatar(n.name, n.avatar_url)}<b>${esc(n.name || 'Developer')}</b></div>`; }).join('') : '<div class="empty">No likes yet.</div>';
    bootstrap.Modal.getOrCreateInstance($('#legal')).show();
  }
});
const _plikeLB = acts.plike;
acts.plike = async function (d) { await _plikeLB.apply(this, arguments); document.querySelectorAll(`.likedby[data-id="${CSS.escape(d.id)}"]`).forEach(e => { delete e.dataset.f; }); setTimeout(() => fillLikedBy(), 50); };

// ---- trending tags row (from the latest posts)
let TREND = { t: 0, tags: [] };
async function renderTrend() {
  if (view !== 'discover' || feedMode !== 'all' || feedTag || $('#trend') || !$('#feed')) return;
  if (Date.now() - TREND.t > 300000) {
    try {
      const { data } = await sb.from('feed').select('body').order('created_at', { ascending: false }).limit(150), c = {};
      (data || []).forEach(p => new Set(((p.body || '').match(/#[A-Za-z0-9_]{2,30}/g) || []).map(x => x.slice(1).toLowerCase())).forEach(t => { c[t] = (c[t] || 0) + 1; }));
      TREND = { t: Date.now(), tags: Object.entries(c).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8) };
    } catch { return; }
  }
  if (!TREND.tags.length || $('#trend') || !$('#feed')) return;
  const el = document.createElement('div'); el.id = 'trend'; el.className = 'trend'; el.setAttribute('aria-label', 'Trending tags');
  el.innerHTML = '<span class="trl">🔥 Trending</span>' + TREND.tags.map(([t, n]) => `<button type="button" class="trc" data-act="htag" data-t="${esc(t)}">#${esc(t)} <small>${n}</small></button>`).join('');
  $('#feed').before(el);
}

// ---- server streak + new badges
const SRV = { cur: 0, best: 0, t: 0 };
async function refreshSrv(force) {
  if (!me || (!force && Date.now() - SRV.t < 600000)) return; SRV.t = Date.now();
  try { const { data, error } = await sb.rpc('code_streak', { u: me.id }); if (!error && data) { const r = Array.isArray(data) ? data[0] : data; if (r) { SRV.cur = +r.cur || 0; SRV.best = +r.best || 0; } } } catch { }
}
const _streakInfoSV = streakInfo;
streakInfo = function () { const s = _streakInfoSV.apply(this, arguments); return { n: Math.max(s.n, SRV.cur), best: Math.max(s.best, SRV.best), today: s.today }; };
BADGES.push(['Storyteller', '📖', 'Share a story', () => { try { return !!localStorage.getItem('cc_story_ok'); } catch { return false; } }],
  ['3-day streak', '⚡', 'Be active 3 days in a row', () => streakInfo().best >= 3],
  ['30-day streak', '🏅', 'Be active 30 days in a row', () => streakInfo().best >= 30],
  ['Close circle', '💚', 'Add a close friend', () => { try { return !!localStorage.getItem('cc_cf'); } catch { return false; } }]);
async function streakPill() {
  if (view !== 'profile' && view !== 'user') return; const st = $('.pfstats'); if (!st || $('.pfstreak')) return;
  const id = st.querySelector('[data-act=folist]')?.dataset.id; if (!id) return;
  const el = document.createElement('div'); el.className = 'pfstreak'; el.hidden = true; (st.closest('.pfrow') || st).after(el);
  try { const { data } = await sb.rpc('code_streak', { u: id }); const r = Array.isArray(data) ? data[0] : data; if (id === me.id && r) { SRV.cur = +r.cur || SRV.cur; SRV.best = +r.best || SRV.best; } if (r && (+r.cur > 0 || +r.best > 0)) { el.hidden = false; el.innerHTML = `🔥 <b>${+r.cur}-day</b> streak <span>· best ${+r.best}</span>`; } } catch { }
}
function savedPill() { if (view !== 'profile') return; const b = $('.pfbtns'); if (!b || b.querySelector('[data-act=savedgo]')) return; b.insertAdjacentHTML('beforeend', '<button class="pill" data-act="savedgo">🔖 Saved</button>'); }
acts.savedgo = () => { homeTab = 'feed'; feedMode = 'saved'; feedTag = ''; go('discover'); };

// ---- live session: see where each friend is typing
const _cursorSend = { t: 0, last: '' };
function colSendCur(ev) {
  const ta = ev.target.closest?.('[data-pgcode]'); if (!ta || !COL.ch) return;
  const l = ta.value.slice(0, ta.selectionStart).split('\n').length, key = ta.dataset.pgcode + ':' + l; if (key === _cursorSend.last) return;
  clearTimeout(_cursorSend.t); _cursorSend.t = setTimeout(() => { _cursorSend.last = key; COL.ch?.send({ type: 'broadcast', event: 'cur', payload: { id: me.id, n: colName(), k: ta.dataset.pgcode, l } }); }, 250);
}
['keyup', 'click', 'focusin'].forEach(t => document.addEventListener(t, colSendCur));
function colCur(p) {
  if (!p || typeof p.id !== 'string' || !['html', 'css', 'js'].includes(p.k)) return;
  COL.cur = COL.cur || {}; COL.cur[p.id] = { n: String(p.n || 'Developer').slice(0, 30), k: p.k, l: Math.max(1, Math.min(99999, +p.l || 1)), t: Date.now() }; colStrip();
}
function colStrip() {
  const ed = $('#pged'); if (!ed) return; let s = $('#colstrip');
  const act = Object.entries(COL.cur || {}).filter(([, v]) => Date.now() - v.t < 8000);
  if (!act.length) { s?.remove(); return; }
  if (!s) { s = document.createElement('div'); s.id = 'colstrip'; s.className = 'colstrip'; ed.before(s); }
  s.innerHTML = act.map(([, v]) => `<span><i></i>${esc(v.n)} · ${({ html: 'HTML', css: 'CSS', js: 'JS' })[v.k]} line ${v.l}</span>`).join('');
  clearTimeout(colStrip.t); colStrip.t = setTimeout(colStrip, 8200);
}

// one watcher adds the bits that appear after a page is drawn
let _r22 = 0;
new MutationObserver(() => { clearTimeout(_r22); _r22 = setTimeout(() => { try { fillLikedBy(); renderTrend(); streakPill(); savedPill(); } catch { } }, 120); }).observe(document.getElementById('app'), { childList: true, subtree: true });
setTimeout(() => refreshSrv(), 1500);


// =====================================================================
// Round 23: chat reactions (long-press or double-tap a message) + live "typing…". Needs round13.sql for saved reactions
// =====================================================================
const RX = {};            // message id -> { userId: emoji }
let CHX = null;           // live chat channel { ch, peer }
function rxPaint(mid) {
  const b = document.querySelector(`.bub[data-mid="${CSS.escape(String(mid))}"]`); if (!b) return;
  b.querySelector('.rx')?.remove(); const m = RX[mid] || {}, vals = Object.values(m); if (!vals.length) return;
  const cnt = {}; vals.forEach(e => { cnt[e] = (cnt[e] || 0) + 1; });
  const mine = m[me.id];
  b.insertAdjacentHTML('beforeend', `<span class="rx" data-act="rxtap" data-mid="${esc(String(mid))}" role="button" aria-label="Reactions">${Object.entries(cnt).map(([e, n]) => e + (n > 1 ? ' ' + n : '')).join(' ')}</span>`);
  if (mine) b.querySelector('.rx').classList.add('mine');
}
async function rxLoad() {
  const ids = [...document.querySelectorAll('#chat .bub[data-mid]')].map(b => b.dataset.mid); if (!ids.length) return;
  try {
    const { data } = await sb.from('message_reactions').select('message_id,user_id,emoji').in('message_id', ids).limit(1000);
    (data || []).forEach(r => { (RX[r.message_id] = RX[r.message_id] || {})[r.user_id] = r.emoji; }); ids.forEach(rxPaint);
  } catch { }
}
const RXOK = ['❤️', '😂', '👍', '😮', '😢', '🔥'];
function rxLocal(mid, uid, e) { RX[mid] = RX[mid] || {}; if (e) RX[mid][uid] = e; else delete RX[mid][uid]; rxPaint(mid); }
Object.assign(acts, {
  rxset: async d => {
    if (!RXOK.includes(d.e)) return; const mid = d.mid, cur = (RX[mid] || {})[me.id], off = cur === d.e;
    const r = off ? await sb.from('message_reactions').delete().eq('message_id', mid).eq('user_id', me.id) : await sb.from('message_reactions').upsert({ message_id: mid, user_id: me.id, emoji: d.e }, { onConflict: 'message_id,user_id' });
    if (r.error) return fail(r.error, 'Could not react');
    rxLocal(mid, me.id, off ? null : d.e); CHX?.ch?.send({ type: 'broadcast', event: 'react', payload: { mid, uid: me.id, e: off ? null : d.e } });
    try { navigator.vibrate?.(8); } catch { }
  },
  rxtap: d => { const m = RX[d.mid] || {}; if (m[me.id]) acts.rxset({ mid: d.mid, e: m[me.id] }); }    // tap your own reaction to take it back
});
// double-tap a message = ❤️
(() => {
  let last = 0, lastEl = null;
  document.addEventListener('click', e => {
    const b = e.target.closest('#chat .bub[data-mid]'); if (!b || e.target.closest('button,a,.rx,img')) return;
    const now = Date.now(); if (lastEl === b && now - last < 320) { last = 0; acts.rxset({ mid: b.dataset.mid, e: '❤️' }); } else { last = now; lastEl = b; }
  });
})();
function chxClose() { if (CHX) { try { sb.removeChannel(CHX.ch); } catch { } clearTimeout(CHX.t); CHX = null; } }
function chxOpen(id) {
  chxClose();
  const ch = sb.channel('chat-' + [me.id, id].sort().join('-'), { config: { broadcast: { self: false } } });
  CHX = { ch, peer: id, t: 0, sent: 0 };
  ch.on('broadcast', { event: 'typing' }, ({ payload }) => {
    if (!payload || payload.uid !== id) return; const el = $('#typing'); if (!el) return; el.hidden = false;
    clearTimeout(CHX?.t); if (CHX) CHX.t = setTimeout(() => { const e2 = $('#typing'); if (e2) e2.hidden = true; }, 3500);
  }).on('broadcast', { event: 'react' }, ({ payload }) => {
    if (!payload || payload.uid !== id || typeof payload.mid !== 'string') return;
    if (payload.e !== null && !RXOK.includes(payload.e)) return; rxLocal(payload.mid, id, payload.e);
  }).on('broadcast', { event: 'sent' }, ({ payload }) => { if (payload?.uid === id) { const e = $('#typing'); if (e) e.hidden = true; } }).on('broadcast', { event: 'seen' }, ({ payload }) => { if (payload?.uid === id) seenFrom(); }).subscribe();
}
const _vChatRX = vChat;
vChat = async function (id) {
  const r = await _vChatRX.apply(this, arguments);
  try {
    if (view !== 'chat' || openChat !== id) return r;
    const head = $('.chathead .d-flex > div:last-child:not(.av)'); if (head && !$('#typing')) head.insertAdjacentHTML('beforeend', '<div id="typing" class="small typing" hidden>typing<span>.</span><span>.</span><span>.</span></div>');
    chxOpen(id); rxLoad();
  } catch { }
  return r;
};
document.addEventListener('input', e => {
  const i = e.target; if (!CHX || i.name !== 'body' || !i.closest('.chform')) return;
  if (Date.now() - CHX.sent > 2000) { CHX.sent = Date.now(); CHX.ch.send({ type: 'broadcast', event: 'typing', payload: { uid: me.id } }); }
});
const _pushRX = pushBubble;
pushBubble = function (m) { const r = _pushRX.apply(this, arguments); if (m && m.sender === me.id) CHX?.ch?.send({ type: 'broadcast', event: 'sent', payload: { uid: me.id } }); else { const e = $('#typing'); if (e) e.hidden = true; } return r; };
const _goRX = go;
go = function (v) { if (v !== 'chat') chxClose(); return _goRX.apply(this, arguments); };


// =====================================================================
// Round 24: polls on posts (create from + > Poll, vote once, live percentages). Needs round14.sql
// =====================================================================
const POLL = {};   // post id -> { q, opts[], ends, mine (index or null), counts[] }
const pollOpen = p => new Date(p.ends) > new Date();
function pollHtml(id) {
  const p = POLL[id]; if (!p) return '';
  const total = p.counts.reduce((a, b) => a + b, 0), show = p.mine !== null || !pollOpen(p);
  const left = () => { const ms = new Date(p.ends) - Date.now(); if (ms <= 0) return 'Poll ended'; const h = Math.ceil(ms / 36e5); return h >= 48 ? Math.floor(h / 24) + ' days left' : h + ' h left'; };
  return `<div class="poll" data-poll="${esc(id)}">${p.opts.map((o, i) => {
    if (!show) return `<button type="button" class="popt" data-act="pvote" data-id="${esc(id)}" data-i="${i}">${esc(o)}</button>`;
    const pc = total ? Math.round(p.counts[i] / total * 100) : 0;
    return `<div class="pres${p.mine === i ? ' mine' : ''}"><i style="width:${pc}%"></i><span>${esc(o)}${p.mine === i ? ' ✓' : ''}</span><b>${pc}%</b></div>`;
  }).join('')}<div class="pmeta">${total} vote${total === 1 ? '' : 's'} · ${left()}</div></div>`;
}
function pollPaint(id) {
  document.querySelectorAll(`.fpost[data-post="${CSS.escape(id)}"]`).forEach(c => {
    c.querySelector('.poll')?.remove(); const h = pollHtml(id); if (!h) return;
    const ref = c.querySelector('.pact'); ref ? ref.insertAdjacentHTML('beforebegin', h) : c.insertAdjacentHTML('beforeend', h);
  });
}
let POLLBUSY = false;
async function pollScan() {
  if (POLLBUSY) return; const cards = [...document.querySelectorAll('.fpost:not([data-pl])')]; if (!cards.length) return; POLLBUSY = true;
  try {
    const need = [];
    cards.forEach(c => { c.dataset.pl = '1'; const id = c.dataset.post; if (POLL[id]) pollPaint(id); else if ((c.querySelector('.fbody')?.textContent || '').includes('📊')) need.push(id); });
    if (!need.length) return;
    const { data: ps } = await sb.from('polls').select('post_id,question,options,ends_at').in('post_id', need); if (!ps || !ps.length) return;
    const ids = ps.map(p => p.post_id);
    const [v, r] = await Promise.all([sb.from('poll_votes').select('poll_id,choice').in('poll_id', ids), sb.rpc('poll_results', { ids })]);
    const mine = {}; (v.data || []).forEach(x => { mine[x.poll_id] = x.choice; });
    const cnt = {}; (r.data || []).forEach(x => { cnt[x.poll_id] = x.counts; });
    ps.forEach(p => { POLL[p.post_id] = { q: p.question, opts: p.options, ends: p.ends_at, mine: mine[p.post_id] ?? null, counts: (cnt[p.post_id] || p.options.map(() => 0)).map(Number) }; pollPaint(p.post_id); });
  } catch { } finally { POLLBUSY = false; }
}
Object.assign(acts, {
  pvote: async d => {
    const p = POLL[d.id]; if (!p || p.mine !== null) return; const i = +d.i;
    const { error } = await sb.from('poll_votes').insert({ poll_id: d.id, user_id: me.id, choice: i });
    if (error) { if (/ended/i.test(error.message || '')) { p.ends = new Date(0).toISOString(); pollPaint(d.id); } return fail(error, 'Vote not saved'); }
    p.mine = i; p.counts[i]++;
    try { const r = await sb.rpc('poll_results', { ids: [d.id] }); const c = (r.data || [])[0]?.counts; if (c) p.counts = c.map(Number); } catch { }
    pollPaint(d.id);
  },
  pollnew: () => {
    if ($('#pollc')) return; const el = document.createElement('div'); el.id = 'pollc'; el.className = 'stov pollsheet'; el.style.zIndex = 2100; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'New poll');
    el.innerHTML = `<div class="stbar"><button type="button" class="stx" data-act="pollclose" aria-label="Close">✕</button><b>New poll</b><button type="button" class="stshare" data-act="pollpost">Post</button></div>
    <div class="pollform"><input id="pq" maxlength="140" placeholder="Ask a question…" aria-label="Question"><div id="popts"><input class="po" maxlength="40" placeholder="Option 1" aria-label="Option 1"><input class="po" maxlength="40" placeholder="Option 2" aria-label="Option 2"></div>
    <button type="button" class="stcodebtn" data-act="polladd" style="margin:8px 0">+ Add option</button><label class="small" style="display:block;margin-top:8px">Poll lasts <select id="pdur" aria-label="Poll length"><option value="1">1 day</option><option value="3">3 days</option><option value="7" selected>7 days</option></select></label><div class="stnote" style="padding:12px 0 0;text-align:left">Everyone sees the question in the feed. Votes are private; only totals show.</div></div>`;
    document.body.appendChild(el); setTimeout(() => $('#pq')?.focus(), 50);
  },
  pollclose: () => $('#pollc')?.remove(),
  polladd: () => { const w = $('#popts'); if (!w || w.children.length >= 4) return; w.insertAdjacentHTML('beforeend', `<input class="po" maxlength="40" placeholder="Option ${w.children.length + 1}" aria-label="Option ${w.children.length + 1}">`); if (w.children.length >= 4) $('[data-act=polladd]').hidden = true; },
  pollpost: async () => {
    const q = $('#pq').value.trim(), opts = [...document.querySelectorAll('#popts .po')].map(x => x.value.trim()).filter(Boolean);
    if (!q) return toast('Write your question first.'); if (opts.length < 2) return toast('Add at least two options.');
    if (new Set(opts.map(o => o.toLowerCase())).size !== opts.length) return toast('Each option must be different.');
    const btn = $('[data-act=pollpost]'); btn.disabled = true; const id = crypto.randomUUID();
    try {
      let r = await sb.from('feed_posts').insert({ id, author: me.id, body: '📊 ' + q }); if (r.error) throw r.error;
      r = await sb.from('polls').insert({ post_id: id, author: me.id, question: q, options: opts, ends_at: new Date(Date.now() + (+$('#pdur').value || 7) * 864e5).toISOString() });
      if (r.error) { await sb.from('feed_posts').delete().eq('id', id); throw r.error; }
      $('#pollc')?.remove(); toast('Poll posted'); homeTab = 'feed'; feedMode = 'all'; feedTag = ''; go('discover');
    } catch (e) { fail(e); btn.disabled = false; }
  }
});
new MutationObserver(() => { clearTimeout(pollScan.t); pollScan.t = setTimeout(pollScan, 150); }).observe(document.getElementById('app'), { childList: true, subtree: true });


// =====================================================================
// Round 25: Settings (theme, text size, reduced motion, haptics, sound, opening tab) + Menu > Settings
// =====================================================================
const SET_K = 'cc_set';
const setGet = () => { try { return Object.assign({ fs: 100, mo: null, hap: true, home: 'all', rr: true }, JSON.parse(localStorage.getItem(SET_K) || '{}')); } catch { return { fs: 100, mo: null, hap: true, home: 'all', rr: true }; } };
const setPut = o => { try { localStorage.setItem(SET_K, JSON.stringify(o)); } catch { } };
const _vib = navigator.vibrate ? navigator.vibrate.bind(navigator) : null;
function setApply() {
  const o = setGet(), d = document.documentElement;
  d.style.fontSize = [90, 100, 112, 125].includes(+o.fs) ? o.fs + '%' : '';
  const mo = o.mo === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : !!o.mo; d.classList.toggle('nomo', mo);
  try { navigator.vibrate = o.hap && _vib ? _vib : () => false; } catch { }
}
setApply(); { const o = setGet(); if (['all', 'following'].includes(o.home)) feedMode = o.home; }
function renderSettings() {
  const o = setGet(), th = curTheme(), seg = (k, cur, list) => `<div class="seg setseg" role="radiogroup">${list.map(([v, t]) => `<button type="button" role="radio" aria-checked="${String(cur) === String(v)}" class="${String(cur) === String(v) ? 'on' : ''}" data-act="set" data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
  const moNow = o.mo === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : o.mo;
  $('#legalB').innerHTML = `<div class="setlist">
    <div class="setrow"><div><b>Theme</b></div>${seg('theme', th, [['dark', 'Dark'], ['light', 'Light']])}</div>
    <div class="setrow"><div><b>Text size</b><small>Makes everything bigger or smaller</small></div>${seg('fs', +o.fs, [[90, 'Small'], [100, 'Normal'], [112, 'Large'], [125, 'Huge']])}</div>
    <div class="setrow"><div><b>Open the app on</b><small>Which feed you see first</small></div>${seg('home', o.home, [['all', 'Everyone'], ['following', 'Following']])}</div>
    <div class="setrow"><div><b>Reduce motion</b><small>Turns off animations</small></div>${seg('mo', moNow ? 1 : 0, [[0, 'Off'], [1, 'On']])}</div>
    <div class="setrow"><div><b>Vibration</b><small>Small buzz on double-tap like and reactions</small></div>${seg('hap', o.hap ? 1 : 0, [[1, 'On'], [0, 'Off']])}</div>
    <div class="setrow"><div><b>Read receipts</b><small>Tell friends when you have seen their message</small></div>${seg('rr', o.rr === false ? 0 : 1, [[1, 'On'], [0, 'Off']])}</div>
    <div class="setrow"><div><b>Sound</b></div>${seg('snd', window.fxSoundOn?.() ? 1 : 0, [[1, 'On'], [0, 'Off']])}</div>
    <button type="button" class="menuitem" data-act="mydata">Download my data <small class="fmut">(posts, projects, messages, profile)</small></button>
    <button type="button" class="menuitem" data-act="setnotif">Notification settings</button>
    <button type="button" class="menuitem" data-act="setreset">Reset these settings</button></div>`;
}
function openSettings() { $('#legalT').textContent = 'Settings'; renderSettings(); bootstrap.Modal.getOrCreateInstance($('#legal')).show(); }
Object.assign(acts, {
  set: d => {
    const o = setGet(), v = d.v;
    if (d.k === 'theme') applyTheme(v === 'light' ? 'light' : 'dark');
    else if (d.k === 'fs') o.fs = +v; else if (d.k === 'home') o.home = v === 'following' ? 'following' : 'all';
    else if (d.k === 'mo') o.mo = v === '1'; else if (d.k === 'rr') o.rr = v === '1'; else if (d.k === 'hap') o.hap = v === '1';
    else if (d.k === 'snd') { if ((v === '1') !== !!window.fxSoundOn?.()) window.fxToggleSound?.(); }
    setPut(o); setApply(); renderSettings(); if (d.k === 'hap' && o.hap) { try { navigator.vibrate?.(20); } catch { } }
  },
  setnotif: () => { try { bootstrap.Modal.getOrCreateInstance($('#legal')).hide(); } catch { } setTimeout(openNotifs, 250); },
  setreset: () => { try { localStorage.removeItem(SET_K); } catch { } setApply(); renderSettings(); toast('Settings reset'); }
});


// stories: swipe down to close, swipe sideways to jump to the next or previous person
(() => {
  let x0 = 0, y0 = 0, on = false;
  document.addEventListener('touchstart', e => { if (!STV || e.target.closest('.stviewers,input')) { on = false; return; } on = true; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!on || !STV) return; on = false; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (dy > 110 && Math.abs(dx) < 70) return stClose();
    if (Math.abs(dx) > 80 && Math.abs(dy) < 70) { const v = STV; if (dx < 0 && v.qi < v.queue.length - 1) { v.qi++; v.i = 0; stShow(); } else if (dx > 0 && v.qi > 0) { v.qi--; v.i = 0; v.first = null; stShow(); } else if (dx < 0) stClose(); }
  }, { passive: true });
})();


// =====================================================================
// Round 26: reply to a message (long-press > Reply, or swipe a message to the right). Needs round15.sql to be saved
// =====================================================================
let REPLY = null;   // { id, to, text, who }
function bubText(b) { if (!b) return 'Original message'; const c = b.cloneNode(true); c.querySelectorAll('small,.rx,.quote').forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, ' ').trim(); return t ? t.slice(0, 80) : (b.querySelector('img') ? '📷 Photo' : 'Message'); }
function bubWho(b) { return b && b.classList.contains('me') ? 'You' : ($('.chathead b')?.textContent.trim().split(' ')[0] || 'Friend'); }
function setReply(id) {
  const b = document.querySelector(`#chat .bub[data-mid="${CSS.escape(String(id))}"]`); if (!b || !openChat) return;
  REPLY = { id: String(id), to: openChat, text: bubText(b), who: bubWho(b) };
  $('#rpbar')?.remove(); const form = $('.chform'); if (!form) return;
  form.insertAdjacentHTML('beforebegin', `<div id="rpbar" class="rpbar"><div><b>Replying to ${esc(REPLY.who)}</b><span>${esc(REPLY.text)}</span></div><button type="button" data-act="rpclear" aria-label="Cancel reply">✕</button></div>`);
  form.querySelector('input[name=body],textarea[name=body]')?.focus();
}
function clearReply() { REPLY = null; $('#rpbar')?.remove(); }
function quotePaint() {
  document.querySelectorAll('#chat .bub[data-rt]:not([data-q])').forEach(b => {
    b.dataset.q = '1'; const o = document.querySelector(`#chat .bub[data-mid="${CSS.escape(b.dataset.rt)}"]`);
    b.insertAdjacentHTML('afterbegin', `<div class="quote" role="button" data-act="qjump" data-id="${esc(b.dataset.rt)}"><b>${esc(o ? bubWho(o) : 'Reply')}</b><span>${esc(bubText(o))}</span></div>`);
  });
}
Object.assign(acts, {
  rpclear: () => clearReply(),
  qjump: d => { const o = document.querySelector(`#chat .bub[data-mid="${CSS.escape(d.id)}"]`); if (!o) return toast('That message is further up. Scroll up to load older messages.'); o.scrollIntoView({ block: 'center', behavior: 'smooth' }); o.classList.add('flash'); setTimeout(() => o.classList.remove('flash'), 1400); }
});
const _vChatRP = vChat;
vChat = async function (id) { clearReply(); const r = await _vChatRP.apply(this, arguments); try { quotePaint(); } catch { } return r; };
const _pushRP = pushBubble;
pushBubble = function () { const r = _pushRP.apply(this, arguments); try { quotePaint(); } catch { } return r; };
// older messages loaded by "load earlier" also get their quotes
new MutationObserver(() => { clearTimeout(quotePaint.t); quotePaint.t = setTimeout(() => { try { quotePaint(); } catch { } }, 120); }).observe(document.getElementById('app'), { childList: true, subtree: true });
// swipe a message to the right to reply
(() => {
  let b = null, x0 = 0, y0 = 0, go_ = false;
  document.addEventListener('touchstart', e => { b = e.target.closest('#chat .bub[data-mid]'); if (!b || e.target.closest('img,button,input,textarea')) { b = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; go_ = false; }, { passive: true });
  document.addEventListener('touchmove', e => { if (!b) return; const dx = e.touches[0].clientX - x0, dy = Math.abs(e.touches[0].clientY - y0); if (dy > 30) { b.style.transform = ''; b = null; return; } if (dx > 0) { b.style.transform = `translateX(${Math.min(dx, 70) * .6}px)`; go_ = dx > 70; } }, { passive: true });
  document.addEventListener('touchend', () => { if (!b) return; b.style.transform = ''; if (go_) { setReply(b.dataset.mid); try { navigator.vibrate?.(8); } catch { } } b = null; go_ = false; });
})();


// =====================================================================
// Round 27: "Seen" under your last message (can be turned off in Settings > Read receipts). Needs round16.sql
// =====================================================================
function seenPaint() {
  document.querySelectorAll('.seenlbl').forEach(e => e.remove());
  const mine = [...document.querySelectorAll('#chat .bub.me[data-mid]')]; const last = mine[mine.length - 1]; if (!last) return;
  const seen = !!last.dataset.rd;
  last.insertAdjacentHTML('afterend', `<div class="seenlbl${seen ? ' on' : ''}" aria-live="polite">${seen ? '✓✓ Seen' + (last.dataset.rd.length > 8 ? ' · ' + ago(last.dataset.rd) : '') : '✓ Sent'}</div>`);
}
function seenFrom() {   // the friend just read everything we sent
  const now = new Date().toISOString(); document.querySelectorAll('#chat .bub.me[data-mid]:not([data-rd])').forEach(b => { b.dataset.rd = now; }); seenPaint();
}
let MRBUSY = 0;
async function markRead() {
  if (!openChat || setGet().rr === false || Date.now() - MRBUSY < 800) return; MRBUSY = Date.now(); const peer = openChat;
  try {
    const { error } = await sb.from('messages').update({ read_at: new Date().toISOString() }).eq('sender', peer).eq('recipient', me.id).is('read_at', null);
    if (!error && CHX && CHX.peer === peer) CHX.ch.send({ type: 'broadcast', event: 'seen', payload: { uid: me.id } });
  } catch { }
}
const _vChatSN = vChat;
vChat = async function (id) { const r = await _vChatSN.apply(this, arguments); try { if (view === 'chat' && openChat === id) { seenPaint(); setTimeout(markRead, 900); } } catch { } return r; };
const _pushSN = pushBubble;
pushBubble = function (m) { const r = _pushSN.apply(this, arguments); try { seenPaint(); if (m && m.sender !== me.id && !document.hidden) setTimeout(markRead, 300); } catch { } return r; };
document.addEventListener('visibilitychange', () => { if (!document.hidden && view === 'chat') markRead(); });


// one-time tip about the message menu (the Report and Delete buttons moved into it)
{
  const _vChatTip = vChat;
  vChat = async function (id) { const r = await _vChatTip.apply(this, arguments); try { if (view === 'chat' && !localStorage.getItem('cc_tip_msg') && document.querySelector('#chat .bub')) { localStorage.setItem('cc_tip_msg', '1'); setTimeout(() => toast('Tip: press and hold a message to reply, react, copy or report it.'), 900); } } catch { } return r; };
}


// edit profile: project cards (add up to 3, remove one)
{
  const projSync = () => { const l = $('#projlist'), b = $('#addproj'); if (!l || !b) return; b.hidden = !l.querySelector('.edempty'); };
  Object.assign(acts, {
    addproj: () => { const e = $('#projlist .edempty'); if (!e) return; e.classList.remove('edempty'); projSync(); e.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => e.querySelector('input')?.focus(), 250); },
    clearproj: d => { const c = $(`#projlist .edproj[data-i="${+d.i}"]`); if (!c) return; c.querySelectorAll('input').forEach(i => { i.value = ''; }); c.classList.add('edempty'); projSync(); }
  });
  const _vEP = vEditProfile; vEditProfile = function () { const r = _vEP.apply(this, arguments); setTimeout(projSync, 0); return r; };
}


// =====================================================================
// Round 28: show/hide password in sign-in forms; code helper upgrades (fix everything, more commands, one-tap examples)
// =====================================================================
document.addEventListener('click', e => {
  const b = e.target.closest('.pwtog'); if (!b) return; const i = b.parentElement.querySelector('input'); if (!i) return;
  const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
});
// ===== Round 29: Explore tab =====
let EXQ = '', EXR = 'week', EXP = 0;
const EXN = 30;
function exTile(p) {
  const tile = p.image_path ? `<img loading="lazy" decoding="async" alt="Post picture" src="${esc(pubUrl(thumbOf(p.image_path)))}">` : `<div class="extxt">${p.code ? '<code>&lt;/&gt;</code>' : ''}${esc(String(p.body || '').replace(/\s+/g, ' ').slice(0, 90))}</div>`;
  return `<button class="extile" data-act="popen" data-id="${p.id}" aria-label="Open post">${tile}<span class="exmeta">♥ ${Number(p.likes) || 0} · 💬 ${Number(p.comments) || 0}</span></button>`;
}
async function exFetch(page) {
  const sinceMs = { day: 864e5, week: 7 * 864e5 }[EXR];
  let q = sb.from('feed').select('id,author,body,image_path,code,likes,comments,created_at').order('likes', { ascending: false }).order('created_at', { ascending: false }).range(page * EXN, page * EXN + EXN - 1);
  if (sinceMs) q = q.gte('created_at', new Date(Date.now() - sinceMs).toISOString());
  const t = EXQ.trim().replace(/[%,()]/g, ' ');
  if (t) q = q.ilike('body', '%' + t.replace(/_/g, '\\_') + '%');
  const { data, error } = await q; if (error) throw error; return data || [];
}
async function exPeople() {
  const box = $('#expeople'); if (!box || EXQ) return;
  const [pp, fl] = await Promise.all([sb.from('public_profiles').select('id,name,avatar_url,skills,username').neq('id', me.id).order('id').limit(60), sb.from('follows').select('followee').eq('follower', me.id).limit(500)]);
  if (pp.error) return;
  const fo = new Set((fl.data || []).map(x => x.followee)), mine = new Set((profile?.skills || []).map(x => String(x).toLowerCase()));
  const list = (pp.data || []).filter(p => !fo.has(p.id)).map(p => ({ p, n: (p.skills || []).filter(x => mine.has(String(x).toLowerCase())).length })).sort((a, b) => b.n - a.n).slice(0, 10);
  if (!list.length || !$('#expeople')) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="sec">People to follow</div><div class="expl">${list.map(({ p, n }) => `<div class="expc"><div role="button" data-act="user" data-id="${p.id}">${avatar(p.name, p.avatar_url)}<b>${esc(p.name)}</b><span>${n ? 'Shares ' + n + ' skill' + (n > 1 ? 's' : '') : esc((p.skills || [])[0] || 'Developer')}</span></div><button class="btn btn-sm btn-primary" data-act="exfol" data-id="${p.id}">Follow</button></div>`).join('')}</div>`;
}
async function vExplore() {
  const box = $('#home'); if (!box) return;
  EXP = 0;
  box.innerHTML = `<form data-form="exsearch" class="exsearch"><input class="form-control" name="q" value="${esc(EXQ)}" placeholder="Search posts or #tags" aria-label="Search posts" maxlength="60"></form>
  <div id="expeople"></div>
  <div class="exchips" id="exchips"></div>
  <div class="exrange"><button data-act="exr" data-r="day" class="${EXR === 'day' ? 'on' : ''}">Today</button><button data-act="exr" data-r="week" class="${EXR === 'week' ? 'on' : ''}">This week</button><button data-act="exr" data-r="all" class="${EXR === 'all' ? 'on' : ''}">All time</button></div>
  <div id="exgrid" class="exgrid"><div class="text-secondary small p-3">Loading…</div></div><div id="exmore"></div>`;
  exPeople().catch(() => { });
  try {
    const data = await exFetch(0);
    const tags = {};
    data.forEach(p => (String(p.body || '').match(/#[A-Za-z0-9_]{2,30}/g) || []).forEach(x => tags[x.toLowerCase()] = (tags[x.toLowerCase()] || 0) + 1));
    const top = Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const ch = $('#exchips'); if (ch) ch.innerHTML = top.map(([x]) => `<button data-act="exq" data-q="${esc(x)}">${esc(x)}</button>`).join('');
    const g = $('#exgrid'); if (!g) return;
    g.innerHTML = data.length ? data.map(exTile).join('') : `<div class="text-secondary small p-3">Nothing here yet${EXQ ? ' for “' + esc(EXQ) + '”' : ' in this range'}. Try All time.</div>`;
    const m = $('#exmore'); if (m) m.innerHTML = data.length === EXN ? '<button class="btn btn-outline-primary w-100 my-3" data-act="exmore">Load more</button>' : '';
  } catch (e) { const g = $('#exgrid'); if (g) g.innerHTML = '<div class="text-secondary small p-3">Could not load Explore. Pull to refresh.</div>'; }
}
Object.assign(acts, {
  exr: d => { EXR = d.r; vExplore(); },
  exq: d => { EXQ = d.q; vExplore(); },
  exmore: async () => {
    const m = $('#exmore'); if (m) m.innerHTML = '<div class="text-secondary small p-2">Loading…</div>';
    try { const data = await exFetch(++EXP); $('#exgrid')?.insertAdjacentHTML('beforeend', data.map(exTile).join('')); if (m) m.innerHTML = data.length === EXN ? '<button class="btn btn-outline-primary w-100 my-3" data-act="exmore">Load more</button>' : ''; }
    catch (e) { EXP--; if (m) m.innerHTML = '<button class="btn btn-outline-primary w-100 my-3" data-act="exmore">Try again</button>'; }
  },
  exfol: async d => {
    const btn = document.querySelector(`.expc [data-act=exfol][data-id="${d.id}"]`); if (btn) btn.disabled = true;
    const { error } = await sb.from('follows').insert({ follower: me.id, followee: d.id });
    if (error) { if (btn) btn.disabled = false; return fail(error, 'Could not follow'); }
    if (btn) { btn.textContent = 'Following ✓'; btn.className = 'btn btn-sm btn-outline-secondary'; }
  }
});
document.addEventListener('input', e => { const i = e.target; if (!i.matches?.('.exsearch input')) return; clearTimeout(vExplore.t); vExplore.t = setTimeout(() => { EXQ = i.value.trim(); const pos = i.selectionStart; vExplore().then(() => { const n = $('.exsearch input'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch { } } }); }, 450); });
forms.exsearch = f => { EXQ = (new FormData(f).get('q') || '').toString().trim(); vExplore(); };

// ===== Round 30: Download my data =====
acts.mydata = async d => {
  const btn = document.querySelector('[data-act=mydata]'); if (btn?.dataset.busy) return; if (btn) { btn.dataset.busy = 1; btn.style.opacity = .6; }
  try {
    const one = async (name, q) => { try { const r = await q; return r.error ? { error: r.error.message } : r.data; } catch (e) { return { error: String(e.message || e) }; } };
    const out = {
      exported_at: new Date().toISOString(), app: 'CoderConnect', account: { id: me.id, email: me.email || null },
      profile: await one('profile', sb.from('profiles').select('*').eq('id', me.id).maybeSingle()),
      posts: await one('posts', sb.from('feed_posts').select('*').eq('author', me.id).order('created_at', { ascending: false }).limit(2000)),
      comments: await one('comments', sb.from('feed_comments').select('*').eq('author', me.id).order('created_at', { ascending: false }).limit(2000)),
      playground_projects: await one('pg', sb.from('playground_projects').select('*').eq('owner', me.id).limit(500)),
      following: await one('following', sb.from('follows').select('followee,created_at').eq('follower', me.id).limit(5000)),
      saved_posts: await one('saved', sb.from('saved_posts').select('*').limit(2000)),
      messages: await one('messages', sb.from('messages').select('*').or(`sender.eq.${me.id},recipient.eq.${me.id}`).order('created_at', { ascending: false }).limit(5000))
    };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'coderconnect-my-data-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('Your data file was downloaded');
  } catch (e) { fail(e, 'Could not export your data'); }
  finally { if (btn) { delete btn.dataset.busy; btn.style.opacity = ''; } }
};

// ===== Round 31: Snippets library + followed tags (needs round17.sql) =====
let MYSN = [], SNQ = '';
const SN_LANG = { html: 'HTML', css: 'CSS', js: 'JavaScript', other: 'Other' };
async function openSnippets() {
  $('#legalT').textContent = 'My snippets';
  $('#legalB').innerHTML = '<div class="sk"></div><div class="sk"></div>';
  bootstrap.Modal.getOrCreateInstance($('#legal')).show();
  const { data, error } = await sb.from('snippets').select('id,title,lang,code,tags,created_at').order('created_at', { ascending: false }).limit(200);
  if (error) { $('#legalB').innerHTML = '<div class="empty">Snippets need round17.sql. Run it once in Supabase, then try again.</div>'; return; }
  MYSN = data || []; SNQ = ''; renderSnippets(true);
}
function renderSnippets(full) {
  const b = $('#legalB'); if (!b) return;
  const q = SNQ.toLowerCase(), list = MYSN.filter(x => !q || (x.title + ' ' + (x.tags || []).join(' ') + ' ' + x.lang).toLowerCase().includes(q));
  const rows = list.length ? list.map(x => `<div class="snrow"><div class="d-flex justify-content-between align-items-start gap-2"><div class="min-w-0"><b>${esc(x.title)}</b> <span class="badge text-bg-secondary">${SN_LANG[x.lang] || 'Other'}</span><div class="small fmut">${(x.tags || []).map(t => '#' + esc(t)).join(' ')} ${ago(x.created_at)}</div></div></div>
    <pre class="snpre">${esc(x.code.slice(0, 220))}${x.code.length > 220 ? '…' : ''}</pre>
    <div class="d-flex gap-1 flex-wrap"><button class="btn btn-sm btn-outline-primary" data-act="sncopy" data-id="${x.id}">Copy</button>${x.lang !== 'other' ? `<button class="btn btn-sm btn-outline-primary" data-act="snopen" data-id="${x.id}">Open in Playground</button>` : ''}<button class="btn btn-sm btn-outline-danger" data-act="sndel" data-id="${x.id}">Delete</button></div></div>`).join('') : `<div class="empty">${MYSN.length ? 'No snippet matches.' : 'No snippets yet. Add one here, or tap Save on a code post.'}</div>`;
  if (full) b.innerHTML = `<form data-form="snnew" class="snform"><input class="form-control mb-2" name="title" maxlength="60" placeholder="Title" required aria-label="Snippet title"><div class="d-flex gap-2 mb-2"><select class="form-select" name="lang" aria-label="Language"><option value="html">HTML</option><option value="css">CSS</option><option value="js">JavaScript</option><option value="other">Other</option></select><input class="form-control" name="tags" maxlength="80" placeholder="tags: css, layout" aria-label="Tags"></div><textarea class="form-control mb-2 snta" name="code" rows="4" maxlength="20000" placeholder="Paste your code" required aria-label="Code" spellcheck="false"></textarea><button class="btn btn-primary w-100">Save snippet</button></form>
    <input class="form-control my-3" id="snq" placeholder="Search your snippets" aria-label="Search snippets" value="${esc(SNQ)}"><div id="snlist">${rows}</div>`;
  else { const l = $('#snlist'); if (l) l.innerHTML = rows; }
}
const snTags = t => String(t || '').split(/[,\s]+/).map(x => x.replace(/^#/, '').trim().toLowerCase()).filter(Boolean).slice(0, 5);
async function snSave(row) {
  const { data, error } = await sb.from('snippets').insert(row).select('id,title,lang,code,tags,created_at').single();
  if (error) { fail(error, 'Could not save the snippet'); return null; } return data;
}
forms.snnew = async f => {
  const v = new FormData(f), btn = f.querySelector('button'); btn.disabled = true;
  const r = await snSave({ title: String(v.get('title') || '').trim(), lang: v.get('lang'), code: String(v.get('code') || ''), tags: snTags(v.get('tags')) });
  btn.disabled = false; if (!r) return;
  MYSN.unshift(r); toast('Snippet saved'); renderSnippets(true);
};
document.addEventListener('input', e => { if (e.target.id === 'snq') { SNQ = e.target.value; renderSnippets(false); } });
Object.assign(acts, {
  psnip: async d => {
    const c = CODE[d.id]; if (!c) return toast('Open the post and try again');
    const card = document.querySelector(`[data-post="${d.id}"]`), t = (card?.querySelector('.fbody')?.textContent || '').replace(/^\S+\s/, '').trim().slice(0, 50) || 'Saved from a post';
    const r = await snSave({ title: t, lang: ['html', 'css', 'js'].includes(c.lang) ? c.lang : 'other', code: c.code, tags: [] });
    if (r) { MYSN.unshift(r); toast('Saved to My snippets'); }
  },
  sncopy: d => { const x = MYSN.find(s => s.id === d.id); x && navigator.clipboard?.writeText(x.code).then(() => toast('Copied'), () => toast('Could not copy')); },
  snopen: d => { const x = MYSN.find(s => s.id === d.id); if (!x) return; bootstrap.Modal.getOrCreateInstance($('#legal')).hide(); forkCode(x.lang, x.code, x.title.slice(0, 40)); },
  sndel: async d => { if (!confirm('Delete this snippet?')) return; const { error } = await sb.from('snippets').delete().eq('id', d.id); if (error) return fail(error, 'Could not delete'); MYSN = MYSN.filter(s => s.id !== d.id); renderSnippets(false); toast('Deleted'); }
});

// followed tags (saved on your account)
let TF = null;
async function loadTF() { if (TF) return TF; const { data, error } = await sb.from('tag_follows').select('tag').order('created_at').limit(20); if (error) return (TF = new Set(), TF.off = true, TF); return (TF = new Set((data || []).map(x => x.tag))); }
function tagRow() {
  $('#tagrow')?.remove(); const h = $('#home'); if (!h || !TF || !TF.size || homeTab !== 'feed') return;
  const d = document.createElement('div'); d.id = 'tagrow'; d.className = 'tagrow';
  d.innerHTML = '<span class="fmut small">Your tags</span>' + [...TF].map(t => `<button type="button" data-act="htag" data-t="${esc(t)}" class="${feedTag === t ? 'on' : ''}">#${esc(t)}</button>`).join('');
  h.prepend(d);
}
const _vFeedTF = vFeed;
vFeed = async function () { const r = await _vFeedTF.apply(this, arguments); try { await loadTF(); tagRow(); } catch { } return r; };
const _vExpTF = vExplore;
vExplore = async function () {
  const r = await _vExpTF.apply(this, arguments);
  try {
    const m = /^#([A-Za-z0-9_]{2,30})$/.exec(EXQ), box = $('#expeople'); if (!m || !box) return r; await loadTF(); if (TF.off || !$('#expeople')) return r;
    const t = m[1].toLowerCase(), on = TF.has(t);
    box.innerHTML = `<button type="button" class="btn btn-sm ${on ? 'btn-outline-secondary' : 'btn-primary'} mb-2" data-act="tagtog" data-t="${esc(t)}">${on ? 'Following #' + esc(t) + ' ✓' : 'Follow #' + esc(t)}</button>`;
  } catch { }
  return r;
};
acts.tagtog = async d => {
  await loadTF(); const t = String(d.t || '').toLowerCase(), on = TF.has(t);
  const r = on ? await sb.from('tag_follows').delete().eq('tag', t) : await sb.from('tag_follows').insert({ tag: t });
  if (r.error) return fail(r.error, 'Could not update tags');
  on ? TF.delete(t) : TF.add(t); toast(on ? 'Unfollowed #' + t : 'Following #' + t); if (homeTab === 'exp') vExplore(); else tagRow();
};

// ===== Round 32: one search box for people, posts, snippets and commands =====
function cmdFind() {
  clearTimeout(cmdFind.t); const inp = $('#cmdq'); if (!inp) return;
  const raw = inp.value.trim();
  if (raw.length < 2) { CMD.extra = []; CMD.xq = ''; return; }
  cmdFind.t = setTimeout(async () => {
    const t = raw.replace(/^#/, '').replace(/[%,()]/g, ' ').trim(); if (t.length < 2) return;
    const like = '%' + t.replace(/_/g, '\\_') + '%', seq = cmdFind.n = (cmdFind.n || 0) + 1;
    const safe = async q => { try { const r = await q; return r.data || []; } catch { return []; } };
    const [pp, ps, sn] = await Promise.all([
      safe(sb.from('public_profiles').select('id,name,username').neq('id', me.id).or(`name.ilike.${like},username.ilike.${like}`).limit(5)),
      safe(sb.from('feed').select('id,body').ilike('body', like).order('likes', { ascending: false }).limit(5)),
      safe(sb.from('snippets').select('id,title').ilike('title', like).limit(4))]);
    if (seq !== cmdFind.n || $('#cmdq')?.value.trim() !== raw) return;
    const ex = [['🔎 Search posts for “' + t + '”', () => { EXQ = raw.startsWith('#') ? raw : t; homeTab = 'exp'; go('discover'); }]];
    pp.forEach(p => ex.push(['👤 ' + (p.name || 'Developer') + (p.username ? ' @' + p.username : ''), () => go('user', p.id)]));
    ps.forEach(p => ex.push(['📝 ' + String(p.body || 'Post').replace(/\s+/g, ' ').slice(0, 60), () => go('post', p.id)]));
    sn.forEach(x => ex.push(['📌 ' + x.title, () => openSnippets()]));
    CMD.extra = ex; CMD.xq = raw; cmdRender();
  }, 300);
}

boot();
