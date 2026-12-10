extends Node3D
## AI traffic on the road graph: Indian left-hand driving, lane offsets, junction turns, car-following,
## honking, streaming around the player. Traffic is kinematic (cheap); press F next to one to take it over.

var NX: Array
var NZ: Array
var SA: Array
var SB: Array
var SW: Array
var WC: Array
var WHW: Array
var WL: Array
var WLN: Array
var CLS_SPEED: Array
var adj := {}            # node -> Array of [seg, other_node]
var agents: Array = []
var t_spawn := 0.0
const POOL := [
	["hatch_swift", 8], ["hatch_alto", 6], ["hatch_i20", 5], ["hatch_santro", 4], ["taxi", 3], ["taxi_cab", 3], ["sedan_lux", 2],
	["suv_bolero", 4], ["suv_xuv", 3], ["suv_fortuner", 2], ["suv_scorpio", 3], ["suv_thar3", 2], ["taxi_ertiga", 3], ["van_eeco", 3],
	["rickshaw", 7], ["rickshaw_gy", 4], ["erick", 3], ["bike_splendor", 6], ["bike_pulsar", 4], ["bike_bullet", 3], ["scooter_activa", 6],
	["bus_private", 2], ["bus_school", 1], ["truck", 2], ["truck_tata", 2], ["tempo_ace", 3], ["tractor", 1], ["police", 1], ["ambulance", 1],
]
var pool_total := 0

class Agent:
	var node: Node3D
	var body: AnimatableBody3D
	var wheels: Array
	var id: String
	var seg: int
	var from: int
	var to: int
	var t := 0.0
	var len := 1.0
	var lane := 0
	var speed := 0.0
	var vmax := 10.0
	var pos := Vector3.ZERO
	var yaw := 0.0
	var size := Vector3.ONE
	var spin := 0.0
	var horn: AudioStreamPlayer3D
	var eng: AudioStreamPlayer3D
	var blocked := 0.0
	var color := Color.WHITE

func _ready() -> void:
	var n: Dictionary = Game.world.net
	NX = n["NX"]; NZ = n["NZ"]; SA = n["SA"]; SB = n["SB"]; SW = n["SW"]
	WC = n["WC"]; WHW = n["WHW"]; WL = n["WL"]; WLN = n["WLN"]
	CLS_SPEED = Game.world.W["CLS_SPEED"]
	for s in SA.size():
		var a: int = SA[s]
		var b: int = SB[s]
		if not adj.has(a): adj[a] = []
		if not adj.has(b): adj[b] = []
		adj[a].append([s, b])
		adj[b].append([s, a])
	for p in POOL:
		pool_total += p[1]
	Game.quality_changed.connect(func(): pass)

func npos(i: int) -> Vector3:
	return Vector3(NX[i], 0.0, NZ[i])

func _pick_id(seg: int) -> String:
	var r := randi() % pool_total
	for p in POOL:
		r -= p[1]
		if r < 0:
			var id: String = p[0]
			# heavy vehicles avoid galis / village lanes
			if int(WC[SW[seg]]) >= 5 and (id.begins_with("bus") or id.begins_with("truck")):
				return "bike_splendor"
			return id
	return "hatch_swift"

func _spawn(near: Vector3, rmin: float, rmax: float) -> void:
	for tries in 40:
		var s := randi() % SA.size()
		var m := (npos(SA[s]) + npos(SB[s])) * 0.5
		var d := m.distance_to(Vector3(near.x, 0, near.z))
		if d < rmin or d > rmax:
			continue
		if Game.cam and d < 120.0:
			var to_m := (m - Game.cam.global_position).normalized()
			if to_m.dot(-Game.cam.global_basis.z) > 0.3 and d > 30.0:
				continue  # don't pop in right in front of the camera
		var a := Agent.new()
		a.seg = s
		if randf() < 0.5:
			a.from = SA[s]; a.to = SB[s]
		else:
			a.from = SB[s]; a.to = SA[s]
		a.len = maxf(npos(a.from).distance_to(npos(a.to)), 0.1)
		a.t = randf() * a.len
		a.lane = randi() % maxi(int(WLN[SW[s]]), 1)
		a.id = _pick_id(s)
		_make(a)
		agents.append(a)
		return

