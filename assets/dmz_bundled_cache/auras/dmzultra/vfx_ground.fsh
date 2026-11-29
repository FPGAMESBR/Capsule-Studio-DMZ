#version 150

// What the ground shows under a fighter's power or a blast (client/vfx): drawn on ONE flat card lying on the ground (uv 0..1,
// its middle the fighter, its rim at radius 1), so every line of it is round and sharp however near the eye is.
//   Glow    the pool of light the aura throws on the ground (its colour, hotter in the middle)
//   Ring    x: where a single ring of pressure stands now (0..1 of the card), y: its strength - the wave at the start of a
//           charge, at a release, under an explosion
//   Pulse   rings that keep running out while power is held
//   Crack   0..1: cracks of light opening in the ground, from the feet outward
//   Swirl   air and dust drawn inward along the ground
//   Scorch  0..1: what an explosion leaves - the ground burnt dark, embers in its cracks (the only part that covers)
//   Fine    0: the broad cracks of light under a fighter's power, as ever. Above 0: an EXPLOSION's card (client/vfx/
//           VfxImpacts) - everything on it is finer: the seams of broken ground stand closer and are hair-thin; the
//           scorch is a patch that reaches 0.8 of the card and no further, darkest in its middle and thinning to a
//           ragged edge, with thin dark cracks in it and - instead of lines of light - small embers here and there along
//           them, each breathing in its own time. Its value is how hot those embers still are (they die long before the
//           scorch fades).
// Color: the aura's; Core: its hot colour. Cover: how much the light hides of the ground under it (day: its colour must show
// on pale ground). Drawn premultiplied (light is added; Scorch darkens).

uniform float Time;
uniform vec3 Color;
uniform vec3 Core;
uniform float Glow;
uniform vec2 Ring;
uniform float Pulse;
uniform float Crack;
uniform float Swirl;
uniform float Scorch;
uniform float Fine;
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

vec2 hash22(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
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
    for (int i = 0; i < 3; i++) {
        v += a * vnoise2(p);
        p = p * 2.03 + vec2(17.1, 9.2);
        a *= 0.5;
    }
    return v;
}

// how far this point is from the nearest seam between the cells of broken ground (0 on a seam)
float seams(vec2 p) {
    vec2 cell = floor(p);
    vec2 f = fract(p);
    vec2 nearest = vec2(0.0);
    float first = 8.0;
    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 o = g + hash22(cell + g + Seed) - f;
            float d = dot(o, o);
            if (d < first) {
                first = d;
                nearest = o;
            }
        }
    }
    float edge = 8.0;
    for (int y = -2; y <= 2; y++) {
        for (int x = -2; x <= 2; x++) {
            vec2 g = vec2(float(x), float(y));
            vec2 o = g + hash22(cell + g + Seed) - f;
            vec2 between = o - nearest;
            if (dot(between, between) > 1.0e-5) {
                edge = min(edge, dot(0.5 * (nearest + o), normalize(between)));
            }
        }
    }
    return edge;
}

float ringLine(float r, float front, float width) {
    float d = r - front;
    float line = exp(-pow(d / (width * 0.35), 2.0));
    float shoulder = exp(-pow(d / width, 2.0)) * 0.45;
    float wake = smoothstep(-width * 7.0, 0.0, d) * step(d, 0.0) * 0.22;
    return line + shoulder + wake;
}

