extends RefCounted
class_name Anims
## Retargets the shared Rocketbox Bip01 clips (node-hierarchy tracks) onto an avatar Skeleton3D,
## removes loop root drift (in-place locomotion) and caches one AnimationLibrary per gender.

static var _libs := {}
const LOOPS := ["Idle", "Idle2", "Look", "Idle_Talking", "Dance", "Crouch_Idle", "Sitting_Idle", "Angry", "Walk", "Walk2", "Stroll", "WalkFast", "Jog_Fwd", "Run", "Sprint",
	"Swim_Fwd", "Swim_Idle", "Driving", "Jump", "Pistol_Idle"]

static func avatar_female(file: String) -> bool:
	return file.contains("Female")

static func library(female: bool, skel_path: String) -> AnimationLibrary:
	var key := ("f" if female else "m") + "|" + skel_path
	if _libs.has(key):
		return _libs[key]
	var lib := AnimationLibrary.new()
	for src in ["anims", "extra"]:
		var p := "res://assets/chr/%s_%s.glb" % [src, "f" if female else "m"]
		if not ResourceLoader.exists(p):
			continue
		var ps: PackedScene = load(p)
		if ps == null:
			continue
		var root := ps.instantiate()
		var aps := root.find_children("*", "AnimationPlayer", true, false)
		if aps.size() > 0:
			var ap: AnimationPlayer = aps[0]
			for an in ap.get_animation_list():
				var a := _retarget(ap.get_animation(an), skel_path)
				var nm := String(an).trim_suffix("_Loop")
				if not lib.has_animation(nm):
					lib.add_animation(nm, a)
		root.free()
	_libs[key] = lib
	return lib

static func _retarget(src: Animation, skel_path: String) -> Animation:
	var a := Animation.new()
	a.length = src.length
	var nm := String(src.resource_name)
	var loop := src.loop_mode != Animation.LOOP_NONE
	for l in LOOPS:
		if nm == l or nm == l + "_Loop":
			loop = true
	a.loop_mode = Animation.LOOP_LINEAR if loop else Animation.LOOP_NONE
	for i in src.get_track_count():
		var t := src.track_get_type(i)
		if t == Animation.TYPE_SCALE_3D:
			continue
		if t != Animation.TYPE_ROTATION_3D and t != Animation.TYPE_POSITION_3D:
			continue
		var path := str(src.track_get_path(i))
		var parts := path.split("/")
		var bone := parts[parts.size() - 1]
		if bone == "Bip01":
			continue  # root node: drop (character controller moves the body)
		var is_pelvis := bone == "Bip01 Pelvis"
		if t == Animation.TYPE_POSITION_3D and not is_pelvis:
			continue  # bone lengths come from the avatar's own rest pose
		var ni := a.add_track(t)
		a.track_set_path(ni, NodePath(skel_path + ":" + bone))
		a.track_set_interpolation_type(ni, Animation.INTERPOLATION_LINEAR)
		var n := src.track_get_key_count(i)
		if n == 0:
			continue
		var p0: Vector3 = src.track_get_key_value(i, 0) if t == Animation.TYPE_POSITION_3D else Vector3.ZERO
		var drift := Vector3.ZERO
		if t == Animation.TYPE_POSITION_3D and loop and n > 1:
			drift = (src.track_get_key_value(i, n - 1) as Vector3) - p0
		for k in n:
			var tm := src.track_get_key_time(i, k)
			var v = src.track_get_key_value(i, k)
			if t == Animation.TYPE_POSITION_3D:
				var pv: Vector3 = v
				if loop:
					pv -= drift * (tm / maxf(src.length, 1e-3))
				a.position_track_insert_key(ni, tm, pv)
			else:
				a.rotation_track_insert_key(ni, tm, v)
	return a
