shader_type spatial;
render_mode cull_disabled, depth_draw_always;
// Village pond: dark murky water, scrolling procedural ripples, glossy so SSR/sky reflect.
uniform vec3 deep : source_color = vec3(0.05, 0.09, 0.07);
uniform vec3 shallow : source_color = vec3(0.18, 0.24, 0.16);
varying vec3 wpos;
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
float h21(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float hgt(vec2 p) { return vn(p * 0.6 + TIME * vec2(0.15, 0.08)) * 0.6 + vn(p * 1.7 - TIME * vec2(0.1, 0.22)) * 0.4; }
void fragment() {
	vec2 p = wpos.xz;
	float e = 0.15;
	float h = hgt(p);
	vec3 n = normalize(vec3((h - hgt(p + vec2(e, 0.0))) * 0.6, 1.0, (h - hgt(p + vec2(0.0, e))) * 0.6));
	NORMAL = (VIEW_MATRIX * vec4(n, 0.0)).xyz;
	float edge = length(UV - 0.5) * 2.0;
	ALBEDO = mix(deep, shallow, smoothstep(0.6, 1.0, edge));
	ROUGHNESS = 0.05;
	METALLIC = 0.0;
	SPECULAR = 0.6;
}
