extends Node3D
## Sonapur world: instanced CC0 models (MultiMesh per 160 m chunk + auto mesh LOD), roads, splat ground, pond,
## static collision, night street-light pool.

const CHUNK := 300.0
const VIS := {"b": 2400.0, "t": 900.0, "p": 320.0, "d": 120.0, "w": 480.0}
const FOLIAGE := ["tree", "palm", "plant", "shrub", "grass", "bush", "fern"]

var W: Dictionary
var CAT: Dictionary
var bounds: Dictionary
var lamps := PackedVector3Array()
var lamp_pool: Array[OmniLight3D] = []
var lamp_t := 0.0
var lamp_mat: StandardMaterial3D
var _mesh_cache := {}  # file -> Array of [Mesh, Transform3D]
var _foliage_cache := {}
var static_body: StaticBody3D
var net: Dictionary

func _ready() -> void:
	Game.world = self
	var f := FileAccess.open("res://data/world.json", FileAccess.READ)
	W = JSON.parse_string(f.get_as_text())
	CAT = W["CAT"]
	bounds = W["bounds"]
	net = W["net"]
	var L: Array = W["LAMPS"]
	for i in range(0, L.size(), 3):
		lamps.append(Vector3(L[i], L[i + 1], L[i + 2]))
	static_body = StaticBody3D.new()
	static_body.name = "WorldCollision"
	add_child(static_body)
	_build_ground()
	_build_roads()
	_build_pond()
	_build_models()
	_build_lamp_pool()

# ------------------------------------------------------------------ helpers
func tex(name: String) -> Texture2D:
	var p := "res://assets/tex/" + name + ".jpg"
	return load(p) if ResourceLoader.exists(p) else null

func _is_foliage(file: String) -> bool:
	for k in FOLIAGE:
		if file.contains(k):
			return true
	return false

func _collect(n: Node, xf: Transform3D, out: Array) -> void:
	var t := xf
	if n is Node3D:
		t = xf * (n as Node3D).transform
	if n is MeshInstance3D and (n as MeshInstance3D).mesh:
		var mi := n as MeshInstance3D
		var mesh: Mesh = mi.mesh
		# bake per-instance material overrides into the mesh surfaces
		for s in mesh.get_surface_count():
			var ov := mi.get_surface_override_material(s)
			if ov:
				mesh.surface_set_material(s, ov)
		out.append([mesh, t])
	for c in n.get_children():
		_collect(c, t, out)

func model_parts(file: String) -> Array:
	if _mesh_cache.has(file):
		return _mesh_cache[file]
	var out := []
	var path := "res://assets/env/" + file + ".glb"
	if not ResourceLoader.exists(path):
		push_warning("missing model " + file)
		_mesh_cache[file] = out
		return out
	var ps: PackedScene = load(path)
	var root := ps.instantiate()
	_collect(root, Transform3D.IDENTITY, out)
	root.free()
	var fol := _is_foliage(file)
	var tame := file.contains("neem") or file.contains("mango") or file.contains("banyan")
	for pr in out:
		var mesh: Mesh = pr[0]
		for s in mesh.get_surface_count():
			var m := mesh.surface_get_material(s)
			if m is BaseMaterial3D:
				var bm := (m as BaseMaterial3D)
				bm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
				if fol:
					bm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
					bm.alpha_scissor_threshold = 0.4
					bm.alpha_antialiasing_mode = BaseMaterial3D.ALPHA_ANTIALIASING_ALPHA_TO_COVERAGE
					bm.cull_mode = BaseMaterial3D.CULL_DISABLED
					bm.roughness = maxf(bm.roughness, 0.85)
					bm.specular_mode = BaseMaterial3D.SPECULAR_SCHLICK_GGX
					bm.backlight_enabled = true
					bm.backlight = Color(0.18, 0.22, 0.1)
				elif bm.transparency == BaseMaterial3D.TRANSPARENCY_ALPHA and bm.albedo_color.a > 0.95:
					bm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS
				if tame:
					bm.albedo_color = bm.albedo_color * Color(0.74, 0.8, 0.66)
	_mesh_cache[file] = out
	_foliage_cache[file] = fol
	return out

