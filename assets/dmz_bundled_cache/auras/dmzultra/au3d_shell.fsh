#version 150

// Lane au_3d: one shell of a 3D aura, lit (client/au3d/VolumeAuras). A shell is a skin: it shines where the eye runs along it (its
// rim) and is thin where the eye looks through it, so a body of several shells turning against each other reads round from every
// side. Bands of fire climb it, streaks of light run up it, and its crown tears into tongues (Kind.x: flame, smooth - laid down and
// still, wisp - the crown peels away, smoke - a dark body whose light is its ember rim, storm - a flame that flickers hard).
//
// THE FIGHTER STAYS A FIGHTER, AND THE FIRE STAYS 3D. The world's depths (DepthSampler, copied by VfxDraw; ProjInv; Scene.w 1 while
// they are there) say what stands on this pixel: a shell behind it is hidden (the body hides the fire behind it, as any solid
// thing does); a shell before the fighter's own body stays a translucent layer (Body.z, about 0.4: never the old 7 % veil) so the
// fire passes in front of the body and behind it; and where a shell passes close before what stands there - the body, the ground
// - it glows (Look.w): the inner glow that hugs the silhouette. Body: x the body's radius, y its height. Look: x strength, y the rim
// colour's share (EdgeColor), z how much of what is behind it the fire hides (Cover), w the hugging glow. Burst.x > 0: the shock
// shell of a transformation, all rim. Drawn premultiplied: light added, with a little cover. Helper names carry the au3d prefix.

uniform sampler2D Sampler0;
uniform sampler2D DepthSampler;
uniform mat4 ProjInv;
uniform vec4 Scene;
uniform float Time;
uniform vec3 Centre;
uniform vec3 Up;
uniform vec2 Size;
uniform vec4 Shell;
uniform vec4 Kind;
uniform vec4 Burst;
uniform vec4 Body;
uniform vec4 Look;
uniform float Wild;
uniform vec3 Skin;
uniform vec3 Inner;
uniform vec3 Core;
uniform vec3 EdgeColor;

in vec3 shellView;
in vec3 shellNormal;
in vec2 shellLathe;
in float shellUp;

out vec4 fragColor;

float au3dN3(vec3 x) {
    vec3 p = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    vec2 at = (p.xy + vec2(37.0, 17.0) * p.z) + f.xy;
    vec2 rg = textureLod(Sampler0, (at + 0.5) / 256.0, 0.0).rg;
    return mix(rg.x, rg.y, f.z);
}

float au3dDepthAt(ivec2 texel) {
    texel = clamp(texel, ivec2(0), textureSize(DepthSampler, 0) - 1);
    return dot(floor(texelFetch(DepthSampler, texel, 0).rgb * 255.0 + 0.5), vec3(65536.0, 256.0, 1.0)) / 16777215.0;
}

