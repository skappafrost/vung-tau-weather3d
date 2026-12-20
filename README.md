# Vũng Tàu 3D Weather

An interactive 3D forecast of Vũng Tàu, Vietnam. The city is built from
OpenStreetMap footprints and roads; the weather comes from the Open-Meteo
forecast API. Drag to orbit, right-drag to pan, scroll to zoom, WASD/arrows to
move, and use the timeline to move through the next 24 hours. Toggle Rain,
Wind, Clouds, Sun, or all of them at once. `Now` jumps to the current time,
`Noon` jumps to the next 12:00, and `Reset view` restores the default camera.

## Run locally

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

Production build and local preview:

```bash
npm run build
npm run preview -- --port 4173
```

## Rebuild the city data

The city geometry is a prebuilt `public/data/city-20km.json` extracted from
the OpenStreetMap API: a 20 km radius around the current Vung Tau map center.
The smaller `public/data/city-core.json` is kept as a fallback. To rebuild the
20 km dataset:

```bash
python3 scripts/fetch_osm_20km.py
```

To rebuild the smaller core dataset instead:

```bash
python3 scripts/fetch_osm.py
```

The 20 km script tiles the area into 64 OSM map requests (splitting any tile
that approaches the API's element limit), resolves ways after collection, and
writes a compact JSON with source/license/bbox metadata.

## Share it

GitHub Pages (automatic on push to `main`):

```text
https://skappafrost.github.io/vung-tau-weather3d/
```

The workflow in `.github/workflows/deploy.yml` builds with
`VITE_BASE=/vung-tau-weather3d/` and deploys `dist`.

If the URL returns 404, enable Pages in the repository settings:
Settings → Pages → Build and deployment → Source: GitHub Actions → Save.
Then push an empty commit or re-run the workflow. An earlier quick-tunnel link
may also stop working; use the Pages URL above. For a durable link outside
GitHub Pages, deploy the `dist` folder to any static host.

## Data and licenses

- Buildings, roads, and water: © OpenStreetMap contributors, ODbL.
- Weather: Open-Meteo, CC BY 4.0.
- The three.js and suncalc libraries are distributed under their respective
  licenses.

## Notes

- OpenStreetMap building heights are incomplete. Buildings without a height use
  `building:levels` or a 10 m default, clamped to 3–80 m.
- The first version is a data-driven visualization of a forecast, not a numerical
  weather simulation. Rain, wind, and cloud opacity are driven by the forecast
  values; the sun follows the solar position.
- OSM coverage includes the surrounding urban area and water; the city is not a
  surveyed 3D scan.
