extends Node3D
## WorldEnvironment (AgX tonemap, SDFGI / SSAO / SSIL / SSR / volumetric fog / glow), sun + moon, day-night cycle.

var env: Environment
var we: WorldEnvironment
var sun: DirectionalLight3D
var sky_mat: ShaderMaterial
var cam_attr: CameraAttributesPractical
var night := 0.0
var _wind := 0.0

func _ready() -> void:
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = load("res://scripts/sky.gdshader")
	sky.sky_material = sky_mat
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	sky.radiance_size = Sky.RADIANCE_SIZE_256
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_sky_contribution = 1.0
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.tonemap_exposure = 1.0
	env.tonemap_white = 6.0
	# glow / bloom
	env.glow_enabled = true
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SOFTLIGHT
	env.glow_intensity = 0.55
	env.glow_bloom = 0.04
	env.glow_hdr_threshold = 1.1
	# ambient occlusion + indirect light
	env.ssao_radius = 1.4
	env.ssao_intensity = 1.6
	env.ssao_power = 1.4
	env.ssao_detail = 0.6
	env.ssil_radius = 6.0
	env.ssil_intensity = 0.9
	# reflections
	env.ssr_max_steps = 64
	env.ssr_fade_in = 0.15
	env.ssr_fade_out = 2.0
	env.ssr_depth_tolerance = 0.3
	# SDFGI (real-time GI: sunlight bounces off walls and roads)
	env.sdfgi_use_occlusion = true
	env.sdfgi_cascades = 6
	env.sdfgi_min_cell_size = 0.35
	env.sdfgi_bounce_feedback = 0.5
	env.sdfgi_energy = 1.0
	env.sdfgi_read_sky_light = true
	# aerial perspective / haze
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	env.fog_density = 0.00045
	env.fog_aerial_perspective = 0.55
	env.fog_sky_affect = 0.25
	env.fog_light_color = Color(0.72, 0.78, 0.86)
	env.fog_sun_scatter = 0.25
	# volumetric fog (sun shafts, dusty Indian afternoon)
	env.volumetric_fog_density = 0.0025
	env.volumetric_fog_albedo = Color(0.92, 0.88, 0.80)
	env.volumetric_fog_anisotropy = 0.65
	env.volumetric_fog_length = 260.0
	env.volumetric_fog_detail_spread = 2.0
	env.volumetric_fog_sky_affect = 0.0
	env.adjustment_enabled = true
	env.adjustment_contrast = 1.06
	env.adjustment_saturation = 1.06
	we = WorldEnvironment.new()
	we.environment = env
	cam_attr = CameraAttributesPractical.new()
	cam_attr.auto_exposure_enabled = Game.renderer != "gl_compatibility"
	cam_attr.auto_exposure_min_sensitivity = 60.0
	cam_attr.auto_exposure_max_sensitivity = 800.0
	cam_attr.auto_exposure_speed = 0.6
	cam_attr.auto_exposure_scale = 0.42
	cam_attr.dof_blur_far_distance = 700.0
	cam_attr.dof_blur_far_transition = 500.0
	cam_attr.dof_blur_amount = 0.04
	we.camera_attributes = cam_attr
	add_child(we)

	sun = DirectionalLight3D.new()
	sun.name = "Sun"
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.directional_shadow_blend_splits = true
	sun.shadow_bias = 0.04
	sun.shadow_normal_bias = 1.2
	sun.light_angular_distance = 0.6
	sun.light_volumetric_fog_energy = 1.6
	sun.shadow_opacity = 1.0
	add_child(sun)
	apply_quality()
	Game.quality_changed.connect(apply_quality)
	update_time(0.0)

func apply_quality() -> void:
	var fp: bool = Game.renderer == "forward_plus"
	env.sdfgi_enabled = fp and Game.q("sdfgi")
	env.ssr_enabled = fp and Game.q("ssr")
	env.ssao_enabled = fp and Game.q("ssao")
	env.ssil_enabled = fp and Game.q("ssil")
	env.volumetric_fog_enabled = fp and Game.q("vfog")
	env.glow_enabled = Game.q("glow")
	cam_attr.dof_blur_far_enabled = fp and Game.q("dof")
	sun.directional_shadow_max_distance = Game.q("shadow_dist")
	RenderingServer.directional_shadow_atlas_set_size(Game.q("shadow"), true)
	var vp := get_viewport()
	vp.msaa_3d = [Viewport.MSAA_DISABLED, Viewport.MSAA_2X, Viewport.MSAA_4X][Game.q("msaa")]
	vp.use_taa = fp and Game.q("taa")
	vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_DISABLED if vp.use_taa else Viewport.SCREEN_SPACE_AA_FXAA
	vp.scaling_3d_scale = Game.q("scale")
	vp.mesh_lod_threshold = Game.q("lod")
	vp.positional_shadow_atlas_size = 2048

func _process(dt: float) -> void:
	if not Game.time_frozen:
		Game.hour = fmod(Game.hour + dt * 24.0 / Game.day_len, 24.0)
	update_time(dt)

func update_time(dt: float) -> void:
	var h: float = Game.hour
	var t := (h - 6.0) / 12.0 * PI          # 0 at 6:00, PI at 18:00
	var elev := sin(t)                          # -1..1
	var day := clampf(elev * 3.0 + 0.25, 0.0, 1.0)
	night = 1.0 - day
	var az := deg_to_rad(-70.0) + t * 0.9
	var is_sun := elev > -0.05
	var e := absf(asin(clampf(elev, -1.0, 1.0)))
	if not is_sun:
		e = deg_to_rad(35.0)
	sun.rotation = Vector3(-maxf(e, deg_to_rad(4.0)), az + (0.0 if is_sun else PI), 0.0)
	var warm := clampf(1.0 - elev * 2.2, 0.0, 1.0)
	if is_sun:
		sun.light_color = Color(1.0, 0.96, 0.9).lerp(Color(1.0, 0.62, 0.36), warm * 0.8)
		sun.light_energy = lerpf(0.4, 2.2, clampf(elev * 2.5, 0.0, 1.0))
	else:
		sun.light_color = Color(0.55, 0.65, 0.95)
		sun.light_energy = 0.12
	sky_mat.set_shader_parameter("day", day)
	_wind += dt * 0.004
	sky_mat.set_shader_parameter("wind", _wind)
	env.ambient_light_energy = lerpf(0.25, 1.0, day)
	env.background_energy_multiplier = lerpf(0.6, 1.0, day)
	env.fog_light_color = Color(0.06, 0.08, 0.12).lerp(Color(0.74, 0.79, 0.86), day)
	env.volumetric_fog_albedo = Color(0.3, 0.35, 0.45).lerp(Color(0.95, 0.88, 0.78), day)
	env.tonemap_exposure = lerpf(1.6, 1.0, day)
