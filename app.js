const C = window.CC_CONFIG;
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const toast = m => { $('#toast-body').textContent = m; bootstrap.Toast.getOrCreateInstance($('#toast')).show(); };
const fail = (e, m) => { console.error(e); toast(m || e.message || 'Something went wrong'); };

if (!C || C.SUPABASE_URL.includes('YOUR-PROJECT')) {
  app.innerHTML = '<div class="cardx"><h3>Connect your backend</h3><p class="mb-0">Open <code>config.js</code> and paste your Supabase URL and anon key, then run <code>schema.sql</code> in the Supabase SQL Editor.</p></div>';
  throw new Error('Supabase not configured');
}
const sb = supabase.createClient(new URL(C.SUPABASE_URL.trim()).origin, C.SUPABASE_ANON_KEY.trim());
let me = null, profile = null, view = 'discover', openChat = null, postChan = null, msgChan = null;

// ---------- helpers ----------
async function nameMap(ids) {
  ids = [...new Set(ids)];
  if (!ids.length) return {};
  const { data } = await sb.from('public_profiles').select('id,name,username,avatar_url').in('id', ids);
  return Object.fromEntries((data || []).map(p => [p.id, p]));
}
const avatar = (name, url) => url ? `<div class="av"><img src="${esc(url)}" alt=""></div>` : `<div class="av">${esc((name || '?')[0])}</div>`;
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
function renderAuth() {
  $('#nav').classList.add('d-none'); $('#out').classList.add('d-none');
  app.innerHTML = `<h2 class="mt-3">Find developers to build with</h2>
  <p class="text-secondary">Match by skills, join communities, chat and call.</p>
  <form data-form="auth" class="cardx">
    <input class="form-control mb-2" name="email" type="email" placeholder="Email" required autocomplete="email">
    <input class="form-control mb-2" name="password" type="password" placeholder="Password (min 6 characters)" minlength="6" required autocomplete="current-password">
    <div class="d-flex gap-2"><button class="btn btn-primary flex-fill" name="mode" value="in">Sign in</button>
    <button class="btn btn-outline-primary flex-fill" name="mode" value="up">Create account</button></div>
  </form>`;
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
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return renderAuth();
  me = session.user;
  const { data } = await sb.from('profiles').select('*').eq('id', me.id).maybeSingle();
  profile = data;
  if (!profile) return renderSetup();
  $('#nav').classList.remove('d-none'); $('#out').classList.remove('d-none');
  subscribeMessages(); showPoints();
  go('discover');
}
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') { me = null; renderAuth(); } });

// ---------- navigation ----------
function go(v, arg) {
  view = v; openChat = null; app.classList.remove('view'); void app.offsetWidth; app.classList.add('view'); if (v === 'friends' || v === 'chat') setUnread(0); app.innerHTML = '<div class="sk"></div><div class="sk"></div><div class="sk"></div>';
  if (postChan) { sb.removeChannel(postChan); postChan = null; }
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  ({ discover: vDiscover, friends: vFriends, communities: vCommunities, profile: vProfile, code: vCode, chat: vChat, community: vCommunity })[v](arg);
}

