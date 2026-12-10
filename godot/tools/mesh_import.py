#!/usr/bin/env python3
"""lite: disable LOD/shadow-mesh/UV2 generation in GLB imports (smaller web/mobile builds).
full: restore desktop defaults. Usage: python3 tools/mesh_import.py lite|full [project_dir]"""
import os, re, sys
lite = sys.argv[1] == "lite"
root = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..")
n = 0
for d, _, fs in os.walk(os.path.join(root, "assets")):
    for f in fs:
        p = os.path.join(d, f)
        if not f.endswith(".import"):
            continue
        s = open(p).read()
        if 'importer="scene"' not in s:
            continue
        v = "false" if lite else "true"
        s = re.sub(r"^meshes/generate_lods=.*$", "meshes/generate_lods=" + v, s, flags=re.M)
        s = re.sub(r"^meshes/create_shadow_meshes=.*$", "meshes/create_shadow_meshes=" + v, s, flags=re.M)
        s = re.sub(r"^meshes/light_baking=.*$", "meshes/light_baking=" + ("0" if lite else "1"), s, flags=re.M)
        open(p, "w").write(s); n += 1
print("mesh", sys.argv[1], n)
