extends SceneTree
func _init():
	var lib = Anims.library(false, "Bip01/Skeleton3D")
	print(lib.get_animation_list())
	var a = lib.get_animation("Walk")
	print("walk len ", a.length, " tracks ", a.get_track_count(), " ", a.track_get_path(0))
	quit()