void main() {
    vec2 p = (uv - 0.5) * 2.0;
    float r = length(p);
    if (r >= 1.0) {
        discard;
    }
    vec2 q = p / max(r, 1.0e-4);
    float rim = 1.0 - smoothstep(0.86, 1.0, r);
    vec3 light = vec3(0.0);

    // the pool of light: brightest under the feet, breathing
    float breathe = 0.86 + 0.14 * vnoise2(vec2(Time * 2.3, Seed)) + 0.06 * sin(Time * 17.0);
    float pool = exp(-r * r * 5.5) * 0.6 + exp(-r * r * 26.0) * 0.5;
    light += (Color * pool + Core * exp(-r * r * 60.0) * 0.5) * Glow * breathe;

    // the ring of pressure, torn into streaks by the ground it runs over
    float torn = 0.62 + 0.38 * vnoise2(q * 9.0 + Seed * 3.1) + 0.25 * (vnoise2(q * 31.0 - Seed) - 0.5);
    if (Ring.y > 0.001) {
        float line = ringLine(r, Ring.x, 0.03);
        light += mix(Color, Core, clamp(line * 0.7, 0.0, 1.0)) * line * torn * Ring.y;
    }
    // rings that keep running out
    if (Pulse > 0.001) {
        for (int k = 0; k < 2; k++) {
            float f = fract(Time * 0.62 + float(k) * 0.5 + Seed * 0.37);
            float line = ringLine(r, 0.08 + f * 0.86, 0.022) * (1.0 - f) * (1.0 - f) * smoothstep(0.0, 0.08, f);
            light += mix(Color, Core, clamp(line * 0.5, 0.0, 1.0)) * line * torn * Pulse * 0.8;
        }
    }

    // cracks of light: the seams of broken ground, opened from the feet outward, their light beating
    float embers = 0.0;
    float fine = step(0.001, Fine);
    float hair = 0.0;           // an explosion's card: the hair-thin cracks themselves
    if (Crack > 0.001 || Scorch > 0.001) {
        vec2 warped = p * mix(4.6, 12.5, fine) + (vec2(fbm2(p * 3.0 + Seed), fbm2(p * 3.0 - Seed + 7.7)) - 0.5) * 1.5;
        float e = seams(warped);
        float reach = max(Crack, Scorch * 0.75);
        float open = smoothstep(reach * 0.95, reach * 0.95 - 0.3, r + (vnoise2(q * 4.0 + Seed) - 0.5) * 0.3);
        float thin = (0.035 + 0.05 * (1.0 - r)) * mix(1.0, 0.5, fine);
        float seam = smoothstep(thin, thin * 0.25, e) * open;
        float halo = exp(-e * 11.0) * open * mix(0.4, 0.12, fine);
        float beat = 0.7 + 0.3 * sin(Time * 9.0 + vnoise2(warped * 0.7) * 12.0);
        light += (Core * seam * 1.2 + Color * halo) * beat * Crack;
        embers = seam * (0.55 + 0.45 * vnoise2(warped * 2.0 + Time * 1.3));
        if (fine > 0.5) {
            hair = seam;
            // embers, not lines: a spark of light here and there along the cracks, each breathing in its own time
            float speck = vnoise2(warped * 2.3 + Seed * 2.0);
            float lit = smoothstep(0.56, 0.74, speck) * (0.45 + 0.55 * sin(Time * 2.6 + speck * 43.0));
            embers = seam * max(lit, 0.0) * Fine;
        }
    }

    // air and dust drawn inward along the ground: streaks that run to the middle
    if (Swirl > 0.001) {
        float turn = r * 2.2 + Time * 0.9;
        vec2 spun = vec2(q.x * cos(turn) - q.y * sin(turn), q.x * sin(turn) + q.y * cos(turn));
        float streak = pow(vnoise2(spun * 7.0 + Seed) * vnoise2(vec2(r * 9.0 + Time * 3.4, Seed + spun.x * 2.0)), 1.6);
        float band = smoothstep(0.12, 0.35, r) * (1.0 - smoothstep(0.6, 0.95, r));
        light += Color * streak * band * Swirl * 1.6;
    }

    // what an explosion leaves: burnt ground, embers glowing in its cracks
    float burnt = 0.0;
    if (Scorch > 0.001 && fine > 0.5) {
        // an explosion's scorch: as large as the card says and no larger (0.8 of it), darkest in its middle, thinning to a
        // ragged edge; thin cracks a little darker still; embers in them while it is hot
        float edge = r + (fbm2(p * 5.2 + Seed * 5.0) - 0.5) * 0.3 + (fbm2(p * 17.0 - Seed * 3.0) - 0.5) * 0.07;
        float within = 1.0 - smoothstep(0.52, 0.8, edge);
        float depth = 1.0 - smoothstep(0.0, 0.8, edge);
        float soot = 0.86 + 0.14 * fbm2(p * 23.0 + Seed);
        burnt = within * (0.34 + 0.66 * depth * depth) * soot * Scorch * 0.84;
        burnt = max(burnt, hair * within * Scorch * 0.9 * (0.5 + 0.5 * depth));
        light += mix(vec3(1.0, 0.42, 0.1), Core, 0.3) * embers * Scorch * within * (0.4 + 0.6 * depth) * 1.6;
    } else if (Scorch > 0.001) {
        float edge = r + (fbm2(p * 3.4 + Seed * 5.0) - 0.5) * 0.5;
        burnt = (1.0 - smoothstep(0.3, 0.72, edge)) * Scorch * 0.78;
        light += mix(vec3(1.0, 0.42, 0.1), Core, 0.25) * embers * Scorch * Scorch * (1.0 - smoothstep(0.2, 0.6, edge)) * 0.9;
    }

    light *= rim;
    burnt *= rim;
    if (max(max(light.r, light.g), max(light.b, burnt)) < 0.003) {
        discard;
    }
    // light on a burnt patch shows a little less: soot does not shine. Cover: by day the light also hides a share of the
    // ground under it, so that its colour shows on pale stone instead of burning out to white
    light *= 1.0 - burnt * 0.3;
    float strongest = max(light.r, max(light.g, light.b));
    fragColor = vec4(light, max(burnt, clamp(strongest * Cover, 0.0, 0.9)));
}