void main() {
    vec3 eye = normalize(-shellView);
    vec3 nn = normalize(shellNormal);
    float rim = 1.0 - abs(dot(eye, nn));
    float mine = -shellView.z;
    float kind = Kind.x;
    float smoothness = kind > 0.5 && kind < 1.5 ? 1.0 : 0.0;
    float wisp = kind > 1.5 && kind < 2.5 ? 1.0 : 0.0;
    float smoke = kind > 2.5 && kind < 3.5 ? 1.0 : 0.0;
    float storm = kind > 3.5 ? 1.0 : 0.0;
    float a = shellLathe.x * 6.2831853 + Shell.y;
    float ca = cos(a);
    float sa = sin(a);
    float u = shellUp;
    float t = Time * Kind.z;

    float band = au3dN3(vec3(ca * 2.2 + Shell.z, u * 3.0 - t * 1.9, sa * 2.2 - Shell.z));
    float fine = au3dN3(vec3(ca * 6.0 - Shell.z, u * 7.0 - t * 4.1, sa * 6.0 + Shell.z));
    float streaks = pow(au3dN3(vec3(ca * 9.0 + Shell.z * 1.3, u * 1.6 - t * 3.6, sa * 9.0)), 2.2) * mix(2.4, 3.2, smoothness);

    float alpha;
    vec3 colour;
    if (Burst.x > 0.0) {
        alpha = Burst.x * (0.08 + 0.92 * pow(rim, 2.2)) * (0.55 + 0.6 * band);
        colour = mix(Skin, Core, 0.55 + 0.45 * rim);
    } else {
        // the crown tears: near the top only the strongest bands live on, so its edge is tongues breaking loose
        float gate = 0.06 + mix(0.6, 0.26, smoothness) * pow(clamp(u, 0.0, 1.0), 1.2);
        float alive = smoothstep(gate - 0.12, gate + 0.06, band * 0.55 + fine * 0.45);
        if (wisp > 0.5) {
            // the crown peels: bands climbing faster than the fire cut it into wisps
            float peel = au3dN3(vec3(ca * 2.3 + Shell.z, u * 4.0 - t * 3.4, sa * 2.3));
            alive *= mix(1.0, smoothstep(0.38, 0.6, peel), smoothstep(0.4, 0.85, u));
        }
        float fade = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.8, 1.0, u));
        float skin = 0.1 + 0.9 * pow(rim, mix(1.6, 2.4, smoothness));
        alpha = Look.x * skin * (0.5 + streaks) * alive * fade;
        float hot = clamp(streaks * 0.45 + exp(-u * 7.0) * 0.6, 0.0, 1.0);
        colour = mix(Inner, Skin, smoothstep(0.15, 0.8, rim));
        colour = mix(colour, Core, hot * mix(0.7, 0.5, smoke));
        colour = mix(colour, EdgeColor, clamp(Look.y, 0.0, 1.0) * rim * rim);
        if (storm > 0.5) {
            alpha *= 0.85 + 0.3 * step(0.5, fract(sin(floor(Time * 18.0) + Shell.z) * 43758.5453));
        }
    }

    float glow = 0.0;
    if (Scene.w > 0.5) {
        ivec2 texel = ivec2(gl_FragCoord.xy);
        float depth = au3dDepthAt(texel);
        bool sky = depth > 0.9999995;
        vec2 ndc = (vec2(texel) + 0.5) * Scene.xy * 2.0 - 1.0;
        vec4 backProj = ProjInv * vec4(ndc, depth * 2.0 - 1.0, 1.0);
        vec3 there = backProj.xyz / backProj.w;
        float world = sky ? 1.0e6 : -there.z;
        if (world < mine - 0.03) {
            discard;
        }
        float gap = world - mine;
        if (!sky) {
            // is what stands on this pixel the fighter's own body?
            vec3 rel = there - Centre;
            float h = dot(rel, Up);
            float side = length(rel - Up * h);
            float onBody = (1.0 - smoothstep(Body.x * 0.9, Body.x * 1.6, side)) * smoothstep(0.02, 0.15, h) * (1.0 - smoothstep(Body.y, Body.y * 1.12, h));
            alpha *= mix(1.0, Body.z, onBody);
            // the inner glow hugging what the shell passes close before: strongest on the body, a trace on the ground
            glow = exp(-gap * 9.0) * Look.w * (0.25 + 0.75 * onBody) * (Burst.x > 0.0 ? 0.0 : 1.0) * Look.x;
        }
        alpha *= smoothstep(0.0, 0.05, gap);
    }
    // a camera pushed into the fire is not blinded by it
    float closeness = smoothstep(0.35, 1.2, mine);
    alpha *= closeness;
    glow *= closeness;
    if (alpha + glow < 0.003) {
        discard;
    }
    vec3 light;
    float cover;
    if (smoke > 0.5) {
        // a black body: its colour covers what is behind it, its light is the ember rim
        float ember = pow(rim, 3.0) * 1.3 + streaks * 0.25;
        light = Skin * alpha * 0.5 + Core * (ember * alpha + glow);
        cover = clamp(alpha * 1.6, 0.0, 0.92);
    } else {
        light = colour * alpha + mix(Skin, Core, 0.6) * glow;
        cover = clamp(alpha * Look.z, 0.0, 0.9);
    }
    fragColor = vec4(light, cover);
}
