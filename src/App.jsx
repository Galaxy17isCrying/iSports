import { useEffect, useMemo, useRef, useState } from 'react';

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
  ['scoreboard', 'Scores'],
  ['standings', 'Standings'],
  ['leaders', 'Leaders'],
  ['playoffs', 'Playoffs'],
  ['history', 'History'],
];

const SPORT_CATEGORIES = [
  { id: 'basketball', name: 'Basketball', icon: '🏀', region: 'North America', detail: 'Born in the United States; the NBA now spans the U.S. and Canada.' },
  { id: 'football', name: 'Football', icon: '⚽', region: 'Europe & beyond', detail: 'Club football began in England and grew into a worldwide game.' },
  { id: 'motorsport', name: 'Motorsport', icon: '🏁', region: 'Around the world', detail: 'A global championship, racing across five continents.' },
];

const SPORTS = [
  { id: 'nba', name: 'NBA', icon: '🏀', available: true },
  { id: 'wnba', name: 'WNBA', icon: '🏀', available: true },
  { id: 'f1', name: 'F1', icon: '🏁', available: true },
  { id: 'premier-league', name: 'Premier League', icon: '⚽', available: true },
  { id: 'mls', name: 'MLS', icon: '⚽', available: true },
  { id: 'bundesliga', name: 'Bundesliga', icon: '⚽', available: true },
  { id: 'laliga', name: 'LaLiga', icon: '⚽', available: true },
  { id: 'serie-a', name: 'Serie A', icon: '⚽', available: true },
  { id: 'champions-league', name: 'UEFA Champions League', icon: '⚽', available: true },
  { id: 'europa-league', name: 'UEFA Europa League', icon: '⚽', available: true },
  { id: 'conference-league', name: 'UEFA Conference League', icon: '⚽', available: true },
  { id: 'ligue-1', name: 'Ligue 1', icon: '⚽', available: true },
  { id: 'eredivisie', name: 'Eredivisie', icon: '⚽', available: true },
  { id: 'liga-portugal', name: 'Liga Portugal', icon: '⚽', available: true },
  { id: 'japan-b-league', name: 'Japan B.League', icon: '🏀', available: false },
  { id: 'philippine-pba', name: 'Philippine PBA', icon: '🏀', available: false },
];

function sportCategoryFor(leagueId) {
  if (leagueId === 'f1') return 'motorsport';
  return ['nba', 'wnba', 'japan-b-league', 'philippine-pba'].includes(leagueId) ? 'basketball' : 'football';
}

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

function useResource(path, refreshKey = '', preserveOnRefresh = false) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) });
  const lastPath = useRef(path);

  useEffect(() => {
    const samePath = lastPath.current === path;
    lastPath.current = path;
    if (!path) {
      setState({ data: null, error: null, loading: false });
      return undefined;
    }
    const controller = new AbortController();
    setState(current => ({
      data: preserveOnRefresh && samePath ? current.data : null,
      error: null,
      loading: !(preserveOnRefresh && samePath && current.data),
    }));
    api(path, controller.signal)
      .then(data => setState({ data, error: null, loading: false }))
      .catch(error => {
        if (error.name !== 'AbortError') {
          setState(current => ({
            data: preserveOnRefresh && lastPath.current === path ? current.data : null,
            error,
            loading: false,
          }));
        }
      });
    return () => controller.abort();
  }, [path, refreshKey, preserveOnRefresh]);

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
        <span className="brand-mark">i</span>
        <span>Sports<span className="brand-period">.</span></span>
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
      <span className="eyebrow">iSports · {title}</span>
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

