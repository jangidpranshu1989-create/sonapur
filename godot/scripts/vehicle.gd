extends VehicleBody3D
class_name Vehicle
## Drivable vehicle: ready-made CC0 model (1K PBR), VehicleBody3D raycast suspension, RPM-crossfaded engine loops,
## real horn samples, lights, visual wheel spin/steer, bike lean, door swing on enter.

static var CATALOG := {}
static var META := {}
static var _geo_cache := {}
static var _mat_cache := {}

const ENG_SET := {
	"car": [["eng_car_idle", 850.0], ["eng_car_mid", 1800.0], ["eng_car_high", 2600.0]],
	"sports": [["eng_car_idle", 1000.0], ["eng_car_mid", 2400.0], ["eng_car_high", 3600.0]],
	"bike": [["eng_bike_idle", 1500.0], ["eng_bike_load", 3500.0]],
	"rick": [["eng_rick", 1500.0], ["eng_rick2", 2200.0]],
	"truck": [["eng_truck", 700.0], ["eng_car_mid", 2100.0]],
}
const MASS := {"bike": 190.0, "scooter": 150.0, "rickshaw": 450.0, "erick": 400.0, "hatch": 1000.0, "sedan": 1300.0, "taxi": 1250.0,
	"suv": 1800.0, "muv": 1500.0, "police": 1400.0, "van": 1300.0, "bus": 9000.0, "truck": 9000.0, "tempo": 1400.0, "tractor": 2500.0, "sports": 1450.0}

var spec: Dictionary
var meta: Dictionary
var vis: Node3D
var wheels_vis: Array = []   # [node, radius, front]
var door: Node3D
var door_open := 0.0
var door_target := 0.0
var driver: Node = null
var throttle := 0.0
var steer_in := 0.0
var brake_in := 0.0
var handbrake := false
var rpm := 800.0
var gear := 1
var eng: Array = []          # [player, ref_rpm]
var horn: AudioStreamPlayer3D
var lights: Array[Light3D] = []
var size := Vector3.ONE
var is_two_wheeler := false
var lean := 0.0
var spin := 0.0
var top_speed := 30.0
var paint := Color.WHITE

static func load_catalog() -> void:
	if not CATALOG.is_empty():
		return
	for v in JSON.parse_string(FileAccess.get_file_as_string("res://data/vehicles.json")):
		CATALOG[v["id"]] = v
	META = JSON.parse_string(FileAccess.get_file_as_string("res://data/veh_meta.json"))

static func eng_set_of(base: String) -> String:
	if base == "bike" or base == "scooter":
		return "bike"
	if base == "rickshaw" or base == "tractor" or base == "erick":
		return "rick"
	if base == "truck" or base == "bus":
		return "truck"
	if base == "sports":
		return "sports"
	return "car"

static func horn_of(base: String, id: String) -> String:
	if base == "bike" or base == "scooter":
		return "horn_bike"
	if base == "rickshaw" or base == "erick" or base == "tractor":
		return "horn_rick"
	if base == "truck" or base == "bus":
		return "horn_truck"
	return "horn_car" if id.unicode_at(id.length() - 1) & 1 else "horn_car2"

static func scale_of(sp: Dictionary, mt: Dictionary) -> Vector3:
	var L: float = sp["len"]
	var sz: Dictionary = mt.get("size", {"w": 0.45, "h": 0.35})
	var sx := clampf(float(sp["wid"]) / (float(sz["w"]) * L), 0.8, 1.2)
	var sy := clampf(float(sp["h"]) / (float(sz["h"]) * L), 0.8, 1.2)
	return Vector3(L * sx, L * sy, L)