# ------------------------------------------------------------------ models
func _build_models() -> void:
	var t0 := Time.get_ticks_msec()
	# group placements per (model key, chunk)
	var groups := {}
	for p in W["PLACE"]:
		var key: String = p[0]
		if not CAT.has(key):
			continue
		var ck := Vector2i(floori(p[1] / CHUNK), floori(p[2] / CHUNK))
		var gk := key + "|" + str(ck.x) + "," + str(ck.y)
		if not groups.has(gk):
			groups[gk] = []
		groups[gk].append(p)
	var tf: float = float(Game.q("view")) / 1400.0
	var nmm := 0
	for gk in groups:
		var key: String = gk.split("|")[0]
		var c: Dictionary = CAT[key]
		var file: String = c["f"]
		var bb: Dictionary = bounds.get(file, {"min": [-0.5, 0, -0.5], "max": [0.5, 1, 0.5]})
		var mn: Array = bb["min"]
		var mx: Array = bb["max"]
		var h: float = mx[1] - mn[1]
		var k: float = float(c["h"]) / maxf(h, 1e-4)
		var centre := Transform3D(Basis(), Vector3(-(mn[0] + mx[0]) * 0.5, -mn[1], -(mn[2] + mx[2]) * 0.5))
		var parts := model_parts(file)
		if parts.is_empty():
			continue
		var list: Array = groups[gk]
		var kind: String = c["k"]
		var xfs: Array[Transform3D] = []
		for p in list:
			var s: float = k * float(p[4] if p.size() > 4 and p[4] != null else 1.0)
			var y: float = float(p[5] if p.size() > 5 and p[5] != null else 0.0)
			var b := Basis(Vector3.UP, float(p[3])).scaled(Vector3(s, s, s))
			xfs.append(Transform3D(b, Vector3(p[1], y, p[2])) * centre)
			_add_collider(c, p, mx[0] - mn[0], mx[2] - mn[2], k)
		for pr in parts:
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = pr[0]
			mm.instance_count = xfs.size()
			for i in xfs.size():
				mm.set_instance_transform(i, xfs[i] * (pr[1] as Transform3D))
			var mmi := MultiMeshInstance3D.new()
			mmi.multimesh = mm
			var vr: float = VIS.get(kind, 320.0) * (tf if kind != "b" else maxf(tf, 0.8))
			mmi.visibility_range_end = vr
			mmi.visibility_range_end_margin = vr * 0.1
			mmi.visibility_range_fade_mode = GeometryInstance3D.VISIBILITY_RANGE_FADE_SELF
			if kind == "d" or (kind == "p" and float(c["h"]) < 1.2):
				mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mmi.gi_mode = GeometryInstance3D.GI_MODE_STATIC if kind == "b" or kind == "w" else GeometryInstance3D.GI_MODE_DYNAMIC
			add_child(mmi)
			nmm += 1
	print("[world] models: ", W["PLACE"].size(), " placements, ", nmm, " multimeshes, ", Time.get_ticks_msec() - t0, " ms")

func _add_collider(c: Dictionary, p: Array, w: float, d: float, k: float) -> void:
	var kind: String = c["k"]
	var s: float = float(p[4] if p.size() > 4 and p[4] != null else 1.0)
	var hh: float = float(c["h"]) * s
	var cs := CollisionShape3D.new()
	if kind == "b" or kind == "w":
		var bx := BoxShape3D.new()
		var f := 0.9 if kind == "b" else 0.95
		bx.size = Vector3(w * k * s * f, hh, d * k * s * 0.9)
		cs.shape = bx
		cs.transform = Transform3D(Basis(Vector3.UP, float(p[3])), Vector3(p[1], hh * 0.5, p[2]))
	elif kind == "t" or (kind == "p" and (c.has("r") or minf(w, d) * k * s > 0.3)):
		var cy := CylinderShape3D.new()
		cy.radius = float(c.get("r", clampf(minf(w, d) * k * s * 0.4, 0.15, 2.0)))
		cy.height = minf(hh, 6.0)
		cs.shape = cy
		cs.position = Vector3(p[1], cy.height * 0.5, p[2])
	else:
		cs.free()
		return
	static_body.add_child(cs)