func _make(a: Agent) -> void:
	var sp: Dictionary = Vehicle.CATALOG[a.id]
	var cols: Array = sp.get("colors", ["#ffffff"])
	a.color = Color(cols[randi() % cols.size()])
	var v := Vehicle.make_visual(a.id, a.color)
	a.node = Node3D.new()
	add_child(a.node)
	a.node.add_child(v["root"])
	a.wheels = v["wheels"]
	a.size = v["size"]
	a.body = AnimatableBody3D.new()
	a.body.sync_to_physics = false
	var cs := CollisionShape3D.new()
	var bx := BoxShape3D.new()
	bx.size = Vector3(a.size.x * 0.9, a.size.y * 0.8, a.size.z * 0.95)
	cs.shape = bx
	cs.position.y = a.size.y * 0.5
	a.body.add_child(cs)
	a.node.add_child(a.body)
	var base: String = sp["base"]
	a.vmax = minf(float(sp["kmh"]) / 3.6 * 0.55, 18.0)
	if base == "rickshaw" or base == "erick" or base == "tractor":
		a.vmax = minf(a.vmax, 9.0)
	a.eng = AudioStreamPlayer3D.new()
	var es: String = Vehicle.ENG_SET[Vehicle.eng_set_of(base)][0][0]
	a.eng.stream = load("res://assets/snd/%s.wav" % es)
	a.eng.unit_size = 3.0
	a.eng.max_distance = 40.0
	a.eng.volume_db = -10.0
	a.node.add_child(a.eng)
	a.horn = AudioStreamPlayer3D.new()
	a.horn.stream = load("res://assets/snd/%s.mp3" % Vehicle.horn_of(base, a.id))
	a.horn.unit_size = 10.0
	a.horn.max_distance = 120.0
	a.node.add_child(a.horn)
	_place(a, 0.0, true)

func _lane_off(a: Agent) -> float:
	var w: int = SW[a.seg]
	var hw: float = WHW[w]
	var lw: float = hw * 2.0 / maxf(float(WL[w]), 1.0)
	var off := lw * (a.lane + 0.5)
	if a.size.x < 1.0:
		off += lw * 0.25  # two-wheelers hug the left edge
	return minf(off, hw - a.size.x * 0.5 - 0.2)

func _place(a: Agent, dt: float, snap: bool) -> void:
	var A := npos(a.from)
	var B := npos(a.to)
	var d := (B - A) / a.len
	var left := Vector3(d.z, 0, -d.x)   # India drives on the LEFT
	var target := A + d * a.t + left * _lane_off(a)
	if snap:
		a.pos = target
		a.yaw = atan2(d.x, d.z)
	else:
		var mv := target - a.pos
		a.pos = a.pos.lerp(target, clampf(dt * 4.0, 0.0, 1.0))
		if mv.length() > 0.02:
			a.yaw = lerp_angle(a.yaw, atan2(mv.x, mv.z), clampf(dt * 5.0, 0.0, 1.0))
	a.node.global_position = a.pos
	a.node.rotation.y = a.yaw

func _next(a: Agent) -> void:
	var opts: Array = adj.get(a.to, [])
	var cands := []
	for o in opts:
		if o[1] != a.from:
			cands.append(o)
	var pick: Array
	if cands.is_empty():
		pick = [a.seg, a.from]
	else:
		pick = cands[randi() % cands.size()]
	a.from = a.to
	a.to = pick[1]
	a.seg = pick[0]
	a.len = maxf(npos(a.from).distance_to(npos(a.to)), 0.1)
	a.t = 0.0
	a.lane = mini(a.lane, maxi(int(WLN[SW[a.seg]]) - 1, 0))