// ---------- discover ----------
async function vDiscover(opts = {}) {
  queueMicrotask(fillStrip);
  app.innerHTML = hero() + `<div class="sec">Developers</div><form data-form="search" class="d-flex gap-2 mb-2">
    <input class="form-control" name="q" placeholder="Search by name or skill (e.g. rust)" value="${esc(opts.q || '')}">
    <button class="btn btn-primary">Search</button></form>
    <button class="btn btn-sm btn-outline-primary mb-3" data-act="nearby">Find developers near me</button>
    <div id="list"><div class="text-secondary">Loading…</div></div>`;
  let rows = [];
  if (opts.nearby) {
    const { data, error } = await sb.rpc('nearby', { p_lat: opts.nearby.lat, p_lng: opts.nearby.lng, p_radius_km: 100 });
    if (error) return fail(error);
    rows = data;
  } else {
    let q = sb.from('public_profiles').select('*').neq('id', me.id).limit(40);
    if (opts.q) { const t = opts.q.trim().toLowerCase(); q = q.or(`name.ilike.%${t}%,skills.cs.{${t}}`); }
    const { data, error } = await q;
    if (error) return fail(error);
    rows = data;
  }
  const fs = (await sb.from('friendships').select('*')).data || [];
  $('#list').innerHTML = rows.length ? rows.map(p => {
    const f = fs.find(x => x.requester === p.id || x.addressee === p.id);
    const btn = !f ? `<button class="btn btn-sm btn-primary" data-act="add" data-id="${p.id}">Add friend</button>`
      : `<span class="badge text-bg-light border">${f.status === 'accepted' ? 'Friends' : 'Pending'}</span>`;
    return `<div class="cardx"><div class="d-flex justify-content-between align-items-start">
      <div class="d-flex gap-2 align-items-center">${avatar(p.name, p.avatar_url)}<div><b>${esc(p.name)}</b> ${p.is_anonymous ? '<span class="badge text-bg-secondary">anonymous</span>' : ''}
      <div class="small text-secondary">${p.username ? '@' + esc(p.username) : ''}${p.github_username ? ' · github.com/' + esc(p.github_username) : ''}${p.distance_km != null ? ' · ~' + p.distance_km + ' km away' : ''}</div></div></div>${btn}</div>
      ${p.bio ? `<p class="my-2">${esc(p.bio)}</p>` : ''}<div>${skillTags(p.skills)}</div></div>`;
  }).join('') : '<div class="empty">No developers found yet.<br>Try another skill, or invite a friend.<br><button class="btn btn-outline-primary btn-sm mt-2" data-act="share">Copy app link</button></div>';
}

// ---------- friends ----------
async function vFriends() {
  app.innerHTML = '<div class="text-secondary">Loading…</div>';
  const { data: fs, error } = await sb.from('friendships').select('*');
  if (error) return fail(error);
  const names = await nameMap(fs.flatMap(f => [f.requester, f.addressee]));
  const other = f => f.requester === me.id ? f.addressee : f.requester;
  const incoming = fs.filter(f => f.status === 'pending' && f.addressee === me.id);
  const sent = fs.filter(f => f.status === 'pending' && f.requester === me.id);
  const friends = fs.filter(f => f.status === 'accepted');
  const nm = id => esc(names[id]?.name || 'Developer');
  app.innerHTML = `<h3>Requests</h3>${incoming.length ? incoming.map(f => `<div class="cardx d-flex justify-content-between align-items-center">
      <div class="d-flex align-items-center gap-2">${avatar(names[f.requester]?.name, names[f.requester]?.avatar_url)}<b>${nm(f.requester)}</b></div><div class="d-flex gap-1"><button class="btn btn-sm btn-primary" data-act="accept" data-fid="${f.id}">Accept</button>
      <button class="btn btn-sm btn-outline-secondary" data-act="decline" data-fid="${f.id}">Decline</button></div></div>`).join('') : '<p class="text-secondary">No pending requests.</p>'}
    ${sent.length ? `<p class="small text-secondary">Waiting on: ${sent.map(f => nm(other(f))).join(', ')}</p>` : ''}
    <h3 class="mt-3">Friends</h3>${friends.length ? friends.map(f => { const id = other(f); return `<div class="cardx d-flex justify-content-between align-items-center">
      <div class="d-flex align-items-center gap-2">${avatar(names[id]?.name, names[id]?.avatar_url)}<b>${nm(id)}</b></div><div class="d-flex gap-1">
      <button class="btn btn-sm btn-primary" data-act="chat" data-id="${id}">Message</button>
      <button class="btn btn-sm btn-outline-primary" data-act="call" data-id="${id}" data-video="0">Voice</button>
      <button class="btn btn-sm btn-outline-primary" data-act="call" data-id="${id}" data-video="1">Video</button></div></div>`; }).join('') : '<div class="empty">No friends yet.<br><button class="btn btn-primary btn-sm mt-2" data-act="nav" data-v="discover">Find developers</button></div>'}`;
}