static func material_for(key: String, color: Color, tint: bool) -> Material:
	var ck := key + ("|" + color.to_html() if tint else "")
	if _mat_cache.has(ck):
		return _mat_cache[ck]
	var mt: Dictionary = META.get(key, {}).get("mat", {})
	var m := ORMMaterial3D.new()
	var base := "res://assets/veh/" + key
	if ResourceLoader.exists(base + "_albedo.webp"):
		m.albedo_texture = load(base + "_albedo.webp")
	if ResourceLoader.exists(base + "_normal.webp"):
		m.normal_enabled = true
		m.normal_texture = load(base + "_normal.webp")
	if ResourceLoader.exists(base + "_orm.webp"):
		m.orm_texture = load(base + "_orm.webp")
	m.metallic = float(mt.get("metal", 1.0))
	m.roughness = float(mt.get("rough", 1.0))
	var c: Array = mt.get("color", [1, 1, 1, 1])
	m.albedo_color = Color(c[0], c[1], c[2]) * (color if tint else Color.WHITE)
	var e: Array = mt.get("emissive", [0, 0, 0])
	if e[0] + e[1] + e[2] > 0.01:
		m.emission_enabled = true
		m.emission = Color(e[0], e[1], e[2])
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	# clear-coat paint for that showroom gloss in reflections
	m.clearcoat_enabled = true
	m.clearcoat = 0.6
	m.clearcoat_roughness = 0.15
	_mat_cache[ck] = m
	return m

## Builds the scaled visual for a catalog id. Returns {root, wheels:[[node,r,front]], door, size}
static func make_visual(id: String, color: Color) -> Dictionary:
	load_catalog()
	var sp: Dictionary = CATALOG[id]
	var key: String = sp["key"]
	var mt: Dictionary = META.get(key, {})
	var S := scale_of(sp, mt)
	var root := Node3D.new()
	root.name = "Visual"
	var path := "res://assets/vehgeo/" + key + ".glb"
	var inst: Node3D = (load(path) as PackedScene).instantiate()
	var holder := Node3D.new()
	holder.scale = S
	root.add_child(holder)
	holder.add_child(inst)
	var mat := material_for(key, color, bool(mt.get("tint", false)))
	for mi in inst.find_children("*", "MeshInstance3D", true, false):
		(mi as MeshInstance3D).material_override = mat
	var wl := []
	var wn := inst.find_children("wheel*", "Node3D", true, false)
	var mw: Array = mt.get("wheels", [])
	for i in wn.size():
		var w: Node3D = wn[i]
		if w is MeshInstance3D:
			continue
		var idx := int(String(w.name).trim_prefix("wheel"))
		var r := 0.3
		var front := w.position.z > 0.0
		if idx < mw.size():
			r = float(mw[idx]["r"]) * S.y
			front = bool(mw[idx]["front"])
		wl.append([w, r, front])
	var d: Node3D = inst.find_child("door", true, false)
	return {"root": root, "wheels": wl, "door": d, "size": Vector3(sp["wid"], sp["h"], sp["len"]), "scale": S, "inst": inst}

func setup(id: String, color: Color = Color.WHITE) -> void:
	load_catalog()
	spec = CATALOG[id]
	meta = META.get(spec["key"], {})
	paint = color
	var base: String = spec["base"]
	is_two_wheeler = base == "bike" or base == "scooter"
	var v := make_visual(id, color)
	vis = v["root"]
	add_child(vis)
	wheels_vis = v["wheels"]
	door = v["door"]
	size = v["size"]
	var S: Vector3 = v["scale"]
	mass = MASS.get(base, 1200.0)
	top_speed = float(spec["kmh"]) / 3.6
	var L: float = spec["len"]
	var W: float = spec["wid"]
	var H: float = spec["h"]
	# physics wheels: 4 always (bikes get a narrow hidden pair for stability; lean is visual)
	var mw: Array = meta.get("wheels", [])
	var r := 0.3
	var fz := L * 0.32
	var rz := -L * 0.32
	var half := W * 0.42
	if mw.size() > 0:
		r = 0.0
		var zs := []
		for w in mw:
			r = maxf(r, float(w["r"]) * S.y)
			zs.append(float(w["z"]) * S.z)
		zs.sort()
		if zs.size() >= 2 and zs[zs.size() - 1] - zs[0] > L * 0.3:
			fz = zs[zs.size() - 1]
			rz = zs[0]
		var xm := 0.0
		for w in mw:
			xm = maxf(xm, absf(float(w["x"]) * S.x))
		if xm > 0.15:
			half = xm
	if is_two_wheeler:
		half = 0.2
	if base == "rickshaw" or base == "erick":
		half = maxf(half, W * 0.38)
	r = clampf(r, 0.2, 0.75)
	var rest := 0.12 if is_two_wheeler else 0.18
	for i in 4:
		var wh := VehicleWheel3D.new()
		var fr := i < 2
		wh.position = Vector3(half if i % 2 == 0 else -half, r + rest * 0.6, fz if fr else rz)
		wh.wheel_radius = r
		wh.wheel_rest_length = rest
		wh.suspension_travel = rest
		wh.suspension_stiffness = 55.0 if base != "bus" and base != "truck" else 70.0
		wh.suspension_max_force = mass * 20.0
		wh.damping_compression = 0.9
		wh.damping_relaxation = 1.4
		wh.wheel_roll_influence = 0.12
		wh.wheel_friction_slip = (3.2 if fr else 3.0) * float(spec["grip"]) / 7.0
		wh.use_as_steering = fr
		wh.use_as_traction = not fr or base == "suv" or base == "tractor"
		add_child(wh)
	var cs := CollisionShape3D.new()
	var bx := BoxShape3D.new()
	var clear := r * 0.9
	bx.size = Vector3(W * 0.92 if not is_two_wheeler else 0.5, H - clear, L * 0.96)
	cs.shape = bx
	cs.position = Vector3(0, clear + (H - clear) * 0.5, 0)
	add_child(cs)
	center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	center_of_mass = Vector3(0, r * (0.6 if is_two_wheeler else 1.1), L * 0.03)
	if is_two_wheeler:
		angular_damp = 3.0
	continuous_cd = true
	can_sleep = true
	_setup_audio()
	_setup_lights(L, W, H)

