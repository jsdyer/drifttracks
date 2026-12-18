"""Reproduce the fixed 1990 edition. Source hashes prevent accidental replacement."""
from datetime import datetime
from pathlib import Path
from hashlib import sha256
from decimal import Decimal
import csv
import io
import json
import re
import sys
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
KEY = "8d3bf523-098a-4811-8054-d012861669f5"
CSV = f"https://api-proxy.edh-cde.dfo-mpo.gc.ca/catalogue/records/{KEY}/attachments/1990-eng.csv"
LAND = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_110m_land.geojson"
CSV_SHA = "d398d2ddbacd451960d6331556e7c4ca3d45ce58da726595b994153a4615191d"
LAND_SHA = "9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9"


def checked(path, url, digest):
    if path:
        data = Path(path).read_bytes()
    else:
        with urlopen(url, timeout=90) as response:
            data = response.read()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Unreviewed edition for {url}")
    return data


def extract(rows):
    table = {}
    duplicates = 0
    for code, y, m, d, hhmm, lat, west, *_ in rows:
        if not re.fullmatch(r'\d{7}', code) or y != '1990':
            raise ValueError("Check platform or year")
        time = datetime.strptime(y+m+d+hhmm, '%Y%m%d%H%M')
        if time.minute or time.hour % 3:
            raise ValueError("Check sample interval")
        hour = (time.timetuple().tm_yday - 1) * 24 + time.hour
        north, east = Decimal(lat)*1000, -Decimal(west)*1000
        if not (-90000 <= north <= 90000 and -180000 <= east <= 180000):
            raise ValueError("Check coordinates")
        value = [int(north), int(east)]
        if value != [north, east]:
            raise ValueError("Precision changed")
        track = table.setdefault(code, {})
        if hour in track:
            if track[hour] != value:
                raise ValueError("Conflicting same-hour positions")
            duplicates += 1
        track[hour] = value
    return {k: [[h, *p] for h, p in sorted(v.items())] for k, v in sorted(table.items())}, duplicates


def main(csv_path=None, land_path=None):
    source = checked(csv_path, CSV, CSV_SHA)
    geo = json.loads(checked(land_path, LAND, LAND_SHA))
    rings = [ring for f in geo['features'] for ring in f['geometry']['coordinates']]
    rows = csv.reader(io.StringIO(source.decode('utf-8-sig')))
    if '+ve West' not in next(rows)[6]:
        raise ValueError('Check longitude convention')
    tracks, duplicates = extract(rows)
    gaps = sum(b[0] - a[0] != 3 for v in tracks.values() for a, b in zip(v, v[1:]))
    files = {'land.json': [[[round(x, 3), round(y, 3)] for x, y in ring] for ring in rings]}
    batch = {}
    size = 0
    for key, values in tracks.items():
        if size + len(values) > 19000:
            files[f'positions-{len(files)}.json'] = batch
            batch = {}
            size = 0
        batch[key] = values
        size += len(values)
    files[f'positions-{len(files)}.json'] = batch
    files['status.json'] = {
        'edition': 1990, 'start': '1990-01-01', 'through': '1990-12-31',
        'retrieved': '2026-12-18', 'platforms': len(tracks),
        'positions': sum(map(len, tracks.values())), 'duplicates': duplicates, 'gaps': gaps,
        'files': [k for k in files if k.startswith('positions-')],
        'source': CSV, 'land': LAND, 'sha256': CSV_SHA, 'landSha256': LAND_SHA,
    }
    directory = ROOT / 'web' / 'data'
    directory.mkdir(exist_ok=True)
    for file, entry in files.items():
        (directory/file).write_text(json.dumps(entry, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    main(*sys.argv[1:])
