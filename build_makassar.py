"""Stage local files. Only release builds need the pinned renderer."""
from pathlib import Path
import hashlib, base64, shutil, urllib.request, tarfile, io, sys

here = Path(__file__).resolve().parent
dist = here/'dist'
dest = dist/'fieldmap'
if __name__ == '__main__' and '--renderer' in sys.argv:
    digest = 'Lvx3l9KRI6QiPf8E/lkL869a/JzfjOVNeTEtmaqPsOo2Z2jXKets8LrsASCP5D9NgiFa0MCKKOQYGSgbRzWN3g=='
    with urllib.request.urlopen('https://registry.npmjs.org/cesium/-/cesium-1.148.1.tgz',timeout=90) as response:
        data = response.read()
    if base64.b64encode(hashlib.sha512(data).digest()).decode()!=digest:
        raise ValueError('Renderer checksum mismatch')
    with tarfile.open(fileobj=io.BytesIO(data),mode='r:gz') as tar:
        for entry in tar:
            if not entry.isfile(): continue
            name = entry.name.removeprefix('package/Build/Cesium/')
            if entry.name in ('package/LICENSE.md','package/ThirdParty.json'):
                name = entry.name.split('/')[-1]
            elif name==entry.name or name.endswith('.map'): continue
            target = dest/'cesium'/name
            if not target.resolve().is_relative_to((dest/'cesium').resolve()): raise ValueError(name)
            target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(tar.extractfile(entry).read())
    assert (dest/'cesium/Cesium.js').is_file()
