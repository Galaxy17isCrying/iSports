"""iSports - FastAPI backend. Run: uvicorn main:app --reload"""
import asyncio, re, time
from collections import Counter, defaultdict, deque
from datetime import date, datetime, timedelta
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles


class RateLimiter:
    """Sliding-window limiter: `limit` requests per `window` seconds, per client."""
    def __init__(self, limit: int = 100, window: int = 120):
        self.limit, self.window = limit, window
        self.hits: dict[str, deque] = defaultdict(deque)

    def check(self, key: str):
        now = time.monotonic()
        q = self.hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False, int(self.window - (now - q[0])) + 1, 0
        q.append(now)
        return True, 0, self.limit - len(q)

    def purge(self):
        now = time.monotonic()
        for k in [k for k, q in self.hits.items() if not q or now - q[-1] > self.window]:
            del self.hits[k]


class TTLCache:
    def __init__(self):
        self.store: dict[str, tuple[float, object]] = {}

    def get(self, key):
        item = self.store.get(key)
        return item[1] if item and item[0] > time.time() else None

    def set(self, key, value, ttl):
        self.store[key] = (time.time() + ttl, value)


class JolpicaClient:
    """Client for Jolpica-F1, the open, maintained successor to the Ergast F1 API."""
    BASE = "https://api.jolpi.ca/ergast/f1"

    def __init__(self, cache: TTLCache):
        self.cache = cache
        self.http = httpx.AsyncClient(timeout=10, headers={"User-Agent": "iSports/1.0"})

    async def get(self, path: str, ttl: int):
        if (hit := self.cache.get(path)) is not None:
            return hit
        for attempt in range(3):
            try:
                r = await self.http.get(f"{self.BASE}/{path}.json", params={"limit": 100})
                if r.status_code == 429:
                    await asyncio.sleep(2 ** attempt)
                    continue
                r.raise_for_status()
                data = r.json()["MRData"]
                self.cache.set(path, data, ttl)
                return data
            except (httpx.HTTPError, KeyError, ValueError):
                await asyncio.sleep(2 ** attempt)
        raise HTTPException(502, "The F1 data source isn't responding. Try again in a minute.")

    async def schedule(self, season):
        d = await self.get(season, 3600)
        return d["RaceTable"]["Races"]

    async def standings(self, kind, season):
        d = await self.get(f"{season}/{kind}Standings", 600)
        lists = d["StandingsTable"]["StandingsLists"]
        key = "DriverStandings" if kind == "driver" else "ConstructorStandings"
        return {"round": lists[0]["round"], "rows": lists[0][key]} if lists else {"round": None, "rows": []}

    async def results(self, season, rnd):
        d = await self.get(f"{season}/{rnd}/results", 600)
        races = d["RaceTable"]["Races"]
        return races[0] if races else None


cache, limiter = TTLCache(), RateLimiter(limit=100, window=120)
client = JolpicaClient(cache)
app = FastAPI(title="iSports")
SEASON = re.compile(r"^(current|(19[5-9]\d|20\d\d))$")


@app.middleware("http")
async def rate_limit(request: Request, call_next):
    if not request.url.path.startswith("/api/"):
        return await call_next(request)
    ip = (request.headers.get("x-forwarded-for") or request.client.host).split(",")[0].strip()
    ok, retry, remaining = limiter.check(ip)
    if not ok:
        return JSONResponse({"detail": f"You're moving fast! Please wait {retry}s and try again."},
                            status_code=429, headers={"Retry-After": str(retry)})
    if len(limiter.hits) > 5000:
        limiter.purge()
    resp = await call_next(request)
    resp.headers["X-RateLimit-Limit"], resp.headers["X-RateLimit-Remaining"] = "100", str(remaining)
    return resp


def valid(season):
    if not SEASON.match(season):
        raise HTTPException(400, "Season must be a year from 1950 on, or 'current'.")
    return season


@app.get("/api/schedule/{season}")
async def schedule(season: str):
    return await client.schedule(valid(season))

@app.get("/api/standings/{kind}/{season}")
async def standings(kind: str, season: str):
    if kind not in ("driver", "constructor"):
        raise HTTPException(404, "Unknown standings type.")
    return await client.standings(kind, valid(season))

@app.get("/api/results/{season}/{rnd}")
async def results(season: str, rnd: int):
    return await client.results(valid(season), rnd)

