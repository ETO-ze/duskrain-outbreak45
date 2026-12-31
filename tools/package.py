"""Package the standalone game. Never open a connection or change an existing archive."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import re
from html.parser import HTMLParser
from urllib.parse import urlsplit
from pathlib import PurePosixPath
import sys
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

class Links(HTMLParser):
    def __init__(self, files):
        super().__init__()
        self.files = files

    def handle_starttag(self, tag, attrs):
        if tag == 'base':
            raise ValueError("Non-portable base URL")
        for attr, value in attrs:
            if attr not in ('src', 'href') or not value or value.startswith(('data:', '#')):
                continue
            u = urlsplit(value)
            if u.scheme or u.netloc or value.startswith('/') or '..' in u.path.split('/'):
                raise ValueError("Link outside Toy: " + value)
            if tag in ('script', 'link', 'img', 'source', 'audio'):
                name = str(PurePosixPath(u.path))
                if name not in self.files:
                    raise ValueError("Missing dependency: " + name)


LIMIT = 50_000_000
IDS = {'map7', 'map11', 'map17', 'map22', 'map23', 'map26', 'map31', 'map34',
       'map35', 'map37', 'map38', 'wind'}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def package(folder, target):
    root = Path(folder).resolve(strict=True)
    dest = Path(target).resolve()
    meta = json.loads(Path(str(root) + '.json').read_text('utf-8'))
    require(meta['mode'] == 'standalone-siege' and set(meta['ids']) == IDS and
            set(meta['siege']) == IDS | {'cast'}, 'Need the twelve-map standalone build')
    require(not dest.is_relative_to(root), 'Keep the ZIP outside the game directory')
    entries = {f['name']: f for f in meta['files']}
    require(len(entries) == len(meta['files']) == len({p.casefold() for p in entries}), 'Duplicate path')
    disk = set()
    for path in root.rglob('*'):
        require(not path.is_symlink() and path.resolve(strict=True) == path, 'Unexpected link')
        if path.is_file():
            disk.add(path.relative_to(root).as_posix())
    require(disk == set(entries), 'File inventory changed')
    require({'index.html', 'private.html', 'menu.js', 'menu.css', 'assets/keyart.webp',
             'assets/start.js', 'assets/fzstd-License.txt', 'assets/three-License.txt',
             'assets/Ian-Lucas-License.txt'} <= disk, 'Incomplete game')
    require(all('assets/siege-' + s + '.webp' in disk for s in IDS), 'Missing map card')
    title='<title>网页生化危机---最后45秒</title>'
    for name in ('index.html','private.html'):
        require((root/name).read_text('utf-8').count(title)==1,'Wrong title '+name)
    chunks = {'assets/sectors/' + h + '.bin': n for g in meta['siege'].values() for h, n in g['parts']}
    equipment = {'assets/pack/' + h + '.bin' for h in meta['wires'].values()}
    effects = {p for p in disk if re.fullmatch(r'assets/dusk-fx-[0-9a-f]{8}-toy\.bin', p)}
    require(len(effects) == 1 and {p for p in disk if p.endswith('.bin')} == set(chunks) | equipment | effects,
            'Incomplete or unexpected binary payload')
    allowed = {'.html', '.js', '.css', '.bin', '.webp', '.txt', '.woff2', '.svg', '.png'}
    total = sum(i['size'] for i in entries.values())
    require(total == meta['bytes'] <= LIMIT, 'Uncompressed limit exceeded')
    out = BytesIO()
    with ZipFile(out, 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for key in sorted(entries, key=lambda s: (s != 'index.html', s)):
            spec = entries[key]
            path = root / key
            require(path.suffix in allowed and re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_./-]*', key)
                    and '..' not in key and '//' not in key and '/.' not in key, 'Invalid path ' + key)
            buf = path.read_bytes()
            digest = sha256(buf).hexdigest()
            require(len(buf) == spec['size'] and digest == spec['sha256'], 'File changed ' + key)
            if key in chunks or key in equipment:
                require(digest == path.stem and (key not in chunks or chunks[key] == len(buf)), 'Corrupt ' + key)
            if path.suffix == '.html':
                require(len(buf) <= 1_000_000, 'HTML over limit')
                links = Links(entries)
                links.feed(buf.decode('utf-8'))
                links.close()
                require(b"connect-src 'self' data: blob:" in buf and b"frame-src 'self'" in buf, 'Missing scope policy')
            if path.suffix in ('.js', '.css', '.html'):
                # w3.org is an SVG namespace and jcgt.org a shader citation.
                # Only the outer lobby can load the platform SDK.
                sdk = b'https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js'
                require(buf.count(sdk) == int(key=='menu.js'), 'Unexpected platform script in '+key)
                if key == 'menu.js':
                    require(b'toy.checkInputSafety(' in buf and b'checkSiegeImport' in buf,
                            'Platform text checks missing from the outer page')
                hosts = set(re.findall(rb'https?://([a-zA-Z0-9.:-]+)', buf.replace(sdk,b'')))
                require(hosts <= {b'www.w3.org', b'jcgt.org'}, 'Unexpected URL in ' + key)
                require(not any(token in buf for token in (b'__TOY_', b'node:fs', b'node:child_process', b'/playfround/',
                        b'/CodexBuilds/', b'R2_SECRET_ACCESS_KEY', b'AWS_SECRET_ACCESS_KEY', b'--cache-only')),
                        'Development content ' + key)
            file = ZipInfo(key)
            file.create_system = 3
            file.external_attr = (0o100644 << 16)
            archive.writestr(file, buf, compress_type=ZIP_DEFLATED, compresslevel=9)
    data = out.getvalue()
    require(len(data) <= LIMIT, 'Compressed limit exceeded')
    with ZipFile(BytesIO(data)) as archive:
        require(archive.testzip() is None and set(archive.namelist()) == disk, 'ZIP verification failed')
        require(sum(e.file_size for e in archive.infolist()) == total, 'ZIP size mismatch')
        for i in archive.infolist():
            require(sha256(archive.read(i)).hexdigest() == entries[i.filename]['sha256'], 'Bad CRC or SHA')
    dest.parent.mkdir(parents=True, exist_ok=True)
    with dest.open('xb') as f:
        f.write(data)
    require(dest.read_bytes() == data, 'Write verification failed')
    return dict(client='DUSKRAIN', edition='standalone-siege', maps=len(IDS), files=len(entries),
                indexHtml=entries['index.html']['size'], uncompressed=total, bytes=len(data),
                sha256=sha256(data).hexdigest(), uploaded=0, zipVerified=True)


if __name__ == '__main__':
    print(json.dumps(package(*sys.argv[1:]), ensure_ascii=False))