# ------------------------------------------------------------------ roads
func _build_roads() -> void:
	var meta: Array = JSON.parse_string(FileAccess.get_file_as_string("res://data/roads.json"))
	var bin := FileAccess.get_file_as_bytes("res://data/roads.bin")
	var am := ArrayMesh.new()
	var col_faces := PackedVector3Array()
	for e in meta:
		var a: Dictionary = e["attrs"]
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		var pos := _f32(bin, a["position"])
		var v3 := PackedVector3Array()
		v3.resize(pos.size() / 3)
		for i in v3.size():
			v3[i] = Vector3(pos[i * 3], pos[i * 3 + 1] + 0.03, pos[i * 3 + 2])
		arr[Mesh.ARRAY_VERTEX] = v3
		if a.has("normal"):
			var nr := _f32(bin, a["normal"])
			var n3 := PackedVector3Array()
			n3.resize(nr.size() / 3)
			for i in n3.size():
				n3[i] = Vector3(nr[i * 3], nr[i * 3 + 1], nr[i * 3 + 2])
			arr[Mesh.ARRAY_NORMAL] = n3
		if a.has("uv"):
			var uv := _f32(bin, a["uv"])
			var u2 := PackedVector2Array()
			u2.resize(uv.size() / 2)
			for i in u2.size():
				u2[i] = Vector2(uv[i * 2], uv[i * 2 + 1])
			arr[Mesh.ARRAY_TEX_UV] = u2
		if a.has("color"):
			var cl := _f32(bin, a["color"])
			var sz: int = a["color"][2]
			var c4 := PackedColorArray()
			c4.resize(cl.size() / sz)
			for i in c4.size():
				c4[i] = Color(cl[i * sz], cl[i * sz + 1], cl[i * sz + 2])
			arr[Mesh.ARRAY_COLOR] = c4
		var idx := PackedInt32Array()
		if e.has("index") and e["index"] != null:
			var ix: Array = e["index"]
			idx = bin.slice(int(ix[0]), int(ix[0]) + int(ix[1]) * 4).to_int32_array()
			# three.js CCW front faces -> Godot expects clockwise
			for i in range(0, idx.size(), 3):
				var t := idx[i + 1]
				idx[i + 1] = idx[i + 2]
				idx[i + 2] = t
			arr[Mesh.ARRAY_INDEX] = idx
		am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		am.surface_set_material(am.get_surface_count() - 1, _road_mat(e["mat"], e["name"]))
		if e["name"] == "road_foot" or e["name"] == "road_kerb":
			for i in idx:
				col_faces.append(v3[i])
	var mi := MeshInstance3D.new()
	mi.name = "Roads"
	mi.mesh = am
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	add_child(mi)
	# footpaths are 16 cm high: give them collision so the player steps up and cars bump the kerb
	if col_faces.size() > 0:
		var shp := ConcavePolygonShape3D.new()
		shp.set_faces(col_faces)
		shp.backface_collision = true
		var cs := CollisionShape3D.new()
		cs.shape = shp
		static_body.add_child(cs)

func _f32(bin: PackedByteArray, a: Array) -> PackedFloat32Array:
	return bin.slice(int(a[0]), int(a[0]) + int(a[1]) * 4).to_float32_array()

func _road_mat(m: Dictionary, name: String) -> StandardMaterial3D:
	var sm := StandardMaterial3D.new()
	sm.albedo_color = Color.html("#" + str(m["color"]))
	sm.roughness = float(m["rough"])
	sm.metallic = 0.0
	sm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	if m["map"] != null:
		var base: String = str(m["map"]).trim_suffix("_c.jpg").trim_suffix(".jpg")
		sm.albedo_texture = tex(base + "_c")
		var n := tex(base + "_n")
		if n:
			sm.normal_enabled = true
			sm.normal_texture = n
			sm.normal_scale = 0.9
		var r := tex(base + "_r")
		if r:
			sm.roughness_texture = r
			sm.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
			sm.roughness = 1.0
	if m["vc"]:
		sm.vertex_color_use_as_albedo = true
		sm.vertex_color_is_srgb = true
	if name == "road_marks":
		sm.roughness = 0.55
	if name.begins_with("road_asph") or name == "road_hwy" or name == "road_run":
		# subtle wet-ish sheen so SSR picks up headlights at night
		sm.roughness = 0.92
	return sm

# ------------------------------------------------------------------ ground
func _build_ground() -> void:
	var M: Dictionary = W["META"]
	var x0: float = M["x0"]
	var z0: float = M["z0"]
	var x1: float = M["x1"]
	var z1: float = M["z1"]
	var pm := PlaneMesh.new()
	var pad := 2500.0
	pm.size = Vector2(x1 - x0 + pad * 2, z1 - z0 + pad * 2)
	pm.subdivide_width = 8
	pm.subdivide_depth = 4
	var sh := ShaderMaterial.new()
	sh.shader = load("res://scripts/ground.gdshader")
	sh.set_shader_parameter("splat", load("res://data/splat.png"))
	sh.set_shader_parameter("bounds", Vector4(x0, z0, x1, z1))
	var names := ["sparse_grass", "brown_mud_dry", "farm_soil", "concrete_floor_worn_001"]
	var slots := ["grass", "dry", "farm", "conc"]
	for i in 4:
		sh.set_shader_parameter(slots[i] + "_c", tex(names[i] + "_c"))
		sh.set_shader_parameter(slots[i] + "_n", tex(names[i] + "_n"))
		sh.set_shader_parameter(slots[i] + "_r", tex(names[i] + "_r"))
	pm.material = sh
	var mi := MeshInstance3D.new()
	mi.name = "Ground"
	mi.mesh = pm
	mi.position = Vector3((x0 + x1) * 0.5, 0.0, (z0 + z1) * 0.5)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.gi_mode = GeometryInstance3D.GI_MODE_STATIC
	add_child(mi)
	var cs := CollisionShape3D.new()
	cs.shape = WorldBoundaryShape3D.new()
	static_body.add_child(cs)

