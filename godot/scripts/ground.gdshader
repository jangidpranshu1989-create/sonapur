shader_type spatial;
render_mode cull_back;
// 4-layer splat ground (grass / dry mud / farm soil / worn concrete) with anti-tiling and height-ish blending.
uniform sampler2D splat : filter_linear, repeat_disable;
uniform vec4 bounds;
uniform sampler2D grass_c : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D grass_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D grass_r : hint_roughness_g, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D dry_c : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D dry_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D dry_r : hint_roughness_g, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D farm_c : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D farm_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D farm_r : hint_roughness_g, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D conc_c : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D conc_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D conc_r : hint_roughness_g, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float tile = 5.0;

varying vec3 wpos;
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }

float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }

// two rotated/offset lookups blended by low-frequency noise -> hides texture repetition
vec4 at(sampler2D t, vec2 uv, float m) {
	vec2 uv2 = mat2(vec2(0.8, -0.6), vec2(0.6, 0.8)) * uv * 0.71 + vec2(0.37, 0.71);
	return mix(texture(t, uv), texture(t, uv2), m);
}

void fragment() {
	vec2 suv = (wpos.xz - bounds.xy) / (bounds.zw - bounds.xy);
	vec4 s = vec4(0.15, 0.85, 0.0, 1.0);
	if (suv.x > 0.0 && suv.x < 1.0 && suv.y > 0.0 && suv.y < 1.0) s = texture(splat, suv);
	if (s.a < 0.5) discard;
	vec2 uv = wpos.xz / tile;
	float m = smoothstep(0.3, 0.7, vn(wpos.xz * 0.035));
	float macro = vn(wpos.xz * 0.012) * 0.6 + vn(wpos.xz * 0.05) * 0.4;
	vec4 w = vec4(s.r, s.g, s.b, max(0.0, 1.0 - s.r - s.g - s.b));
	// noisy, sharpened transitions look like real patchy Indian ground instead of smooth gradients
	w += (vec4(vn(wpos.xz * 0.21), vn(wpos.xz * 0.19 + 7.0), vn(wpos.xz * 0.23 + 3.0), vn(wpos.xz * 0.2 + 11.0)) - 0.5) * 0.35 * w;
	w = pow(max(w, vec4(0.0)), vec4(2.2));
	w /= max(dot(w, vec4(1.0)), 1e-4);
	vec3 a = at(grass_c, uv, m).rgb * w.x + at(dry_c, uv, m).rgb * w.y + at(farm_c, uv * 0.8, m).rgb * w.z + at(conc_c, uv * 0.6, m).rgb * w.w;
	vec3 n = at(grass_n, uv, m).rgb * w.x + at(dry_n, uv, m).rgb * w.y + at(farm_n, uv * 0.8, m).rgb * w.z + at(conc_n, uv * 0.6, m).rgb * w.w;
	float r = at(grass_r, uv, m).g * w.x + at(dry_r, uv, m).g * w.y + at(farm_r, uv * 0.8, m).g * w.z + at(conc_r, uv * 0.6, m).g * w.w;
	a *= mix(0.82, 1.12, macro);
	ALBEDO = a;
	NORMAL_MAP = n;
	NORMAL_MAP_DEPTH = 0.9;
	ROUGHNESS = clamp(r, 0.6, 1.0);
	SPECULAR = 0.35;
}
