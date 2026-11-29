#version 150

// Lane au_3d: one shell of a 3D aura (client/au3d/VolumeAuras). The mesh is a unit lathe kept in a vertex buffer (Position: cos a,
// v, sin a; UV0: a / 2pi, v) and is laid round the fighter here, every frame, so no vertex is ever rebuilt on the processor:
//  - every column of the lathe climbs to a crown height of its own (noise round the body, turning slowly): a crown of tongues;
//  - the skin billows out and in with noise that climbs faster than the fire, and licks stand off it in the upper part;
//  - the whole shell turns (Shell.y) at its own rate, against the shells beside it, and leans along a flight (Lean);
//  - Burst: the same mesh as a sphere round the body that swells out as a form is taken (the shock shell).
// Centre, Up, East, Lean are in view space (the fighter's feet, the world's up and east). Size: radius, height. Shell: x the share of
// the radius, y the turn now (radians), z a seed, w the shell's number. Kind: x 0 flame / 1 smooth / 2 wisp / 3 smoke / 4 storm, y the
// tongues, z how fast it climbs, w how far it billows. Burst: x amount (0: a fire shell), y radius, z the height of its middle.
// Helper names carry the au3d prefix (integrated graphics refuse helpers named after GLSL built-ins).

in vec3 Position;
in vec2 UV0;

uniform mat4 ModelViewMat;
uniform mat4 ProjMat;
uniform float Time;
uniform vec3 Centre;
uniform vec3 Up;
uniform vec3 East;
uniform vec3 Lean;
uniform vec2 Size;
uniform vec4 Shell;
uniform vec4 Kind;
uniform vec4 Burst;
uniform float Wild;

out vec3 shellView;
out vec3 shellNormal;
out vec2 shellLathe;
out float shellUp;

float au3dHash3(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float au3dValue(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float a = mix(au3dHash3(i), au3dHash3(i + vec3(1.0, 0.0, 0.0)), f.x);
    float b = mix(au3dHash3(i + vec3(0.0, 1.0, 0.0)), au3dHash3(i + vec3(1.0, 1.0, 0.0)), f.x);
    float c = mix(au3dHash3(i + vec3(0.0, 0.0, 1.0)), au3dHash3(i + vec3(1.0, 0.0, 1.0)), f.x);
    float d = mix(au3dHash3(i + vec3(0.0, 1.0, 1.0)), au3dHash3(i + vec3(1.0, 1.0, 1.0)), f.x);
    return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
}

void main() {
    float a = UV0.x * 6.2831853;
    float v = clamp(UV0.y, 0.0, 1.0);
    vec3 north = cross(East, Up);
    vec3 radial = East * cos(a) + north * sin(a);
    float seed = Shell.z;
    float t = Time * Kind.z;
    vec3 p;
    vec3 n;
    if (Burst.x > 0.0) {
        float phi = v * 3.14159265;
        float wobble = 1.0 + 0.1 * (au3dValue(vec3(cos(a) * 3.0 + seed, phi * 2.0 - Time * 3.0, sin(a) * 3.0)) - 0.5);
        n = radial * sin(phi) - Up * cos(phi);
        p = Centre + Up * Burst.z + n * (Burst.y * wobble);
    } else {
        float smoothness = Kind.x > 0.5 && Kind.x < 1.5 ? 1.0 : 0.0;
        float wisp = Kind.x > 1.5 && Kind.x < 2.5 ? 1.0 : 0.0;
        float turned = a + Shell.y;
        float ca = cos(turned);
        float sa = sin(turned);
        float many = 1.1 + 0.6 * Kind.y;
        float crown = au3dValue(vec3(ca * many + seed, sa * many - seed, t * 0.45 + Shell.w * 3.1));
        float top = mix(0.62 + 0.62 * crown, 0.86 + 0.24 * crown, smoothness);
        float height = Size.y * top;
        float foot = 0.55 + 0.45 * smoothstep(0.0, 0.3, v);
        float profile = 1.15 * foot * pow(1.0 - v, mix(0.6, 0.42, wisp));
        float y = v * height;
        float bill = au3dValue(vec3(ca * 1.4 + seed, y * 0.9 - t * 1.6, sa * 1.4 - seed)) - 0.5;
        float lickAround = 3.2 + 2.0 * Kind.y;
        float lick = au3dValue(vec3(ca * lickAround, y * 1.3 - t * 3.2, sa * lickAround + seed)) - 0.5;
        float calmed = mix(1.0, 0.25, smoothness);
        float r = Size.x * Shell.x * (profile * (1.0 + bill * Kind.w * (0.6 + Wild))
            + abs(lick) * 0.35 * (0.4 + Wild) * calmed * smoothstep(0.15, 0.8, v));
        float bend = pow(clamp(y / max(Size.y, 0.01), 0.0, 1.4), 1.5) * Size.y;
        p = Centre + radial * r + Up * y + Lean * bend;
        // the skin faces out and a little up, as much as it narrows
        n = normalize(radial * max(height, 0.1) + Up * (Size.x * Shell.x * 0.7));
    }
    vec4 seen = ModelViewMat * vec4(p, 1.0);
    gl_Position = ProjMat * seen;
    shellView = seen.xyz;
    shellNormal = mat3(ModelViewMat) * n;
    shellLathe = UV0;
    shellUp = v;
}
