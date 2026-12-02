# iSports

<p align="center">
  <img src="docs/images/isports-hero.svg" alt="iSports — every game has a world" width="100%">
</p>

<p align="center">
  <strong>Every game has a world.</strong><br>
  A multi-sport home for live scores, standings, leaders, playoffs, and the stories behind the numbers.
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-18-149eca?logo=react&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white">
  <img alt="FastAPI" src="https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white">
  <img alt="Python" src="https://img.shields.io/badge/Python-3.10%2B-3776ab?logo=python&logoColor=white">
  <img alt="Unofficial fan project" src="https://img.shields.io/badge/status-unofficial%20fan%20project-777">
</p>

```text
  .----------------------------------------------------------.
  |  iSPORTS                                                 |
  |                                                          |
  |       .----.      .----.      .----.                     |
  |      /      \    /      \    /      \                    |
  |     |  NBA   |  |  F1    |  | FOOTY |                    |
  |      \      /    \      /    \      /                    |
  |       '----'      '----'      '----'                     |
  |                                                          |
  |              SCORES  /  STORIES  /  STATS                |
  '----------------------------------------------------------'
```

## The game, at a glance

iSports brings multiple leagues into one clean, responsive interface. Pick a sport, choose a league, and move between the scoreboard and the season picture.

<p align="center">
  <img src="docs/images/sports-orbit.svg" alt="Illustration of basketball, football, and motorsport around a global sports hub" width="49%">
  <img src="docs/images/data-flow.svg" alt="iSports frontend, API, and sports data source diagram" width="49%">
</p>

### What you can explore

- **Basketball:** NBA and WNBA scoreboards, standings, player leaders, playoff brackets, and championship history.
- **Game center:** basketball box scores with player stats, plus a shot map with made/missed and player filters when play-by-play data is available.
- **Football:** Premier League, MLS, Bundesliga, LaLiga, Serie A, Ligue 1, Eredivisie, Liga Portugal, and UEFA Champions League, Europa League, and Conference League.
- **Motorsport:** Formula 1 schedule, race results, driver and constructor standings, circuits, and driver details.
- **Across leagues:** live/recent scores, league standings, leaders, playoff views, and season history where the data feed supports them.

> **Data note:** Availability varies by league, season, and public feed. Some leagues are shown as unavailable until a suitable public data source is available. Live refresh and statistics depend on the upstream feed.

## Run locally

You will need **Node.js 18+** and **Python 3.10+**.

### 1. Install dependencies

From the project directory, create and activate a Python virtual environment, then install the API requirements:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

Install the frontend dependencies:

```powershell
npm install
```

### 2. Start the API

In **Terminal 1**, from the project directory:

```powershell
.\.venv\Scripts\Activate.ps1
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000`. Interactive API documentation is at `http://127.0.0.1:8000/docs`.

### 3. Start the website

In **Terminal 2**, from the project directory:

```powershell
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Vite forwards `/api` requests to the local FastAPI server on port `8000`.

### Production build

```powershell
npm run build
npm run preview
```

Keep the API running while using the preview; the website still requests live data from the backend.

## Tech and data

- **Frontend:** React 18, Vite 6, and CSS.
- **Backend:** FastAPI and HTTPX, with lightweight in-memory caching and API rate limiting.
- **Basketball, football, and racing scoreboards:** ESPN's public data feeds.
- **Formula 1 season data:** [Jolpica-F1](https://github.com/jolpica/jolpica-f1), with [OpenF1](https://openf1.org/) used for supported driver and circuit data.

The app does not require API keys for its current public data sources. Public feeds can change, rate-limit requests, or be temporarily unavailable.

## Project layout

```text
.
|-- main.py                 # FastAPI app and sports data endpoints
|-- requirements.txt        # Python dependencies
|-- index.html              # Vite HTML entry
|-- vite.config.js          # React plugin and local API proxy
|-- package.json            # Frontend scripts and dependencies
|-- src/
|   |-- App.jsx             # Sports views and interactions
|   |-- main.jsx            # React entry point
|   `-- styles.css          # App styling
`-- docs/
    `-- images/             # README illustrations
```

## API examples

With the backend running, try:

```text
GET http://127.0.0.1:8000/api/sports/leagues
GET http://127.0.0.1:8000/api/sports/nba/scoreboard
GET http://127.0.0.1:8000/api/schedule/current
```

For the complete endpoint list and interactive requests, visit `http://127.0.0.1:8000/docs`.

## Disclaimer

iSports is an independent fan project and is not affiliated with or endorsed by ESPN, Formula 1, the FIA, UEFA, or any league, team, or athlete. Names and marks belong to their respective owners; data is provided by the sources listed above.