// ---------- private chat ----------
async function vChat(id) {
  openChat = id;
  const names = await nameMap([id]);
  const { data, error } = await sb.from('messages').select('*')
    .or(`and(sender.eq.${me.id},recipient.eq.${id}),and(sender.eq.${id},recipient.eq.${me.id})`).order('created_at').limit(200);
  if (error) return fail(error);
  app.innerHTML = `<div class="d-flex justify-content-between align-items-center mb-2">
    <button class="btn btn-sm btn-outline-secondary" data-act="nav" data-v="friends">Back</button><b>${esc(names[id]?.name || 'Developer')}</b>
    <button class="btn btn-sm btn-outline-primary" data-act="call" data-id="${id}" data-video="1">Video</button></div>
    <div class="chat" id="chat">${data.map(bubble).join('')}</div>
    <form data-form="send" class="d-flex gap-2 mt-2"><input class="form-control" name="body" placeholder="Message" maxlength="2000" autocomplete="off" required><button class="btn btn-primary">Send</button></form>`;
  const c = $('#chat'); c.scrollTop = c.scrollHeight;
}
const bubble = m => `<div class="bub ${m.sender === me.id ? 'me' : ''}">${esc(m.body)}<small>${time(m.created_at)}</small></div>`;
function pushBubble(m) { const c = $('#chat'); if (!c) return; c.insertAdjacentHTML('beforeend', bubble(m)); c.scrollTop = c.scrollHeight; }

function subscribeMessages() {
  if (msgChan) return;
  msgChan = sb.channel('inbox').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient=eq.${me.id}` }, p => {
    if (view === 'chat' && openChat === p.new.sender) pushBubble(p.new); else { toast('New message received'); setUnread(unread + 1); }
  }).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friendships', filter: `addressee=eq.${me.id}` }, () => { toast('New friend request'); setUnread(unread + 1); }).subscribe();
}

// ---------- calls (integration point) ----------
// Swap this function to use Daily, LiveKit, Twilio or WebRTC + Supabase Realtime signaling.
async function startCall(friendId, video) {
  const room = 'cc-' + [me.id, friendId].sort().join('').replace(/-/g, '').slice(0, 40);
  const url = `${C.CALL_PROVIDER_BASE}${room}#config.startWithVideoMuted=${!video}`;
  await sb.from('messages').insert({ sender: me.id, recipient: friendId, body: `${video ? 'Video' : 'Voice'} call: ${url}` });
  window.open(url, '_blank', 'noopener');
}

// ---------- communities ----------
async function vCommunities() {
  app.innerHTML = '<div class="text-secondary">Loading…</div>';
  const [{ data: cs, error }, { data: ms }] = await Promise.all([
    sb.from('communities').select('*').order('created_at', { ascending: false }), sb.from('community_members').select('community_id,user_id')]);
  if (error) return fail(error);
  const mine = new Set((ms || []).filter(m => m.user_id === me.id).map(m => m.community_id));
  const count = id => (ms || []).filter(m => m.community_id === id).length;
  app.innerHTML = `<form data-form="newcomm" class="cardx"><b>Start a community</b>
    <input class="form-control my-2" name="name" placeholder="Name (e.g. Rust beginners)" minlength="3" maxlength="40" required>
    <input class="form-control mb-2" name="description" placeholder="What is it about?" maxlength="140">
    <button class="btn btn-primary btn-sm">Create community</button></form>
    ${cs.map(c => `<div class="cardx d-flex justify-content-between align-items-center"><div><b>${esc(c.name)}</b>
      <div class="small text-secondary">${esc(c.description)} · ${count(c.id)} members</div></div>
      ${mine.has(c.id) ? `<button class="btn btn-sm btn-primary" data-act="opencomm" data-id="${c.id}">Open</button>`
        : `<button class="btn btn-sm btn-outline-primary" data-act="join" data-id="${c.id}">Join</button>`}</div>`).join('') || '<p class="text-secondary">No communities yet. Start the first one above.</p>'}`;
}

async function vCommunity(id) {
  const [{ data: c }, { data: posts, error }] = await Promise.all([
    sb.from('communities').select('*').eq('id', id).single(),
    sb.from('community_posts').select('*').eq('community_id', id).order('created_at').limit(100)]);
  if (error) return fail(error);
  const names = await nameMap(posts.map(p => p.author));
  const post = p => `<div class="bub ${p.author === me.id ? 'me' : ''}"><small>${esc(names[p.author]?.name || 'Developer')}</small>${esc(p.body)}</div>`;
  app.innerHTML = `<div class="d-flex justify-content-between align-items-center mb-2">
    <button class="btn btn-sm btn-outline-secondary" data-act="nav" data-v="communities">Back</button><b>${esc(c.name)}</b>
    <button class="btn btn-sm btn-outline-danger" data-act="leave" data-id="${id}">Leave</button></div>
    <div class="chat" id="chat">${posts.map(post).join('')}</div>
    <form data-form="post" data-id="${id}" class="d-flex gap-2 mt-2"><input class="form-control" name="body" placeholder="Share something" maxlength="2000" autocomplete="off" required><button class="btn btn-primary">Post</button></form>`;
  const el = $('#chat'); el.scrollTop = el.scrollHeight;
  postChan = sb.channel('c' + id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'community_posts', filter: `community_id=eq.${id}` }, async p => {
    if (!names[p.new.author]) Object.assign(names, await nameMap([p.new.author]));
    if (p.new.author !== me.id) { el.insertAdjacentHTML('beforeend', post(p.new)); el.scrollTop = el.scrollHeight; }
  }).subscribe();
}

