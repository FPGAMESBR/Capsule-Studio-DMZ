#version 150

// Based on the silhouette aura shaders of DragonMine Z Champions, used with permission and modified.
//
// The silhouette aura laid over the picture (Ultra Instinct Sign and Mastered; Yami 28.10.2026: Champions' look is the target,
// nothing invented on top). Light in three depths around the wearer's own outline:
//   back   a wide, cool, translucent field rising above every part of the body, streaked, its colour shifting with height,
//          distance and noise;
//   middle hugging the outline: a streaked veil, bright tongues licking up, a few loose filaments;
//   front  a few fine white threads crossing the edge of arms, legs and torso, and the feet standing in the light;
// plus the body lit at its edge (a thin white line outside, a crisp rim inside) and the hair's rim tinted.
// Changed from Champions' shader: no motes, no star flashes, no wisps and no heat shimmer (Yami: no particles of ours; the
// shimmer needs a scene copy this pipeline does not make), no side-face light (our mask has no normal channel), face holes
// closed (DragonMineZ draws eyes and mouth as their own layer, not in our mask), the Sign/Mastered colours and the field
// height our own, and every setting computed here from our uniforms instead of a palette of its own.
// Every width is in blocks: the blurred masks are turned back into a distance to the outline, so the shapes keep their size
// at any distance and follow every frame of the animation.
// One wearer per pass. Output premultiplied (blended one, 1 - alpha): the light comes in like a screen blend.

uniform sampler2D DiffuseSampler; // sharp outline: r figure, g hair
uniform sampler2D NearSampler;    // the outline blurred close to the body
uniform sampler2D WideSampler;    // blurred once more: the halo
uniform sampler2D FarSampler;     // blurred once more: the wide field

uniform vec2 OutSize;
uniform float Time;
uniform vec2 Anchor;       // the wearer's feet, pixels
uniform float Unit;        // pixels per block there
uniform vec2 Flow;         // where the light streams to on screen, unit length: up standing, behind a fast flier
uniform float Flight;      // 0 standing .. 1 fast flight
uniform float Ground;      // 1 standing on the ground
uniform float GroundSquash; // |look y|: 1 looking straight down, the body foreshortened to nothing
uniform float Quality;     // 0 low, 1 high
uniform float Strength;    // fade in up to ~0.6 while the form only shows, 1 while charging

// palette roles (silhouette_palettes.json): deep the field near the body, hair the field's far colour, veil the veil,
// tongue the tongues and halo, thread the white of threads and the outer line, sheen the cool light on the body's edge
uniform vec3 Deep;
uniform vec3 Veil;
uniform vec3 Tongue;
uniform vec3 Thread;
uniform vec3 Sheen;
uniform vec3 Hair;
uniform vec4 Tune;         // overall gain, rise speed (blocks/s), restlessness, front threads
uniform vec2 Shape;        // reach of the tongues along the stream (blocks), hair lit

in vec2 texCoord;
out vec4 fragColor;

// strengths and sizes shared by both forms (blocks where a size)
const float VEIL_A = 0.5;
const float TONGUE_A = 0.23;
const float THREAD_A = 0.85;
const float LINE_A = 0.97;
const float SHEEN_A = 0.9;
const float FIELD_A = 0.6;
const float FAR_PULL = 0.9;
const float VEIL_WIDTH = 0.21;
const float FIELD_SIDE = 0.82;
const float FIELD_RISE = 0.58;
const float TONGUES = 1.0;
const float FILAMENTS = 0.75;
const float SHELL_FLOOR = 0.28;
const float HAIR_PULL = 0.5;
const float NIGHT = 0.5;   // no light level reaches this pass: between day and night

