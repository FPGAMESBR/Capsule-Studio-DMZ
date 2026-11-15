#version 150

// A full-screen quad in pixels; the texture coordinate is the pixel over the target's size.
// Depth places the quad: the shrink and blur passes ignore it, the final pass sits at the wearer's front so the hardware depth
// test hides the aura wherever something stands before the figure.
in vec3 Position;

uniform mat4 ProjMat;
uniform vec2 OutSize;
uniform float Depth;

out vec2 texCoord;

void main() {
    vec4 placed = ProjMat * vec4(Position.xy, 0.0, 1.0);
    gl_Position = vec4(placed.xy, Depth, 1.0);
    texCoord = Position.xy / OutSize;
}
