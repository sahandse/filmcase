"""HTTP/session integration against an isolated temporary PHP installation."""
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

source = Path(__file__).resolve().parent.parent
php = os.environ.get('FILMCASE_PHP', 'php')
with tempfile.TemporaryDirectory(prefix='filmcase-http-') as temp:
    root = Path(temp)
    for folder in ['app', 'public']:
        shutil.copytree(source / folder, root / folder)
    (root / 'storage').mkdir()
    password = secrets.token_urlsafe(24)
    setup = """require 'app/bootstrap.php';
$db=new Filmcase\\Database();$db->migrate();
$db->run('INSERT INTO admins(email,password_hash) VALUES(?,?)',['admin@example.test',password_hash(getenv('TEST_ADMIN_PASSWORD'),PASSWORD_DEFAULT)]);
$c=new Filmcase\\Catalog($db);$c->upsert(['id'=>'http-unit-only','name'=>'HTTP unit title','type'=>'movie','year'=>2024,'traffic'=>1]);
"""
    env = dict(os.environ, TEST_ADMIN_PASSWORD=password)
    subprocess.run([php, '-r', setup], cwd=root, env=env, check=True, capture_output=True)
    sock = socket.socket(); sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]; sock.close()
    server = subprocess.Popen([php, '-d', f'session.save_path={root / 'storage'}', '-S', f'127.0.0.1:{port}', '-t', 'public'], cwd=root, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        def call(route, body=None, csrf=None):
            headers = {'Content-Type': 'application/json'}
            if csrf: headers['X-CSRF-Token'] = csrf
            request = urllib.request.Request(f'http://127.0.0.1:{port}/api.php?route={route}', data=None if body is None else json.dumps(body).encode(), headers=headers)
            try:
                with opener.open(request, timeout=5) as r: return r.status, json.loads(r.read())
            except urllib.error.HTTPError as r:
                return r.code, json.load(r)
        for _ in range(40):
            try:
                status, session = call('session'); break
            except urllib.error.URLError: time.sleep(.05)
        else: raise RuntimeError('PHP did not start')
        assert status == 200 and not session['admin']
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/') as page:
            index=page.read().decode()
            assert page.headers.get('Cache-Control') == 'no-store'
            import re
            versions=re.findall(r'assets/(?:app\.js|app\.css)\?v=([a-f0-9]{16})',index)
            assert len(versions)==2 and versions[0]==versions[1], 'entry assets share content-derived cache version'

        assert call('admin/status')[0] == 401
        assert call('admin/preview&id=1')[0] == 401
        assert call('admin/health')[0] == 401
        assert call('admin/publish', {'id': 1, 'published': False})[0] == 403
        assert call('login', {'email': 'admin@example.test', 'password': 'wrong'}, session['csrf'])[0] == 401
        status, auth = call('login', {'email': 'admin@example.test', 'password': password}, session['csrf'])
        assert status == 200 and auth['admin'] and auth['csrf'] != session['csrf']
        csrf = auth['csrf']
        assert call('admin/health')[0] == 200
        assert 'checks' in call('admin/health')[1]
        assert call('admin/update-title', {'id': 1, 'title_fa': 'عنوان وب و پنل', 'plot_fa': 'خلاصه مشترک'}, csrf)[0] == 200
        assert call('title&id=1')[1]['title_fa'] == 'عنوان وب و پنل'
        assert call('admin/title&id=1')[1]['plot_fa'] == call('title&id=1')[1]['plot_fa']
        status, _ = call('admin/media', {'title_id': 1, 'code': '3086132-11-720', 'stream_url': 'https://example.test/video.mp4'}, csrf)
        assert status == 200
        assert len(call('title&id=1')[1]['groups']['subtitled']) == 1
        call('admin/media', {'title_id': 1, 'code': '3087506-0-720', 'access_mode': 'paid', 'purchase_url': 'https://example.test/buy', 'stream_url': 'https://example.test/secret.mp4'}, csrf)
        assert call('title&id=1')[1]['groups']['dubbed'][0]['stream_url'] is None
        assert call('home')[1]['latest'][0]['id'] == 1
        assert call('catalog&language=subtitled')[1]['total'] == 1
        assert call('admin/status')[1]['metrics']['published'] == 1
        assert call('admin/bulk-publish', {'ids': [1], 'published': False})[0] == 403
        assert call('admin/bulk-publish', {'ids': [], 'published': False}, csrf)[0] == 422
        assert call('admin/bulk-publish', {'ids': [1], 'published': False}, csrf)[1]['updated'] == 1
        assert call('admin/preview&id=1')[0] == 200
        assert call('admin/catalog&status=draft')[1]['total'] == 1
        assert call('admin/status')[1]['metrics']['draft'] == 1
        assert call('home')[1]['latest'] == []
        assert call('admin/logs&status=invalid')[0] == 422
        assert call('admin/logs&status=error')[0] == 200
        call('admin/publish', {'id': 1, 'published': False}, csrf)
        assert call('title&id=1')[0] == 404
        assert call('catalog')[1]['total'] == 0
        assert call('admin/title&id=1')[0] == 200
        assert call('install.php')[0] == 404  # unknown API route cannot invoke installer
        call('logout', {}, csrf)
        assert call('admin/status')[0] == 401
        print('HTTP integration passed: authentication, CSRF, shared admin/web data, language groups, paid-link protection, publication and logout.')
    finally:
        server.terminate(); server.wait(timeout=5)
