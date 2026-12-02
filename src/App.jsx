import { useEffect, useMemo, useState } from 'react';

const TEAM_COLORS = {
  red_bull: '#4787ff',
  ferrari: '#ff3b4e',
  mercedes: '#20d8bb',
  mclaren: '#ff8b38',
  aston_martin: '#43b995',
  alpine: '#ff78ae',
  williams: '#59baff',
  rb: '#829eff',
  haas: '#aab0b9',
  sauber: '#61db66',
  audi: '#d3d5d9',
  cadillac: '#b2a987',
};

const NAV_ITEMS = [
  ['home', 'Overview'],
  ['calendar', 'Calendar'],
  ['circuits', 'Circuits'],
  ['drivers', 'Drivers'],
  ['constructors', 'Teams'],
  ['results', 'Results'],
];

async function api(path, signal) {
  let response;
  try {
    response = await fetch(`/api/${path}`, { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error("Can't reach the server. Check your connection.");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || 'Something went wrong.');
  return body;
}

function useResource(path, refreshKey = '') {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) });

  useEffect(() => {
    if (!path) {
      setState({ data: null, error: null, loading: false });
      return undefined;
    }
    const controller = new AbortController();
    setState({ data: null, error: null, loading: true });
    api(path, controller.signal)
      .then(data => setState({ data, error: null, loading: false }))
      .catch(error => {
        if (error.name !== 'AbortError') setState({ data: null, error, loading: false });
      });
    return () => controller.abort();
  }, [path, refreshKey]);

  return state;
}

function getRaceDate(race) {
  return new Date(`${race.date}T${race.time || '12:00:00Z'}`);
}