func _build_pond() -> void:
	var P: Dictionary = W["POND"]
	var bed := MeshInstance3D.new()
	var cyl := CylinderMesh.new()
	cyl.top_radius = 1.0
	cyl.bottom_radius = 0.8
	cyl.height = 1.6
	var bm := StandardMaterial3D.new()
	bm.albedo_color = Color(0.22, 0.2, 0.15)
	bm.roughness = 1.0
	cyl.material = bm
	bed.mesh = cyl
	bed.scale = Vector3(P["rx"], 1.0, P["rz"])
	bed.position = Vector3(P["x"], -0.85, P["z"])
	add_child(bed)
	var wm := MeshInstance3D.new()
	var pl := PlaneMesh.new()
	pl.size = Vector2(2.0, 2.0)
	pl.subdivide_width = 32
	pl.subdivide_depth = 32
	var sh := ShaderMaterial.new()
	sh.shader = load("res://scripts/water.gdshader")
	pl.material = sh
	wm.mesh = pl
	wm.scale = Vector3(P["rx"], 1.0, P["rz"])
	wm.position = Vector3(P["x"], -0.12, P["z"])
	wm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(wm)

# ------------------------------------------------------------------ street lights (night)
func _build_lamp_pool() -> void:
	var n := 24 if Game.renderer == "forward_plus" else 10
	for i in n:
		var l := OmniLight3D.new()
		l.light_color = Color(1.0, 0.82, 0.58)
		l.omni_range = 22.0
		l.omni_attenuation = 1.4
		l.light_energy = 0.0
		l.shadow_enabled = false
		l.light_volumetric_fog_energy = 0.6
		l.visible = false
		add_child(l)
		lamp_pool.append(l)

func _process(dt: float) -> void:
	lamp_t -= dt
	if lamp_t > 0.0 or Game.cam == null:
		return
	lamp_t = 0.4
	var envn = get_parent().get_node_or_null("Env")
	var night: float = envn.night if envn else 0.0
	var on := night > 0.35
	var cp: Vector3 = Game.cam.global_position
	if not on:
		for l in lamp_pool:
			l.visible = false
		return
	# nearest lamps to the camera
	var best := []
	for i in lamps.size():
		var d := lamps[i].distance_squared_to(cp)
		if d < 160.0 * 160.0:
			best.append([d, i])
	best.sort_custom(func(a, b): return a[0] < b[0])
	for j in lamp_pool.size():
		var l := lamp_pool[j]
		if j < best.size():
			l.visible = true
			l.global_position = lamps[best[j][1]] + Vector3(0, -0.4, 0)
			l.light_energy = 2.2 * clampf((night - 0.35) * 3.0, 0.0, 1.0)
		else:
			l.visible = false

# ------------------------------------------------------------------ road graph queries
func nearest_road_name(p: Vector3) -> String:
	var best := 1e9
	var name := ""
	for r in W["ROADS"]:
		var pts: Array = r["pts"]
		for i in pts.size() - 1:
			var a := Vector2(pts[i][0], pts[i][1])
			var b := Vector2(pts[i + 1][0], pts[i + 1][1])
			var q := Geometry2D.get_closest_point_to_segment(Vector2(p.x, p.z), a, b)
			var d := q.distance_squared_to(Vector2(p.x, p.z))
			if d < best:
				best = d
				name = r["name"]
	return name if best < 30.0 * 30.0 else ""

func zone_name(p: Vector3) -> String:
	var best := 1e9
	var name := "Sonapur"
	for pl in W["PLACES"]:
		var d := Vector2(pl[1], pl[2]).distance_squared_to(Vector2(p.x, p.z))
		if d < best:
			best = d
			name = pl[0]
	return name
