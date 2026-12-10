shader_type sky;
// Physically-inspired day/night sky: zenith/horizon gradient, Mie sun glow, sunset tint, FBM cloud deck, stars.
uniform vec3 zenith : source_color = vec3(0.20, 0.40, 0.78);
uniform vec3 horizon : source_color = vec3(0.72, 0.80, 0.90);
uniform float day = 1.0;
uniform float cloud_cover = 0.42;
uniform float wind = 0.0;
uniform float haze = 0.25;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
	float v = 0.0, a = 0.5;
	for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
	return v;
}

void sky() {
	vec3 d = EYEDIR;
	float y = max(d.y, 0.0);
	vec3 L = LIGHT0_ENABLED ? LIGHT0_DIRECTION : vec3(0.0, 1.0, 0.0);
	float sunset = clamp(1.0 - abs(L.y) * 3.5, 0.0, 1.0) * day;
	vec2 hd = normalize(d.xz + vec2(1e-4));
	vec2 hl = normalize(L.xz + vec2(1e-4));
	float toward = pow(max(dot(hd, hl), 0.0), 3.0);

	vec3 dayCol = mix(horizon, zenith, pow(y, 0.45));
	dayCol = mix(dayCol, horizon * 1.08, haze * (1.0 - y) * (1.0 - y));
	dayCol = mix(dayCol, vec3(1.0, 0.52, 0.28), sunset * toward * pow(1.0 - y, 3.0) * 0.85);
	vec3 nightCol = mix(vec3(0.025, 0.035, 0.065), vec3(0.006, 0.010, 0.030), y);
	vec3 col = mix(nightCol, dayCol, day);

	float sd = dot(d, L);
	vec3 sunc = LIGHT0_ENABLED ? LIGHT0_COLOR : vec3(1.0);
	col += sunc * day * (smoothstep(0.99955, 0.9998, sd) * 30.0 + pow(max(sd, 0.0), 400.0) * 2.0 + pow(max(sd, 0.0), 10.0) * 0.18);

	if (d.y > 0.0) {
		vec2 uv = d.xz / (d.y + 0.07) * 1.4 + vec2(wind, wind * 0.3);
		float c = fbm(uv * 1.1);
		c = smoothstep(1.0 - cloud_cover, 1.0 - cloud_cover + 0.32, c);
		float shade = fbm(uv * 1.1 + hl * 0.06);
		vec3 cc = mix(vec3(0.62, 0.66, 0.74), vec3(1.05), clamp(1.15 - shade, 0.0, 1.0));
		cc *= mix(0.06, 1.0, day);
		cc = mix(cc, vec3(1.0, 0.62, 0.42) * mix(0.06, 1.0, day), sunset * 0.55);
		cc += sunc * day * pow(max(sd, 0.0), 12.0) * 0.35;
		col = mix(col, cc, c * smoothstep(0.0, 0.12, d.y));
		if (day < 0.5) {
			vec2 sp = d.xz / (d.y + 0.25) * 260.0;
			float st = step(0.9975, hash(floor(sp)));
			col += vec3(st) * (0.5 - day) * 1.6 * (1.0 - c);
		}
	} else {
		col = mix(horizon * mix(0.04, 0.75, day), vec3(0.32, 0.30, 0.27) * mix(0.03, 0.6, day), clamp(-d.y * 6.0, 0.0, 1.0));
	}
	COLOR = col;
}