func _physics_process(dt: float) -> void:
	if Game.player == null:
		return
	var pp: Vector3 = Game.player.global_position
	var want: int = Game.q("traffic")
	# stream: despawn far, spawn near
	for i in range(agents.size() - 1, -1, -1):
		var a: Agent = agents[i]
		if a.pos.distance_to(pp) > 460.0:
			a.node.queue_free()
			agents.remove_at(i)
	t_spawn -= dt
	if agents.size() < want and t_spawn <= 0.0:
		_spawn(pp, 20.0 if agents.size() < 6 else 70.0, 300.0)
		t_spawn = 0.05
	var pv: Node3D = Game.player.vehicle if Game.player.vehicle else Game.player
	for a: Agent in agents:
		var A := npos(a.from)
		var B := npos(a.to)
		var d := (B - A) / a.len
		var w: int = SW[a.seg]
		var lim: float = minf(float(CLS_SPEED[int(WC[w])]) * 0.8, a.vmax)
		# slow before junction turns
		if a.len - a.t < 14.0:
			lim = minf(lim, 7.0)
		# car-following (other agents + the player)
		var gap := 99.0
		var fwd := Vector3(sin(a.yaw), 0, cos(a.yaw))
		for b: Agent in agents:
			if b == a:
				continue
			var r := b.pos - a.pos
			var ahead := r.dot(fwd)
			if ahead > 0.0 and ahead < 26.0:
				var lat := (r - fwd * ahead).length()
				if lat < (a.size.x + b.size.x) * 0.5 + 0.4:
					gap = minf(gap, ahead - (a.size.z + b.size.z) * 0.5)
		var r2: Vector3 = pv.global_position - a.pos
		var ah2 := r2.dot(fwd)
		if ah2 > 0.0 and ah2 < 26.0 and (r2 - fwd * ah2).length() < a.size.x * 0.5 + 1.4:
			gap = minf(gap, ah2 - a.size.z * 0.5 - 1.5)
		if gap < 99.0:
			lim = minf(lim, maxf((gap - 3.0) * 0.9, 0.0))
		if gap < 6.0 and a.speed < 1.0:
			a.blocked += dt
			if a.blocked > 2.5 and randf() < 0.02 and not a.horn.playing:
				a.horn.play()
				a.blocked = 0.0
		else:
			a.blocked = 0.0
		var acc := 3.0 if lim > a.speed else 7.0
		a.speed = move_toward(a.speed, lim, acc * dt)
		a.t += a.speed * dt
		while a.t > a.len:
			a.t -= a.len
			_next(a)
		_place(a, dt, false)
		a.spin += a.speed * dt
		for wv in a.wheels:
			(wv[0] as Node3D).basis = Basis(Vector3.RIGHT, a.spin / maxf(wv[1], 0.05))
		var near := a.pos.distance_to(pp) < 40.0
		if near and not a.eng.playing:
			a.eng.play(randf())
		elif not near and a.eng.playing:
			a.eng.stop()
		if a.eng.playing:
			a.eng.pitch_scale = 0.8 + a.speed / maxf(a.vmax, 1.0) * 0.7

## Player presses F next to a traffic vehicle: swap it for a drivable Vehicle with the same model/colour.
func hijack_near(p: Vector3, gp: Node) -> Vehicle:
	var best: Agent = null
	var bd := 5.0
	for a: Agent in agents:
		var d := a.pos.distance_to(p) - a.size.z * 0.35
		if d < bd:
			bd = d
			best = a
	if best == null:
		return null
	var v: Vehicle = gp.spawn_vehicle(best.id, best.pos + Vector3(0, 0.35, 0), best.yaw, best.color)
	v.linear_velocity = Vector3(sin(best.yaw), 0, cos(best.yaw)) * best.speed
	best.node.queue_free()
	agents.erase(best)
	return v
