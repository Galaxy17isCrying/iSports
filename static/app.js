const COLORS = {red_bull:'#3671C6',ferrari:'#E8002D',mercedes:'#27F4D2',mclaren:'#FF8000',aston_martin:'#229971',alpine:'#FF87BC',williams:'#64C4FF',rb:'#6692FF',haas:'#B6BABD',sauber:'#52E252',audi:'#C9C9C9',cadillac:'#9AA0A6'};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

class Api {
  async get(path) {
    let r;
    try { r = await fetch('/api/' + path); } catch { throw new Error("Can't reach the server. Check your connection."); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.detail || 'Something went wrong.');
    return body;
  }
}

class App {
  constructor() {
    this.api = new Api(); this.view = 'home';
    this.season = String(new Date().getFullYear());
    this.races = []; this.timer = null;
    const sel = $('#season');
    for (let y = new Date().getFullYear(); y >= 1950; y--) sel.add(new Option(y, y));
    sel.value = this.season;
    sel.onchange = () => { this.season = sel.value; this.render(); };
    $('#nav').onclick = e => { const b = e.target.closest('button'); if (b) this.go(b.dataset.v); };
    const light = localStorage.getItem('theme') === 'light';
    document.documentElement.classList.toggle('light', light);
    $('#theme').onclick = () => localStorage.setItem('theme', document.documentElement.classList.toggle('light') ? 'light' : 'dark');
    this.render();
  }
  go(v, arg) {
    this.view = v; this.arg = arg;
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    this.render();
  }
  async render() {
    clearInterval(this.timer);
    const el = $('#view');
    el.innerHTML = '<div class="skel"></div>'.repeat(4);
    try {
      this.races = await this.api.get('schedule/' + this.season);
      el.innerHTML = await this[this.view]();
      this.after?.(); this.after = null;
      el.focus({preventScroll:true});
    } catch (e) {
      el.innerHTML = `<div class="msg"><h2>We couldn't load this</h2><p>${esc(e.message)}</p><button class="btn" onclick="app.render()">Try again</button></div>`;
    }
  }
  when(r) { return new Date(`${r.date}T${r.time || '12:00:00Z'}`); }
  fmt(d) { return d.toLocaleString(undefined, {weekday:'short', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}); }
  nextRace() { return this.races.find(r => this.when(r) > new Date()); }
  col(id) { return COLORS[id] || '#888'; }