function formatRaceDate(date) {
  return date.toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function teamColor(id) {
  return TEAM_COLORS[id] || '#858995';
}

function getInitials(driver) {
  return `${driver.givenName?.[0] || ''}${driver.familyName?.[0] || ''}`;
}

function Header({ view, setView, season, setSeason, theme, setTheme }) {
  const currentYear = new Date().getFullYear();
  return (
    <header className="topbar">
      <a className="brand" href="#overview" onClick={event => { event.preventDefault(); setView('home'); }}>
        <span className="brand-mark">F1</span>
        <span>pulse<span className="brand-period">.</span></span>
      </a>
      <nav className="primary-nav" aria-label="Main navigation">
        {NAV_ITEMS.map(([id, label]) => (
          <button key={id} className={view === id ? 'nav-item active' : 'nav-item'} onClick={() => setView(id)}>
            {label}
          </button>
        ))}
      </nav>
      <div className="header-actions">
        <label className="season-select">
          <span className="sr-only">Season</span>
          <select value={season} onChange={event => setSeason(event.target.value)}>
            {Array.from({ length: currentYear - 1949 }, (_, index) => String(currentYear - index)).map(year => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>
          <span className="select-chevron" aria-hidden="true">⌄</span>
        </label>
        <button className="theme-toggle" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} appearance`}>
          <span aria-hidden="true">{theme === 'dark' ? '☼' : '◐'}</span>
        </button>
      </div>
    </header>
  );
}

function Loading({ label = 'Loading race data' }) {
  return <div className="loading-state" role="status"><span className="loader" />{label}<span className="sr-only">…</span></div>;
}

function ErrorState({ error, onRetry }) {
  return (
    <section className="empty-state error-state">
      <span className="eyebrow">A quick pit stop</span>
      <h2>We couldn’t load this.</h2>
      <p>{error.message}</p>
      {onRetry && <button className="button button-dark" onClick={onRetry}>Try again <span aria-hidden="true">↗</span></button>}
    </section>
  );
}

function EmptyState({ title, children }) {
  return (
    <section className="empty-state">
      <span className="eyebrow">F1 Pulse · {title}</span>
      <h2>It’s a quiet moment.</h2>
      <p>{children}</p>
    </section>
  );
}

function Countdown({ race }) {
  const raceTime = getRaceDate(race).getTime();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  let remaining = Math.max(0, Math.floor((raceTime - now) / 1000));
  const units = [
    ['days', 86400],
    ['hours', 3600],
    ['minutes', 60],
    ['seconds', 1],
  ].map(([label, size]) => {
    const value = Math.floor(remaining / size);
    remaining -= value * size;
    return [label, String(value).padStart(2, '0')];
  });

  return (
    <div className="countdown" aria-label="Countdown to race">
      {units.map(([label, value], index) => (
        <div className="count-unit" key={label}>
          <span className="count-value">{value}</span>
          <span className="count-label">{label}</span>
          {index < units.length - 1 && <span className="count-separator" aria-hidden="true">:</span>}
        </div>
      ))}
    </div>
  );
}

function RaceArtwork() {
  return (
    <div className="race-artwork" aria-hidden="true">
      <div className="art-glow" />
      <svg className="art-track" viewBox="0 0 640 450" fill="none">
        <path d="M37 289c17-44 63-53 93-23l50 51c18 18 42 21 62 6l86-66c28-22 60-27 90-12l46 23c31 16 66 8 85-20l35-53c18-27 52-34 75-14l26 22" />
        <path d="M16 339c29-71 96-85 143-39l49 49c5 5 12 6 18 2l87-67c44-34 98-42 147-18l46 23c10 5 21 2 27-7l35-53c35-53 102-66 149-26l22 19" />
        <path d="M0 390c43-99 130-117 192-55l48 48c31 31 77 35 112 8l86-66c60-46 136-60 204-27l45 22c54 27 119 11 152-39l35-53c52-79 153-98 222-39" />
      </svg>
      <div className="art-orb orb-one" />
      <div className="art-orb orb-two" />
      <div className="art-label">Race<br />weekend<br /><span>starts here.</span></div>
    </div>
  );
}

function HomeView({ season, races, onNavigate }) {
  const nextRace = races.find(race => getRaceDate(race) > new Date());
  const completedRaces = races.filter(race => getRaceDate(race) <= new Date());
  const standings = useResource(`standings/driver/${season}`, season);

  if (standings.loading) return <Loading label="Getting the grid ready" />;
  if (standings.error) return <ErrorState error={standings.error} />;

  const drivers = standings.data?.rows || [];
  const latestRace = completedRaces.at(-1);
  return (
    <div className="page page-home">
      <section className="home-hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="live-dot" /> {season} SEASON · THE GRID IS YOURS</span>
          {nextRace ? (
            <>
              <h1>Every second<br />counts<span className="heading-period">.</span></h1>
              <p className="hero-description">The next chapter of the season is almost here. Catch the build-up, the lights and everything in between.</p>
              <div className="hero-race">
                <span className="race-number">{String(nextRace.round).padStart(2, '0')}</span>
                <span><b>{nextRace.raceName}</b><small>{nextRace.Circuit.Location.locality} · {formatRaceDate(getRaceDate(nextRace))}</small></span>
                <button className="round-arrow" aria-label="Open calendar" onClick={() => onNavigate('calendar')}>↗</button>
              </div>
              <Countdown race={nextRace} />
              <span className="countdown-caption">UNTIL LIGHTS OUT · YOUR LOCAL TIME</span>
            </>
          ) : (
            <>
              <h1>The season<br />in motion<span className="heading-period">.</span></h1>
              <p className="hero-description">There are no upcoming races on this calendar. Explore the season or relive the action in results.</p>
              <button className="button button-light" onClick={() => onNavigate('calendar')}>Explore the calendar <span aria-hidden="true">↗</span></button>
            </>
          )}
        </div>
        <RaceArtwork />
      </section>

      <div className="section-heading">
        <div><span className="eyebrow">THE CHAMPIONSHIP</span><h2>One season. Every point.</h2></div>
        <button className="text-link" onClick={() => onNavigate('drivers')}>Full standings <span aria-hidden="true">↗</span></button>
      </div>
      {drivers.length ? (
        <div className="leaderboard">
          {drivers.slice(0, 5).map((driver, index) => {
            const constructor = driver.Constructors?.[0];
            return (
              <button className="leader-row" key={driver.Driver.driverId} onClick={() => onNavigate('drivers')}>
                <span className="leader-rank">{String(index + 1).padStart(2, '0')}</span>
                <span className="leader-color" style={{ '--team-color': teamColor(constructor?.constructorId) }} />
                <span className="leader-name">{driver.Driver.givenName} <b>{driver.Driver.familyName}</b><small>{constructor?.name || '—'}</small></span>
                <span className="leader-points">{driver.points}<small>PTS</small></span>
                <span className="leader-arrow" aria-hidden="true">↗</span>
              </button>
            );
          })}
        </div>
      ) : <p className="muted-copy">Standings appear after the first race of the season.</p>}

      {latestRace && (
        <button className="latest-race" onClick={() => onNavigate('results', latestRace.round)}>
          <span className="eyebrow">LATEST RACE · ROUND {latestRace.round}</span>
          <b>{latestRace.raceName}</b><span>See the full classification <i aria-hidden="true">↗</i></span>
        </button>
      )}
    </div>
  );
}

function CalendarView({ races, onRace }) {
  const nextRace = races.find(race => getRaceDate(race) > new Date());
  return (
    <div className="page">
      <PageIntro eyebrow="THE SEASON, AT A GLANCE" title="The calendar." subtitle="Every destination. Every date. Your next reason to stay up late." />
      {!races.length ? <EmptyState title="Calendar">There are no races listed for this season yet. Choose another year to explore.</EmptyState> : (
        <div className="race-grid">
          {races.map(race => {
            const isPast = getRaceDate(race) <= new Date();
            const isNext = race === nextRace;
            return (
              <button className={`race-card${isNext ? ' race-card-next' : ''}`} key={race.round} onClick={() => onRace(race.round)}>
                <span className="race-card-top"><span>ROUND {String(race.round).padStart(2, '0')}</span><span className={`race-status ${isNext ? 'status-next' : isPast ? 'status-done' : ''}`}>{isNext ? 'NEXT UP' : isPast ? 'COMPLETED' : 'UPCOMING'}</span></span>
                <span className="race-card-date">{getRaceDate(race).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                <b>{race.raceName}</b>
                <span className="race-card-location">{race.Circuit.Location.locality}, {race.Circuit.Location.country}</span>
                <span className="race-card-bottom">{race.Circuit.circuitName}<span aria-hidden="true">↗</span></span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PageIntro({ eyebrow, title, subtitle, aside }) {
  return (
    <div className="page-intro">
      <div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      {aside}
    </div>
  );
}

function StandingsTable({ rows, kind }) {
  const isDriver = kind === 'driver';
  const maxPoints = Math.max(1, Number(rows[0]?.points) || 1);
  return (
    <div className="table-scroll">
      <table className="standings-table">
        <thead><tr><th>POS</th><th>{isDriver ? 'DRIVER' : 'TEAM'}</th>{isDriver && <th>TEAM</th>}<th>WINS</th><th>POINTS</th></tr></thead>
        <tbody>
          {rows.map(row => {
            const constructor = isDriver ? row.Constructors?.[0] : row.Constructor;
            const name = isDriver ? `${row.Driver.givenName} ${row.Driver.familyName}` : row.Constructor.name;
            return (
              <tr key={isDriver ? row.Driver.driverId : row.Constructor.constructorId} style={{ '--team-color': teamColor(constructor?.constructorId) }}>
                <td className="table-position">{String(row.position).padStart(2, '0')}</td>
                <td><span className="table-team-mark" /><b>{name}</b></td>
                {isDriver && <td className="table-muted">{constructor?.name || '—'}</td>}
                <td>{row.wins}</td>
                <td className="points-cell"><b>{row.points}</b><span className="points-track"><i style={{ width: `${Math.min(100, Number(row.points) / maxPoints * 100)}%` }} /></span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function StandingsView({ season, kind }) {
  const resource = useResource(`standings/${kind}/${season}`, season);
  const title = kind === 'driver' ? 'The drivers.' : 'The teams.';
  if (resource.loading) return <Loading label="Reading the championship" />;
  if (resource.error) return <ErrorState error={resource.error} />;
  const rows = resource.data?.rows || [];
  return (
    <div className="page">
      <PageIntro eyebrow={`THE ${kind === 'driver' ? 'DRIVER' : 'CONSTRUCTOR'} CHAMPIONSHIP`} title={title} subtitle={resource.data?.round ? `The standings after round ${resource.data.round}. The fight is never over.` : 'A full-season view of the teams chasing every tenth.'} />
      {rows.length ? <StandingsTable rows={rows} kind={kind} /> : <EmptyState title={kind === 'driver' ? 'Drivers' : 'Teams'}>Standings will appear here after the first race of the season.</EmptyState>}
    </div>
  );
}

function DriversView({ season, onSelectDriver }) {
  const standings = useResource(`standings/driver/${season}`, season);
  const headshots = useResource('headshots');
  if (standings.loading) return <Loading label="Getting to know the grid" />;
  if (standings.error) return <ErrorState error={standings.error} />;
  const rows = standings.data?.rows || [];
  if (!rows.length) return <div className="page"><PageIntro eyebrow="THE PEOPLE BEHIND THE VISORS" title="The drivers." /><EmptyState title="Drivers">The season’s driver line-up will appear here after the first race.</EmptyState></div>;
  const photos = headshots.data || {};
  return (
    <div className="page">
      <PageIntro eyebrow="THE PEOPLE BEHIND THE VISORS" title="The drivers." subtitle={`${season} season · Select a driver to explore their career.`} />
      <div className="driver-grid">
        {rows.map(row => {
          const driver = row.Driver;
          const constructor = row.Constructors?.[0];
          const photo = photos[driver.code];
          const photoMatches = photo && photo.last?.replace(/[^a-z]/gi, '').toLowerCase() === driver.familyName?.replace(/[^a-z]/gi, '').toLowerCase();
          return (
            <button className="driver-card" key={driver.driverId} style={{ '--team-color': teamColor(constructor?.constructorId) }} onClick={() => onSelectDriver(driver.driverId)}>
              <span className="driver-card-head"><span className="driver-number">{driver.permanentNumber || row.position}</span><span className="driver-rank">P{row.position}</span></span>
              <span className="driver-photo">
                {photoMatches && <img src={photo.url} alt="" loading="lazy" onError={event => event.currentTarget.remove()} />}
                <span>{getInitials(driver)}</span>
              </span>
              <span className="driver-team">{constructor?.name || 'Independent'}</span>
              <span className="driver-name">{driver.givenName}<b>{driver.familyName}</b></span>
              <span className="driver-stats"><span>{row.points} <i>PTS</i></span><span>{row.wins} <i>WINS</i></span><span>{driver.nationality || '—'}</span></span>
              <span className="driver-card-arrow" aria-hidden="true">↗</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ResultsView({ season, races, round, onRoundChange }) {
  const completed = races.filter(race => getRaceDate(race) <= new Date());
  const selectedRound = round || completed.at(-1)?.round || '';
  const result = useResource(selectedRound ? `results/${season}/${selectedRound}` : null, `${season}-${selectedRound}`);
  const selectedRace = races.find(race => String(race.round) === String(selectedRound));
  const options = completed.map(race => <option value={race.round} key={race.round}>R{race.round} · {race.raceName}</option>);
  return (
    <div className="page">
      <PageIntro
        eyebrow="THE FINISH LINE"
        title="The results."
        subtitle="Every position tells a story. Revisit the moments that made the season."
        aside={completed.length > 0 && (
          <label className="race-picker"><span className="sr-only">Choose a race</span><select value={selectedRound} onChange={event => onRoundChange(event.target.value)}>{options}</select><span aria-hidden="true">⌄</span></label>
        )}
      />
      {!completed.length ? <EmptyState title="Results">Race results will be available after the season gets underway.</EmptyState>
        : result.loading ? <Loading label="Pulling up the classification" />
          : result.error ? <ErrorState error={result.error} />
            : result.data?.Results?.length ? (
              <>
                <div className="results-heading"><div><span className="eyebrow">ROUND {String(selectedRound).padStart(2, '0')}</span><h2>{result.data.raceName}</h2><p>{result.data.Circuit.circuitName} · {result.data.date}</p></div><span className="results-flag" aria-hidden="true">🏁</span></div>
                <div className="table-scroll">
                  <table className="standings-table results-table">
                    <thead><tr><th>POS</th><th>DRIVER</th><th>TEAM</th><th>GRID</th><th>RACE TIME</th><th>PTS</th></tr></thead>
                    <tbody>{result.data.Results.map(item => (
                      <tr key={item.Driver.driverId} style={{ '--team-color': teamColor(item.Constructor.constructorId) }}>
                        <td className="table-position">{String(item.positionText).padStart(2, '0')}</td>
                        <td><span className="table-team-mark" /><b>{item.Driver.givenName} {item.Driver.familyName}</b></td>
                        <td className="table-muted">{item.Constructor.name}</td>
                        <td>{item.grid}</td>
                        <td className="table-muted">{item.Time?.time || item.status}</td>
                        <td><b>{item.points}</b></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                {selectedRace && <p className="table-footnote">Times shown as officially recorded · {selectedRace.Circuit.Location.country}</p>}
              </>
            ) : <EmptyState title={selectedRace?.raceName || 'Results'}>The classification for this race has not been published yet.</EmptyState>}
    </div>
  );
}

function CircuitsView({ races, selectedCircuit, onSelectCircuit, onBack }) {
  const circuits = useMemo(() => [...new Map(races.map(race => [race.Circuit.circuitId, race])).values()], [races]);
  if (!selectedCircuit) {
    return (
      <div className="page">
        <PageIntro eyebrow="A WORLD OF CORNERS" title="The circuits." subtitle="Iconic straights, impossible turns and a different story at every stop." />
        {!circuits.length ? <EmptyState title="Circuits">Circuit details will appear when the season calendar is available.</EmptyState> : (
          <div className="circuit-grid">
            {circuits.map((race, index) => (
              <button className="circuit-card" key={race.Circuit.circuitId} onClick={() => onSelectCircuit(race.Circuit.circuitId)}>
                <span className="circuit-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="circuit-art" aria-hidden="true"><CircuitIcon seed={index} /></span>
                <span className="circuit-location">{race.Circuit.Location.locality} · {race.Circuit.Location.country}</span>
                <b>{race.Circuit.circuitName}</b>
                <span className="circuit-link">Explore circuit <i aria-hidden="true">↗</i></span>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  return <CircuitDetail id={selectedCircuit} onBack={onBack} />;
}

function CircuitIcon({ seed }) {
  const paths = [
    'M30 120 48 52 128 35 157 68 142 122 82 145 45 113 69 84 120 96 133 65 93 48',
    'M42 126 36 83 63 48 117 42 151 72 135 118 105 145 68 129 61 91 94 73 123 88',
    'M34 104 48 57 97 38 146 55 155 100 130 137 82 143 50 118 76 90 114 101 125 71',
  ];
  return <svg viewBox="0 0 190 180" fill="none"><path d={paths[seed % paths.length]} /><circle cx="30" cy="120" r="4" /><circle cx="125" cy="71" r="4" /></svg>;
}

function CircuitDetail({ id, onBack }) {
  const info = useResource(`circuit/${id}`);
  const map = useResource(`circuit/${id}/map`);
  const [zoom, setZoom] = useState(1);
  if (info.loading) return <div className="page"><Loading label="Tracing the circuit" /></div>;
  if (info.error) return <div className="page"><button className="text-link back-link" onClick={onBack}>← All circuits</button><ErrorState error={info.error} /></div>;
  const circuit = info.data;
  const details = circuit.circuit;
  const points = map.data?.points;
  return (
    <div className="page circuit-detail">
      <button className="text-link back-link" onClick={onBack}>← All circuits</button>
      <PageIntro eyebrow={`${details.Location.locality} · ${details.Location.country}`} title={details.circuitName} subtitle="A closer look at the track, the records and the names written into its history." />
      <section className="track-panel">
        <div className="track-panel-top"><span className="eyebrow">THE TRACK</span>{points?.length > 0 && <div className="zoom-controls"><button onClick={() => setZoom(value => Math.max(0.7, value / 1.25))} aria-label="Zoom out">−</button><button onClick={() => setZoom(value => Math.min(3, value * 1.25))} aria-label="Zoom in">+</button></div>}</div>
        {map.loading ? <Loading label="Finding the racing line" /> : map.error ? <p className="muted-copy">{map.error.message}</p> : points?.length > 1 ? <TrackMap points={points} zoom={zoom} /> : <p className="muted-copy">No GPS trace is available for this circuit. Track data is available for selected races from 2023 onward.</p>}
        {points?.length > 0 && <p className="track-caption">GPS trace from the {map.data.year} race · Layouts can change over time.</p>}
      </section>
      <div className="circuit-stats">
        <div><span className="eyebrow">GRANDS PRIX</span><b>{circuit.races_held}</b><small>races held here</small></div>
        <div><span className="eyebrow">LAP RECORD</span><b>{circuit.lap_record?.time || '—'}</b><small>{circuit.lap_record ? `${circuit.lap_record.driver} · ${circuit.lap_record.year}` : 'Official record unavailable'}</small></div>
        {(circuit.top_winners || []).slice(0, 2).map(([name, wins]) => <div key={name}><span className="eyebrow">MOST WINS</span><b>{wins}</b><small>{name}</small></div>)}
      </div>
      <div className="section-heading compact-heading"><div><span className="eyebrow">THE HISTORY BOOKS</span><h2>Recent winners.</h2></div></div>
      <div className="table-scroll"><table className="standings-table"><thead><tr><th>YEAR</th><th>DRIVER</th><th>TEAM</th></tr></thead><tbody>{circuit.recent.map(race => <tr key={race.year}><td className="table-position">{race.year}</td><td><b>{race.driver}</b></td><td className="table-muted">{race.team}</td></tr>)}</tbody></table></div>
    </div>
  );
}

function TrackMap({ points, zoom }) {
  const xs = points.map(point => point[0]);
  const ys = points.map(point => point[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(1, Math.max(...xs) - minX);
  const height = Math.max(1, Math.max(...ys) - minY);
  const scale = 700 / Math.max(width, height);
  const padding = 28;
  const path = points.map((point, index) => `${index ? 'L' : 'M'}${((point[0] - minX) * scale + padding).toFixed(1)} ${(height * scale - (point[1] - minY) * scale + padding).toFixed(1)}`).join(' ') + ' Z';
  return (
    <div className="track-map">
      <svg viewBox={`0 0 ${width * scale + padding * 2} ${height * scale + padding * 2}`} role="img" aria-label="Circuit track layout">
        <g transform={`translate(${(1 - zoom) * 50} ${(1 - zoom) * 40}) scale(${zoom})`}>
          <path d={path} className="track-outline" />
          <path d={path} className="track-line" />
          <circle cx={(points[0][0] - minX) * scale + padding} cy={height * scale - (points[0][1] - minY) * scale + padding} r="7" className="track-start" />
        </g>
      </svg>
    </div>
  );
}

function DriverDialog({ driverId, onClose }) {
  const driver = useResource(driverId ? `driver/${driverId}` : null);
  useEffect(() => {
    if (!driverId) return undefined;
    const onKeyDown = event => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [driverId, onClose]);
  if (!driverId) return null;
  return (
    <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="driver-modal" role="dialog" aria-modal="true" aria-labelledby="driver-modal-title">
        <button className="modal-close" onClick={onClose} aria-label="Close driver details">×</button>
        {driver.loading ? <Loading label="Opening the career archive" /> : driver.error ? <ErrorState error={driver.error} /> : driver.data && (
          <>
            <span className="eyebrow">CAREER SNAPSHOT</span><h2 id="driver-modal-title">{driver.data.name}</h2>
            <p className="modal-subtitle">{driver.data.nationality}{driver.data.number ? ` · #${driver.data.number}` : ''}{driver.data.born ? ` · Born ${driver.data.born}` : ''}</p>
            <div className="modal-stats">{[['Titles', driver.data.titles], ['Wins', driver.data.wins], ['Podiums', driver.data.podiums], ['Pole positions', driver.data.poles], ['Race starts', driver.data.starts]].map(([label, value]) => <div key={label}><b>{value}</b><span>{label}</span></div>)}</div>
          </>
        )}
      </section>
    </div>
  );
}

