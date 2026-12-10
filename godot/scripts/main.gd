extends Node3D
## Entry: environment, world, player, camera, traffic, pedestrians, HUD, audio.

var env_node: Node3D
var shot_t := -1.0
var frames := 0

func _ready() -> void:
	env_node = preload("res://scripts/env.gd").new()
	env_node.name = "Env"
	add_child(env_node)
	var w: Node3D = preload("res://scripts/world.gd").new()
	w.name = "World"
	add_child(w)
	if ResourceLoader.exists("res://scripts/player.gd") and not Game.args.has("nocity"):
		_spawn_gameplay()
	else:
		_free_cam()
	if Game.args.has("shot"):
		Game.time_frozen = true
		shot_t = float(Game.args.get("wait", "6"))

func _spawn_gameplay() -> void:
	var gp := load("res://scripts/gameplay.gd")
	if gp:
		var g: Node = gp.new()
		g.name = "Gameplay"
		add_child(g)
	else:
		_free_cam()

func _free_cam() -> void:
	var cam := Camera3D.new()
	cam.name = "DebugCam"
	cam.far = 4000.0
	cam.near = 0.1
	cam.fov = 62.0
	var c: PackedStringArray = str(Game.args.get("cam", "-6,2,-530,180,-5")).split(",")
	cam.position = Vector3(float(c[0]), float(c[1]), float(c[2]))
	cam.rotation_degrees = Vector3(float(c[4]), float(c[3]), 0)
	add_child(cam)
	cam.current = true
	Game.cam = cam

func _process(dt: float) -> void:
	frames += 1
	if shot_t > 0.0:
		shot_t -= dt
		if shot_t <= 0.0:
			var img := get_viewport().get_texture().get_image()
			img.save_png(str(Game.args["shot"]))
			print("[shot] saved ", Game.args["shot"], " fps=", Engine.get_frames_per_second(), " frames=", frames)
			get_tree().quit()
