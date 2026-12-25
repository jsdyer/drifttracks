# Drift Tracks

By Jeffrey Dyer

Replay archived Atlantic buoy positions from the [1990 Kiel data](https://open.canada.ca/data/en/dataset/8d3bf523-098a-4811-8054-d012861669f5) in [Drift Tracks](https://coolcode.ca/drifttracks/).

<!-- coolcode:guide -->
Draw a prediction for buoy 0012251 off Brazil on 19 December. Its next eight steps add up to 35.4 km, yet it ends only 1.2 km from the starting point that day. In Full tracks, choose Labrador Sea and jump to 8 February 1990 at 18:00 UTC. Advance one day. Buoy 0358188 travelled another 38 km but ended up 32 km closer to its starting point. Select North Sea to see how two gaps interrupt a track. The CSV export ends at the selected time.
<!-- /coolcode:guide -->

## What is included

The University of Kiel's Institut für Meereskunde collected deep-drogue drifter data. Fisheries and Oceans Canada publishes the files. This historical edition uses the [English 1990 CSV](https://api-proxy.edh-cde.dfo-mpo.gc.ca/catalogue/records/8d3bf523-098a-4811-8054-d012861669f5/attachments/1990-eng.csv), retrieved 18 December 2026. We preserve the platform identifier as text, including leading zeroes. A spreadsheet might need the ARGOS_ID column imported as text.

The file contains 43,358 rows. There are 43,198 distinct pairs of platform ID and UTC timestamp across 51 platforms. We collapsed 160 repeats on 0853589 with matching coordinates. Temperature and current columns are outside this position-only export. We preserve the source's three decimal places for latitude and longitude. The source uses positive west longitude. We reverse that sign for conventional east-positive coordinates.

The 1990 file bounds each track. No launch date or recovery date is inferred. Positions are those in the file, potentially including processed values. A record describes one instrument, without enough information to infer tides, other current depths, navigation routes or pollution transport.

## Predict the drift

Start with the [day off Brazil](https://coolcode.ca/drifttracks/?buoy=0012251&at=1990-12-19T18&view=play). Tap, draw, or focus the map and use arrows (Shift for smaller steps) and Enter. Only the last mark counts. After revealing, scrub through nine positions. With reduced motion, Replay steps manually. A [shared answer](https://coolcode.ca/drifttracks/?buoy=0012251&at=1990-12-19T18&view=reveal) leaves out the drawing and score. Full track opens the end of the day after revealing, or the start before guessing. In the archive, choose Predict the next 24 hours on any eligible record.

Each game spans eight consecutive three-hour intervals. The 1990 file offers 42,783 such starts across all 51 platforms. Adjacent games can overlap. For 0012251 the source CSV lines 27854 through 27862 (one-based including header) run from 18:00 UTC on 19 December through 18:00 the next day. We subtract cumulative lengths at these two readings and calculate displacement from this day's start. Both the clue and score use great-circle distances. The clue uses the previous step only when it is three hours long. The local grid is azimuthal equidistant with the first position at its centre. The scale is a hint, chosen from rounded distances to contain all nine points. The prediction is projected back to latitude and longitude before scoring. Straight segments and smooth playback illustrate the order of records. They cannot recover movement between readings.

## Measurements

Each JSON sample is an array of UTC hours since 1 January 1990, latitude in thousandths of a degree, and longitude in thousandths of a degree. The selected point counts from the start of the file for that buoy. The track length sums Haversine distances between consecutive samples exactly three hours apart. The direct distance uses the first sample and the currently selected one. We use a 6,371.0088 km sphere and round totals at display time. The dashed line follows a great circle. The chart is equirectangular with standard parallel at the middle latitude of the displayed bounds.

For buoy 0003573, breaks of 21 and 18 hours add no distance. Diamonds mark the positions bounding the missing intervals. Replay pauses on the first point after each gap. It advances by position, sometimes several per frame on long records. The day controls require an exact match 24 hours away, and the last-day comparison requires continuous coverage.

Example [0358188 on 8 February](https://coolcode.ca/drifttracks/?buoy=0358188&at=1990-02-08T18) uses 18:00 UTC. Use the slider, tap a path, choose a nearby log entry or move by one position. Copy link saves the current state in the URL. Add `&view=ocean` for the wider chart. The CSV contains the original position fields in the conventions above, times, gaps and derived distances through the selected point.

## Build and test

The normal build and unit tests require only Python 3.12+ and Node 24. They make no network requests. From the project root run

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m http.server 8000 --directory dist
```

Visit http://localhost:8000/. Shared navigation and metrics load from the CoolCode host when published. To test the built app under its project path install the test-only dependencies and run

```sh
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install --with-deps chromium
python3 tests/browser_smoke.py
```

Optionally set CHROMIUM_PATH to an existing Chromium binary.

## Expand or customize

Add a challenge by appending, for example, `{id:'0358188', at:'1990-02-08T18', title:'February drift'}` to `rounds` in `web/config.mjs`. Use a seven-digit ID and a UTC timestamp in the file with eight uninterrupted later readings. The first valid round opens by default. Test the round and its answer link with the commands above. The whole archive stays available without configuring a round.

Edit `web/config.mjs` to add a featured platform. For example append `{id:'0854589', title:'Caribbean', hint:'Westward track'}` to the examples array. The main selector always includes every platform. The worked February link in the HTML and the accompanying shortcut assume the current Labrador Sea example. Update these if changing the opening example.

No periodic update is needed for this fixed year. To reproduce the extract, run `python3 scripts/extract.py`. Pass the CSV and land GeoJSON paths as two arguments to rebuild offline. The extractor verifies both source hashes before writing. Source URLs, hashes, observation window, counts and retrieval date are recorded in `web/data/status.json`. A changed hash requires manual source review. Preserve the original edition if publishing another one, keep existing deep links valid, verify the sign convention and sample interval, and update all displayed dates, counts, tests and metadata alongside a new edition.

After reviewing changes, run the commands above and push to main. The Pages workflow checks the application, builds it and publishes on success. Keep dist and browser-checks untracked. Verify a shared link on the published site.

## Credits and privacy

Contains information licensed under the [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). Made with [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) public domain 1:110m land, from [v5.1.2](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_land.geojson). Coastlines have been rounded to three decimal places and generalized at the source. They may omit islands or appear to intersect tracks.

All positions are served as static local assets. Interactions and export use the browser. No account, location, API key or persistent browser storage is needed. Shared URLs include the chosen ARGOS ID, UTC time and optional map view. The web host receives these parameters when a URL is opened. External source links contact the linked provider.
