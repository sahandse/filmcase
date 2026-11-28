"""The installer must not connect to or mutate the DB before setup authorization."""
from pathlib import Path
import json, os, secrets, shutil, socket, sqlite3, subprocess, tempfile, time
import urllib.request, urllib.parse, urllib.error
source=Path(__file__).resolve().parent.parent
php=os.environ.get('FILMCASE_PHP','php')
with tempfile.TemporaryDirectory(prefix='filmcase-installer-') as temp:
    root=Path(temp)
    for folder in ['app','public']:shutil.copytree(source/folder,root/folder)
    (root/'storage').mkdir()
    sock=socket.socket();sock.bind(('127.0.0.1',0));port=sock.getsockname()[1];sock.close()
    server=subprocess.Popen([php,'-S',f'127.0.0.1:{port}','-t','public'],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    base=f'http://127.0.0.1:{port}'
    def request(fields=None):
        data=None if fields is None else urllib.parse.urlencode(fields).encode()
        with urllib.request.urlopen(urllib.request.Request(base+'/install.php',data=data),timeout=5) as r:return r.read().decode()
    try:
        for _ in range(40):
            try:html=request();break
            except urllib.error.URLError:time.sleep(.05)
        else:raise RuntimeError('PHP did not start')
        assert 'آمادگی محیط' in html
        assert not (root/'storage/filmcase.sqlite').exists(), 'GET must not create a development database'
        token=secrets.token_urlsafe(32);password=secrets.token_urlsafe(24);dbfile=root/'storage/install.sqlite'
        config="<?php return ['dsn'=>"+json.dumps('sqlite:'+str(dbfile))+",'setup_token'=>"+json.dumps(token)+",'app_url'=>'https://example.test'];"
        (root/'config.local.php').write_text(config)
        assert token not in request(), 'setup token must never be printed'
        assert not dbfile.exists(), 'preflight must not open DB'
        html=request({'setup_token':'invalid','email':'admin@example.test','password':password})
        assert 'کد نصب معتبر نیست' in html and not dbfile.exists()
        request({'setup_token':token,'email':'invalid-email','password':password})
        assert not dbfile.exists(), 'validate account before DB changes'
        html=request({'setup_token':token,'email':'admin@example.test','password':password})
        assert 'نصب انجام شد' in html
        with sqlite3.connect(dbfile) as db:assert db.execute('SELECT COUNT(*) FROM admins').fetchone()[0]==1
        assert (root/'storage/installed.flag').exists()
        assert 'نصب‌کننده قفل است' in request()
        request({'setup_token':token,'email':'another@example.test','password':password})
        with sqlite3.connect(dbfile) as db:assert db.execute('SELECT COUNT(*) FROM admins').fetchone()[0]==1
        print('Installer integration passed: read-only preflight, private token, validation before mutation and one-time admin lock.')
    finally:server.terminate();server.wait(timeout=5)
