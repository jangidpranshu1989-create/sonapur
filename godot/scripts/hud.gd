extends CanvasLayer
## HUD: money, clock, area / road name, speedometer, rotating minimap, prompts, graphics menu, touch controls.

var gp: Node
var lbl_money: Label
var lbl_time: Label
var lbl_zone: Label
var lbl_hint: Label
var lbl_fps: Label
var speedo: Control
var minimap: Control
var btn_q: Button
var touch_brake := false
var touch_sprint := false
var zone_t := 0.0
var joy: Control

class Speedo extends Control:
	var kmh := 0.0
	var gear := 1
	var rpm := 0.0
	func _draw() -> void:
		var c := size * 0.5
		var r := minf(size.x, size.y) * 0.46
		draw_circle(c, r, Color(0, 0, 0, 0.45))
		draw_arc(c, r * 0.92, deg_to_rad(135), deg_to_rad(405), 48, Color(1, 1, 1, 0.2), 6.0, true)
		var f := clampf(kmh / 220.0, 0.0, 1.0)
		draw_arc(c, r * 0.92, deg_to_rad(135), deg_to_rad(135 + 270 * f), 48, Color(1.0, 0.62, 0.15), 6.0, true)
		var rf := clampf(rpm / 6000.0, 0.0, 1.0)
		draw_arc(c, r * 0.78, deg_to_rad(135), deg_to_rad(135 + 270 * rf), 40, Color(1, 1, 1, 0.55), 3.0, true)
		var font := ThemeDB.fallback_font
		var s := str(int(kmh))
		draw_string(font, c + Vector2(-r, r * 0.12), s, HORIZONTAL_ALIGNMENT_CENTER, r * 2.0, int(r * 0.55), Color.WHITE)
		draw_string(font, c + Vector2(-r, r * 0.42), "km/h  G" + str(gear), HORIZONTAL_ALIGNMENT_CENTER, r * 2.0, int(r * 0.17), Color(1, 1, 1, 0.8))

class MiniMap extends Control:
	var roads: Array
	var marks: Array
	var scale_m := 0.55   # px per metre
	func _draw() -> void:
		if Game.player == null:
			return
		var c := size * 0.5
		var R := minf(size.x, size.y) * 0.5
		draw_circle(c, R, Color(0.08, 0.1, 0.09, 0.78))
		var p: Vector3 = Game.player.global_position
		var yaw: float = Game.cam_yaw
		var cs := cos(yaw)
		var sn := sin(yaw)
		var tf := func(x: float, z: float) -> Vector2:
			var dx := (x - p.x) * scale_m
			var dz := (z - p.z) * scale_m
			# rotate so camera forward is up
			return c + Vector2(dx * cs - dz * sn, dx * sn + dz * cs)
		for r in roads:
			var pts: Array = r["pts"]
			var col := Color(0.85, 0.85, 0.8, 0.85) if int(r["cls"]) <= 4 else Color(0.7, 0.6, 0.45, 0.7)
			var wdt := 3.0 if int(r["cls"]) <= 2 else 2.0
			for i in pts.size() - 1:
				var a: Vector2 = tf.call(float(pts[i][0]), float(pts[i][1]))
				var b: Vector2 = tf.call(float(pts[i + 1][0]), float(pts[i + 1][1]))
				var seg := _clip(a - c, b - c, R - 3.0)
				if seg.size() == 2:
					draw_line(c + seg[0], c + seg[1], col, wdt, true)
		for m in marks:
			var q: Vector2 = tf.call(float(m[2]), float(m[3]))
			if (q - c).length() < R - 6:
				draw_circle(q, 4.0, Color(1.0, 0.7, 0.2))
		draw_arc(c, R - 1, 0, TAU, 64, Color(1, 1, 1, 0.35), 2.0, true)
		# player arrow (heading relative to camera)
		var hy: float = Game.player.vehicle.global_rotation.y if Game.player.vehicle else Game.player.yaw
		var hx := sin(hy)
		var hz := cos(hy)
		var dir := Vector2(hx * cs - hz * sn, hx * sn + hz * cs)
		var side := Vector2(-dir.y, dir.x)
		draw_colored_polygon(PackedVector2Array([c + dir * 9, c - dir * 6 + side * 6, c - dir * 3, c - dir * 6 - side * 6]), Color(0.2, 0.8, 1.0))

	static func _clip(a: Vector2, b: Vector2, r: float) -> Array:
		var ia := a.length() <= r
		var ib := b.length() <= r
		if ia and ib:
			return [a, b]
		var d := b - a
		var A := d.dot(d)
		if A < 1e-6:
			return []
		var B := 2.0 * a.dot(d)
		var C := a.dot(a) - r * r
		var disc := B * B - 4.0 * A * C
		if disc < 0.0:
			return []
		var sq := sqrt(disc)
		var t0 := clampf((-B - sq) / (2.0 * A), 0.0, 1.0)
		var t1 := clampf((-B + sq) / (2.0 * A), 0.0, 1.0)
		if t1 - t0 < 1e-4:
			return []
		return [a + d * t0, a + d * t1]

class Joystick extends Control:
	var hud
	var idx := -1
	var origin := Vector2.ZERO
	var cur := Vector2.ZERO
	func _gui_input(e: InputEvent) -> void:
		if e is InputEventScreenTouch:
			if e.pressed and idx == -1:
				idx = e.index
				origin = e.position
				cur = e.position
			elif not e.pressed and e.index == idx:
				idx = -1
				hud.gp.touch_move = Vector2.ZERO
			queue_redraw()
		elif e is InputEventScreenDrag and e.index == idx:
			cur = e.position
			var v: Vector2 = (cur - origin) / 70.0
			if v.length() > 1.0:
				v = v.normalized()
			hud.gp.touch_move = Vector2(v.x, -v.y)
			queue_redraw()
	func _draw() -> void:
		if idx >= 0:
			draw_circle(origin, 70, Color(1, 1, 1, 0.12))
			draw_circle(origin + (cur - origin).limit_length(70), 28, Color(1, 1, 1, 0.35))
		else:
			draw_circle(Vector2(110, size.y - 110), 60, Color(1, 1, 1, 0.08))