// ---------- profile ----------
function vProfile() {
  const p = profile, gh = (me.identities || []).find(i => i.provider === 'github');
  app.innerHTML = `<form data-form="profile" class="cardx">
    <div class="d-flex align-items-center gap-3 mb-3">${avatar(p.display_name || p.username, p.avatar_url)}<div class="flex-fill"><label class="form-label mb-1">Profile picture</label><input class="form-control form-control-sm" type="file" name="pic" accept="image/*"></div></div>
    <label class="form-label">Display name</label><input class="form-control mb-2" name="display_name" value="${esc(p.display_name)}" maxlength="40">
    <label class="form-label">Bio</label><textarea class="form-control mb-2" name="bio" rows="2" maxlength="200">${esc(p.bio)}</textarea>
    <label class="form-label">Skills (comma separated)</label><input class="form-control mb-2" name="skills" value="${esc((p.skills || []).join(', '))}">
    <label class="form-label">GitHub username</label>
    <div class="input-group mb-1"><input class="form-control" name="github_username" value="${esc(p.github_username || gh?.identity_data?.user_name || '')}">
    <button type="button" class="btn btn-outline-primary" data-act="github">Link with GitHub</button></div>
    <div class="form-text mb-3">${gh ? 'Verified through GitHub sign-in.' : 'Typed usernames are checked against GitHub when you save.'}</div>
    <div class="form-check form-switch mb-2"><input class="form-check-input" type="checkbox" name="is_anonymous" id="an" ${p.is_anonymous ? 'checked' : ''}>
    <label class="form-check-label" for="an">Anonymous profile (others see only your alias)</label></div>
    <input class="form-control mb-3" name="anon_alias" placeholder="Alias, e.g. NightOwl" value="${esc(p.anon_alias)}" maxlength="30">
    <div class="form-check form-switch mb-3"><input class="form-check-input" type="checkbox" name="share_location" id="loc" ${p.share_location ? 'checked' : ''}>
    <label class="form-check-label" for="loc">Appear in nearby search (shares your approximate area, about 1 km)</label></div>
    <button class="btn btn-primary w-100">Save profile</button></form>`;
}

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
  call: d => startCall(d.id, d.video === '1').catch(e => fail(e)),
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
  auth: async (f, ev) => {
    const email = f.email.value, password = f.password.value;
    const { error } = ev.submitter.value === 'up' ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
    if (error) return fail(error);
    const { data: { session } } = await sb.auth.getSession();
    session ? boot() : toast('Check your email to confirm, then sign in');
  },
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
  profile: async f => {
    let gh = f.github_username.value.trim().replace(/^@/, '') || null;
    if (gh) { try { const r = await fetch('https://api.github.com/users/' + encodeURIComponent(gh)); if (!r.ok) return toast('GitHub user not found'); } catch { /* offline: save anyway */ } }
    const upd = { display_name: f.display_name.value.trim() || null, bio: f.bio.value.trim(), github_username: gh,
      skills: f.skills.value.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 12),
      is_anonymous: f.is_anonymous.checked, anon_alias: f.anon_alias.value.trim() || null, share_location: f.share_location.checked };
    if (upd.share_location) {
      try { const c = await getCoords(); upd.lat = Math.round(c.lat * 100) / 100; upd.lng = Math.round(c.lng * 100) / 100; }
      catch (e) { upd.share_location = false; f.share_location.checked = false; toast(e.message); }
    } else { upd.lat = null; upd.lng = null; }
    const file = f.pic?.files?.[0];
    if (file) {
      try {
        const path = `${me.id}/${crypto.randomUUID()}.jpg`;
        const { error: ue } = await sb.storage.from('avatars').upload(path, await resizeImg(file), { contentType: 'image/jpeg' });
        if (ue) throw ue;
        upd.avatar_url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl;
      } catch (e) { return fail(e, 'Picture not saved. Run security_and_avatars.sql in Supabase first.'); }
    }
    const { data, error } = await sb.from('profiles').update(upd).eq('id', me.id).select().single();
    error ? fail(error) : (profile = data, toast('Profile saved'));
  }
};
document.addEventListener('submit', e => { const f = e.target.closest('[data-form]'); if (!f) return; e.preventDefault(); const b = e.submitter; if (b) b.disabled = true; Promise.resolve(forms[f.dataset.form](f, e)).finally(() => { if (b) b.disabled = false; }); });

