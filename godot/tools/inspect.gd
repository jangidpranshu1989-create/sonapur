extends SceneTree
func dump(n: Node, d: int):
	var s := "  ".repeat(d) + n.name + " <" + n.get_class() + ">"
	if n is Skeleton3D: s += " bones=" + str(n.get_bone_count()) + " b0=" + n.get_bone_name(0) + " b1=" + n.get_bone_name(1)
	if n is AnimationPlayer: s += " libs=" + str(n.get_animation_library_list()) + " anims=" + str(n.get_animation_list())
	print(s)
	if d < 4:
		for c in n.get_children(): dump(c, d + 1)
func _init():
	for f in ["res://assets/chr/Male_Adult_04.glb", "res://assets/chr/anims_m.glb", "res://assets/chr/extra_m.glb", "res://assets/vehgeo/" + DirAccess.get_files_at("res://assets/vehgeo")[0].trim_suffix(".import")]:
		print("== ", f)
		var r = load(f)
		if r == null: continue
		var n: Node = r.instantiate()
		dump(n, 0)
		var ap = n.find_children("*", "AnimationPlayer", true, false)
		if ap.size() > 0:
			var a: Animation = ap[0].get_animation(ap[0].get_animation_list()[0])
			print("tracks ", a.get_track_count(), " len ", a.length)
			for i in min(6, a.get_track_count()): print("  ", a.track_get_type(i), " ", a.track_get_path(i))
	quit()