func _setup_audio() -> void:
	var set_name := eng_set_of(spec["base"])
	for layer in ENG_SET[set_name]:
		var p := AudioStreamPlayer3D.new()
		p.stream = load("res://assets/snd/%s.wav" % layer[0])
		p.unit_size = 6.0
		p.max_distance = 90.0
		p.volume_db = -80.0
		p.bus = "Master"
		add_child(p)
		eng.append([p, layer[1]])
	horn = AudioStreamPlayer3D.new()
	horn.stream = load("res://assets/snd/%s.mp3" % horn_of(spec["base"], spec["id"]))
	horn.unit_size = 12.0
	horn.max_distance = 160.0
	add_child(horn)

func _setup_lights(L: float, W: float, H: float) -> void:
	var y := H * (0.45 if not is_two_wheeler else 0.6)
	var xs := [0.0] if is_two_wheeler else [W * 0.32, -W * 0.32]
	for x in xs:
		var s := SpotLight3D.new()
		s.position = Vector3(x, y, L * 0.5)
		s.rotation = Vector3(deg_to_rad(-6), PI, 0)  # spot points along -Z by default -> flip to +Z
		s.spot_range = 45.0
		s.spot_angle = 30.0
		s.spot_attenuation = 0.8
		s.light_energy = 0.0
		s.light_color = Color(1.0, 0.95, 0.85)
		s.shadow_enabled = false
		s.light_volumetric_fog_energy = 0.4
		s.visible = false
		add_child(s)
		lights.append(s)
	var tl := OmniLight3D.new()
	tl.position = Vector3(0, y, -L * 0.52)
	tl.omni_range = 4.0
	tl.light_color = Color(1, 0.1, 0.05)
	tl.light_energy = 0.0
	tl.visible = false
	add_child(tl)
	lights.append(tl)

func kmh() -> float:
	return linear_velocity.length() * 3.6

func forward_speed() -> float:
	return linear_velocity.dot(global_transform.basis.z)

func start_engine(on: bool) -> void:
	for e in eng:
		var p: AudioStreamPlayer3D = e[0]
		if on and not p.playing:
			p.play(randf() * 0.5)
		elif not on:
			p.stop()

func honk() -> void:
	if not horn.playing:
		horn.play()

