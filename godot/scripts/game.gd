extends Node
## Global game state + graphics quality tiers.

signal quality_changed

const TIERS := ["low", "medium", "high", "ultra"]
var tier := "high"
var renderer := "forward_plus"
var money := 50000
var hour := 9.0            # time of day (0-24)
var day_len := 24.0 * 60.0 # real seconds for one in-game day
var time_frozen := false
var cam_yaw := 0.0
var cam_pitch := -0.2
var player: Node3D = null
var world: Node3D = null
var hud: CanvasLayer = null
var cam: Camera3D = null
var args := {}

# per-tier settings
var Q := {
	"low":    {"sdfgi": false, "ssr": false, "ssao": false, "ssil": false, "vfog": false, "glow": true, "dof": false, "shadow": 2048, "shadow_dist": 140.0, "traffic": 12, "peds": 8,  "view": 750.0,  "msaa": 0, "taa": false, "scale": 0.85, "lod": 3.0},
	"medium": {"sdfgi": false, "ssr": false, "ssao": true,  "ssil": false, "vfog": false, "glow": true, "dof": false, "shadow": 4096, "shadow_dist": 220.0, "traffic": 20, "peds": 14, "view": 1000.0, "msaa": 1, "taa": false, "scale": 1.0,  "lod": 2.0},
	"high":   {"sdfgi": false, "ssr": true,  "ssao": true,  "ssil": true,  "vfog": true,  "glow": true, "dof": false, "shadow": 4096, "shadow_dist": 320.0, "traffic": 30, "peds": 22, "view": 1400.0, "msaa": 2, "taa": true,  "scale": 1.0,  "lod": 1.5},
	"ultra":  {"sdfgi": true,  "ssr": true,  "ssao": true,  "ssil": true,  "vfog": true,  "glow": true, "dof": true,  "shadow": 8192, "shadow_dist": 450.0, "traffic": 40, "peds": 30, "view": 2000.0, "msaa": 2, "taa": true,  "scale": 1.0,  "lod": 1.0},
}

func _enter_tree() -> void:
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		args[kv[0]] = kv[1] if kv.size() > 1 else "1"
	renderer = str(RenderingServer.get_current_rendering_method())
	if renderer == "forward_plus":
		tier = "high"
	elif renderer == "mobile":
		tier = "medium"
	else:
		tier = "low"
	var saved := _load_cfg()
	if saved != "" and saved in TIERS:
		tier = saved
	if args.has("q") and args["q"] in TIERS:
		tier = args["q"]
	if args.has("hour"):
		hour = float(args["hour"])

func q(key: String):
	return Q[tier][key]

func set_tier(t: String) -> void:
	if not t in TIERS:
		return
	tier = t
	var c := ConfigFile.new()
	c.set_value("gfx", "tier", t)
	c.save("user://settings.cfg")
	quality_changed.emit()

func _load_cfg() -> String:
	var c := ConfigFile.new()
	if c.load("user://settings.cfg") == OK:
		return str(c.get_value("gfx", "tier", ""))
	return ""

func is_touch() -> bool:
	return DisplayServer.is_touchscreen_available() or OS.has_feature("mobile") or args.has("touch")

func fmt_money(v: int) -> String:
	var s := str(abs(v))
	var out := ""
	var n := s.length()
	# Indian grouping: last 3, then pairs
	if n <= 3:
		out = s
	else:
		out = s.substr(n - 3)
		var rest := s.substr(0, n - 3)
		while rest.length() > 2:
			out = rest.substr(rest.length() - 2) + "," + out
			rest = rest.substr(0, rest.length() - 2)
		out = rest + "," + out
	return ("-" if v < 0 else "") + "₹" + out
