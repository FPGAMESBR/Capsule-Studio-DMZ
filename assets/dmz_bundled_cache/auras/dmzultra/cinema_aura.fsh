#version 150

// An aura, drawn on an upright card about the fighter (uv.x across it, uv.y from the feet up): a flame that stands round
// the body - widest low, drawn to a point above the head - its edge alive with tongues running upward, its inside all but
// clear so that the fighter is seen through it, streaks of light climbing in it.
// Color: its body; Core: its edge and streaks (a pale colour for an aura of light; for a dark aura Color is ink and Core the
// colour, with Cover near 1 so that its inside darkens what is behind). Power: its strength; Wild 0..1: calm to raging;
// Spark 0..1: a mist of sparks instead of flame (a body shedding heat, not burning); Rise 0..1: how far up from the feet it
// has climbed. Drawn premultiplied: light is added, Cover says how much of what is behind is hidden.

uniform float Time;
uniform vec3 Color;
uniform vec3 Core;
uniform float Power;
uniform float Wild;
uniform float Spark;
uniform float Rise;
uniform float Cover;
uniform float Seed;

in vec3 viewPos;
in vec2 uv;

out vec4 fragColor;

float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

float vnoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm2(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
        v += a * vnoise2(p);
        p = p * 2.03 + vec2(17.1, 9.2);
        a *= 0.5;
    }
    return v;
}

void main() {
    float x = (uv.x - 0.5) * 2.0;
    float y = uv.y;
    float speed = 1.1 + 2.4 * Wild;
    float t = Time * speed;

    // the flame's outline: narrow at the feet, widest at the knees, drawn up to a point; its edge torn by what runs up it
    float width = 0.7 * pow(max(1.0 - y, 0.0), 0.5) * (0.74 + 0.26 * smoothstep(0.0, 0.17, y));
    float slow = fbm2(vec2(x * 2.2 + Seed, y * 2.8 - t * 0.9)) * 2.0 - 1.0;
    float quick = vnoise2(vec2(x * 6.0 - Seed, y * 9.0 - t * 2.3)) * 2.0 - 1.0;
    float tongues = pow(abs(fract(y * 5.0 - t * 0.7 + slow * 0.6 + sign(x) * 0.25) - 0.5) * 2.0, 1.6);
    width *= 1.0 + (0.16 + 0.3 * Wild) * slow;
    width += (0.02 + 0.07 * Wild) * quick + (0.03 + 0.09 * Wild) * (tongues - 0.5) * smoothstep(0.05, 0.3, y);
    // and its top: not one point but a crown of them, each leaping on its own
    float crown = pow(max(1.0 - pow(abs(x) / 0.72, 1.7), 0.0), 0.75);
    float leap = (vnoise2(vec2(x * 8.0 + Seed, t * 0.9)) - 0.5) * (0.22 + 0.3 * Wild) + (abs(fract(x * 3.6 + slow * 0.4 + Seed) - 0.5) * 2.0 - 0.5) * 0.2;
    float top = crown * (0.8 + leap);
    float d = max(abs(x) - width, (y - top) * 0.55);   // below zero: inside the flame

    float inside = step(d, 0.0);
    float rim = exp(-pow(d / (0.035 + 0.03 * Wild), 2.0));
    float within = exp(d / 0.2) * inside;             // strongest just inside the edge, fading to the middle
    float climb = pow(vnoise2(vec2(x * 7.0 + Seed * 3.0, y * 2.2 - t * 1.7)), 2.6) * inside;
    float lick = exp(-max(d, 0.0) / (0.05 + 0.05 * Wild)) * smoothstep(0.42, 0.8, vnoise2(vec2(x * 5.0 + Seed, y * 7.0 - t * 2.4))) * (1.0 - inside);
    float flare = exp(-pow(y / 0.07, 2.0)) * exp(-pow(x / 0.85, 2.0));

    float flame = rim * 0.95 + within * 0.5 + climb * 0.7 + lick * 0.6 + flare * 0.55;

    // a mist of sparks: points of light drifting up inside the same outline
    vec2 grid = vec2(x * 26.0, y * 44.0 - t * 2.0);
    vec2 cell = floor(grid);
    vec2 local = fract(grid) - 0.5 - (vec2(hash12(cell), hash12(cell + 7.0)) - 0.5) * 0.6;
    float mote = smoothstep(0.22, 0.0, length(local)) * step(0.72, hash12(cell + 3.0));
    mote *= 0.5 + 0.5 * sin(Time * (5.0 + 9.0 * hash12(cell * 1.3)) + hash12(cell) * 6.28);
    float mist = (mote * smoothstep(0.12, -0.25, d) * 1.3 + rim * 0.35 + within * 0.22 + flare * 0.3);

    float strength = mix(flame, mist, Spark);
    strength *= smoothstep(0.0, 0.04, y) * smoothstep(Rise + 0.06, Rise - 0.04, y) * Power;
    strength *= 0.9 + 0.1 * sin(Time * 23.0 + y * 31.0);

    vec3 colour = mix(Color, Core, clamp(rim * 0.85 + climb * 0.5 + mote * Spark, 0.0, 1.0));
    float alpha = clamp(strength, 0.0, 1.0);
    // inside a dark aura what is behind goes dim even where no flame is drawn
    float shade = Cover * clamp(alpha + inside * 0.45 * Power * smoothstep(Rise + 0.06, Rise - 0.04, y), 0.0, 1.0);
    fragColor = vec4(colour * alpha, shade);
}
