#!/usr/bin/env python3
"""Rewrite texture .import params for a target profile.
  desktop : VRAM compressed (BPTC/S3TC), mipmaps, full 2K
  mobile  : VRAM compressed (ETC2/ASTC), mipmaps, max 1024 px
  web     : lossy WebP, mipmaps, max 1024 px (small download)
Usage: python3 tools/tex_import.py <profile> [project_dir]"""
import os, re, sys
prof = sys.argv[1]
root = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..")
P = {
    "desktop": dict(mode=2, limit=0, q=0.8),
    "mobile": dict(mode=2, limit=1024, q=0.8),
    "web": dict(mode=1, limit=1024, q=0.78),
}[prof]
NRM = re.compile(r"(_n\.|_normal|_nor_|normal\.)", re.I)
n = 0
for d, _, fs in os.walk(os.path.join(root, "assets")):
    for f in fs:
        if not f.endswith(".import"):
            continue
        p = os.path.join(d, f)
        s = open(p).read()
        if 'importer="texture"' not in s:
            continue
        def sv(k, v):
            global s
            s = re.sub(r"^%s=.*$" % re.escape(k), "%s=%s" % (k, v), s, flags=re.M)
        sv("compress/mode", P["mode"])
        sv("compress/lossy_quality", P["q"])
        sv("mipmaps/generate", "true")
        sv("process/size_limit", P["limit"])
        sv("compress/normal_map", 1 if NRM.search(f) else 0)
        sv("detect_3d/compress_to", 0)
        open(p, "w").write(s)
        n += 1
print(prof, n, "textures")
