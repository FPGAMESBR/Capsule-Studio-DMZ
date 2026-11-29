#version 150

// Lane au_3d: a strip of the 3D aura (a flame tongue, a lightning arc), its corners already in view space (VfxDraw.strip).

in vec3 Position;
in vec2 UV0;
in vec4 Color;

uniform mat4 ModelViewMat;
uniform mat4 ProjMat;

out vec2 stripUv;
out vec4 stripColour;
out vec3 stripView;

void main() {
    vec4 seen = ModelViewMat * vec4(Position, 1.0);
    gl_Position = ProjMat * seen;
    stripUv = UV0;
    stripColour = Color;
    stripView = seen.xyz;
}
