from pathlib import Path
import sys
import unittest
import json

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from extract import extract, checked, CSV_SHA, LAND_SHA


class ArchiveTests(unittest.TestCase):
    def test_positive_west_leading_zeroes_and_repeated_records(self):
        row = ['0358188', '1990', '01', '01', '0000', '56.906', '58.935']
        changed = row[:4] + ['0300', '-22.251', '-15.301']
        tracks, repeated = extract([changed, row + ['3'], row + ['']])
        self.assertEqual(repeated, 1)
        self.assertEqual(tracks, {'0358188': [[0, 56906, -58935], [3, -22251, 15301]]})
        with self.assertRaisesRegex(ValueError, 'Conflicting'):
            extract([row, row[:-1] + ['10']])
        with self.assertRaisesRegex(ValueError, 'interval'):
            extract([row[:4] + ['0130'] + row[5:]])

    def test_checked_assets_and_gap_boundaries(self):
        directory = ROOT / 'web/data'
        status = json.loads((directory / 'status.json').read_text())
        self.assertEqual(status['sha256'], CSV_SHA)
        self.assertEqual(status['landSha256'], LAND_SHA)
        with self.assertRaisesRegex(ValueError, 'Unreviewed'):
            checked(directory / 'status.json', 'test', CSV_SHA)
        tracks = {}
        for file in status['files']:
            data = json.loads((directory / file).read_text())
            self.assertFalse(tracks.keys() & data.keys())
            tracks.update(data)
        self.assertEqual(len(tracks), status['platforms'])
        self.assertEqual(sum(map(len, tracks.values())), status['positions'])
        intervals = [(key, a[0], b[0]) for key, track in tracks.items()
                     for a, b in zip(track, track[1:]) if b[0] - a[0] != 3]
        self.assertEqual(len(intervals), status['gaps'])
        self.assertEqual(intervals, [('0003573', 3714, 3735), ('0003573', 3741, 3759)])
