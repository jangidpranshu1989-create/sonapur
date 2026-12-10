extends Node3D
class_name Avatar
## Rocketbox (MIT) realistic human with AnimationTree: speed-matched idle/walk/jog/run/sprint blend,
## plus jump / drive / swim / sit / custom one-shot states.

const AVATARS_M := ["Male_Adult_04", "Male_Adult_15", "Male_Adult_17", "Business_Male_05", "Construction_Male_03", "Wood_Male_01", "Police_Male_01"]
const AVATARS_F := ["Female_Adult_03", "Female_Adult_06", "Female_Adult_11", "Business_Female_01", "Medical_Female_01", "Pilot_Female_02"]
# measured foot speeds (m/s) for each locomotion clip
const LOCO := [["Idle", 0.0], ["Walk", 1.35], ["WalkFast", 2.0], ["Jog_Fwd", 3.4], ["Run", 5.0], ["Sprint", 7.0]]

var skel: Skeleton3D
var ap: AnimationPlayer
var tree: AnimationTree
var model: Node3D
var speed := 0.0
var state := "loco"
var female := false

func setup(file: String, height: float = 1.75) -> void:
	female = file.contains("Female")
	model = (load("res://assets/chr/%s.glb" % file) as PackedScene).instantiate()
	add_child(model)
	skel = model.find_children("*", "Skeleton3D", true, false)[0]
	var aabb := AABB()
	var first := true
	for mi in model.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		var bb := m.get_aabb()
		aabb = bb if first else aabb.merge(bb)
		first = false
		for s in m.mesh.get_surface_count():
			var mat := m.get_active_material(s)
			if mat is BaseMaterial3D:
				var bm: BaseMaterial3D = mat
				# hair/eyelash cards: alpha-scissor + hashed avoids sorting artefacts
				if bm.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED:
					bm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_HASH
				bm.roughness = maxf(bm.roughness, 0.55)
				# subsurface skin approximation
				if String(bm.resource_name).to_lower().contains("body") or String(bm.resource_name).to_lower().contains("head"):
					bm.subsurf_scatter_enabled = true
					bm.subsurf_scatter_strength = 0.25
	var h := aabb.size.y if aabb.size.y > 0.1 else 1.8
	model.scale = Vector3.ONE * (height / h) * model.scale.x
	ap = AnimationPlayer.new()
	ap.name = "AP"
	model.add_child(ap)
	var skel_path := str(model.get_path_to(skel))
	ap.add_animation_library("", Anims.library(female, skel_path))
	_build_tree()

func _build_tree() -> void:
	tree = AnimationTree.new()
	tree.name = "Tree"
	model.add_child(tree)
	tree.anim_player = tree.get_path_to(ap)
	var bt := AnimationNodeBlendTree.new()
	var bs := AnimationNodeBlendSpace1D.new()
	bs.min_space = 0.0
	bs.max_space = 7.5
	bs.sync = true
	for l in LOCO:
		if ap.has_animation(l[0]):
			var an := AnimationNodeAnimation.new()
			an.animation = l[0]
			bs.add_blend_point(an, l[1], -1, l[0])
	bt.add_node("loco", bs, Vector2(0, 0))
	var states := {"jump": "Jump", "drive": "Driving", "swim": "Swim_Fwd", "sit": "Sitting_Idle", "crouch": "Crouch_Idle", "dance": "Dance", "wave": "Wave", "hands": "Hands_Up", "death": "Death01", "talk": "Idle_Talking", "punch": "Punch_Jab", "fix": "Fixing_Kneeling"}
	var tr := AnimationNodeTransition.new()
	tr.xfade_time = 0.25
	var names := ["loco"]
	for k in states:
		if ap.has_animation(states[k]):
			names.append(k)
	tr.input_count = names.size()
	for i in names.size():
		tr.set_input_name(i, names[i])
	bt.add_node("state", tr, Vector2(300, 0))
	bt.connect_node("state", 0, "loco")
	var i := 1
	for k in states:
		if not ap.has_animation(states[k]):
			continue
		var an := AnimationNodeAnimation.new()
		an.animation = states[k]
		bt.add_node(k, an, Vector2(0, 120 * i))
		bt.connect_node("state", i, k)
		i += 1
	bt.connect_node("output", 0, "state")
	tree.tree_root = bt
	tree.active = true

func set_speed(v: float) -> void:
	speed = v
	tree.set("parameters/loco/blend_position", clampf(v, 0.0, 7.5))

func set_state(s: String) -> void:
	if s == state:
		return
	state = s
	tree.set("parameters/state/transition_request", s)
