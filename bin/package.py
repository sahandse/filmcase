"""Produce a cPanel distribution without credentials, development DBs or fixtures."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parent.parent
out = root / 'dist' / 'Filmcase-cPanel.zip'
out.parent.mkdir(exist_ok=True)
files = [root / 'README.md', root / 'config.example.php', root / 'bin/console.php']
for folder in ['app', 'public']:
    files.extend(p for p in (root / folder).rglob('*') if p.is_file())
with ZipFile(out, 'w', ZIP_DEFLATED) as z:
    for p in sorted(files):
        z.write(p, 'filmcase/' + p.relative_to(root).as_posix())
    z.writestr('filmcase/storage/.gitkeep', '')
print(out)