export default function App() {
  const [view, setView] = useState('home');
  const [season, setSeason] = useState(String(new Date().getFullYear()));
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [selectedRound, setSelectedRound] = useState('');
  const [selectedCircuit, setSelectedCircuit] = useState('');
  const [selectedDriver, setSelectedDriver] = useState('');
  const schedule = useResource(`schedule/${season}`, season);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    setSelectedRound('');
    setSelectedCircuit('');
  }, [season]);

  const races = schedule.data || [];
  const navigate = (nextView, argument = '') => {
    setView(nextView);
    if (nextView === 'results') setSelectedRound(String(argument || ''));
    if (nextView === 'circuits') setSelectedCircuit(String(argument || ''));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const closeDriver = () => setSelectedDriver('');

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header view={view} setView={next => navigate(next)} season={season} setSeason={setSeason} theme={theme} setTheme={setTheme} />
      <main id="main-content" tabIndex="-1">
        {schedule.loading ? <div className="page"><Loading label="Loading the season" /></div>
          : schedule.error ? <div className="page"><ErrorState error={schedule.error} onRetry={() => window.location.reload()} /></div>
            : view === 'home' ? <HomeView season={season} races={races} onNavigate={navigate} />
              : view === 'calendar' ? <CalendarView races={races} onRace={round => navigate('results', round)} />
                : view === 'circuits' ? <CircuitsView races={races} selectedCircuit={selectedCircuit} onSelectCircuit={id => setSelectedCircuit(id)} onBack={() => setSelectedCircuit('')} />
                  : view === 'drivers' ? <DriversView season={season} onSelectDriver={setSelectedDriver} />
                    : view === 'constructors' ? <StandingsView season={season} kind="constructor" />
                      : <ResultsView season={season} races={races} round={selectedRound} onRoundChange={setSelectedRound} />}
      </main>
      <footer className="site-footer"><span className="footer-brand"><span className="brand-mark">F1</span> pulse<span className="brand-period">.</span></span><span>Made for the love of the race.</span><span>Data: Jolpica-F1 · Unofficial fan project, not affiliated with Formula 1.</span></footer>
      <DriverDialog driverId={selectedDriver} onClose={closeDriver} />
    </div>
  );
}
