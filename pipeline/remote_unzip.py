"""Extract selected files from a remote zip using HTTP range requests (no full download).

usage: python3 -I pipeline/remote_unzip.py <url> <out_dir> <name> [<name> ...]
Names are matched against the end of each archive path (e.g. FJ1256.obj).
"""
import io, struct, sys, urllib.request, zlib


def fetch(url, start, end):
    req = urllib.request.Request(url, headers={'Range': f'bytes={start}-{end}'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def main():
    url, out_dir, *names = sys.argv[1:]
    size = int(urllib.request.urlopen(urllib.request.Request(url, method='HEAD')).headers['Content-Length'])
    tail = fetch(url, max(0, size - 65536), size - 1)
    eocd = tail.rfind(b'PK\x05\x06')
    cd_size, cd_off = struct.unpack('<II', tail[eocd + 12:eocd + 20])
    cd = fetch(url, cd_off, cd_off + cd_size - 1)
    want = set(names)
    p = 0
    while p < len(cd):
        (sig, _, _, _, method, _, _, _, csize, usize, nlen, xlen, clen, _, _, _, lho) = struct.unpack(
            '<IHHHHHHIIIHHHHHII', cd[p:p + 46])
        assert sig == 0x02014b50
        fname = cd[p + 46:p + 46 + nlen].decode()
        p += 46 + nlen + xlen + clen
        base = fname.rsplit('/', 1)[-1]
        if base not in want:
            continue
        hdr = fetch(url, lho, lho + 29)
        n2, x2 = struct.unpack('<HH', hdr[26:30])
        start = lho + 30 + n2 + x2
        data = fetch(url, start, start + csize - 1)
        raw = zlib.decompress(data, -15) if method == 8 else data
        assert len(raw) == usize, fname
        with open(f'{out_dir}/{base}', 'wb') as f:
            f.write(raw)
        want.discard(base)
        print('got', base, usize)
    if want:
        print('MISSING', sorted(want))


main()