// ---------- challenges, playground, leaderboard ----------
const hue = s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
const CHALLENGES = [
  { id: 'sum-even', title: 'Sum the evens', desc: 'Return the sum of all even numbers in an array.', tests: [[[[1,2,3,4]],6],[[[]],0],[[[7,9]],0],[[[2,2,10]],14]] },
  { id: 'reverse-words', title: 'Reverse the words', desc: 'Reverse word order: "hi dev" becomes "dev hi".', tests: [[['hi dev'],'dev hi'],[['a b c'],'c b a'],[['solo'],'solo']] },
  { id: 'palindrome', title: 'Palindrome check', desc: 'Return true if the text reads the same both ways, ignoring case and spaces.', tests: [[['Never odd or even'],true],[['code'],false],[['A'],true]] },
  { id: 'count-unique', title: 'Count unique values', desc: 'Return how many distinct values an array has.', tests: [[[[1,1,2,3,3]],3],[[[]],0],[[['a','a']],1]] },
  { id: 'anagram', title: 'Anagram pair', desc: 'solve(a, b) returns true if both strings use the same letters.', tests: [[['listen','silent'],true],[['abc','abd'],false],[['aab','aba'],true]] }
];
const todaysChallenge = () => CHALLENGES[Math.floor(Date.now() / 864e5) % CHALLENGES.length];

function hero() {
  const ch = todaysChallenge();
  return `<div class="hero"><div><small>Daily challenge · +10 points</small><h2>${esc(ch.title)}</h2><p>${esc(ch.desc)}</p>
    <button class="btn btn-light btn-sm" data-act="nav" data-v="code">Solve it</button></div><div class="orb"></div></div>
    ${profile && !(profile.skills || []).length ? '<div class="cardx d-flex justify-content-between align-items-center mt-3"><span>Add your skills to get better matches.</span><button class="btn btn-sm btn-primary" data-act="nav" data-v="profile">Add skills</button></div>' : ''}<div class="sec">Featured communities</div><div id="strip" class="strip"></div>`;
}
async function fillStrip() {
  const { data } = await sb.from('communities').select('*').order('created_at', { ascending: false }).limit(8);
  const el = $('#strip'); if (!el) return;
  el.innerHTML = (data || []).map(c => `<div class="ccard" data-act="nav" data-v="communities" style="--h:${hue(c.name)}"><div class="top"></div>
    <div class="in"><b>${esc(c.name)}</b><small>${esc(c.description)}</small></div></div>`).join('') || '<div class="text-secondary small">No communities yet. Start one in Groups.</div>';
}

function runTests(code, ch) {
  return new Promise(res => {
    const src = `${code}\nonmessage=()=>{try{postMessage({ok:${JSON.stringify(ch.tests)}.map(([a,e])=>JSON.stringify(solve(...a))===JSON.stringify(e))})}catch(e){postMessage({err:String(e)})}}`;
    const w = new Worker(URL.createObjectURL(new Blob([src])));
    const t = setTimeout(() => { w.terminate(); res({ err: 'Timed out. Check for an infinite loop.' }); }, 2000);
    w.onmessage = e => { clearTimeout(t); w.terminate(); res(e.data); };
    w.onerror = e => { clearTimeout(t); w.terminate(); res({ err: e.message || 'Code error' }); e.preventDefault(); };
    w.postMessage(0);
  });
}