class LookPad extends Control:
	var hud
	var idx := -1
	func _gui_input(e: InputEvent) -> void:
		if e is InputEventScreenTouch:
			idx = e.index if e.pressed else -1
		elif e is InputEventScreenDrag and e.index == idx:
			hud.gp.touch_look += e.relative

func _ready() -> void:
	gp = get_parent()
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	lbl_money = _label(root, Vector2(24, 18), 30, Color(0.55, 1.0, 0.55))
	lbl_time = _label(root, Vector2(24, 58), 20, Color.WHITE)
	lbl_zone = _label(root, Vector2(24, 86), 18, Color(1, 0.9, 0.7))
	lbl_fps = _label(root, Vector2(24, 112), 13, Color(1, 1, 1, 0.6))
	lbl_hint = Label.new()
	lbl_hint.add_theme_font_size_override("font_size", 20)
	lbl_hint.add_theme_color_override("font_outline_color", Color.BLACK)
	lbl_hint.add_theme_constant_override("outline_size", 6)
	lbl_hint.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	lbl_hint.position = Vector2(-220, -150)
	lbl_hint.size = Vector2(440, 30)
	lbl_hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(lbl_hint)
	speedo = Speedo.new()
	speedo.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	speedo.position = Vector2(-230, -230)
	speedo.size = Vector2(200, 200)
	speedo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(speedo)
	minimap = MiniMap.new()
	minimap.roads = Game.world.W["ROADS"]
	minimap.marks = Game.world.W["LANDMARKS"]
	minimap.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	minimap.position = Vector2(-230, 20)
	minimap.size = Vector2(210, 210)
	minimap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(minimap)
	btn_q = Button.new()
	btn_q.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	btn_q.position = Vector2(-230, 240)
	btn_q.size = Vector2(210, 34)
	btn_q.focus_mode = Control.FOCUS_NONE
	btn_q.pressed.connect(func():
		var i := Game.TIERS.find(Game.tier)
		Game.set_tier(Game.TIERS[(i + 1) % Game.TIERS.size()]))
	root.add_child(btn_q)
	if Game.is_touch():
		_touch(root)

func _label(root: Control, p: Vector2, fs: int, col: Color) -> Label:
	var l := Label.new()
	l.position = p
	l.add_theme_font_size_override("font_size", fs)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("outline_size", 5)
	root.add_child(l)
	return l

func _touch(root: Control) -> void:
	var lp := LookPad.new()
	lp.hud = self
	lp.anchor_left = 0.45; lp.anchor_right = 1.0; lp.anchor_top = 0.0; lp.anchor_bottom = 1.0
	root.add_child(lp)
	joy = Joystick.new()
	joy.hud = self
	joy.anchor_left = 0.0; joy.anchor_right = 0.45; joy.anchor_top = 0.35; joy.anchor_bottom = 1.0
	root.add_child(joy)
	var btns := [["F", "enter", Vector2(-120, -330)], ["Jump/Brake", "jump", Vector2(-260, -130)], ["Horn", "horn", Vector2(-380, -110)], ["Run", "sprint", Vector2(-260, -250)], ["Cam", "cam", Vector2(-120, -420)]]
	for b in btns:
		var bt := Button.new()
		bt.text = b[0]
		bt.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
		bt.position = b[2]
		bt.size = Vector2(100, 80)
		bt.focus_mode = Control.FOCUS_NONE
		bt.modulate = Color(1, 1, 1, 0.75)
		var act: String = b[1]
		bt.button_down.connect(func():
			if act == "jump": touch_brake = true
			if act == "sprint": touch_sprint = true
			var ev := InputEventAction.new(); ev.action = act; ev.pressed = true; Input.parse_input_event(ev))
		bt.button_up.connect(func():
			if act == "jump": touch_brake = false
			if act == "sprint": touch_sprint = false
			var ev := InputEventAction.new(); ev.action = act; ev.pressed = false; Input.parse_input_event(ev))
		root.add_child(bt)

func _process(dt: float) -> void:
	lbl_money.text = Game.fmt_money(Game.money)
	var h := int(Game.hour)
	var m := int((Game.hour - h) * 60.0)
	lbl_time.text = "%02d:%02d  %s" % [h, m, "Din" if h >= 6 and h < 19 else "Raat"]
	lbl_fps.text = "%d FPS  |  %s  |  %s" % [Engine.get_frames_per_second(), Game.tier.to_upper(), Game.renderer]
	btn_q.text = "Graphics: " + Game.tier.to_upper()
	zone_t -= dt
	var p: Player = Game.player
	if zone_t <= 0.0 and p:
		zone_t = 0.5
		var rn: String = Game.world.nearest_road_name(p.global_position)
		lbl_zone.text = Game.world.zone_name(p.global_position) + ("  ·  " + rn if rn != "" else "")
	var v: Vehicle = p.vehicle if p else null
	speedo.visible = v != null
	if v:
		speedo.kmh = v.kmh()
		speedo.gear = v.gear
		speedo.rpm = v.rpm
		speedo.queue_redraw()
		lbl_hint.text = ""
	elif p:
		var nv := p.nearest_vehicle()
		lbl_hint.text = ("F dabao: " + str(nv.spec["name"]) + " chalao") if nv else ""
	minimap.queue_redraw()
