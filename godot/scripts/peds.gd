extends Node3D
## Pedestrians: Rocketbox avatars strolling on footpaths / road edges, streamed around the player.

var tr: Node   # traffic graph helper (reuse arrays)
var agents: Array = []
var t_spawn := 0.0
var FOOT: Array
var CLS: Array

class Ped:
	var av: Avatar
	var from: int
	var to: int
	var seg: int
	var t := 0.0
	var len := 1.0
	var side := 1.0
	var speed := 1.3
	var yaw := 0.0
	var pos := Vector3.ZERO
	var pause := 0.0

func _ready() -> void:
	tr = get_parent().get_node("Traffic")
	FOOT = Game.world.W["FOOT"]

func _off(seg: int) -> float:
	var w: int = tr.SW[seg]
	var c: int = int(tr.WC[w])
	var f: float = FOOT[c] if c < FOOT.size() else 0.0
	return float(tr.WHW[w]) + (f * 0.5 + 0.15 if f > 0.0 else 0.9)

func _spawn(near: Vector3) -> void:
	for tries in 30:
		var s: int = randi() % tr.SA.size()
		var A: Vector3 = tr.npos(tr.SA[s])
		var B: Vector3 = tr.npos(tr.SB[s])
		var tt := randf()
		var m: Vector3 = A.lerp(B, tt)
		var d := m.distance_to(Vector3(near.x, 0, near.z))
		if d < 15.0 or d > 140.0:
			continue
		var p := Ped.new()
		p.seg = s
		if randf() < 0.5:
			p.from = tr.SA[s]; p.to = tr.SB[s]
		else:
			p.from = tr.SB[s]; p.to = tr.SA[s]
		p.len = maxf(A.distance_to(B), 0.1)
		p.t = tt * p.len if p.from == tr.SA[s] else (1.0 - tt) * p.len
		p.side = 1.0 if randf() < 0.5 else -1.0
		p.speed = randf_range(1.0, 1.55)
		p.av = Avatar.new()
		add_child(p.av)
		var fem := randf() < 0.4
		var list: Array = Avatar.AVATARS_F if fem else Avatar.AVATARS_M
		p.av.setup(list[randi() % list.size()], randf_range(1.6, 1.82) if not fem else randf_range(1.52, 1.68))
		agents.append(p)
		_place(p, 0.0, true)
		return

func _place(p: Ped, dt: float, snap: bool) -> void:
	var A: Vector3 = tr.npos(p.from)
	var B: Vector3 = tr.npos(p.to)
	var d := (B - A) / p.len
	var left := Vector3(d.z, 0, -d.x)
	var target := A + d * p.t + left * _off(p.seg) * p.side
	target.y = 0.19 if FOOT[int(tr.WC[tr.SW[p.seg]])] > 0.0 else 0.03
	if snap:
		p.pos = target
	else:
		p.pos = p.pos.lerp(target, clampf(dt * 3.0, 0.0, 1.0))
	p.yaw = lerp_angle(p.yaw, atan2(d.x, d.z), 1.0 if snap else clampf(dt * 4.0, 0.0, 1.0))
	p.av.global_position = p.pos
	p.av.rotation.y = p.yaw

func _physics_process(dt: float) -> void:
	if Game.player == null:
		return
	var pp: Vector3 = Game.player.global_position
	for i in range(agents.size() - 1, -1, -1):
		var p: Ped = agents[i]
		if p.pos.distance_to(pp) > 190.0:
			p.av.queue_free()
			agents.remove_at(i)
	t_spawn -= dt
	if agents.size() < int(Game.q("peds")) and t_spawn <= 0.0:
		_spawn(pp)
		t_spawn = 0.15
	for p: Ped in agents:
		var v := p.speed
		if p.pause > 0.0:
			p.pause -= dt
			v = 0.0
		elif randf() < dt * 0.02:
			p.pause = randf_range(2.0, 6.0)
		p.av.set_speed(v)
		p.t += v * dt
		if p.t > p.len:
			p.t -= p.len
			var opts: Array = tr.adj.get(p.to, [])
			var c := []
			for o in opts:
				if o[1] != p.from:
					c.append(o)
			var pick: Array = c[randi() % c.size()] if c.size() > 0 else [p.seg, p.from]
			p.from = p.to
			p.to = pick[1]
			p.seg = pick[0]
			p.len = maxf(tr.npos(p.from).distance_to(tr.npos(p.to)), 0.1)
		_place(p, dt, false)
