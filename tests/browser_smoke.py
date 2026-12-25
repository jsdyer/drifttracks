"""Check project subpath, archived values, playback, links and responsive behaviour."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import shutil
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / 'browser-checks'
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        shutil.copytree(ROOT / 'dist', Path(folder)/'drifttracks')
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=folder))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            url = f'http://127.0.0.1:{server.server_port}/drifttracks/'
            with sync_playwright() as pw:
                b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'), args=['--no-proxy-server'])
                p = b.new_page()
                p.set_default_timeout(6000)
                errors = []
                p.on('pageerror', lambda e: errors.append(str(e)))
                p.route('**/assets/tool-metrics.js', lambda r: r.fulfill(body='', content_type='text/javascript'))
                for w in (1280, 390, 320, 768):
                    p.set_viewport_size({'width': w, 'height': 980})
                    p.goto(url)
                    p.wait_for_selector('#plot')
                    assert p.is_disabled('#check')
                    p.locator('#plot').press('ArrowRight')
                    p.locator('#plot').press('Enter')
                    assert p.inner_text('#travel') == '35.4 km'
                    assert p.inner_text('#apart') == '1.2 km'
                    assert 'from your guess' in p.inner_text('#forecast')
                    assert 'view=reveal' in p.url and p.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    p.reload()
                    p.wait_for_selector('#answer')
                    assert 'Nine positions' in p.inner_text('#forecast')
                    assert p.locator('#fixes circle').count() == 9
                    p.locator('#step').press('Home')
                    assert '19 Dec' in p.inner_text('#clock')
                    p.click('#next-round')
                    p.click('#plot', position={'x': 60, 'y': 120})
                    p.click('#check')
                    assert 'from your guess' in p.inner_text('#forecast')
                    p.click('#archive-link')
                    p.wait_for_selector('#map .trail')
                    assert p.inner_text('#along') == '3,792 km'
                    assert p.inner_text('#away') == '2,189 km'
                    assert p.locator('#buoy option').count() == 51
                    if w in (1280, 390):
                        p.screenshot(path=str(screenshots/f'drift-{w}.png'), full_page=True)
                    p.click('#prompt button')
                    assert p.inner_text('#along') == '1,799 km'
                    assert p.inner_text('#away') == '1,271 km'
                    p.click('#predict')
                    p.click('#skip')
                    assert '8 Feb' in p.inner_text('#platform')
                    p.click('#inspect')
                    p.wait_for_selector('#map .trail')
                    assert p.inner_text('#along') == '1,837 km'
                    assert p.inner_text('#away') == '1,239 km'
                    p.reload()
                    p.wait_for_selector('#map .trail')
                    assert '9 Feb 1990' in p.inner_text('#stamp')
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    p.click('#wide')
                    assert p.get_attribute('#wide', 'aria-pressed') == 'true'
                    p.locator('#examples button').last.click()
                    assert len(p.query_selector_all('.break')) == 4
                    assert p.input_value('#buoy') == '0003573'
                    p.locator('#seek').press('Home')
                    assert p.inner_text('#along') == '0 km'
                    assert p.is_disabled('#prev')
                    p.click('#next')
                    assert p.input_value('#seek') == '1'
                p.click('#play')
                p.wait_for_function("document.querySelector('#gaps').textContent.includes('21 h gap')")
                assert p.inner_text('#play').endswith('Play')
                p.select_option('#buoy', '0003576')
                assert p.inner_text('#along') == '7,376 km'
                p.locator('#seek').press('Home')
                p.click('#next')
                with p.expect_download() as info:
                    p.click('#export')
                records = info.value.path().read_text().splitlines()
                assert len(records)==3 and ',16.430,' in records[1]
                p.goto(url+'?buoy=bad')
                p.wait_for_selector('#map .trail')
                assert 'absent' in p.inner_text('#notice')
                assert not errors, errors
                b.close()
        finally:
            server.shutdown()
            server.server_close()
    print('Drift Tracks browser checks passed')


if __name__ == '__main__':
    main()
