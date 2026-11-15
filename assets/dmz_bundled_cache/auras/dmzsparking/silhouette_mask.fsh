#version 150

// The mask: the flag colour (red the figure, green its hair) wherever the figure's own texture is solid, so hair tips and
// cut-out skin layers keep their shape instead of filling their boxes.
uniform sampler2D Sampler0;

in vec2 texCoord0;
in vec4 vertexColor;

out vec4 fragColor;

void main() {
    float a = texture(Sampler0, texCoord0).a * vertexColor.a;
    if (a < 0.1) {
        discard;
    }
    fragColor = vec4(vertexColor.rgb, 1.0);
}