// hash without sine, stable at large coordinates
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
// gradient noise 0..1 with quintic easing: no lattice lines
float gnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float va = dot(hash22(i) * 2.0 - 1.0, f);
    float vb = dot(hash22(i + vec2(1.0, 0.0)) * 2.0 - 1.0, f - vec2(1.0, 0.0));
    float vc = dot(hash22(i + vec2(0.0, 1.0)) * 2.0 - 1.0, f - vec2(0.0, 1.0));
    float vd = dot(hash22(i + vec2(1.0, 1.0)) * 2.0 - 1.0, f - vec2(1.0, 1.0));
    return clamp(0.5 + 0.75 * mix(mix(va, vb, u.x), mix(vc, vd, u.x), u.y), 0.0, 1.0);
}
// three octaves, 0..1
float fbm(vec2 p) {
    float s = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
        s += a * gnoise(p);
        p = p * 2.03 + vec2(17.1, 9.2);
        a *= 0.5;
    }
    return s / 0.875;
}

const vec2 RING[8] = vec2[8](vec2(1.0, 0.0), vec2(0.7071, 0.7071), vec2(0.0, 1.0), vec2(-0.7071, 0.7071),
                             vec2(-1.0, 0.0), vec2(-0.7071, -0.7071), vec2(0.0, -1.0), vec2(0.7071, -0.7071));

// Blurred coverage of a straight edge back to its signed distance (blocks, + outside): a Gaussian edge is close to a
// logistic curve, so the inverse is a log of the odds.
float edgeDistance(float b, float sigma) {
    float c = clamp(b, 0.004, 0.996);
    return sigma * log((1.0 - c) / c) / 1.702;
}

// The blur widths in blocks, from the spreads SilhouetteAura.drawOne sets (keep both in step): nine taps with weight
// exp(-i^2 / 8) are a Gaussian two taps wide; near is read at a quarter of the screen, wide at an eighth, far at a sixteenth,
// each blurred on top of the one before.
float sigmaNear() {
    return 8.0 * clamp(Unit * 0.019, 0.75, 6.0) / Unit;
}
float sigmaWide() {
    float own = 16.0 * clamp(Unit * 0.0071, 0.75, 12.0) / Unit;
    float n = sigmaNear();
    return sqrt(n * n + own * own);
}
float sigmaFar() {
    float own = 32.0 * clamp(Unit * 0.0096, 0.75, 12.0) / Unit;
    float w = sigmaWide();
    return sqrt(w * w + own * own);
}

// signed distance from both close fields: the near one is precise at the body, the halo carries further out
float outlineDistance(float near, float halo, float sn, float sw) {
    return mix(edgeDistance(halo, sw), edgeDistance(near, sn), smoothstep(0.005, 0.03, near));
}

// a thin crest where the noise crosses its middle
float crest(float n, float fineness) {
    return pow(1.0 - abs(2.0 * n - 1.0), fineness);
}

