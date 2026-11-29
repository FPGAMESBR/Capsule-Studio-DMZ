#version 150

// Lane au_3d: the loose parts of a 3D aura, drawn as strips (client/au3d/VolumeAuras, added light):
//   v 0..1  a flame tongue - a teardrop of fire, root at 0, tip at 1, a white-hot middle, flickering;
//   v 2..3  a lightning arc - a white core in a glow of its colour (Steady 1: no strobe, the Hide Lightning Flashes option).
// Tested against the world's depths (DepthSampler, copied by VfxDraw): what stands before a strip hides it, and it fades softly
// where it meets something instead of being cut along a line. Helper names carry the au3d prefix (integrated graphics refuse
// helpers named after GLSL built-ins).

uniform sampler2D DepthSampler;
uniform mat4 ProjInv;
uniform vec4 Scene;
uniform float Time;
uniform float Steady;

in vec2 stripUv;
in vec4 stripColour;
in vec3 stripView;

out vec4 fragColor;

float au3dWorldDepth(ivec2 texel) {
    texel = clamp(texel, ivec2(0), textureSize(DepthSampler, 0) - 1);
    float depth = dot(floor(texelFetch(DepthSampler, texel, 0).rgb * 255.0 + 0.5), vec3(65536.0, 256.0, 1.0)) / 16777215.0;
    if (depth > 0.9999995) {
        return 1.0e6;
    }
    vec2 ndc = (vec2(texel) + 0.5) * Scene.xy * 2.0 - 1.0;
    vec4 p = ProjInv * vec4(ndc, depth * 2.0 - 1.0, 1.0);
    return -p.z / p.w;
}

float au3dHash1(float n) {
    return fract(sin(n * 12.9898) * 43758.5453);
}

void main() {
    float mine = -stripView.z;
    float soft = 1.0;
    if (Scene.w > 0.5) {
        float world = au3dWorldDepth(ivec2(gl_FragCoord.xy));
        if (world < mine - 0.02) {
            discard;
        }
        soft = smoothstep(0.0, 0.12, world - mine);
    }
    // never before the eye
    soft *= smoothstep(0.25, 0.9, mine);
    float across = abs(stripUv.x - 0.5) * 2.0;
    vec3 colour = stripColour.rgb;
    float a = stripColour.a;
    if (stripUv.y < 1.5) {
        float y = clamp(stripUv.y, 0.0, 1.0);
        // a teardrop: full at a third of its length, a point at the tip, a soft root
        float wide = pow(sin(3.14159265 * clamp(y * 0.85 + 0.08, 0.0, 1.0)), 0.7) * (1.0 - 0.55 * y);
        float shape = 1.0 - smoothstep(wide * 0.45, wide, across);
        float hot = 1.0 - smoothstep(0.0, wide * 0.5, across);
        float flick = 0.82 + 0.18 * sin(Time * 31.0 + stripColour.r * 40.0 + y * 9.0);
        vec3 c = mix(colour, vec3(1.0), hot * 0.55 * (1.0 - y));
        float alpha = shape * a * flick * soft;
        if (alpha < 0.004) {
            discard;
        }
        fragColor = vec4(c, alpha);
    } else {
        float core = exp(-across * across * 70.0);
        float glow = exp(-across * across * 5.0) * 0.55;
        float strobe = mix(0.55 + 0.45 * step(0.35, au3dHash1(floor(Time * 24.0) + stripColour.g * 17.0)), 0.8, clamp(Steady, 0.0, 1.0));
        vec3 c = mix(colour, vec3(1.0), core);
        float alpha = (core + glow) * a * strobe * soft;
        if (alpha < 0.004) {
            discard;
        }
        fragColor = vec4(c, alpha);
    }
}
