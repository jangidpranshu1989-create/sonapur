extends Node3D
## Gameplay root: input map, player, parked vehicles, third-person / chase camera, traffic, pedestrians, HUD, ambience.

var player: Player
var cam: Camera3D
var arm_len := 4.2
var cam_mode := 0           # 0 = third person, 1 = far chase, 2 = first person/hood
var mouse_captured := false
var cam_pos := Vector3.ZERO
var traffic: Node3D
var peds: Node3D
var hud: CanvasLayer
var amb: AudioStreamPlayer
var amb2: AudioStreamPlayer
var auto_follow_t := 0.0
var touch_move := Vector2.ZERO
var touch_look := Vector2.ZERO

const SPAWN := Vector3(-6, 0.2, -540)
const PARKED := [
	["hatch_swift", Vector3(-2.0, 0.4, -547), PI * 0.5, Color("#a8151b")],
	["bike_bullet", Vector3(-10.5, 0.4, -546), PI * 0.5, Color.WHITE],
	["suv_thar3", Vector3(-17, 0.4, -547), PI * 0.5, Color("#17181b")],
	["rickshaw", Vector3(6, 0.4, -547), -PI * 0.5, Color.WHITE],
	["scooter_activa", Vector3(-12, 0.4, -543), PI * 0.5, Color("#1f3f8a")],
	["sports_gtr", Vector3(14, 0.4, -547), -PI * 0.5, Color("#f2f2ee")],
]

func _ready() -> void:
	_input_map()
	Vehicle.load_catalog()
	player = Player.new()
	player.name = "Player"
	add_child(player)
	player.global_position = SPAWN
	player.yaw = PI
	Game.player = player
	for p in PARKED:
		spawn_vehicle(p[0], p[1], p[2], p[3])
	cam = Camera3D.new()
	cam.name = "Cam"
	cam.near = 0.08
	cam.far = float(Game.q("view")) * 1.6
	cam.fov = 66.0
	add_child(cam)
	cam.current = true
	Game.cam = cam
	Game.cam_yaw = 0.0
	cam_pos = SPAWN + Vector3(0, 2, 4)
	if Game.args.has("notraffic"):
		Game.Q[Game.tier]["traffic"] = 0
	if Game.args.has("nopeds"):
		Game.Q[Game.tier]["peds"] = 0
	traffic = preload("res://scripts/traffic.gd").new()
	traffic.name = "Traffic"
	add_child(traffic)
	peds = preload("res://scripts/peds.gd").new()
	peds.name = "Peds"
	add_child(peds)
	hud = preload("res://scripts/hud.gd").new()
	hud.name = "HUD"
	add_child(hud)
	Game.hud = hud
	amb = _loop("res://assets/snd/amb_city.mp3", -14.0)
	amb2 = _loop("res://assets/snd/amb_traffic.mp3", -18.0)
	if Game.args.has("drive"):
		var v := nearest_drivable(SPAWN, 30.0, str(Game.args["drive"]))
		if v:
			player.enter(v)
	if Game.args.has("pos"):
		var c: PackedStringArray = str(Game.args["pos"]).split(",")
		var p := Vector3(float(c[0]), 0.3, float(c[1]))
		if player.vehicle:
			player.vehicle.global_position = p + Vector3(0, 0.3, 0)
			player.vehicle.rotation.y = float(c[2]) if c.size() > 2 else 0.0
		else:
			player.global_position = p
		if c.size() > 2:
			Game.cam_yaw = float(c[2]) + PI
			player.yaw = float(c[2])

var _cam_veh: Vehicle = null

func _loop(path: String, db: float) -> AudioStreamPlayer:
	var a := AudioStreamPlayer.new()
	a.stream = load(path)
	a.volume_db = db
	a.autoplay = true
	add_child(a)
	return a

func nearest_drivable(p: Vector3, maxd: float, id: String = "") -> Vehicle:
	for v in get_tree().get_nodes_in_group("drivable"):
		if (id == "" or id == "1" or v.spec["id"] == id) and v.global_position.distance_to(p) < maxd:
			return v
	return null