  async home() {
    const nx = this.nextRace(), done = this.races.filter(r => this.when(r) <= new Date());
    const hero = nx ? `<section class="hero"><div><h1>${esc(nx.raceName)}</h1>
      <p class="sub">${esc(nx.Circuit.circuitName)}, ${esc(nx.Circuit.Location.locality)}. Lights out ${this.fmt(this.when(nx))} your time.</p></div>
      <div class="lights" id="lights">${'<i></i>'.repeat(5)}</div><div class="count" id="count"></div></section>`
      : `<section class="hero"><h1>${this.season} season</h1><p class="sub">No upcoming races this season. Pick a race in Results to relive one.</p></section>`;
    const s = await this.api.get('standings/driver/' + this.season);
    const top = s.rows.slice(0, 5).map(d => `<div class="card" style="border-left:5px solid ${this.col(d.Constructors[0]?.constructorId)}"><h3>${d.position}. ${esc(d.Driver.givenName)} ${esc(d.Driver.familyName)}</h3><p>${esc(d.Constructors[0]?.name)} · ${d.points} pts</p></div>`).join('');
    const last = done.at(-1);
    this.after = () => nx && this.tick(nx);
    return hero + `<h2>Championship top five</h2><div class="grid">${top || '<p class="sub">Standings appear after the first race.</p>'}</div>` +
      (last ? `<h2>Latest race</h2><button class="card" onclick="app.go('results',${last.round})"><h3>${esc(last.raceName)}</h3><p>See full results</p></button>` : '');
  }
  tick(nx) {
    const t = this.when(nx), run = () => {
      let s = Math.max(0, Math.floor((t - new Date()) / 1000));
      const p = [['days', 86400], ['hours', 3600], ['minutes', 60], ['seconds', 1]].map(([n, u]) => { const v = Math.floor(s / u); s -= v * u; return `<div>${v}<small>${n}</small></div>`; });
      const c = $('#count'); if (c) c.innerHTML = p.join('');
      const lit = Math.min(5, Math.max(0, 5 - Math.ceil((t - new Date()) / 60000)));
      document.querySelectorAll('#lights i').forEach((l, i) => l.classList.toggle('lit', i < lit));
    };
    run(); this.timer = setInterval(run, 1000);
  }
  async calendar() {
    const nx = this.nextRace();
    return `<h1>${this.season} calendar</h1><p class="sub">Times shown in your local time zone.</p><div class="grid">` +
      this.races.map(r => { const past = this.when(r) <= new Date(), isNext = r === nx;
        return `<button class="card" onclick="app.go('results',${r.round})"><span class="tag ${isNext ? 'next' : past ? 'done' : ''}">${isNext ? 'Next up' : past ? 'Completed' : 'Upcoming'}</span>
        <h3>Round ${r.round}: ${esc(r.raceName)}</h3><p>${esc(r.Circuit.circuitName)}, ${esc(r.Circuit.Location.country)}</p><p>${this.fmt(this.when(r))}</p></button>`; }).join('') + '</div>';
  }
  async drivers() {
    const s = await this.api.get('standings/driver/' + this.season), max = +s.rows[0]?.points || 1;
    if (!s.rows.length) return this.empty('Driver standings');
    return `<h1>Driver standings</h1><p class="sub">After round ${s.round}</p><div class="wrap"><table><tr><th>Pos</th><th>Driver</th><th>Team</th><th>Wins</th><th class="pts">Points</th></tr>` +
      s.rows.map(d => { const c = this.col(d.Constructors[0]?.constructorId);
        return `<tr style="--c:${c}"><td class="pos">${d.position}</td><td>${esc(d.Driver.givenName)} <b>${esc(d.Driver.familyName)}</b></td><td class="team">${esc(d.Constructors[0]?.name)}</td><td>${d.wins}</td><td>${d.points}<div class="bar" style="width:${d.points / max * 100}%"></div></td></tr>`; }).join('') + '</table></div>';
  }
  async constructors() {
    const s = await this.api.get('standings/constructor/' + this.season), max = +s.rows[0]?.points || 1;
    if (!s.rows.length) return this.empty('Team standings');
    return `<h1>Team standings</h1><p class="sub">After round ${s.round}</p><div class="wrap"><table><tr><th>Pos</th><th>Team</th><th>Wins</th><th class="pts">Points</th></tr>` +
      s.rows.map(t => `<tr style="--c:${this.col(t.Constructor.constructorId)}"><td class="pos">${t.position}</td><td class="team">${esc(t.Constructor.name)}</td><td>${t.wins}</td><td>${t.points}<div class="bar" style="width:${t.points / max * 100}%"></div></td></tr>`).join('') + '</table></div>';
  }
  async results() {
    const done = this.races.filter(r => this.when(r) <= new Date());
    if (!done.length) return this.empty('Race results');
    const rnd = this.arg || done.at(-1).round, race = await this.api.get(`results/${this.season}/${rnd}`);
    const opts = done.map(r => `<option value="${r.round}" ${r.round == rnd ? 'selected' : ''}>R${r.round} ${esc(r.raceName)}</option>`).join('');
    this.after = () => $('#pick').onchange = e => this.go('results', e.target.value);
    if (!race) return `<h1>Results</h1><select id="pick">${opts}</select><div class="msg">Results for this race aren't published yet.</div>`;
    return `<h1>${esc(race.raceName)}</h1><p class="sub">${esc(race.Circuit.circuitName)}. ${esc(race.date)}</p><p><select id="pick" aria-label="Choose race">${opts}</select></p>
      <div class="wrap"><table><tr><th>Pos</th><th>Driver</th><th>Team</th><th>Grid</th><th>Time or status</th><th>Pts</th></tr>` +
      race.Results.map(x => `<tr style="--c:${this.col(x.Constructor.constructorId)}"><td class="pos">${esc(x.positionText)}</td><td>${esc(x.Driver.givenName)} <b>${esc(x.Driver.familyName)}</b></td><td class="team">${esc(x.Constructor.name)}</td><td>${x.grid}</td><td>${esc(x.Time?.time || x.status)}</td><td>${x.points}</td></tr>`).join('') + '</table></div>';
  }
  empty(what) { return `<h1>${what}</h1><div class="msg"><p>Nothing here yet for ${this.season}. Pick another season above, or check back after the first race.</p></div>`; }
}
