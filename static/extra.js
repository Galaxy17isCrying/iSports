const plain = s => String(s || '').normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase();
const CLOSE = '<form method="dialog"><button class="btn">Close</button></form>';

Object.assign(App.prototype, {
  photo(d, hs) {
    const h = hs[d.Driver.code], ok = h && plain(h.last) === plain(d.Driver.familyName);
    return `<div class="ph">${esc(d.Driver.givenName[0] + d.Driver.familyName[0])}${ok ? `<img src="${esc(h.url)}" alt="${esc(d.Driver.familyName)}" loading="lazy" onerror="this.remove()">` : ''}</div>`;
  },
  async drivers() {
    const [s, hs] = await Promise.all([this.api.get('standings/driver/' + this.season), this.api.get('headshots').catch(() => ({}))]);
    if (!s.rows.length) return this.empty('Drivers');
    return `<h1>Drivers</h1><p class="sub">${this.season} season, after round ${s.round}. Select a driver to see career stats.</p><div class="grid">` +
      s.rows.map(d => `<button class="card dcard" style="--c:${this.col(d.Constructors[0]?.constructorId)}" onclick="app.driver('${esc(d.Driver.driverId)}')">
        ${this.photo(d, hs)}<div><h3>${esc(d.Driver.givenName)} ${esc(d.Driver.familyName)}</h3><p>${esc(d.Constructors[0]?.name)}</p>
        <p><b>P${d.position}</b> · ${d.points} pts · ${d.wins} wins</p></div></button>`).join('') + '</div>';
  },
  async driver(id) {
    const dlg = $('#dlg'); dlg.innerHTML = '<p>Loading career stats…</p>'; dlg.showModal();
    try {
      const d = await this.api.get('driver/' + id);
      dlg.innerHTML = `<h2>${esc(d.name)}</h2><p class="sub">${esc(d.nationality)}${d.number ? ' · #' + esc(d.number) : ''} · born ${esc(d.born)}</p>
        <div class="stats">${[['Titles', d.titles], ['Wins', d.wins], ['Podiums', d.podiums], ['Poles', d.poles], ['Race starts', d.starts]].map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>${CLOSE}`;
    } catch (e) { dlg.innerHTML = `<p>${esc(e.message)}</p>${CLOSE}`; }
  },
  async circuits() {
    if (this.arg) return this.circuit(this.arg);
    const seen = new Map(this.races.map(r => [r.Circuit.circuitId, r]));
    return `<h1>Circuits</h1><p class="sub">${this.season} season. Select a circuit for its map and stats.</p><div class="grid">` +
      [...seen.values()].map(r => `<button class="card" onclick="app.go('circuits','${esc(r.Circuit.circuitId)}')"><h3>${esc(r.Circuit.circuitName)}</h3><p>${esc(r.Circuit.Location.locality)}, ${esc(r.Circuit.Location.country)}</p></button>`).join('') + '</div>';
  },
  async circuit(id) {
    const c = await this.api.get('circuit/' + id), ci = c.circuit, lr = c.lap_record;
    this.z = 1;
    this.after = async () => {
      const m = $('#map');
      try {
        const r = await this.api.get(`circuit/${id}/map`);
        m.innerHTML = r.points ? `<div class="mapbox">${this.mapSvg(r.points)}</div><p><button class="btn" onclick="app.zoom(1.3)" aria-label="Zoom in">+</button> <button class="btn" onclick="app.zoom(1/1.3)" aria-label="Zoom out">−</button></p>
          <p class="sub">Traced from real car GPS data in the ${r.year} race. Layouts change over the years.</p>`
          : '<p class="sub">No GPS map is available for this circuit. Map data starts in 2023.</p>';
      } catch (e) { m.innerHTML = `<p class="sub">${esc(e.message)}</p>`; }
    };
    return `<p><button class="btn" onclick="app.go('circuits')">Back to circuits</button></p><h1>${esc(ci.circuitName)}</h1>
      <p class="sub">${esc(ci.Location.locality)}, ${esc(ci.Location.country)}</p>
      <div id="map"><div class="skel"></div><p class="sub">Drawing the track…</p></div>
      <div class="stats"><div><b>${c.races_held}</b><span>Grands Prix held</span></div>
      <div><b>${lr ? esc(lr.time) : 'n/a'}</b><span>${lr ? `Fastest race lap: ${esc(lr.driver)}, ${esc(lr.year)}` : 'Fastest lap (records start 2004)'}</span></div>
      ${c.top_winners.map(([n, w]) => `<div><b>${w}</b><span>wins: ${esc(n)}</span></div>`).join('')}</div>
      <h2>Recent winners</h2><div class="wrap"><table><tr><th>Year</th><th>Driver</th><th>Team</th></tr>${c.recent.map(r => `<tr><td>${esc(r.year)}</td><td>${esc(r.driver)}</td><td>${esc(r.team)}</td></tr>`).join('')}</table></div>`;
  },
  zoom(f) { this.z = Math.min(4, Math.max(1, this.z * f)); $('#trk').style.width = this.z * 100 + '%'; },
  mapSvg(p) {
    const xs = p.map(a => a[0]), ys = p.map(a => a[1]), x0 = Math.min(...xs), y0 = Math.min(...ys),
      w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = 900 / Math.max(w, h), pad = 40;
    const pts = p.map(a => [(a[0] - x0) * k + pad, (h - (a[1] - y0)) * k + pad]);
    const d = 'M' + pts.map(a => a[0].toFixed(1) + ' ' + a[1].toFixed(1)).join('L') + 'Z';
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
    return `<svg id="trk" viewBox="0 0 ${w * k + pad * 2} ${h * k + pad * 2}" role="img" aria-label="Track layout"><path d="${d}" class="t1"/><path d="${d}" class="t2"/>
      <circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="11" class="sf"><title>Start and finish</title></circle>
      ${still ? '' : `<circle r="8" class="car"><animateMotion dur="9s" repeatCount="indefinite" path="${d}"/></circle>`}</svg>`;
  }
});
const app = new App();