func spawn_vehicle(id: String, pos: Vector3, ry: float, col: Color) -> Vehicle:
	var v := Vehicle.new()
	v.name = "V_" + id
	v.setup(id, col)
	add_child(v)
	v.global_position = pos
	v.rotation.y = ry
	v.add_to_group("drivable")
	return v

func _input_map() -> void:
	var keys := {
		"fwd": [KEY_W, KEY_UP], "back": [KEY_S, KEY_DOWN], "left": [KEY_A, KEY_LEFT], "right": [KEY_D, KEY_RIGHT],
		"sprint": [KEY_SHIFT], "walk": [KEY_ALT], "jump": [KEY_SPACE], "enter": [KEY_F, KEY_ENTER], "horn": [KEY_H],
		"cam": [KEY_V], "quality": [KEY_F2], "time": [KEY_T], "map": [KEY_M],
	}
	for a in keys:
		if InputMap.has_action(a):
			continue
		InputMap.add_action(a)
		for k in keys[a]:
			var e := InputEventKey.new()
			e.physical_keycode = k
			InputMap.action_add_event(a, e)
	var pads := {"jump": JOY_BUTTON_A, "enter": JOY_BUTTON_Y, "horn": JOY_BUTTON_LEFT_STICK, "sprint": JOY_BUTTON_B, "cam": JOY_BUTTON_BACK}
	for a in pads:
		var j := InputEventJoypadButton.new()
		j.button_index = pads[a]
		InputMap.action_add_event(a, j)

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and not Game.is_touch():
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if e is InputEventKey and e.pressed and e.keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	if e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		look(e.relative * 0.0035)
	if e.is_action_pressed("enter"):
		toggle_vehicle()
	if e.is_action_pressed("jump") and player.vehicle == null:
		player.jump_req = true
	if e.is_action_pressed("horn") and player.vehicle:
		player.vehicle.honk()
	if e.is_action_pressed("cam"):
		cam_mode = (cam_mode + 1) % 3
	if e.is_action_pressed("quality"):
		var i := Game.TIERS.find(Game.tier)
		Game.set_tier(Game.TIERS[(i + 1) % Game.TIERS.size()])
	if e.is_action_pressed("time"):
		Game.hour = fmod(Game.hour + 3.0, 24.0)

func look(d: Vector2) -> void:
	Game.cam_yaw -= d.x
	Game.cam_pitch = clampf(Game.cam_pitch - d.y, -1.2, 0.6)
	auto_follow_t = 1.5

func toggle_vehicle() -> void:
	if player.vehicle:
		player.exit_vehicle()
	else:
		var v := player.nearest_vehicle()
		if v:
			player.enter(v)
		elif traffic and traffic.has_method("hijack_near"):
			var nv: Vehicle = traffic.hijack_near(player.global_position, self)
			if nv:
				player.enter(nv)

func _physics_process(_dt: float) -> void:
	var mv := Input.get_vector("left", "right", "back", "fwd")
	var jv := Vector2(Input.get_joy_axis(0, JOY_AXIS_LEFT_X), -Input.get_joy_axis(0, JOY_AXIS_LEFT_Y))
	if jv.length() > 0.2:
		mv = jv
	if touch_move.length() > 0.05:
		mv = touch_move
	if player.vehicle:
		var v := player.vehicle
		var rt := Input.get_joy_axis(0, JOY_AXIS_TRIGGER_RIGHT) - Input.get_joy_axis(0, JOY_AXIS_TRIGGER_LEFT)
		v.throttle = clampf(mv.y + rt, -1.0, 1.0)
		v.steer_in = -mv.x  # VehicleBody3D: positive steering turns left
		v.handbrake = Input.is_action_pressed("jump") or hud.touch_brake
	else:
		player.move_in = mv
		player.sprint = Input.is_action_pressed("sprint") or hud.touch_sprint or mv.length() > 0.98 and Game.is_touch()
		player.walk = Input.is_action_pressed("walk")
	var rs := Vector2(Input.get_joy_axis(0, JOY_AXIS_RIGHT_X), Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y))
	if rs.length() > 0.2:
		look(rs * 0.045)