class OpenF1Client:
    """Client for OpenF1 (free historical data from 2023): driver photos and GPS traces."""
    BASE = "https://api.openf1.org/v1"

    def __init__(self, cache: TTLCache):
        self.cache = cache
        self.http = httpx.AsyncClient(timeout=15, headers={"User-Agent": "iSports/1.0"})

    async def get(self, path: str, ttl: int = 86400, **params):
        key = path + str(sorted(params.items()))
        if (hit := self.cache.get(key)) is not None:
            return hit
        for attempt in range(3):
            try:
                r = await self.http.get(f"{self.BASE}/{path}", params=params)
                if r.status_code == 404:
                    return []
                if r.status_code in (429, 503):
                    await asyncio.sleep(1 + attempt)
                    continue
                r.raise_for_status()
                data = r.json()
                self.cache.set(key, data, ttl)
                return data
            except (httpx.HTTPError, ValueError):
                await asyncio.sleep(1 + attempt)
        raise HTTPException(502, "The track data source isn't responding. Try again in a minute.")


def lap_seconds(t: str) -> float:
    m, s = t.split(":")
    return int(m) * 60 + float(s)


class StatsService:
    """Builds circuit stats, track maps, driver career stats and photos."""
    def __init__(self, jolpica: JolpicaClient, openf1: OpenF1Client):
        self.j, self.o = jolpica, openf1

    async def circuit_info(self, cid):
        d = await self.j.get(f"circuits/{cid}", 86400)
        found = d["CircuitTable"]["Circuits"]
        if not found:
            raise HTTPException(404, "We don't have that circuit.")
        return found[0]

    async def circuit(self, cid):
        info = await self.circuit_info(cid)
        wins = (await self.j.get(f"circuits/{cid}/results/1", 86400))["RaceTable"]["Races"]
        fast = (await self.j.get(f"circuits/{cid}/fastest/1/results", 86400))["RaceTable"]["Races"]
        winners = [(r["season"], r["Results"][0]) for r in wins if r.get("Results")]
        name = lambda x: f"{x['Driver']['givenName']} {x['Driver']['familyName']}"
        record = None
        for race in fast:
            for x in race.get("Results", [])[:1]:
                t = x.get("FastestLap", {}).get("Time", {}).get("time")
                if t and (record is None or lap_seconds(t) < lap_seconds(record["time"])):
                    record = {"time": t, "driver": name(x), "year": race["season"]}
        return {
            "circuit": info,
            "races_held": len(winners),
            "lap_record": record,
            "top_winners": Counter(name(x) for _, x in winners).most_common(3),
            "recent": [{"year": y, "driver": name(x), "team": x["Constructor"]["name"]} for y, x in winners[-5:][::-1]],
        }

    async def track_map(self, cid):
        info = await self.circuit_info(cid)
        norm = lambda s: re.sub(r"[^a-z]", "", (s or "").lower())
        want = {norm(info["Location"]["locality"]), norm(info["circuitName"])} - {""}
        for year in range(date.today().year, 2022, -1):
            for s in await self.o.get("sessions", year=year, session_name="Race"):
                have = {norm(s.get("location")), norm(s.get("circuit_short_name"))} - {""}
                if any(a in b or b in a for a in want for b in have):
                    pts = await self._lap_points(s["session_key"])
                    if pts:
                        return {"year": year, "points": pts}
        return {"year": None, "points": None}

    async def _lap_points(self, sk):
        """Real GPS trace of one racing lap, thinned to about 250 points."""
        for d in (await self.o.get("drivers", session_key=sk))[:4]:
            n = d["driver_number"]
            laps = await self.o.get("laps", session_key=sk, driver_number=n, lap_number=3)
            if not laps or not laps[0].get("lap_duration") or not laps[0].get("date_start"):
                continue
            t0 = datetime.fromisoformat(laps[0]["date_start"])
            t1 = t0 + timedelta(seconds=laps[0]["lap_duration"])
            loc = await self.o.get("location", session_key=sk, driver_number=n,
                                   **{"date>": t0.isoformat(), "date<": t1.isoformat()})
            pts = [(p["x"], p["y"]) for p in loc if p.get("x") is not None and (p["x"], p["y"]) != (0, 0)]
            if len(pts) > 50:
                return [list(p) for p in pts[::max(1, len(pts) // 250)]]
        return None

    async def driver(self, did):
        info = (await self.j.get(f"drivers/{did}", 86400))["DriverTable"]["Drivers"]
        if not info:
            raise HTTPException(404, "We don't have that driver.")
        total = {}
        for key, path in [("starts", "results"), ("wins", "results/1"), ("p2", "results/2"), ("p3", "results/3"),
                          ("poles", "qualifying/1"), ("titles", "driverstandings/1")]:
            total[key] = int((await self.j.get(f"drivers/{did}/{path}", 21600))["total"])
        d = info[0]
        return {"name": f"{d['givenName']} {d['familyName']}", "nationality": d.get("nationality"),
                "number": d.get("permanentNumber"), "born": d.get("dateOfBirth"),
                "starts": total["starts"], "wins": total["wins"], "poles": total["poles"],
                "titles": total["titles"], "podiums": total["wins"] + total["p2"] + total["p3"]}

    async def headshots(self):
        try:
            ds = await self.o.get("drivers", 3600, session_key="latest")
        except HTTPException:
            return {}
        return {d["name_acronym"]: {"url": d.get("headshot_url"), "last": d.get("last_name", "")}
                for d in ds if d.get("headshot_url")}


openf1 = OpenF1Client(cache)
stats = StatsService(client, openf1)
ID = re.compile(r"^[a-z0-9_]{1,40}$")


def valid_id(x):
    if not ID.match(x):
        raise HTTPException(400, "That ID doesn't look right.")
    return x


@app.get("/api/circuit/{cid}")
async def circuit(cid: str):
    return await stats.circuit(valid_id(cid))

@app.get("/api/circuit/{cid}/map")
async def circuit_map(cid: str):
    return await stats.track_map(valid_id(cid))

@app.get("/api/driver/{did}")
async def driver(did: str):
    return await stats.driver(valid_id(did))

@app.get("/api/headshots")
async def headshots():
    return await stats.headshots()


SPORT_LEAGUES = {
    "nba": {"id": "nba", "name": "NBA", "sport": "basketball", "path": "basketball/nba", "core": "basketball/leagues/nba", "season_type": 2, "leader_stat": "pointsPerGame", "available": True},
    "wnba": {"id": "wnba", "name": "WNBA", "sport": "basketball", "path": "basketball/wnba", "core": "basketball/leagues/wnba", "season_type": 2, "leader_stat": "pointsPerGame", "available": True},
    "f1": {"id": "f1", "name": "Formula 1", "sport": "racing", "path": "racing/f1", "available": True},
    "premier-league": {"id": "premier-league", "name": "Premier League", "sport": "soccer", "path": "soccer/eng.1", "core": "soccer/leagues/eng.1", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "mls": {"id": "mls", "name": "MLS", "sport": "soccer", "path": "soccer/usa.1", "core": "soccer/leagues/usa.1", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "bundesliga": {"id": "bundesliga", "name": "Bundesliga", "sport": "soccer", "path": "soccer/ger.1", "core": "soccer/leagues/ger.1", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "laliga": {"id": "laliga", "name": "LaLiga", "sport": "soccer", "path": "soccer/esp.1", "core": "soccer/leagues/esp.1", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "serie-a": {"id": "serie-a", "name": "Serie A", "sport": "soccer", "path": "soccer/ita.1", "core": "soccer/leagues/ita.1", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "champions-league": {"id": "champions-league", "name": "UEFA Champions League", "sport": "soccer", "path": "soccer/uefa.champions", "core": "soccer/leagues/uefa.champions", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "europa-league": {"id": "europa-league", "name": "UEFA Europa League", "sport": "soccer", "path": "soccer/uefa.europa", "core": "soccer/leagues/uefa.europa", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "conference-league": {"id": "conference-league", "name": "UEFA Conference League", "sport": "soccer", "path": "soccer/uefa.europa.conf", "core": "soccer/leagues/uefa.europa.conf", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "ligue-1": {"id": "ligue-1", "name": "Ligue 1", "sport": "soccer", "path": "soccer/fra.1", "core": "soccer/leagues/fra.1", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "eredivisie": {"id": "eredivisie", "name": "Eredivisie", "sport": "soccer", "path": "soccer/ned.1", "core": "soccer/leagues/ned.1", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "liga-portugal": {"id": "liga-portugal", "name": "Liga Portugal", "sport": "soccer", "path": "soccer/por.1", "core": "soccer/leagues/por.1", "season_type": 1, "leader_stat": "goalsLeaders", "available": True},
    "japan-b-league": {"id": "japan-b-league", "name": "Japan B.League", "sport": "basketball", "path": None, "available": False},
    "philippine-pba": {"id": "philippine-pba", "name": "Philippine PBA", "sport": "basketball", "path": None, "available": False},
}
ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports"
ESPN_CORE = "https://sports.core.api.espn.com/v2/sports"
sports_http = httpx.AsyncClient(timeout=12, headers={"User-Agent": "iSports/1.0"})


def scoreboard_competitor(item):
    team = item.get("team") or {}
    athlete = item.get("athlete") or {}
    stats_rows = item.get("statistics") or []
    return {
        "id": item.get("id"),
        "name": team.get("displayName") or athlete.get("displayName") or "Unknown",
        "short_name": team.get("abbreviation") or athlete.get("shortName") or "",
        "logo": team.get("logo") or (athlete.get("flag") or {}).get("href"),
        "home_away": item.get("homeAway"),
        "score": item.get("score"),
        "position": item.get("order"),
        "winner": item.get("winner", False),
        "stats": [
            {
                "name": row.get("name", ""),
                "label": row.get("displayName") or row.get("name", ""),
                "value": row.get("displayValue", row.get("value", "")),
            }
            for row in stats_rows
        ],
        "period_scores": [
            {"period": score.get("period"), "label": score.get("displayValue", ""), "value": score.get("value", "")}
            for score in item.get("linescores", [])
        ],
    }


def normalize_scoreboard_event(event):
    competition = (event.get("competitions") or [{}])[0]
    status = (event.get("status") or {}).get("type") or {}
    venue = competition.get("venue") or {}
    return {
        "id": event.get("id"),
        "name": event.get("name", "Event"),
        "short_name": event.get("shortName", ""),
        "date": event.get("date"),
        "status": status.get("description") or status.get("detail") or "Status unavailable",
        "status_detail": status.get("shortDetail") or status.get("detail") or "",
        "state": status.get("state", "pre"),
        "venue": venue.get("fullName", ""),
        "competitors": [scoreboard_competitor(item) for item in competition.get("competitors", [])],
    }


@app.get("/api/sports/leagues")
async def sports_leagues():
    return {"leagues": list(SPORT_LEAGUES.values())}


@app.get("/api/sports/{league_id}/scoreboard")
async def sports_scoreboard(league_id: str):
    league = SPORT_LEAGUES.get(league_id)
    if not league:
        raise HTTPException(404, "We don't have that league.")
    if not league["available"]:
        return {
            "league": league,
            "events": [],
            "message": "A free public scoreboard feed is not currently available for this league.",
        }

    today = date.today()
    window_days = 7 if league_id == "f1" else 3
    days = [today - timedelta(days=offset) for offset in range(window_days)]
    cache_key = f"sports:{league_id}:{today.isoformat()}"
    if (cached := cache.get(cache_key)) is not None:
        return cached

    async def get_day(day):
        response = await sports_http.get(
            f"{ESPN_BASE}/{league['path']}/scoreboard",
            params={"dates": day.strftime("%Y%m%d"), "limit": 100},
        )
        response.raise_for_status()
        return response.json()

    try:
        responses = await asyncio.gather(*(get_day(day) for day in days))
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "The public scoreboard feed isn't responding. Try again shortly.")

    by_id = {}
    for payload in responses:
        for event in payload.get("events", []):
            normalized = normalize_scoreboard_event(event)
            if normalized["state"] != "pre":
                by_id[normalized["id"]] = normalized
    events = sorted(
        by_id.values(),
        key=lambda event: (event["state"] == "in", event["date"] or ""),
        reverse=True,
    )
    result = {
        "league": league,
        "events": events,
        "message": None if events else f"No live events or recent results in the last {window_days} days.",
    }
    cache.set(cache_key, result, 60)
    return result


async def sports_json(url, params=None):
    try:
        response = await sports_http.get(url, params=params)
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "The public sports data feed isn't responding. Try again shortly.")


def normalize_standings(summary):
    standings = summary.get("standings") or {}
    groups = []
    for group in standings.get("groups") or []:
        table = group.get("standings") or {}
        rows = []
        for index, entry in enumerate(table.get("entries") or [], start=1):
            stat_rows = entry.get("stats") or []
            stats = {
                row.get("abbreviation") or row.get("shortDisplayName") or row.get("name"): row.get("displayValue", row.get("value"))
                for row in stat_rows
            }
            rows.append({
                "rank": index,
                "team": entry.get("team") or entry.get("name") or "Team",
                "logo": next((logo.get("href") for logo in (entry.get("logo") or []) if logo.get("href")), None),
                "stats": stats,
            })
        if rows:
            groups.append({"name": group.get("header") or group.get("name") or "Standings", "rows": rows})
    return groups


def standing_value(row, key):
    value = (row.get("stats") or {}).get(key)
    try:
        return float(str(value).replace("%", "").replace("+", ""))
    except (TypeError, ValueError):
        return 0.0


async def current_league_standings(league, season):
    today = date.today()
    days = [today - timedelta(days=offset) for offset in range(7)]

    async def get_day(day):
        return await sports_json(
            f"{ESPN_BASE}/{league['path']}/scoreboard",
            {"dates": day.strftime("%Y%m%d"), "limit": 100},
        )

    responses = await asyncio.gather(*(get_day(day) for day in days))
    events = {
        event.get("id"): event
        for payload in responses
        for event in payload.get("events", [])
        if event.get("id")
    }
    ordered = sorted(events.values(), key=lambda event: event.get("date") or "", reverse=True)
    summary_events = ordered[:1] if league["sport"] == "soccer" else ordered[:16]
    summaries = await asyncio.gather(*(
        sports_json(f"{ESPN_BASE}/{league['path']}/summary", {"event": event["id"]})
        for event in summary_events
    ))
    group_map = {}

    def add_summaries(items):
        for summary in items:
            for group in normalize_standings(summary):
                name = group["name"]
                if name not in group_map:
                    group_map[name] = {"name": name, "rows": []}
                current_names = {row["team"] for row in group_map[name]["rows"]}
                for row in group["rows"]:
                    if row["team"] not in current_names:
                        group_map[name]["rows"].append(row)
                        current_names.add(row["team"])

    add_summaries(summaries)
    if not group_map:
        payload = await sports_json(
            f"{ESPN_CORE}/{league['core']}/seasons/{season}/types/{league.get('season_type', 2)}/events",
            {"limit": 1000},
        )
        refs = [item.get("$ref") for item in payload.get("items") or [] if item.get("$ref")]
        for end in range(len(refs), 0, -16):
            batch = refs[max(0, end - 16):end]
            event_ids = [
                match.group(1)
                for ref in reversed(batch)
                if (match := re.search(r"/events/(\d+)", ref))
            ]
            historical_summaries = await asyncio.gather(*(
                sports_json(f"{ESPN_BASE}/{league['path']}/summary", {"event": event_id})
                for event_id in event_ids
            ))
            add_summaries(historical_summaries)
            expected_groups = 6 if league["id"] == "nba" else 1
            if len(group_map) >= expected_groups:
                break

    groups = list(group_map.values())
    if league["id"] == "nba":
        conferences = {"Eastern Conference": [], "Western Conference": []}
        eastern_divisions = ("Atlantic", "Central", "Southeast")
        for group in groups:
            conference = "Eastern Conference" if any(name in group["name"] for name in eastern_divisions) else "Western Conference"
            conferences[conference].extend(group["rows"])
        groups = [
            {"name": name, "rows": sorted(rows, key=lambda row: (standing_value(row, "PCT"), standing_value(row, "W")), reverse=True)}
            for name, rows in conferences.items() if rows
        ]
    elif league["id"] == "wnba":
        rows = [row for group in groups for row in group["rows"]]
        unique_rows = {row["team"]: row for row in rows}
        groups = [{"name": "WNBA standings", "rows": sorted(unique_rows.values(), key=lambda row: (standing_value(row, "PCT"), standing_value(row, "W")), reverse=True)}] if unique_rows else []

    for group in groups:
        for rank, row in enumerate(group["rows"], start=1):
            row["rank"] = rank
    return groups


async def basketball_playoff_bracket(league, season):
    cache_key = f"bracket:{league['id']}:{season}"
    if (cached := cache.get(cache_key)) is not None:
        return cached

    payload = await sports_json(
        f"{ESPN_CORE}/{league['core']}/seasons/{season}/types/3/events",
        {"limit": 1000},
    )
    refs = [item.get("$ref") for item in payload.get("items") or [] if item.get("$ref")]
    if not refs:
        result = {"available": False, "message": "The postseason bracket isn't available for this season."}
        cache.set(cache_key, result, 600)
        return result

    event_semaphore = asyncio.Semaphore(20)

    async def get_event(url):
        async with event_semaphore:
            return await sports_json(url)

    events = []
    for offset in range(0, len(refs), 20):
        events.extend(await asyncio.gather(*(get_event(ref) for ref in refs[offset:offset + 20])))

    series_by_key = {}
    team_refs = {}
    for event in events:
        competition = (event.get("competitions") or [{}])[0]
        for series in competition.get("series") or []:
            if series.get("type") != "playoff":
                continue
            competitors = series.get("competitors") or []
            if len(competitors) != 2:
                continue
            team_ids = [str(team.get("id")) for team in competitors if team.get("id")]
            if len(team_ids) != 2:
                continue
            for team in competitors:
                ref = (team.get("team") or {}).get("$ref")
                if ref:
                    team_refs[str(team["id"])] = ref
            description = series.get("description") or series.get("title") or "Postseason"
            key = (description, tuple(sorted(team_ids)))
            event_date = event.get("date") or ""
            existing = series_by_key.get(key)
            if existing and existing["event_date"] > event_date:
                continue
            series_by_key[key] = {
                "description": description,
                "summary": series.get("summary"),
                "completed": bool(series.get("completed")),
                "total_games": series.get("totalCompetitions"),
                "start_date": series.get("startDate") or event_date,
                "event_date": event_date,
                "competitors": competitors,
            }

    async def get_team(team_id, url):
        return team_id, await sports_json(url)

    teams = dict(await asyncio.gather(*(get_team(team_id, url) for team_id, url in team_refs.items())))

    def normalized_series(key, series):
        description = series["description"]
        label = description.lower()
        if "1st round" in label or "first round" in label:
            order, round_name = 1, "First Round"
        elif "semi" in label:
            order, round_name = 2, "Semifinals"
        elif "final" in label and ("nba" in label or "wnba" in label):
            order, round_name = 4, "Finals"
        elif "final" in label:
            order, round_name = 3, "Conference Finals"
        elif "play-in" in label or "play in" in label:
            order, round_name = 0, "Play-In"
        else:
            order, round_name = 1, description

        match = re.search(r"\b(east|west)", label)
        side = match.group(1) if match else ("finals" if order == 4 else None)
        normalized_teams = []
        for competitor in series["competitors"]:
            team_id = str(competitor["id"])
            team = teams.get(team_id) or {}
            logo = next((item.get("href") for item in team.get("logos") or [] if item.get("href")), None)
            normalized_teams.append({
                "id": team_id,
                "name": team.get("displayName") or team.get("name") or "Team",
                "abbreviation": team.get("abbreviation") or "",
                "logo": logo,
                "wins": competitor.get("wins", 0),
            })
        return {
            "key": key,
            "name": round_name,
            "description": description,
            "order": order,
            "side": side,
            "summary": series["summary"],
            "completed": series["completed"],
            "total_games": series["total_games"],
            "start_date": series["start_date"],
            "teams": normalized_teams,
        }

    all_series = [normalized_series(key, series) for key, series in series_by_key.items()]
    conferences = {
        "east": {"name": "Eastern Conference", "rounds": []},
        "west": {"name": "Western Conference", "rounds": []},
    }
    finals = []

    if league["id"] == "wnba":
        conferences["east"]["name"] = "Upper Bracket"
        conferences["west"]["name"] = "Lower Bracket"
        first_round = [series for series in all_series if series["order"] == 1]
        semifinals = sorted((series for series in all_series if series["order"] == 2), key=lambda item: item["start_date"])
        first_round_by_team = {
            team["id"]: series for series in first_round for team in series["teams"]
        }
        for index, semifinal in enumerate(semifinals):
            side = "east" if index == 0 else "west"
            semifinal["side"] = side
            feeder_keys = {
                first_round_by_team[team["id"]]["key"]
                for team in semifinal["teams"]
                if team["id"] in first_round_by_team
            }
            for series in first_round:
                if series["key"] in feeder_keys:
                    series["side"] = side

    for side, conference in conferences.items():
        side_series = [
            series for series in all_series
            if series["side"] == side and series["order"] in {1, 2, 3}
        ]
        for order in sorted({series["order"] for series in side_series}):
            round_series = sorted(
                (series for series in side_series if series["order"] == order),
                key=lambda item: item["start_date"],
            )
            if round_series:
                conference["rounds"].append({
                    "name": round_series[0]["name"],
                    "series": [{key: value for key, value in item.items() if key != "key"} for item in round_series],
                })

    finals = [
        {key: value for key, value in series.items() if key != "key"}
        for series in sorted((item for item in all_series if item["order"] == 4), key=lambda item: item["start_date"])
    ]
    result = {
        "available": bool(all_series),
        "conferences": conferences,
        "finals": finals,
        "message": None if all_series else "The public feed hasn't listed postseason series for this season.",
    }
    cache.set(cache_key, result, 300)
    return result


async def season_champion(league, season):
    postseason_type = {
        "nba": 3,
        "wnba": 3,
        "mls": 3,
        "champions-league": 6,
        "europa-league": 6,
        "conference-league": 6,
    }
    championship_leagues = set(postseason_type) | {
        "premier-league", "bundesliga", "laliga", "serie-a", "ligue-1", "eredivisie", "liga-portugal",
    }
    if league["id"] not in championship_leagues:
        return None, "A championship record isn't available for this league."

    season_type = postseason_type.get(league["id"], 1)
    payload = await sports_json(
        f"{ESPN_CORE}/{league['core']}/seasons/{season}/types/{season_type}/events",
        {"limit": 1000},
    )
    items = payload.get("items") or []
    if not items or not items[-1].get("$ref"):
        return None, "No championship event is listed for this season."

    final_event = await sports_json(items[-1]["$ref"])
    event_id = final_event.get("id")
    if not event_id:
        return None, "No championship event is listed for this season."
    summary = await sports_json(
        f"{ESPN_BASE}/{league['path']}/summary",
        {"event": event_id},
    )
    competition = ((summary.get("header") or {}).get("competitions") or [{}])[0]
    status = (competition.get("status") or {}).get("type") or {}
    if status.get("state") != "post":
        return None, "The season is still in progress; its champion hasn't been decided."

    if league["id"] in {"premier-league", "bundesliga", "laliga", "serie-a", "ligue-1", "eredivisie", "liga-portugal"}:
        groups = normalize_standings(summary)
        if groups and groups[0]["rows"]:
            return groups[0]["rows"][0]["team"], None
    else:
        winner = next((team for team in competition.get("competitors", []) if team.get("winner")), None)
        if winner:
            return (winner.get("team") or {}).get("displayName") or "Champion", None
    return None, "The public feed didn't return a champion for this season."


@app.get("/api/sports/{league_id}/{section}")
async def sports_data(league_id: str, section: str, season: int | None = None, stat: str | None = None):
    league = SPORT_LEAGUES.get(league_id)
    if not league:
        raise HTTPException(404, "We don't have that league.")
    if section not in {"standings", "playoffs", "leaders", "history"}:
        raise HTTPException(404, "We don't have that sports page.")
    if not league.get("core"):
        raise HTTPException(404, "This league's season data isn't available from the public feed.")

    selected_season = season or date.today().year
    if selected_season < 1950 or selected_season > date.today().year + 1:
        raise HTTPException(400, "Choose a valid season.")
    cache_key = f"sports:{section}:{league_id}:{selected_season}:{stat or ''}"
    if (cached := cache.get(cache_key)) is not None:
        return cached

    if section == "playoffs" and league["sport"] == "basketball":
        bracket = await basketball_playoff_bracket(league, selected_season)
        result = {
            "league": league,
            "season": selected_season,
            "bracket": bracket,
            "message": bracket.get("message"),
        }
        cache.set(cache_key, result, 300)
        return result

    if section in {"standings", "playoffs"}:
        groups = await current_league_standings(league, selected_season)
        result = {
            "league": league,
            "season": selected_season,
            "groups": groups,
            "message": None if groups else "Standings are not available yet for the current schedule.",
        }
        cache.set(cache_key, result, 300)
        return result

    if section == "leaders":
        season_type = league.get("season_type", 2)
        payload = await sports_json(
            f"{ESPN_CORE}/{league['core']}/seasons/{selected_season}/types/{season_type}/leaders",
            {"limit": 10},
        )
        categories = payload.get("categories") or []
        selected = next((category for category in categories if category.get("name") == (stat or league["leader_stat"])), None)
        if selected is None and categories:
            selected = categories[0]
        if selected is None:
            result = {"league": league, "season": selected_season, "categories": [], "rows": []}
        else:
            leaders = selected.get("leaders") or []

            async def get_leader_details(leader):
                athlete_ref = (leader.get("athlete") or {}).get("$ref")
                if not athlete_ref:
                    return {}, {}
                athlete = await sports_json(athlete_ref)
                team_ref = (athlete.get("team") or {}).get("$ref")
                team = await sports_json(team_ref) if team_ref else {}
                return athlete, team

            details = await asyncio.gather(*(get_leader_details(leader) for leader in leaders))
            result = {
                "league": league,
                "season": selected_season,
                "category": {"name": selected.get("name"), "label": selected.get("displayName") or selected.get("name")},
                "categories": [
                    {"name": item.get("name"), "label": item.get("displayName") or item.get("name")}
                    for item in categories if item.get("leaders")
                ],
                "rows": [
                    {
                        "rank": index,
                        "name": athlete.get("displayName") or athlete.get("fullName") or "Player",
                        "team": team.get("displayName") or team.get("name") or "",
                        "headshot": (athlete.get("headshot") or {}).get("href"),
                        "value": leader.get("displayValue") or leader.get("value"),
                    }
                    for index, (leader, (athlete, team)) in enumerate(zip(leaders, details), start=1)
                ],
            }
        cache.set(cache_key, result, 300)
        return result

    award_items = []
    if league["sport"] == "basketball":
        awards_url = f"{ESPN_CORE}/{league['core']}/seasons/{selected_season}/awards"
        awards = await sports_json(awards_url, {"limit": 100})
        award_items = awards.get("items") or []

    async def get_award(item):
        reference = item.get("$ref")
        if not reference:
            return {}
        return await sports_json(reference)

    award_rows = await asyncio.gather(*(get_award(item) for item in award_items))
    selected_awards = [award for award in award_rows if award.get("winners")]

    async def get_winner(award):
        winners = []
        for winner in award.get("winners") or []:
            athlete_ref = (winner.get("athlete") or {}).get("$ref")
            if athlete_ref:
                athlete = await sports_json(athlete_ref)
                winners.append(athlete.get("displayName") or athlete.get("fullName") or "Player")
        return {
            "name": award.get("name") or award.get("description") or "Season award",
            "description": award.get("description") or "",
            "winners": winners,
        }

    history = await asyncio.gather(*(get_winner(award) for award in selected_awards))
    champion, champion_message = await season_champion(league, selected_season)
    result = {
        "league": league,
        "season": selected_season,
        "champion": champion,
        "champion_message": champion_message,
        "awards": history,
        "message": None if history or champion else "No season champion or award records were returned for this year.",
    }
    cache.set(cache_key, result, 3600)
    return result


@app.get("/api/sports/{league_id}/events/{event_id}")
async def sports_event_summary(league_id: str, event_id: str):
    league = SPORT_LEAGUES.get(league_id)
    if not league:
        raise HTTPException(404, "We don't have that league.")
    if league["sport"] != "basketball" or not league.get("available"):
        raise HTTPException(404, "Game-center shot maps are available for basketball games.")
    valid_id(event_id)
    cache_key = f"sports:event:{league_id}:{event_id}"
    if (cached := cache.get(cache_key)) is not None:
        return cached

    summary = await sports_json(
        f"{ESPN_BASE}/{league['path']}/summary",
        {"event": event_id},
    )
    header = summary.get("header") or {}
    competition = (header.get("competitions") or [{}])[0]
    competitors = [
        {
            "id": item.get("id"),
            "name": (item.get("team") or {}).get("displayName") or "Team",
            "abbreviation": (item.get("team") or {}).get("abbreviation") or "",
            "logo": (item.get("team") or {}).get("logo"),
            "home_away": item.get("homeAway"),
            "score": item.get("score"),
        }
        for item in competition.get("competitors", [])
    ]
    status_type = ((competition.get("status") or {}).get("type") or {})
    live_stats = []
    boxscore = summary.get("boxscore") or {}
    for team_boxscore in boxscore.get("players") or []:
        team = team_boxscore.get("team") or {}
        statistics = next(
            (group for group in team_boxscore.get("statistics") or [] if group.get("labels")),
            {},
        )
        labels = statistics.get("labels") or []
        players = []
        for player_row in statistics.get("athletes") or []:
            athlete = player_row.get("athlete") or {}
            values = player_row.get("stats") or []
            stat_values = {
                label: values[index]
                for index, label in enumerate(labels)
                if index < len(values)
            }
            players.append({
                "id": athlete.get("id") or athlete.get("displayName"),
                "name": athlete.get("displayName") or "Player",
                "starter": bool(player_row.get("starter")),
                "stats": {
                    key: stat_values.get(key, "—")
                    for key in ("MIN", "PTS", "REB", "AST", "FG", "3PT")
                },
            })
        if players:
            live_stats.append({
                "id": team.get("id"),
                "name": team.get("displayName") or "Team",
                "logo": team.get("logo"),
                "players": players,
            })
    shots = []
    for play in summary.get("plays") or []:
        coordinate = play.get("coordinate") or {}
        try:
            x, y = float(coordinate.get("x")), float(coordinate.get("y"))
        except (TypeError, ValueError):
            continue
        points = play.get("pointsAttempted")
        if not play.get("shootingPlay") or points not in (2, 3) or not (0 <= x <= 100 and 0 <= y <= 100):
            continue
        description = play.get("text") or ""
        shooter_match = re.match(r"(.+?)\s+(?:makes|misses)\b", description, re.IGNORECASE)
        blocked_shot_match = re.search(r"\bblocks\s+(.+?)\s*['’]s\b", description, re.IGNORECASE)
        participants = play.get("participants") or []
        shooter = next(
            (
                (participant.get("athlete") or {}).get("displayName")
                for participant in participants
                if (participant.get("athlete") or {}).get("displayName")
            ),
            None,
        )
        if shooter_match:
            shooter = shooter_match.group(1).strip()
        elif blocked_shot_match:
            shooter = blocked_shot_match.group(1).strip()
        else:
            shooter = shooter or "Unknown player"
        shots.append({
            "x": x,
            "y": y,
            "made": bool(play.get("scoringPlay")),
            "points": points,
            "player": shooter,
            "team_id": (play.get("team") or {}).get("id"),
            "period": play.get("period", {}).get("number"),
            "clock": play.get("clock", {}).get("displayValue") or "",
            "description": description,
        })
    probability = summary.get("winprobability") or []
    result = {
        "league": league,
        "event": {
            "id": event_id,
            "name": header.get("name") or competition.get("competitors", [{}])[0].get("team", {}).get("displayName", "Game"),
            "status": status_type.get("detail", ""),
            "state": status_type.get("state", "pre"),
            "competitors": competitors,
        },
        "shots": shots,
        "win_probability": probability[-1] if probability else None,
        "leaders": summary.get("leaders") or [],
        "live_stats": live_stats,
    }
    cache.set(cache_key, result, 20 if status_type.get("state") == "in" else 60)
    return result


ROOT = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT / "dist"
LEGACY_FRONTEND_DIR = ROOT / "static"
app.mount("/", StaticFiles(directory=str(FRONTEND_DIR if FRONTEND_DIR.exists() else LEGACY_FRONTEND_DIR), html=True), name="static")
