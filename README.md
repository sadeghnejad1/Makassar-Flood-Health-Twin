# Makassar Urban Flood and Community Health Digital Twin

[Interactive 3D map](https://mikegeoai.com/makassar/) · [Scenario results](summary.csv) · [Access sensitivity](Comparison.png)

## Explore the city

I built the [interactive map](https://mikegeoai.com/makassar/) to see which neighborhoods lose a road connection to a hospital within 1.5 km as floodwater rises. Select a scenario, move through the storm, then inspect a sample point. At peak storage under heavier rain, 174 of 1,062 sample points lose access at 1.5 mm/h drainage. At 5 mm/h that falls to 31. The points represent locations, not counts of people.

The city view uses © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) building footprints under ODbL. Only 415 of 63,801 outlines have height or floor information. I use 3.2 m per floor or a 6 m default where both are missing. Google 3D detail depends on local coverage. Current traffic and weather provide context alongside the historical scenarios. Neither changes the simulated depths or routes. This is a research demonstration and cannot verify safe routes or current road closures.

## Usage limits and fallback

I use a local city model by default. Google imagery and traffic load on demand. When the usage check fails or a limit is reached, the local map keeps the selected scenario and hospital analysis. Current weather falls back to Open-Meteo. If both sources fail, the map shows that weather is unavailable.

| Website reservation | Per Pacific day | Per month | Per IP per day |
| --- | ---: | ---: | ---: |
| Traffic map launch | 120 | 3,500 | 24 |
| Photorealistic 3D root session | 24 | 650 | 4 |
| Current weather | 120 | 3,500 | 24 |

These limits count website authorizations. Direct use of a browser key and other applications can still generate charges. On MikeGeoAI, the traffic map and weather counters are shared with San José.

## Run the web edition

- For provider access, bind a Cloudflare D1 database as `TWIN_USAGE`, run the table definition in [limits.js](sanjose/limits.js) once, and set a random private `BUDGET_SALT` secret. Set `GOOGLE_PAUSED=1` to deny new authorizations. Never store secret values in the repository.
- Run `node tests/limits.mjs` to check concurrent reservations and resets. With Python Playwright and Chromium installed, run `python tests/makassar_fallback.py` to simulate exhausted limits offline.

The live edition is in [dist/makassar](dist/makassar). The standalone Makassar_Twin.html and screenshot below show the earlier terrain explorer.

- With Python 3.12 run `python -m http.server 8080 --bind 127.0.0.1 --directory dist` and open http://127.0.0.1:8080/makassar/ for the study model.
- Run `node tests/makassar.mjs` and `node tests/makassar-keys.mjs` with Node 24 to check all frames and credential isolation.
- For Google imagery, run `python build_makassar.py --renderer` before deploying dist with the Pages functions. The script checks the Cesium archive before extraction. Configure MAKASSAR_BROWSER_KEY and MAKASSAR_WEATHER_KEY as separate encrypted production secrets. Restrict the visible browser key to the deployment website, Maps JavaScript and Map Tiles. Restrict the server key to Weather. If deploying elsewhere, update the allowed origin in functions/api/makassar.js and use your own credentials. Google calls can incur charges. The static server alone provides no Google credentials.

![Makassar terrain and scenario explorer](Makassar_3D.png)

Mostafa Sadeghnejad — independent scenario study. Open Makassar_Twin.html offline in a WebGL browser. Drag to rotate, zoom with the wheel, click terrain to inspect a zone and use the time slider to explore the storm. Compare uses each scenario's own maximum stored volume. Layer switches change visibility only.

## What is being tested?
How sensitive is short-distance hospital access to assumed drainage capacity under the same rainfall sequence? The community health indicator measures network accessibility only. A lost point has no remaining modeled route within 1.5 km to a selected hospital. It could have a longer route. No patient, population, facility status or illness data are used. This demonstration does not represent a verified local hydraulic system, an emergency map, or a live sensor feed.

## Results
At the reference storage peak on 13 February at 13:00 local time, 34 of 1,062 dry-connected sample points lost short access. At the combined peak on 14 February at 23:15, 174 did. Under the same increased rainfall, the hypothetical 5 mm/h capacity case had 31 losses at peak storage and a maximum of 35 over the displayed timeline. At the combined peak, using a 20 cm or 10 cm link cutoff gave 137 or 206 losses. These alternatives are sensitivity tests, not confidence bounds or safety thresholds. See summary.csv for full results.

## Study design
* A 6,000 by 4,800 m central Makassar window, EPSG:32750, bounds 767400,9429600,773400,9434400. North is up before camera rotation. All 32,000 cells have data. Land covers 25.7796 km² after excluding 30 m cells with more than 50% permanent water. A 5 by 5 cell 20th-percentile filter and Gaussian smoothing (sigma 1.4 cells) reduce surface texture on the Copernicus DSM. This remains a proxy, not surveyed bare earth. The displayed surface is exaggerated vertically 45 times.
* Rainfall totals use the preceding hour convention, 71 intervals starting 12 February 2023 00:00 WITA, followed by 25 assumed dry hours. ERA5 returned a single coarse reanalysis point (-5.25,119.50) for the requested (-5.14,119.45). This is not a local rain gauge. The storm window corresponds to reported flooding. A local report discusses tides (https://www.antaranews.com/berita/3393627/bmkg-iv-banjir-di-makassar-dipicu-air-pasang-laut). No historical extent or severity was fitted. The +50% stress test has no assigned recurrence interval.
* EPA SWMM 5.2.4 via swmm-toolkit 0.17.0. Eighty independent 600 m squares with land-only area, effective width area/300 m and median slope constrained to 0.15–3 percent. Built fraction B from WorldCover class 50 gives an illustrative 10 + 78B percent imperviousness. Green-Ampt suction 110 mm, conductivity 6 mm/h, deficit 0.25. Roughness 0.015/0.20, depression storage 1.5/5 mm. Each storage unit has a plan area of 10% of land and a free outlet capped at 1.5, 3 or 5 mm/h times land area, ramping linearly over the first cm. These are assumed limits, not measured infrastructure. Runoff is unaffected by downstream storage. See runs/*.inp for parameters, *.rpt for mass balance and *.npz for 15-minute output.
* Each SWMM storage volume fills the lowest land cells in its square to a common level, conserving volume within 0.01 m³ per square. This postprocessing is separate from SWMM water levels. No interzone flow, barriers, river discharge, backwater, tide or two-dimensional routing. Disconnected depressions can fill together. Square edges and surface errors may drive results. Depths are illustrative. Colors start at 5 cm, and map depths round to millimeters. Metrics use full precision.
* December 2026 OpenStreetMap snapshot applied to an earlier storm. Undirected street and path graph, 30,993 unique segments clipped by endpoints. See osm.py for included classes. Excludes private and foot-prohibited ways. Hospital screening retained 20 of 73 hospital/clinic features by hospital tag and name starting RS or Rumah Sakit, excluding potential miscoded features. Facility way centers are vertex averages. No facility operations, entrance survey or completeness checks. Snap to nearest graph node (maximum 83.2 m), omit final hospital connector distance.
* Built fraction ≥50% in 120 m blocks gave 1,466 candidate centers. Four were beyond a 120 m node snap. Of the remainder 400 lacked a dry route within 1.5 km. A straight origin connector counts toward distance and is assumed accessible. Evaluate segments every ≤10 m. Drop the entire segment if any sample meets the depth cutoff, except mapped bridges. Recompute shortest paths to any included hospital. Routes outside the window are excluded. Model origins are equally weighted and not households. Thresholds are assumptions, not recommendations for moving through water.
* GeoAI diagnostic. Extra Trees with 250 trees predicts zone reference peak runoff from land area, imperviousness and slope. Five contiguous two-column folds hold out 16 zones each. MAE 0.00604 m³/s versus 0.01212 for linear regression and 0.16444 for a training-mean baseline. These are simulator emulation errors within one storm, not validation of floods or health outcomes. SWMM drives every displayed scenario.
* Validation priorities include local rain and tide records, surveyed drain topology, bare-earth elevations, independent inundation observations and confirmed health facility entrances and road status. Check results in different storms and window boundaries before making planning claims.

## Reproduction
Python 3.12. Install requirements.txt. Run python model.py using the supplied projected grid, python analysis.py, python figures.py, python build.py and python verify.py from this folder. All inputs for these steps are included. For an optional geographic refresh use osm.py with a Sulawesi PBF at data/sulawesi.osm.pbf. A newer extract will change the benchmark. test.py is optional and uses Playwright Chromium.
* data/grid.npz stores gridded source data, model.py recomputes it if both raw GeoTIFFs from sources.json are placed in data as dem.tif and lc.tif. z/base are projected surface and smoothed elevation in m, land is a boolean mask, built is fraction, A land m², S slope %, B zone built fraction, P impervious %, rain interval mm. data/geo.json contains filtered roads [class,bridge,vertices] and care [name,tag,x,y,id]. Vertex arrays contain node ID and x,y in meters east and south of the upper left. Graph data © OpenStreetMap contributors, available under ODbL 1.0 https://www.openstreetmap.org/copyright . Source timestamp 2026-12-20T21:21:20Z via Geofabrik.
* hourly.csv includes hourly snapshots plus exact quarter-hour storage peaks, with hour 0 at Feb 12 midnight. Storage and runoff are totals across the area. lost10/15/20 count baseline-connected points losing a route at the indicated cm threshold. emulator.csv zones start at zero in row-major order, displayed IDs start at one. Each .npz run stores q (m³/s) and vol (m³), 80 by 384 arrays, first value at 00:15.
* Source links and SHA-256 fingerprints in sources.json. Elevation derived from Copernicus DEM GLO-30. © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA. All rights reserved. ESA WorldCover 2021 v200 (CC BY 4.0), https://doi.org/10.5281/zenodo.7254221 . ERA5 via Open-Meteo https://open-meteo.com/en/docs/historical-weather-api (CC BY 4.0). Contains modified Copernicus Climate Change Service information. Three.js r160 MIT license included. EPA SWMM https://www.epa.gov/water-research/storm-water-management-model-swmm .