func _process(dt: float) -> void:
	if touch_look != Vector2.ZERO:
		look(touch_look * 0.006)
		touch_look = Vector2.ZERO
	auto_follow_t -= dt
	var target: Vector3
	var dist: float
	var height: float
	if player.vehicle:
		var v := player.vehicle
		var L: float = v.size.z
		target = v.global_position + Vector3(0, v.size.y * 0.75, 0)
		dist = [L * 1.25 + 2.4, L * 2.0 + 5.0, 0.0][cam_mode]
		height = 0.0
		# chase: swing behind the car's heading when the player isn't looking around
		var vy: float = v.global_rotation.y + PI
		if v != _cam_veh:
			_cam_veh = v
			Game.cam_yaw = vy
			Game.cam_pitch = -0.16
		if v.forward_speed() < -2.0:
			vy = v.global_rotation.y
		if auto_follow_t <= 0.0 and v.linear_velocity.length() > 2.0:
			Game.cam_yaw = lerp_angle(Game.cam_yaw, vy, clampf(dt * 2.5, 0.0, 1.0))
			Game.cam_pitch = lerpf(Game.cam_pitch, -0.16, clampf(dt * 2.0, 0.0, 1.0))
		cam.fov = lerpf(cam.fov, 66.0 + clampf(v.kmh() / 200.0, 0.0, 1.0) * 14.0, clampf(dt * 3.0, 0.0, 1.0))
		if cam_mode == 2:
			target = v.global_position + v.global_transform.basis * Vector3(0.0 if v.is_two_wheeler else -0.35, v.size.y * (0.95 if v.is_two_wheeler else 0.72), v.size.z * 0.05)
	else:
		_cam_veh = null
		target = player.global_position + Vector3(0, 1.55, 0)
		dist = [arm_len, arm_len * 1.9, 0.0][cam_mode]
		height = 0.0
		cam.fov = lerpf(cam.fov, 66.0 + clampf(player.cur_speed / 7.0, 0.0, 1.0) * 6.0, clampf(dt * 3.0, 0.0, 1.0))
		if cam_mode == 2:
			target = player.global_position + Vector3(0, 1.68, 0) + Vector3(sin(player.yaw), 0, cos(player.yaw)) * 0.2
	var b := Basis(Vector3.UP, Game.cam_yaw) * Basis(Vector3.RIGHT, Game.cam_pitch)
	var want := target + b.z * dist + Vector3(0, height, 0)
	# camera collision (spring arm)
	if dist > 0.1:
		var q := PhysicsRayQueryParameters3D.create(target, want)
		q.exclude = [player.get_rid()] + ([player.vehicle.get_rid()] if player.vehicle else [])
		var hit := get_world_3d().direct_space_state.intersect_ray(q)
		if hit:
			want = hit["position"] + (target - want).normalized() * 0.25
	want.y = maxf(want.y, 0.35)
	cam_pos = cam_pos.lerp(want, clampf(dt * (14.0 if player.vehicle else 18.0), 0.0, 1.0)) if dist > 0.1 else want
	cam.global_position = cam_pos
	cam.global_basis = b
	if dist > 0.1:
		cam.look_at(target, Vector3.UP)
	if cam_mode == 2 and player.vehicle:
		cam.global_basis = player.vehicle.global_basis * Basis(Vector3.UP, PI) * Basis(Vector3.RIGHT, Game.cam_pitch * 0.3)
	cam.far = float(Game.q("view")) * 1.6
	# ambience: city louder in town, quieter in fields
	var p: Vector3 = player.global_position
	var town := clampf(1.0 - (maxf(absf(p.x) - 650.0, 0.0) / 600.0), 0.15, 1.0)
	amb.volume_db = lerpf(-30.0, -14.0, town)
	amb2.volume_db = lerpf(-34.0, -17.0, town)