void main() {
    vec2 uv = texCoord;
    vec2 px = uv * OutSize;
    float ppb = max(Unit, 1.0);
    float sn = sigmaNear();
    float sw = sigmaWide();
    float sf = sigmaFar();

    // the stream ("up" from here on) and how much of it is already a tail
    vec2 up = normalize(Flow + vec2(0.0, 1e-5));
    vec2 side = vec2(up.y, -up.x);
    float trail = clamp(Flight * 0.85, 0.0, 1.0);
    float stretch = 1.0 + Flight;
    // the body along the stream on screen: shorter seen from above
    float H = max(1.8 * sqrt(max(1.0 - GroundSquash * GroundSquash, 0.0)), 0.5);
    vec2 centre = Anchor + up * (0.5 * H * ppb);
    vec2 w = vec2(dot(px - centre, side), dot(px - centre, up)) / ppb;
    float hp = dot(px - Anchor, up) / ppb;
    float t = Time;
    float rise = Time;

    // standing reads as on (1), charging as 1.35; below that the form fades in
    float s = clamp(Strength, 0.0, 1.0);
    float I = s < 0.6 ? s / 0.6 : 1.0 + (s - 0.6) / 0.4 * 0.35;
    float I1 = clamp(I, 0.0, 1.0);
    float charge = clamp((I - 1.0) / 0.35, 0.0, 1.0);
    float fadeIn = min(s / 0.55, 1.0);
    bool medium = Quality > 0.5;
    bool high = Quality > 0.5;
    float speed = Tune.y;
    float restless = Tune.z;
    float frontThreads = Tune.w;
    float hairLit = Shape.y;

    // breathing: +-10 % brightness and +-8 % height every ~2.7 s
    float breath = sin(6.2831853 * t / 2.7);
    float breathe = 1.0 + 0.10 * breath;
    float breatheH = 1.0 + 0.08 * breath;

    vec4 m = texture(DiffuseSampler, uv);
    vec4 bN = texture(NearSampler, uv);
    vec4 bH = texture(WideSampler, uv);
    float near = bN.r;
    float halo0 = bH.r;
    float wide = texture(FarSampler, uv).r;
    // eyes and mouth are holes in the mask far smaller than the near blur: inside them it stays high, at the true outline it
    // falls to a half. Closed, they count as body; without this the outside light rings eyes and mouth.
    float hole = smoothstep(0.58, 0.8, near);
    float cov = max(m.r, hole);
    float hairM = m.g * m.r;
    float outside = 1.0 - cov;

    float D = outlineDistance(near, halo0, sn, sw);

    // ---------------- a distance that walks with the stream: moving along it costs only part of the way, each column its own
    // part, so the outline is licked up into tongues of different lengths without a common flat top
    float reach = Shape.x * (0.35 + 0.65 * I) * breatheH * (1.0 + 0.20 * charge) * (0.5 + 0.5 * stretch + 0.5 * trail);
    float nRise = fbm(vec2(w.x * 4.0, t * 0.06));
    float cost = 0.6 * (0.45 + 1.10 * nRise) * (1.0 - 0.45 * trail);
    float De = max(D, 0.0);
    for (int k = 1; k <= 8; k++) {
        float lk = reach * float(k) / 8.0;
        vec2 uk = (px - up * (lk * ppb)) / OutSize;
        De = min(De, max(outlineDistance(texture(NearSampler, uk).r, texture(WideSampler, uk).r, sn, sw), 0.0) + cost * lk);
    }
    float L = VEIL_WIDTH * (0.45 + 0.55 * I) * (1.0 + 0.15 * charge);
    float nEnd = fbm(vec2(w.x * 1.7, w.y * 0.9 - t * 0.05));
    float end = min(0.45, (L * 1.6 + reach * 0.25) * (0.80 + 0.40 * nEnd));
    bool veilNear = !(De > end * 1.001);
    float spread = (pow(halo0, 1.5) * 0.12 + pow(wide, 1.35) * 0.70) * mix(0.30, 1.0, NIGHT) * TONGUE_A * 1.6;

    // each layer rises at its own pace: back slow, front a little faster
    float riseM = rise * speed;
    float riseB = rise * speed * 0.62;
    float riseF = rise * speed * 1.35;
    float drift = t * (0.10 + 0.14 * restless);
    vec2 q = vec2(w.x, w.y - De * 1.8);
    vec2 qt = q;
    if (veilNear) {
        vec2 bend = vec2(fbm(q * vec2(1.6, 0.9) + vec2(0.0, -riseM * 0.35 + drift)),
                         fbm(q * vec2(1.6, 0.9) + vec2(5.2, -riseM * 0.35 - drift))) - 0.5;
        qt = q + bend * vec2(0.20, 0.10);
    }

    // ================ middle
    // the veil: liquid light in standing streaks, hugging the outline, the background showing through
    float fade = pow(1.0 - smoothstep(0.0, end, De), 1.8);
    float veil = 0.0, veilTint = 0.0;
    if (veilNear) {
        float streak = fbm(qt * vec2(13.0, 1.05) + vec2(0.0, -riseM * 1.15));
        veil = exp(-De / max(L * 0.40, 0.004)) * max(0.50 + 0.30 * fbm(qt * vec2(3.0, 1.2) + vec2(0.0, -riseM)) + 0.55 * (streak - 0.5), 0.0) * fade;
        veilTint = smoothstep(0.45, 0.85, streak) * 0.6;
    }
    float halo = pow(smoothstep(0.03, 0.65, halo0), 1.6) * fade;
    // the tongues: thin bright strands born at the edge, rising, forming and fading
    float life = 0.5, strand = 0.0, broad = 0.0;
    if (veilNear) {
        life = smoothstep(0.32, 0.68, fbm(qt * vec2(2.4, 0.7) + vec2(0.0, -riseM * 0.8 + drift * 1.5)));
        float nm = fbm(qt * vec2(7.5, 1.7) + vec2(0.0, -riseM));
        strand = crest(nm, 8.0);
        broad = smoothstep(0.58, 0.88, nm);
    }
    float band = pow(1.0 - smoothstep(0.0, min(end, L * 1.35 * (0.75 + 0.5 * nRise)), De), 1.8);
    // light rises from the hair tips: the blurred hair read a little below
    float hairBelow = max(bN.g, max(texture(NearSampler, (px - up * (0.10 * ppb)) / OutSize).g * 0.85,
                                    texture(WideSampler, (px - up * (0.24 * ppb)) / OutSize).g * 0.65));
    float fromHair = smoothstep(0.05, 0.45, hairBelow) * hairLit;
    float tongues = strand * life * band * TONGUES * (1.0 + HAIR_PULL * fromHair);
    float tongueWide = broad * life * band * 0.20 * (1.0 + 0.4 * fromHair);
    // loose filaments: thin curls further out, sparse
    float filaments = 0.0;
    if (medium && veilNear) {
        vec2 qf = qt * vec2(10.0, 4.0) + vec2(0.0, -riseM * 1.4);
        qf += (vec2(fbm(qf * 0.35 + drift), fbm(qf * 0.35 + 7.3 - drift)) - 0.5) * 2.2;
        float sparse = smoothstep(0.52, 0.70, fbm(qt * vec2(3.5, 1.4) + vec2(13.0, -riseM * 0.9)));
        filaments = crest(fbm(qf), 14.0) * sparse * fade * smoothstep(0.0, L * 0.5, De) * FILAMENTS;
    }

    // ================ back: the wide field, a soft patch around the body that rises above each part of it
    float fieldLight = 0.0;
    float fieldStreaks = 0.0;
    float farMix = 0.0;
    float lit = 0.15 + 0.85 * smoothstep(0.30, 1.0, I);
    {
        float nCol = fbm(vec2(w.x * 4.2, rise * 0.05));
        float riseStand = FIELD_RISE * (0.40 + 0.60 * I) * breatheH * (1.0 + 0.30 * charge) * (0.25 + 1.60 * nCol * nCol);
        float riseTrail = 1.25 * stretch * (0.70 + 0.60 * nCol);
        float colH = mix(riseStand, riseTrail, trail);
        float column = wide;
        for (int k = 1; k <= 6; k++) {
            float fk = float(k) / 6.0;
            column = max(column, texture(FarSampler, (px - up * (colH * fk * ppb)) / OutSize).r * pow(1.0 - fk, 1.25));
        }
        float DV = max(edgeDistance(column, sf), 0.0);
        // the field's rim is no line: it rises with the light in bulges, narrow at legs and feet, open from the shoulders up
        float nRim = fbm(vec2(w.x * 3.0, w.y * 2.8 - riseB * 1.1));
        float open = mix(0.62 + 0.38 * smoothstep(0.10, 0.62, hp / H), 1.0, trail);
        float endV = FIELD_SIDE * (0.40 + 0.60 * I) * (1.0 + 0.25 * charge) * (0.40 + 1.20 * nRim) * open * (1.0 - 0.10 * trail);
        float fieldBase = pow(1.0 - smoothstep(0.0, endV * 0.72, DV), 1.25);
        bool fieldNear = !(DV > endV * 1.3 * 1.001);
        if (fieldNear || veilNear || spread > 0.0) {
            float sway = fbm(vec2(w.x * 0.9, w.y * 0.45) + vec2(3.0, -riseB * 0.3 + t * 0.02)) - 0.5;
            vec2 qb = vec2(w.x + sway * 0.30, w.y - DV * 0.8);
            float patches = fbm(qb * vec2(2.0, 0.75) + vec2(0.0, -riseB * 0.7));
            if (fieldNear) {
                float nThread = fbm(vec2(w.x * 9.0, w.y * 0.35 - riseB * 0.3));
                float fieldThreads = pow(1.0 - smoothstep(0.0, endV * (0.70 + 0.60 * nThread), DV), 1.1);
                float streakB = fbm(qb * vec2(6.5, 0.50) + vec2(0.0, -riseB));
                float streakB2 = high ? fbm(qb * vec2(14.0, 0.85) + vec2(7.0, -riseB * 1.25)) : 0.5;
                // close to the body the middle rules; the field grows behind it
                float shell = SHELL_FLOOR + (1.0 - SHELL_FLOOR) * smoothstep(0.03, 0.26, DV);
                fieldLight = fieldBase * shell * (0.22 + 0.70 * smoothstep(0.30, 0.80, patches)) * lit;
                fieldStreaks = fieldThreads * shell * (crest(streakB, 3.0) * 0.65 + crest(streakB2, 7.0) * 0.55)
                             * (0.40 + 0.60 * smoothstep(0.30, 0.75, patches)) * lit;
            }
            // the colour leans to the far one away from the body, above the shoulders and with the noise
            float above = smoothstep(0.55, 1.30, hp / H) * (1.0 - trail);
            farMix = clamp(0.80 * DV / max(endV, 0.01) + 0.15 * above + 0.50 * (patches - 0.5), 0.0, 1.0);
        }
    }
    vec3 fieldColour = mix(Deep, Hair, farMix * FAR_PULL);

    // ================ front: fine white threads crossing the body's edge, and the feet in the light
    float Din = max(-D, 0.0);
    float feet = (1.0 - smoothstep(0.06, 0.38, hp)) * step(-0.25, hp) * Ground;
    vec2 qfr = vec2(w.x, w.y - abs(D) * 1.2);
    float tf = fbm(qfr * vec2(1.8, 0.9) + vec2(9.1, -riseF * 0.35 + drift)) - 0.5;
    vec2 qfrt = qfr + vec2(tf * 0.18, 0.0);
    float nfr = fbm(qfrt * vec2(10.0, 1.4) + vec2(3.0, -riseF));
    float lifeF = smoothstep(0.42, 0.72, fbm(qfrt * vec2(2.8, 0.8) + vec2(5.0, -riseF * 0.8 + drift)));
    float bandF = exp(-abs(D) / max(mix(L * 0.40, 0.06, cov), 0.004));
    float front = (crest(nfr, 10.0) * lifeF * bandF * (0.95 * cov * (1.0 - hole) + 0.45 * outside)
                + (crest(nfr, 6.0) * 0.6 * lifeF + tongueWide * 1.5) * feet * cov) * frontThreads;

    // ================ the body lit: the thin line outside, the crisp rim inside (one or two pixels), the cool edge light
    float r = clamp(Unit * 0.01, 1.0, 2.6);
    float rd = max(r * 0.5, 0.75);
    float grown = 0.0;
    float shrunk = 1.0;
    if (cov < 1.0) for (int i = 0; i < 8; i++) grown = max(grown, textureLod(DiffuseSampler, (px + RING[i] * r) / OutSize, 0.0).r);
    if (cov > 0.0) for (int i = 0; i < 8; i++) shrunk = min(shrunk, textureLod(DiffuseSampler, (px + RING[i] * rd) / OutSize, 0.0).r);
    float on = 0.30 + 0.70 * I1;
    float glow = breathe * (1.0 + 0.25 * charge);
    float line = grown * outside * LINE_A * (0.55 + 0.45 * I1) * (1.0 + 0.04 * breath);
    // the face holes are closed: no rim around eyes and mouth
    float rim = (1.0 - shrunk) * m.r * (1.0 - hole);
    float edgeLight = exp(-Din / max(L * 0.45, 0.004)) * 0.40;
    float edgeTone = exp(-Din / 0.10);
    float onHair = hairM * hairLit;
    vec3 bodyLight = (Thread * rim * 0.70
                    + Sheen * edgeLight * 0.85 * SHEEN_A * cov
                    + mix(Sheen, Thread, 0.5) * edgeTone * 0.12 * cov) * on * breathe * (1.0 - 0.70 * onHair);
    // the hair: its rim tinted blue-violet and a light glow around it
    vec3 hairRim = mix(Sheen, Hair, 0.45);
    vec3 hairLight = hairRim * 0.85 * (1.0 - shrunk) * (1.0 - hole) * onHair * on * breathe;
    float hairBloom = pow(bH.g, 1.3) * 0.16 + pow(bN.g, 1.5) * 0.10;
    vec3 hairGlow = mix(Tongue, hairRim, 0.35) * hairBloom * outside * hairLit * on * breathe * mix(0.6, 1.0, NIGHT);

    // ================ colours, added
    vec3 veilColour = mix(Veil, Tongue, veilTint);
    veilColour = mix(veilColour, fieldColour, 0.35 * smoothstep(0.45, 1.0, De / max(end, 0.01)));
    float dayK = mix(0.62, 1.0, NIGHT);
    vec3 emVeil = veilColour * max(veil, 0.0) * VEIL_A * outside * on * glow * dayK;
    vec3 emTongues = (mix(Tongue, Thread, 0.55) * tongues * 0.95 + Tongue * tongueWide) * outside * on * glow;
    vec3 emFil = mix(Tongue, Thread, 0.6) * filaments * THREAD_A * outside * on * glow;
    vec3 emHalo = mix(Veil, Tongue, 0.4) * halo * outside * TONGUE_A * on * glow * dayK;
    vec3 emField = (fieldColour * fieldLight + mix(fieldColour, Tongue, 0.40) * fieldStreaks) * FIELD_A * 1.7 * outside
                 * mix(0.42, 1.0, NIGHT) * glow;
    vec3 emFront = mix(Tongue, Thread, 0.75) * front * on * glow;
    vec3 emSpread = mix(fieldColour, Tongue, 0.5) * spread * (outside + 0.25 * cov) * on * breathe;
    vec3 emis = (emField + emSpread + emVeil + emTongues + emFil + emHalo + emFront + Thread * line + bodyLight + hairLight + hairGlow)
              * Tune.x;
    // a knee: bright, never a flat white sheet
    float peak = max(emis.r, max(emis.g, emis.b));
    if (peak > 0.90) emis *= (0.90 + 0.45 * (1.0 - exp(-(peak - 0.90) * 2.2))) / peak;
    // a faint cool cover over bright ground: veil and field tint a little
    float cover = clamp((max(veil, 0.0) * 0.16 * VEIL_A * on + fieldLight * 0.20 * FIELD_A * (1.0 - NIGHT)) * outside, 0.0, 1.0);
    // dither against banding in 8-bit gradients
    float dither = (hash12(px + fract(t * 7.13) * 91.7) - 0.5) / 255.0;
    emis = max(emis + dither * step(0.004, emis.r + emis.g + emis.b), 0.0);
    // screen-like: adds in the dark, the picture gives way over bright ground instead of burning out
    float screenA = clamp(max(emis.r, max(emis.g, emis.b)), 0.0, 1.0) * 0.9;
    float alpha = 1.0 - (1.0 - cover) * (1.0 - screenA);
    vec4 result = vec4(emis, clamp(alpha, 0.0, 1.0)) * fadeIn;
    // a broken value draws nothing instead of blackening the pixel
    if (any(isnan(result)) || any(isinf(result))) {
        result = vec4(0.0);
    }
    fragColor = result;
}