func _physics_process(dt: float) -> void:
	var v := forward_speed()
	var base: String = spec.get("base", "hatch")
	if driver == null:
		engine_force = 0.0
		brake = mass * 0.004
		steering = move_toward(steering, 0.0, dt * 2.0)
	else:
		var acc: float = spec["acc"]
		var f := mass * acc * 0.42
		var spd := absf(v)
		var want := 0.0
		var br := 0.0
		if throttle > 0.0:
			if v < -1.0:
				br = mass * 0.012
			else:
				want = f * throttle * clampf(1.15 - spd / top_speed, 0.0, 1.0)
		elif throttle < 0.0:
			if v > 1.0:
				br = mass * 0.014 * -throttle
			else:
				want = f * throttle * 0.5 * clampf(1.0 - spd / 9.0, 0.0, 1.0)
		else:
			br = mass * 0.0015
		if handbrake:
			br = mass * 0.02
		engine_force = want
		brake = br
		var steer_max := lerpf(0.6, 0.12, clampf(spd / maxf(top_speed * 0.8, 1.0), 0.0, 1.0)) * float(spec["steer"]) / 2.0
		steering = move_toward(steering, steer_in * steer_max, dt * 2.2)
		# arcade stability: damp yaw a little when not steering, help bikes stay upright
		if is_two_wheeler:
			var up := global_transform.basis.y
			var tq := up.cross(Vector3.UP) * mass * 25.0
			apply_torque(tq - angular_velocity * mass * 2.0 * Vector3(1, 0, 1))
	_update_rpm(v, dt, base)

func _update_rpm(v: float, dt: float, base: String) -> void:
	var spd := absf(v)
	var gears := 5 if not is_two_wheeler else 4
	var gtop := top_speed / gears
	gear = clampi(int(spd / gtop) + 1, 1, gears)
	var within := (spd - (gear - 1) * gtop) / gtop
	var idle := 850.0
	var red := 5200.0 if base != "truck" and base != "bus" else 2600.0
	var target := idle + within * (red - idle) * 0.85 + absf(throttle) * 600.0
	if spd < 0.5:
		target = idle + absf(throttle) * 1800.0
	rpm = lerpf(rpm, target, clampf(dt * 6.0, 0.0, 1.0))

func _process(dt: float) -> void:
	# visual wheels
	var v := forward_speed()
	spin += v * dt
	for w in wheels_vis:
		var n: Node3D = w[0]
		var r: float = maxf(w[1], 0.05)
		var b := Basis(Vector3.RIGHT, spin / r)
		if w[2]:
			b = Basis(Vector3.UP, steering * 0.9) * b
		n.basis = b
	if is_two_wheeler and vis:
		var target := -steering * clampf(absf(v) / 12.0, 0.0, 1.0) * 0.9
		lean = lerpf(lean, target, clampf(dt * 5.0, 0.0, 1.0))
		vis.rotation.z = lean
	if door:
		door_open = move_toward(door_open, door_target, dt * 3.0)
		var side := float(meta.get("door", {}).get("side", -1))
		door.rotation.y = -side * door_open * 1.1
	# engine sound crossfade
	if driver != null and eng.size() > 0:
		var n := eng.size()
		for i in n:
			var p: AudioStreamPlayer3D = eng[i][0]
			var ref: float = eng[i][1]
			var lo: float = eng[i - 1][1] if i > 0 else 0.0
			var hi: float = eng[i + 1][1] if i < n - 1 else 99999.0
			var g := 0.0
			if rpm <= ref:
				g = 1.0 if i == 0 else clampf((rpm - lo) / (ref - lo), 0.0, 1.0)
			else:
				g = 1.0 if i == n - 1 else clampf((hi - rpm) / (hi - ref), 0.0, 1.0)
			g *= lerpf(0.55, 1.0, absf(throttle))
			p.volume_db = linear_to_db(maxf(g, 0.0001)) - 4.0
			p.pitch_scale = clampf(rpm / ref, 0.5, 2.2)
	# lights: on at night or when asked
	var envn = get_tree().current_scene.get_node_or_null("Env")
	var night: float = envn.night if envn else 0.0
	var on := driver != null and night > 0.3
	for l in lights:
		l.visible = on or (l is OmniLight3D and brake > mass * 0.005 and driver != null)
		if l is SpotLight3D:
			l.light_energy = 3.0 if on else 0.0
		else:
			l.light_energy = 1.2 if brake > mass * 0.005 else 0.4