function SportsOverview({ selectedSport, setSelectedSport, onNavigate }) {
  const [categoryId, setCategoryId] = useState(() => sportCategoryFor(selectedSport));
  const category = SPORT_CATEGORIES.find(item => item.id === categoryId) || SPORT_CATEGORIES[0];
  const leagues = SPORTS.filter(sport => sportCategoryFor(sport.id) === categoryId);

  const chooseLeague = league => {
    setSelectedSport(league.id);
    onNavigate('scoreboard');
  };

  return (
    <div className="page overview-page">
      <section className={`overview-hero overview-${categoryId}`}>
        <div className="overview-copy">
          <span className="eyebrow"><span className="live-dot" /> THE WORLD OF SPORT, IN ONE PLACE</span>
          <h1>Every game<br />has a world<span className="heading-period">.</span></h1>
          <p>Pick a sport, find your league, and follow the moments that move the game—from opening tip to the final lap.</p>
          <div className="overview-origin"><span aria-hidden="true">{category.icon}</span><div><b>{category.region}</b><small>{category.detail}</small></div></div>
          <button className="button button-light" onClick={() => onNavigate('scoreboard')}>Explore live scores <span aria-hidden="true">↗</span></button>
        </div>
        <div className="globe-art">
          <svg className="world-globe" viewBox="0 0 600 560" role="img" aria-label={`Illustrated globe showing the origins of ${category.name.toLowerCase()}`}>
            <defs>
              <radialGradient id="globe-fill" cx="38%" cy="32%" r="74%">
                <stop offset="0" stopColor="#28445c" />
                <stop offset=".62" stopColor="#152639" />
                <stop offset="1" stopColor="#0b121d" />
              </radialGradient>
              <linearGradient id="globe-stroke" x1="0" x2="1" y1="0" y2="1">
                <stop stopColor="#a4d8ff" stopOpacity=".72" />
                <stop offset="1" stopColor="#6b8eb2" stopOpacity=".08" />
              </linearGradient>
              <clipPath id="globe-clip"><circle cx="300" cy="275" r="220" /></clipPath>
            </defs>
            <circle className="globe-halo" cx="300" cy="275" r="247" />
            <circle cx="300" cy="275" r="220" fill="url(#globe-fill)" stroke="url(#globe-stroke)" strokeWidth="1.5" />
            <g clipPath="url(#globe-clip)">
              <ellipse className="globe-grid" cx="300" cy="275" rx="100" ry="220" />
              <ellipse className="globe-grid" cx="300" cy="275" rx="174" ry="220" />
              <ellipse className="globe-grid" cx="300" cy="275" rx="220" ry="80" />
              <ellipse className="globe-grid" cx="300" cy="275" rx="220" ry="155" />
              <path className="globe-land" d="M92 174l30-37 47-17 42 13 13 26-18 17-11 34-30 10-15 35-30-8-10-28-30-18-11-27zM211 283l29 13 20 38-4 35-18 29-8 43-20 27-16-37 2-38-16-36 7-43zM283 174l24-27 29 3 19 17 35-3 19 22-12 17-33 2-13 22-34-4-10-24-22-5zM325 222l34-14 40 14 12 33-16 38-25 34-10 42-25-10-13-34-19-24 8-36-17-20zM379 165l45-24 55 18 42 37-8 30-45-5-26 20-34-10-19-24-21-9zM457 333l35-17 44 14 20 27-26 19-38-3-31-16z" />
              <path className="globe-shine" d="M96 191c26-77 103-136 194-136" />
              <g className={`globe-pin pin-${categoryId}`}>
                <circle cx={categoryId === 'basketball' ? 196 : categoryId === 'football' ? 349 : 440} cy={categoryId === 'basketball' ? 227 : categoryId === 'football' ? 198 : 290} r="15" />
                <circle cx={categoryId === 'basketball' ? 196 : categoryId === 'football' ? 349 : 440} cy={categoryId === 'basketball' ? 227 : categoryId === 'football' ? 198 : 290} r="4" />
              </g>
            </g>
            <text className="globe-label" x="86" y="489">{categoryId === 'basketball' ? 'NORTH AMERICA' : categoryId === 'football' ? 'EUROPE' : 'GLOBAL CIRCUIT'}</text>
            <text className="globe-coordinates" x="86" y="507">{categoryId === 'basketball' ? 'USA · CANADA' : categoryId === 'football' ? 'ENGLAND · EUROPE' : 'FIVE CONTINENTS'}</text>
          </svg>
          <span className="globe-orbit orbit-a" /><span className="globe-orbit orbit-b" />
        </div>
      </section>

      <section className="overview-selector">
        <div className="section-heading">
          <div><span className="eyebrow">START WITH A SPORT</span><h2>Choose your world.</h2></div>
        </div>
        <div className="category-grid" role="group" aria-label="Choose a sport">
          {SPORT_CATEGORIES.map(item => (
            <button key={item.id} className={`category-card${categoryId === item.id ? ' selected' : ''}`} onClick={() => setCategoryId(item.id)}>
              <span className="category-icon" aria-hidden="true">{item.icon}</span><span className="category-label">{item.name}</span><small>{SPORTS.filter(sport => sportCategoryFor(sport.id) === item.id && sport.available).length} leagues</small><span className="category-arrow" aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
        <div className="league-selection">
          <div><span className="eyebrow">{category.name.toUpperCase()} LEAGUES</span><h3>Pick a league to follow.</h3></div>
          <div className="league-card-grid">
            {leagues.map(league => (
              <button key={league.id} className={`league-card${selectedSport === league.id ? ' selected' : ''}${!league.available ? ' unavailable' : ''}`} disabled={!league.available} onClick={() => chooseLeague(league)}>
                <span className="league-card-icon" aria-hidden="true">{league.icon}</span><b>{league.name}</b><span>{league.available ? 'Open scoreboard' : 'Feed unavailable'}</span><i aria-hidden="true">{league.available ? '↗' : '—'}</i>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="overview-tools">
        <div className="section-heading"><div><span className="eyebrow">MORE THAN THE SCORE</span><h2>Follow every angle.</h2></div></div>
        <div className="tool-link-grid">
          {[
            ['scoreboard', 'Live scores', 'Real-time games and match detail'],
            ['standings', 'Standings', 'See the table take shape'],
            ['leaders', 'Stat leaders', 'The players setting the pace'],
            ['playoffs', 'Playoff picture', 'Track the race for the postseason'],
            ['history', 'History', 'Past awards and season records'],
            ...(categoryId === 'motorsport' ? [
              ['f1-overview', 'F1 hub', 'Season overview and championship leaders'],
              ['calendar', 'Race calendar', 'Every round on the global circuit'],
              ['circuits', 'Circuits', 'Explore the tracks on the calendar'],
              ['drivers', 'F1 drivers', 'Driver standings and profiles'],
              ['constructors', 'F1 teams', 'Constructor championship standings'],
              ['results', 'Race results', 'Race classifications by round'],
            ] : []),
          ].map(([view, title, detail]) => (
            <button key={view} className="tool-link-card" onClick={() => onNavigate(view)}><span><b>{title}</b><small>{detail}</small></span><i aria-hidden="true">↗</i></button>
          ))}
        </div>
      </section>
    </div>
  );
}

function findStat(competitor, name) {
  return competitor.stats?.find(stat => stat.name === name)?.value;
}

function statNumber(competitor, name) {
  const value = Number(findStat(competitor, name));
  return Number.isFinite(value) ? value : null;
}

function formatTeamStats(competitor, sport) {
  if (sport === 'basketball') {
    const made = statNumber(competitor, 'fieldGoalsMade');
    const attempted = statNumber(competitor, 'fieldGoalsAttempted');
    const threesMade = statNumber(competitor, 'threePointFieldGoalsMade');
    const threesAttempted = statNumber(competitor, 'threePointFieldGoalsAttempted');
    const freeMade = statNumber(competitor, 'freeThrowsMade');
    const freeAttempted = statNumber(competitor, 'freeThrowsAttempted');
    const rebounds = findStat(competitor, 'rebounds');
    const assists = findStat(competitor, 'assists');
    const shooting = [];
    if (made !== null && attempted !== null) shooting.push(`FG ${made}/${attempted} · ${attempted - made} missed`);
    if (threesMade !== null && threesAttempted !== null) shooting.push(`3PT ${threesMade}/${threesAttempted} · ${threesAttempted - threesMade} missed`);
    if (freeMade !== null && freeAttempted !== null) shooting.push(`FT ${freeMade}/${freeAttempted} · ${freeAttempted - freeMade} missed`);
    const teamStats = [];
    if (rebounds) teamStats.push(`${rebounds} rebounds`);
    if (assists) teamStats.push(`${assists} assists`);
    return [...shooting, ...teamStats].slice(0, 4);
  }
  if (sport === 'soccer') {
    const shots = statNumber(competitor, 'totalShots');
    const onTarget = statNumber(competitor, 'shotsOnTarget');
    const possession = findStat(competitor, 'possessionPct');
    const corners = findStat(competitor, 'wonCorners');
    const stats = [];
    if (shots !== null && onTarget !== null) stats.push(`${shots - onTarget} shots off target`, `${onTarget} on target`);
    if (possession) stats.push(`${possession}% possession`);
    if (corners) stats.push(`${corners} corners`);
    return stats.slice(0, 4);
  }
  return [];
}

function ScoreboardEvent({ event, league, onOpenGame }) {
  const racing = league.id === 'f1';
  const competitors = [...event.competitors].sort((a, b) => {
    if (racing) return (a.position || 99) - (b.position || 99);
    if (a.home_away === b.home_away) return 0;
    return a.home_away === 'home' ? -1 : 1;
  });
  const live = event.state === 'in';
  const date = event.date ? new Date(event.date) : null;
  return (
    <article className={`score-card${live ? ' score-card-live' : ''}${racing ? ' score-card-racing' : ''}`}>
      <div className="score-card-heading">
        <div className="score-event-context">
          <span className="score-sport-icon" aria-hidden="true">{SPORTS.find(sport => sport.id === league.id)?.icon}</span>
          <span>{racing ? 'GRAND PRIX' : league.name.toUpperCase()}</span>
          {event.venue && <><i>·</i><span className="score-venue">{event.venue}</span></>}
        </div>
        <span className={`event-status${live ? ' event-status-live' : ''}`}><i />{live ? event.status_detail || 'LIVE' : event.status}</span>
      </div>
      <div className={`score-competitors${racing ? ' score-racing' : ''}`}>
        {competitors.map((competitor, index) => {
          const numericScore = competitor.score !== null && competitor.score !== undefined && competitor.score !== '';
          return (
            <div className="score-team" key={competitor.id || `${event.id}-${index}`}>
              {racing && <span className="score-position">{String(competitor.position || index + 1).padStart(2, '0')}</span>}
              <span className={`score-team-logo${!competitor.logo ? ' score-logo-placeholder' : ''}`}>
                {competitor.logo ? <img src={competitor.logo} alt="" loading="lazy" onError={e => e.currentTarget.remove()} /> : <span>{competitor.name.split(/\s+/).map(part => part[0]).join('').slice(0, 3)}</span>}
              </span>
              <span className="score-team-name">{competitor.name}<small>{competitor.short_name || (racing ? 'FINISHING POSITION' : competitor.home_away === 'home' ? 'HOME' : 'AWAY')}</small></span>
              {!racing && <span className={`score-value${competitor.winner ? ' score-winner' : ''}`}>{numericScore ? competitor.score : '—'}</span>}
            </div>
          );
        })}
      </div>
      {event.competitors.some(competitor => competitor.period_scores?.length) && (
        <div className="period-score">
          {competitors.map(competitor => (
            <div key={`${event.id}-${competitor.id}-periods`}><span>{competitor.short_name || competitor.name}</span><b>{competitor.period_scores.map(period => period.label || period.value).filter(Boolean).join(' · ')}</b></div>
          ))}
        </div>
      )}
      {!racing && (
        <div className="team-stat-comparison">
          {competitors.map(competitor => {
            const stats = formatTeamStats(competitor, league.sport);
            return stats.length > 0 && (
              <div className="team-stat-row" key={`${event.id}-${competitor.id}-stats`}>
                <b>{competitor.short_name || competitor.name}</b>
                <span>{stats.join('  ·  ')}</span>
              </div>
            );
          })}
        </div>
      )}
      <div className="score-card-footer">
        <span>{event.name}</span>
        <span>{date ? date.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}</span>
      </div>
      {league.sport === 'basketball' && <button className="game-center-link" onClick={() => onOpenGame(event)}>Open game center <span aria-hidden="true">↗</span></button>}
    </article>
  );
}

function ScoreboardView({ leagueId, setLeagueId }) {
  const [filter, setFilter] = useState('all');
  const [refresh, setRefresh] = useState(0);
  const [categoryId, setCategoryId] = useState(() => sportCategoryFor(leagueId));
  const [selectedGame, setSelectedGame] = useState(null);
  const league = SPORTS.find(sport => sport.id === leagueId) || SPORTS[0];
  const scoreboard = useResource(league.available ? `sports/${league.id}/scoreboard` : null, String(refresh));
  const leagues = SPORTS.filter(sport => sportCategoryFor(sport.id) === categoryId);

  useEffect(() => setCategoryId(sportCategoryFor(leagueId)), [leagueId]);

  useEffect(() => {
    const interval = window.setInterval(() => setRefresh(value => value + 1), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const feedLeague = scoreboard.data?.league || { ...league, sport: league.id === 'f1' ? 'racing' : ['nba', 'wnba', 'japan-b-league', 'philippine-pba'].includes(league.id) ? 'basketball' : 'soccer' };
  const events = scoreboard.data?.events || [];
  const liveCount = events.filter(event => event.state === 'in').length;
  const finalCount = events.filter(event => event.state === 'post').length;
  const shownEvents = filter === 'live' ? events.filter(event => event.state === 'in') : events;

  return (
    <>
    <div className="page scoreboard-page">
      <PageIntro
        eyebrow="YOUR FRONT ROW SEAT"
        title="The scoreboard."
        subtitle="Start with a sport, choose a league, then follow the live detail behind every result."
        aside={<button className="refresh-button" onClick={() => setRefresh(value => value + 1)} aria-label="Refresh scoreboard">↻ <span>Refresh</span></button>}
      />
      <div className="sport-category-picker" role="group" aria-label="Choose a sport">
        {SPORT_CATEGORIES.map(category => (
          <button key={category.id} className={`sport-category-option${category.id === categoryId ? ' selected' : ''}`} onClick={() => setCategoryId(category.id)}>
            <span aria-hidden="true">{category.icon}</span>{category.name}
          </button>
        ))}
      </div>
      <div className="sport-picker" role="group" aria-label={`Choose a ${categoryId} league`}>
        {leagues.map(sport => (
          <button key={sport.id} className={`sport-option${sport.id === leagueId ? ' selected' : ''}${!sport.available ? ' unavailable' : ''}`} disabled={!sport.available} onClick={() => { setLeagueId(sport.id); setFilter('all'); }}>
            <span aria-hidden="true">{sport.icon}</span><b>{sport.name}</b>{!sport.available && <small>NO FEED</small>}
          </button>
        ))}
      </div>
      {!league.available ? (
        <section className="empty-state unavailable-state">
          <span className="eyebrow">DATA SOURCE NOT AVAILABLE</span>
          <h2>{league.name} is on the grid.</h2>
          <p>We haven’t found a free public live-score feed for this league yet. It will become selectable when a reliable data source is available.</p>
        </section>
      ) : scoreboard.loading ? <Loading label={`Checking ${league.name} scores`} />
        : scoreboard.error ? <ErrorState error={scoreboard.error} onRetry={() => setRefresh(value => value + 1)} />
          : (
            <>
              <div className="scoreboard-toolbar">
                <div className="scoreboard-summary"><span><i className="summary-dot summary-live" />{liveCount} LIVE</span><i className="summary-divider" /><span>{finalCount} FINAL</span><i className="summary-divider" /><span>{league.id === 'f1' ? 'LAST 7 DAYS' : 'LAST 72 HOURS'}</span></div>
                <div className="scoreboard-filters" role="group" aria-label="Filter games">
                  <button className={filter === 'all' ? 'filter-chip active' : 'filter-chip'} onClick={() => setFilter('all')}>All <span>{events.length}</span></button>
                  <button className={filter === 'live' ? 'filter-chip active' : 'filter-chip'} onClick={() => setFilter('live')}>Live <span>{liveCount}</span></button>
                </div>
              </div>
              {shownEvents.length ? (
                <div className="scoreboard-grid">{shownEvents.map(event => <ScoreboardEvent key={event.id} event={event} league={feedLeague} onOpenGame={setSelectedGame} />)}</div>
              ) : (
                <section className="empty-state scoreboard-empty">
                  <span className="eyebrow">{filter === 'live' ? 'NO LIVE GAMES RIGHT NOW' : `${league.name.toUpperCase()} · RECENT SCORES`}</span>
                  <h2>{filter === 'live' ? 'A moment between the action.' : 'No recent scores just yet.'}</h2>
                  <p>{filter === 'live' ? 'Switch to All to see final scores from the last 72 hours.' : scoreboard.data?.message || 'Check back soon for the latest results.'}</p>
                  {filter === 'live' && <button className="button button-dark" onClick={() => setFilter('all')}>Show recent scores <span aria-hidden="true">↗</span></button>}
                </section>
              )}
              <p className="scoreboard-source">Scores and team marks provided by ESPN public feeds. Automatically refreshes every minute.</p>
            </>
          )}
    </div>
    {selectedGame && <GameCenter leagueId={leagueId} event={selectedGame} onClose={() => setSelectedGame(null)} />}
    </>
  );
}

function LiveBoxscore({ teams, isLive }) {
  return (
    <section className="live-boxscore" aria-label="Player box score">
      <div className="live-boxscore-heading">
        <div><span className="eyebrow">{isLive ? 'LIVE BOX SCORE' : 'BOX SCORE'}</span><h3>Player stats</h3></div>
        <span className={isLive ? 'live-boxscore-status is-live' : 'live-boxscore-status'}>{isLive ? 'UPDATES EVERY 30 SEC' : 'FINAL STATS'}</span>
      </div>
      {teams.length ? (
        <div className="live-boxscore-grid">
          {teams.map(team => (
            <section className="live-boxscore-team" key={team.id} aria-label={`${team.name} player stats`}>
              <header>
                {team.logo && <img src={team.logo} alt="" />}
                <b>{team.name}</b>
              </header>
              <div className="live-boxscore-table-wrap">
                <table className="live-boxscore-table">
                  <thead><tr><th scope="col">PLAYER</th><th scope="col">MIN</th><th scope="col">PTS</th><th scope="col">REB</th><th scope="col">AST</th><th scope="col">FG</th><th scope="col">3PT</th></tr></thead>
                  <tbody>
                    {[...team.players].sort((a, b) => (Number.parseFloat(b.stats.PTS) || 0) - (Number.parseFloat(a.stats.PTS) || 0)).map(player => (
                      <tr key={player.id}>
                        <th scope="row"><span>{player.name}</span>{player.starter && <small>STARTER</small>}</th>
                        <td>{player.stats.MIN}</td>
                        <td>{player.stats.PTS}</td>
                        <td>{player.stats.REB}</td>
                        <td>{player.stats.AST}</td>
                        <td>{player.stats.FG}</td>
                        <td>{player.stats['3PT']}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      ) : <p className="muted-copy">Player stats are not available for this game.</p>}
    </section>
  );
}

function GameCenter({ leagueId, event, onClose }) {
  const [gameRefresh, setGameRefresh] = useState(0);
  const game = useResource(event ? `sports/${leagueId}/events/${event.id}` : null, String(gameRefresh), true);
  const [shotFilter, setShotFilter] = useState('all');
  const [teamFilter, setTeamFilter] = useState('all');
  const [playerFilter, setPlayerFilter] = useState('all');

  const data = game.data;
  const isLive = data?.event?.state ? data.event.state === 'in' : event.state === 'in';
  const liveTeams = data?.live_stats || [];

  useEffect(() => {
    if (!isLive) return undefined;
    const interval = window.setInterval(() => setGameRefresh(value => value + 1), 30_000);
    return () => window.clearInterval(interval);
  }, [isLive]);

  useEffect(() => {
    setShotFilter('all');
    setTeamFilter('all');
    setPlayerFilter('all');
  }, [leagueId, event.id]);

  useEffect(() => {
    const onKeyDown = keyEvent => { if (keyEvent.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const shots = data?.shots || [];
  const players = [...new Set(shots.map(shot => shot.player).filter(Boolean))].sort();
  const visibleShots = shots.filter(shot =>
    (shotFilter === 'all' || (shotFilter === 'made' ? shot.made : !shot.made)) &&
    (teamFilter === 'all' || shot.team_id === teamFilter) &&
    (playerFilter === 'all' || shot.player === playerFilter)
  );
  const probability = Number(data?.win_probability?.homeWinPercentage);
  const homeTeam = data?.event?.competitors?.find(competitor => competitor.home_away === 'home');

  return (
    <div className="modal-backdrop" onMouseDown={mouseEvent => { if (mouseEvent.target === mouseEvent.currentTarget) onClose(); }}>
      <section className="game-center-modal" role="dialog" aria-modal="true" aria-labelledby="game-center-title">
        <button className="modal-close" onClick={onClose} aria-label="Close game center">×</button>
        {game.loading && !data ? <Loading label="Loading the game film" />
          : game.error && !data ? <ErrorState error={game.error} />
            : data && (
              <>
                <span className="eyebrow">BASKETBALL · GAME CENTER</span>
                <h2 id="game-center-title">{event.name}</h2>
                <p className="modal-subtitle">{data.event.status || event.status_detail}</p>
                {game.error && <p className="live-boxscore-error">Live stats refresh failed: {game.error.message}</p>}
                <div className="game-center-score">
                  {data.event.competitors.map(team => (
                    <div key={team.id}><img src={team.logo} alt="" /><span>{team.name}</span><b>{team.score ?? '—'}</b></div>
                  ))}
                </div>
                {Number.isFinite(probability) && homeTeam && <div className="win-probability"><span>ESPN live win probability · {homeTeam.name}</span><b>{Math.round(probability * 100)}%</b><i style={{ width: `${Math.max(0, Math.min(100, probability * 100))}%` }} /></div>}
                <LiveBoxscore teams={liveTeams} isLive={isLive} />
                <div className="shot-map-heading"><div><span className="eyebrow">SHOT MAP</span><h3>Every attempt, in context.</h3></div><b>{visibleShots.length} ATTEMPTS</b></div>
                {shots.length ? (
                  <>
                    <div className="shot-map-controls">
                      <div className="scoreboard-filters" role="group" aria-label="Filter shots">
                        {['all', 'made', 'missed'].map(filter => <button key={filter} className={`filter-chip${shotFilter === filter ? ' active' : ''}`} onClick={() => setShotFilter(filter)}>{filter === 'all' ? 'All attempts' : filter[0].toUpperCase() + filter.slice(1)}</button>)}
                      </div>
                      <label className="shot-select"><span className="sr-only">Filter by player</span><select value={playerFilter} onChange={changeEvent => setPlayerFilter(changeEvent.target.value)}><option value="all">All players</option>{players.map(player => <option key={player} value={player}>{player}</option>)}</select></label>
                    </div>
                    <div className="shot-team-filters" role="group" aria-label="Filter by team">
                      <button className={`filter-chip${teamFilter === 'all' ? ' active' : ''}`} onClick={() => setTeamFilter('all')}>Both teams</button>
                      {data.event.competitors.map(team => <button key={team.id} className={`filter-chip${teamFilter === team.id ? ' active' : ''}`} onClick={() => setTeamFilter(team.id)}>{team.abbreviation || team.name}</button>)}
                    </div>
                    <svg className="shot-court" viewBox="0 0 52 34" role="img" aria-label={`${visibleShots.length} basketball shots plotted on the court`}>
                      <defs>
                        <clipPath id="court-shot-clip">
                          <rect x="1.25" y="1.25" width="49.5" height="31.5" rx="1.5" />
                        </clipPath>
                      </defs>
                      <rect className="court-outline" x="1" y="1" width="50" height="32" rx="1.5" />
                      <line className="court-line" x1="26" y1="1" x2="26" y2="33" />
                      <circle className="court-line" cx="26" cy="17" r="4.3" />
                      <rect className="court-line" x="1" y="10" width="6.5" height="14" />
                      <rect className="court-line" x="44.5" y="10" width="6.5" height="14" />
                      <path className="court-line" d="M7.5 10a8 8 0 0 1 0 14M44.5 10a8 8 0 0 0 0 14" />
                      <circle className="court-hoop" cx="3" cy="17" r=".7" />
                      <circle className="court-hoop" cx="49" cy="17" r=".7" />
                      <g clipPath="url(#court-shot-clip)">
                        {visibleShots.map((shot, index) => (
                          <circle key={`${shot.player}-${shot.period}-${shot.clock}-${index}`} className={`shot-dot ${shot.made ? 'shot-made' : 'shot-missed'}`} cx={shot.x + 1} cy={1 + shot.y * (32 / 34)} r={shot.points === 3 ? .34 : .27}>
                            <title>{`${shot.player} · ${shot.made ? 'Made' : 'Missed'} ${shot.points}-point shot · ${shot.period ? `Q${shot.period} ` : ''}${shot.clock}`}</title>
                          </circle>
                        ))}
                      </g>
                    </svg>
                    <div className="shot-map-legend"><span><i className="shot-made-key" /> Made</span><span><i className="shot-missed-key" /> Missed</span><span>{visibleShots.filter(shot => shot.points === 3).length} three-point attempts</span></div>
                    <p className="data-source-note">Shot locations from ESPN play-by-play; invalid and non-field-goal coordinates are omitted.</p>
                  </>
                ) : <p className="muted-copy">Shot locations are not available for this game.</p>}
              </>
            )}
      </section>
    </div>
  );
}

function currentLeagueSeason(leagueId, completed = false) {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  if (['nba', 'wnba'].includes(leagueId)) return year + (month >= 8 ? 1 : 0) - (completed ? 1 : 0);
  if (sportCategoryFor(leagueId) === 'football') return (month >= 6 ? year : year - 1) - (completed ? 1 : 0);
  return year - (completed ? 1 : 0);
}

function BracketSeriesCard({ series }) {
  const leadingTeam = series.teams.reduce((leader, team) => team.wins > leader.wins ? team : leader, series.teams[0]);
  return (
    <article className="bracket-series">
      <div className="bracket-series-meta"><span>{series.completed ? 'FINAL' : 'SERIES'}</span><small>{series.total_games ? `BEST OF ${series.total_games}` : ''}</small></div>
      {series.teams.map(team => (
        <div className={`bracket-team${series.completed && team.id === leadingTeam.id ? ' advanced' : ''}`} key={team.id}>
          {team.logo && <img src={team.logo} alt="" loading="lazy" />}
          <b>{team.name}</b>
          <strong>{team.wins}</strong>
        </div>
      ))}
      <div className="bracket-series-summary">{series.summary || 'Series not started'}</div>
    </article>
  );
}

function BracketSide({ conference, reverse = false }) {
  const rounds = conference.rounds;
  return (
    <section className={`bracket-side${reverse ? ' bracket-side-reversed' : ''}`}>
      <h3>{conference.name}</h3>
      <div className="bracket-rounds">
        {rounds.map(round => (
          <div className="bracket-round-column" key={round.name}>
            <h4>{round.name}</h4>
            <div className="bracket-series-list">
              {round.series.map((series, index) => <BracketSeriesCard key={`${series.description}-${index}`} series={series} />)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function PlayoffBracket({ bracket, league, season }) {
  if (!bracket?.available) {
    return <section className="sports-data-panel"><EmptyState title={`${league.name} playoffs`}>{bracket?.message || 'The postseason bracket is not available for this season yet.'}</EmptyState></section>;
  }
  return (
    <section className="sports-data-panel playoff-bracket-panel">
      <div className="sports-panel-heading">
        <div><span className="eyebrow">{season} POSTSEASON</span><h2>{league.name} Playoffs</h2></div>
        <span className="bracket-live-mark"><i /> ESPN BRACKET DATA</span>
      </div>
      <div className="bracket-scroll">
        <div className="bracket-board">
          <BracketSide conference={bracket.conferences.east} />
          <section className="bracket-finals">
            <span className="eyebrow">CHAMPIONSHIP</span>
            <h3>Finals</h3>
            {bracket.finals.length ? bracket.finals.map((series, index) => <BracketSeriesCard key={`${series.description}-${index}`} series={series} />) : <p className="bracket-pending">Finals matchup<br />to be decided</p>}
          </section>
          <BracketSide conference={bracket.conferences.west} reverse />
        </div>
      </div>
      <p className="data-source-note">Series scores and matchups supplied by ESPN public data. Scroll horizontally to explore the full bracket.</p>
    </section>
  );
}

function SportsDataView({ leagueId, setLeagueId, section }) {
  const [categoryId, setCategoryId] = useState(() => sportCategoryFor(leagueId));
  const hasBasketballBracket = section === 'playoffs' && ['nba', 'wnba'].includes(leagueId);
  const useCompletedSeason = section === 'history' || hasBasketballBracket;
  const [season, setSeason] = useState(() => currentLeagueSeason(leagueId, useCompletedSeason));
  const [selectedStat, setSelectedStat] = useState('');
  const league = SPORTS.find(sport => sport.id === leagueId) || SPORTS[0];
  const leagues = SPORTS.filter(sport => sportCategoryFor(sport.id) === categoryId);
  const supportsData = league.available && league.id !== 'f1';
  const latestSeason = hasBasketballBracket ? currentLeagueSeason(leagueId, true) : currentLeagueSeason(leagueId);
  const yearOptions = Array.from({ length: Math.max(1, latestSeason - 1999) }, (_, index) => latestSeason - index);
  const query = section === 'leaders' ? `?season=${season}${selectedStat ? `&stat=${encodeURIComponent(selectedStat)}` : ''}` : `?season=${season}`;
  const resource = useResource(supportsData ? `sports/${league.id}/${section}${query}` : null);

  useEffect(() => {
    setCategoryId(sportCategoryFor(leagueId));
    setSeason(currentLeagueSeason(leagueId, section === 'history' || (section === 'playoffs' && ['nba', 'wnba'].includes(leagueId))));
    setSelectedStat('');
  }, [leagueId, section]);

  const headings = {
    standings: ['THE TABLE', 'Standings.', 'The season takes shape, one result at a time.'],
    leaders: ['THE LEADERS', 'The players.', 'The numbers behind the names making a difference.'],
    playoffs: ['THE POSTSEASON RACE', 'Playoff picture.', 'See where teams stand as the postseason comes into view.'],
    history: ['FROM THE ARCHIVE', 'The history.', 'Visit the awards and achievements that made each season.'],
  };
  const playoffHeading = sportCategoryFor(leagueId) === 'football'
    ? ['EUROPEAN LEAGUE TABLES', 'Qualification picture.', 'Follow the league table as clubs chase places in next season’s competitions.']
    : ['THE POSTSEASON', 'The bracket.', 'Follow every series from the opening round to the championship.'];
  const [eyebrow, title, subtitle] = section === 'playoffs' ? playoffHeading : headings[section];

  return (
    <div className="page sports-data-page">
      <PageIntro eyebrow={eyebrow} title={title} subtitle={subtitle} />
      <div className="sport-category-picker" role="group" aria-label="Choose a sport">
        {SPORT_CATEGORIES.map(category => <button key={category.id} className={`sport-category-option${category.id === categoryId ? ' selected' : ''}`} onClick={() => setCategoryId(category.id)}><span aria-hidden="true">{category.icon}</span>{category.name}</button>)}
      </div>
      <div className="sport-picker" role="group" aria-label="Choose a league">
        {leagues.map(sport => <button key={sport.id} className={`sport-option${sport.id === leagueId ? ' selected' : ''}${!sport.available ? ' unavailable' : ''}`} disabled={!sport.available} onClick={() => setLeagueId(sport.id)}><span aria-hidden="true">{sport.icon}</span><b>{sport.name}</b>{!sport.available && <small>NO FEED</small>}</button>)}
      </div>
      {!supportsData ? (
        <section className="empty-state unavailable-state"><span className="eyebrow">DATA SOURCE NOT AVAILABLE</span><h2>{league.name}</h2><p>{league.id === 'f1' ? 'F1 standings, driver history and race results are available in the F1 sections.' : 'A free public feed for this league’s season data is not available yet.'}</p><button className="button button-dark" onClick={() => setLeagueId('nba')}>Explore NBA data <span aria-hidden="true">↗</span></button></section>
      ) : (
        <>
          {(section === 'leaders' || section === 'history' || hasBasketballBracket) && <label className="data-season-select"><span>SEASON</span><select value={season} onChange={changeEvent => { setSeason(Number(changeEvent.target.value)); setSelectedStat(''); }}>{yearOptions.map(year => <option value={year} key={year}>{year}{year === currentLeagueSeason(leagueId, hasBasketballBracket) ? ' · latest' : ''}</option>)}</select></label>}
          {resource.loading ? <Loading label={`Loading ${league.name} ${section}`} />
            : resource.error ? <ErrorState error={resource.error} />
              : section === 'leaders' ? (
                <section className="sports-data-panel">
                  <div className="sports-panel-heading"><div><span className="eyebrow">{resource.data?.category?.label || 'SEASON LEADERS'}</span><h2>{league.name} · {season}</h2></div>
                    {resource.data?.categories?.length > 0 && <label className="data-stat-select"><span className="sr-only">Choose a stat</span><select value={selectedStat || resource.data.category?.name || ''} onChange={changeEvent => setSelectedStat(changeEvent.target.value)}>{resource.data.categories.map(item => <option key={item.name} value={item.name}>{item.label}</option>)}</select></label>}
                  </div>
                  {resource.data?.rows?.length ? <div className="sports-leaders-list">{resource.data.rows.map(row => <div className="sports-leader-row" key={`${row.rank}-${row.name}`}><span className="leader-rank">{String(row.rank).padStart(2, '0')}</span>{row.headshot ? <img src={row.headshot} alt="" loading="lazy" /> : <span className="sports-leader-avatar">{row.name.split(/\s+/).map(name => name[0]).join('').slice(0, 2)}</span>}<span className="sports-leader-name"><b>{row.name}</b><small>{row.team || league.name}</small></span><strong>{row.value}</strong></div>)}</div> : <p className="muted-copy">No leader records were returned for this season.</p>}
                  <p className="data-source-note">Season leaders supplied by ESPN public data. Categories vary by sport.</p>
                </section>
              ) : section === 'history' ? (
                <section className="sports-data-panel">
                  <div className="sports-panel-heading"><div><span className="eyebrow">CHAMPIONS & SEASON AWARDS</span><h2>{league.name} · {season}</h2></div></div>
                  {resource.data?.champion && <div className="champion-card"><span aria-hidden="true">🏆</span><div><small>SEASON CHAMPION</small><b>{resource.data.champion}</b></div></div>}
                  {resource.data?.awards?.length ? <div className="award-grid">{resource.data.awards.map(award => <article className="award-card" key={`${award.name}-${award.winners.join(',')}`}><span className="eyebrow">{award.name}</span><b>{award.winners.join(', ')}</b><small>{award.description}</small></article>)}</div> : <p className="muted-copy">{resource.data?.message || 'Season award records are not available for this league.'}</p>}
                  {!resource.data?.champion && resource.data?.champion_message && <p className="data-source-note">{resource.data.champion_message}</p>}
                  <p className="data-source-note">Historical champions and awards are shown when available from ESPN public data.</p>
                </section>
              ) : hasBasketballBracket ? (
                <PlayoffBracket bracket={resource.data?.bracket} league={league} season={season} />
              ) : (
                <section className="sports-data-panel">
                  <div className="sports-panel-heading"><div><span className="eyebrow">{section === 'playoffs' ? 'CURRENT SEASON · QUALIFICATION RACE' : 'CURRENT SEASON'}</span><h2>{league.name}</h2></div></div>
                  {resource.data?.groups?.length ? resource.data.groups.map(group => {
                    const firstRow = group.rows[0];
                    const statKeys = Object.keys(firstRow?.stats || {}).slice(0, 5);
                    const hasPlayoffSpots = section === 'playoffs' && ['nba', 'wnba'].includes(league.id);
                    return <div className="sports-standings-group" key={group.name}><h3>{group.name}</h3><div className="table-scroll"><table className="standings-table sports-standings-table"><thead><tr><th>POS</th><th>TEAM</th>{statKeys.map(key => <th key={key}>{key}</th>)}{hasPlayoffSpots && <th>STATUS</th>}</tr></thead><tbody>{group.rows.map(row => {
                      const status = section === 'playoffs' && league.id === 'nba' ? row.rank <= 6 ? 'Playoffs' : row.rank <= 10 ? 'Play-in' : 'Outside' : section === 'playoffs' && league.id === 'wnba' ? row.rank <= 8 ? 'Playoffs' : 'Outside' : '';
                      return <tr key={`${group.name}-${row.rank}-${row.team}`}><td className="table-position">{String(row.rank).padStart(2, '0')}</td><td><span className="sports-table-team">{row.logo && <img src={row.logo} alt="" loading="lazy" />}<b>{row.team}</b></span></td>{statKeys.map(key => <td key={key}>{row.stats[key] ?? '—'}</td>)}{hasPlayoffSpots && <td><span className={`qualification-tag qualification-${status.toLowerCase().replace('-', '')}`}>{status}</span></td>}</tr>;
                    })}</tbody></table></div></div>;
                  }) : <p className="muted-copy">{resource.data?.message || 'Standings have not been published yet.'}</p>}
                  {section === 'playoffs' && league.id === 'nba' && <p className="data-source-note">NBA conference standings: seeds 1–6 qualify directly; seeds 7–10 enter the play-in. Snapshot from ESPN public data.</p>}
                  {section === 'playoffs' && league.id === 'wnba' && <p className="data-source-note">WNBA playoff picture: the top eight teams qualify for the postseason. Snapshot from ESPN public data.</p>}
                  {section === 'playoffs' && sportCategoryFor(leagueId) === 'football' && <p className="data-source-note">The table is shown without a qualification cutoff because European places vary by league and season.</p>}
                  <p className="data-source-note">League standings supplied by ESPN public feeds.</p>
                </section>
              )}
        </>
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
  const [selectedSport, setSelectedSport] = useState(() => {
    const saved = localStorage.getItem('selectedSport');
    return SPORTS.some(sport => sport.id === saved && sport.available) ? saved : 'nba';
  });
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [selectedRound, setSelectedRound] = useState('');
  const [selectedCircuit, setSelectedCircuit] = useState('');
  const [selectedDriver, setSelectedDriver] = useState('');
  const needsSchedule = ['f1-overview', 'calendar', 'circuits', 'results'].includes(view);
  const schedule = useResource(needsSchedule ? `schedule/${season}` : null, season);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('selectedSport', selectedSport);
  }, [selectedSport]);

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
        {view === 'scoreboard' ? <ScoreboardView leagueId={selectedSport} setLeagueId={setSelectedSport} />
          : ['standings', 'leaders', 'playoffs', 'history'].includes(view) ? <SportsDataView leagueId={selectedSport} setLeagueId={setSelectedSport} section={view} />
          : needsSchedule && schedule.loading ? <div className="page"><Loading label="Loading the season" /></div>
          : schedule.error ? <div className="page"><ErrorState error={schedule.error} onRetry={() => window.location.reload()} /></div>
            : view === 'home' ? <SportsOverview selectedSport={selectedSport} setSelectedSport={setSelectedSport} onNavigate={navigate} />
              : view === 'f1-overview' ? <HomeView season={season} races={races} onNavigate={navigate} />
              : view === 'calendar' ? <CalendarView races={races} onRace={round => navigate('results', round)} />
                : view === 'circuits' ? <CircuitsView races={races} selectedCircuit={selectedCircuit} onSelectCircuit={id => setSelectedCircuit(id)} onBack={() => setSelectedCircuit('')} />
                  : view === 'drivers' ? <DriversView season={season} onSelectDriver={setSelectedDriver} />
                    : view === 'constructors' ? <StandingsView season={season} kind="constructor" />
                      : <ResultsView season={season} races={races} round={selectedRound} onRoundChange={setSelectedRound} />}
      </main>
      <footer className="site-footer"><span className="footer-brand"><span className="brand-mark">i</span>Sports<span className="brand-period">.</span></span><span>Made for the love of the game.</span><span>Sports data: ESPN public feeds · F1 data: Jolpica-F1 · Unofficial fan project.</span></footer>
      <DriverDialog driverId={selectedDriver} onClose={closeDriver} />
    </div>
  );
}