async function vCode(tab = 'challenge') {
  const seg = `<div class="seg">${['challenge', 'playground', 'leaderboard'].map(t => `<button class="${t === tab ? 'on' : ''}" data-act="codetab" data-t="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>`;
  if (tab === 'challenge') {
    const ch = todaysChallenge();
    const { data } = await sb.from('challenge_solves').select('challenge_id');
    const done = (data || []).some(s => s.challenge_id === ch.id);
    app.innerHTML = `${seg}<div class="cardx"><h3>${esc(ch.title)}</h3><p class="mb-1">${esc(ch.desc)}</p>
      <small class="text-secondary">Write a JavaScript function named <code>solve</code>. ${done ? 'You already solved this one.' : 'Pass every test for +10 points.'}</small></div>
      <textarea id="code" class="code" spellcheck="false" autocapitalize="off">function solve(input) {\n  \n}</textarea>
      <button class="btn btn-primary w-100 mt-2" data-act="runch">Run tests</button><div id="res" class="mt-2"></div>`;
  } else if (tab === 'playground') {
    app.innerHTML = `${seg}<div class="seg"><button class="on" data-act="pgtab" data-t="html">HTML</button><button data-act="pgtab" data-t="css">CSS</button></div>
      <textarea id="pgh" class="code" spellcheck="false" autocapitalize="off">&lt;div class="card"&gt;\n  &lt;h1&gt;My home&lt;/h1&gt;\n  &lt;p&gt;Change me, then press Preview.&lt;/p&gt;\n&lt;/div&gt;</textarea>
      <textarea id="pgc" class="code d-none" spellcheck="false" autocapitalize="off">body{font-family:sans-serif;background:#fdf6ee;display:grid;place-items:center;min-height:100vh;margin:0}\n.card{background:#fff;padding:24px;border-radius:16px;box-shadow:0 8px 30px #0002}\nh1{color:#7C5CFF}</textarea>
      <button class="btn btn-primary w-100 mt-2" data-act="runpg">Preview</button><iframe id="pg" class="pg" sandbox=""></iframe>`;
    acts.runpg();
  } else {
    const { data, error } = await sb.rpc('leaderboard');
    if (error) return fail(error, 'Leaderboard needs upgrade.sql run in Supabase');
    app.innerHTML = seg + ((data || []).map((r, i) => `<div class="cardx d-flex align-items-center gap-3"><b style="width:22px">${i + 1}</b>
      <div class="av">${esc(r.name[0] || '?')}</div><div class="flex-fill"><b>${esc(r.name)}</b></div><b>${r.points} pts</b></div>`).join('') || '<p class="text-secondary">No scores yet. Solve today\'s challenge to be first.</p>');
  }
}

let unread = 0;
function setUnread(n) { unread = n; document.querySelector('[data-v=friends]')?.classList.toggle('dot', n > 0); }
async function showPoints() {
  const { count, error } = await sb.from('challenge_solves').select('*', { count: 'exact', head: true });
  const el = $('#pts'); if (error || !el) return;
  el.textContent = '⚡ ' + (count || 0) * 10 + ' pts'; el.classList.remove('d-none');
}
Object.assign(acts, {
  share: () => navigator.clipboard?.writeText(location.href.split('#')[0]).then(() => toast('App link copied')),
  codetab: d => vCode(d.t),
  runpg: () => { $('#pg').srcdoc = `<style>${$('#pgc').value}</style>${$('#pgh').value}`; },
  pgtab: d => { $('#pgh').classList.toggle('d-none', d.t !== 'html'); $('#pgc').classList.toggle('d-none', d.t !== 'css'); document.querySelectorAll('[data-act=pgtab]').forEach(x => x.classList.toggle('on', x.dataset.t === d.t)); },
  runch: async () => {
    const ch = todaysChallenge(), out = $('#res');
    out.innerHTML = '<span class="text-secondary">Running…</span>';
    const r = await runTests($('#code').value, ch);
    if (r.err) return out.innerHTML = `<span class="bad">${esc(r.err)}</span>`;
    const pass = r.ok.filter(Boolean).length;
    out.innerHTML = r.ok.map((o, i) => `<div class="${o ? 'ok' : 'bad'}">Test ${i + 1}: ${o ? 'passed' : 'failed'}</div>`).join('');
    if (pass === r.ok.length) {
      const { error } = await sb.from('challenge_solves').insert({ user_id: me.id, challenge_id: ch.id });
      toast(error ? 'All tests passed. Points were already counted.' : 'Solved! +10 points'); showPoints();
    }
  }
});


boot();
