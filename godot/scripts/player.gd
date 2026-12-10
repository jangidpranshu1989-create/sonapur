extends CharacterBody3D
class_name Player
## On-foot controller (walk / jog / run / sprint / jump) + enter/exit vehicles (IBD3D style, key F).

var av: Avatar
var vehicle: Vehicle = null
var move_in := Vector2.ZERO   # x = right, y = forward (camera relative)
var sprint := false
var walk := false
var jump_req := false
var cur_speed := 0.0
var yaw := 0.0
const GRAV := 22.0

func _ready() -> void:
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.32
	cap.height = 1.75
	cs.shape = cap
	cs.position.y = 0.875
	add_child(cs)
	floor_snap_length = 0.35
	floor_max_angle = deg_to_rad(50)
	safe_margin = 0.02
	av = Avatar.new()
	add_child(av)
	av.setup(str(Game.args.get("avatar", "Male_Adult_04")), 1.76)

func cam_basis() -> Basis:
	return Basis(Vector3.UP, Game.cam_yaw)

func _physics_process(dt: float) -> void:
	if vehicle:
		global_position = vehicle.global_position
		return
	var b := cam_basis()
	# camera looks along -Z: forward = -b.z
	var dir := (-b.z * move_in.y + b.x * move_in.x)
	dir.y = 0.0
	var mag := clampf(move_in.length(), 0.0, 1.0)
	var target := 0.0
	if mag > 0.05:
		target = (1.4 if walk else (7.0 if sprint else 3.6)) * mag
		dir = dir.normalized()
		var want_yaw := atan2(dir.x, dir.z)
		yaw = lerp_angle(yaw, want_yaw, clampf(dt * 10.0, 0.0, 1.0))
	cur_speed = move_toward(cur_speed, target, dt * (9.0 if target > cur_speed else 12.0))
	var fwd := Vector3(sin(yaw), 0, cos(yaw))
	velocity.x = fwd.x * cur_speed
	velocity.z = fwd.z * cur_speed
	if is_on_floor():
		if jump_req:
			velocity.y = 6.2
		else:
			velocity.y = -0.5
	else:
		velocity.y -= GRAV * dt
	jump_req = false
	move_and_slide()
	rotation.y = yaw
	var real := Vector2(velocity.x, velocity.z).length()
	av.set_speed(real)
	av.set_state("loco" if is_on_floor() else "jump")
	if global_position.y < -20.0:
		global_position = Vector3(global_position.x, 2.0, global_position.z)

func nearest_vehicle(maxd: float = 4.5) -> Vehicle:
	var best: Vehicle = null
	var bd := maxd
	for v in get_tree().get_nodes_in_group("drivable"):
		var d := (v as Node3D).global_position.distance_to(global_position) - float((v as Vehicle).size.z) * 0.35
		if d < bd:
			bd = d
			best = v
	return best

func enter(v: Vehicle) -> void:
	vehicle = v
	v.driver = self
	v.door_target = 1.0
	v.start_engine(true)
	v.sleeping = false
	for c in get_children():
		if c is CollisionShape3D:
			c.disabled = true
	if v.is_two_wheeler or v.spec["base"] == "tractor":
		# ride visibly on the seat
		remove_child(av)
		v.vis.add_child(av)
		av.position = Vector3(0, v.size.y * 0.42, -v.size.z * 0.08)
		av.rotation = Vector3.ZERO
		av.set_state("drive")
		av.visible = true
	else:
		av.visible = false
	get_tree().create_timer(0.9).timeout.connect(func(): if is_instance_valid(v): v.door_target = 0.0)

func exit_vehicle() -> void:
	if vehicle == null:
		return
	var v := vehicle
	v.driver = null
	v.throttle = 0.0
	v.steer_in = 0.0
	v.start_engine(false)
	v.door_target = 1.0
	get_tree().create_timer(0.9).timeout.connect(func(): if is_instance_valid(v): v.door_target = 0.0)
	if av.get_parent() != self:
		av.get_parent().remove_child(av)
		add_child(av)
		av.position = Vector3.ZERO
		av.rotation = Vector3.ZERO
	av.visible = true
	av.set_state("loco")
	var side := float(v.meta.get("door", {}).get("side", -1))
	var off := v.global_transform.basis.x * side * (v.size.x * 0.5 + 0.7)
	global_position = v.global_position + off + Vector3(0, 0.2, 0)
	yaw = v.global_rotation.y
	vehicle = null
	for c in get_children():
		if c is CollisionShape3D:
			c.disabled = false
