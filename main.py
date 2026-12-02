"""F1 PULSE - FastAPI backend. Run: uvicorn main:app --reload"""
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
        self.http = httpx.AsyncClient(timeout=10, headers={"User-Agent": "F1-Pulse/1.0"})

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
app = FastAPI(title="F1 PULSE")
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
        self.http = httpx.AsyncClient(timeout=15, headers={"User-Agent": "F1-Pulse/1.0"})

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


ROOT = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT / "dist"
LEGACY_FRONTEND_DIR = ROOT / "static"
app.mount("/", StaticFiles(directory=str(FRONTEND_DIR if FRONTEND_DIR.exists() else LEGACY_FRONTEND_DIR), html=True), name="static")
