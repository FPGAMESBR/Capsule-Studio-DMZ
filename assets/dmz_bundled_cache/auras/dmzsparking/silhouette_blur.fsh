#version 150

// One direction of a separable blur: nine taps, Spread texels apart, Gaussian weights two taps wide.
// Spread follows the wearer's size on screen, so the glow keeps its width in blocks at any distance.
uniform sampler2D DiffuseSampler;
uniform vec2 InSize;
uniform vec2 Direction;
uniform float Spread;

in vec2 texCoord;
out vec4 fragColor;

void main() {
    vec2 stepUv = Direction * Spread / InSize;
    vec4 sum = texture(DiffuseSampler, texCoord);
    float total = 1.0;
    for (int i = 1; i <= 4; i++) {
        float w = exp(-float(i * i) / 8.0);
        sum += w * (texture(DiffuseSampler, texCoord + stepUv * float(i))
                  + texture(DiffuseSampler, texCoord - stepUv * float(i)));
        total += 2.0 * w;
    }
    fragColor = sum / total;
}
