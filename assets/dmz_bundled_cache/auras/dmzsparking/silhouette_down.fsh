#version 150

// Halves or quarters the outline. Four filtered taps a quarter output texel off the centre cover
// the footprint of one output texel at 2:1 and at 4:1 alike.
uniform sampler2D DiffuseSampler;
uniform vec2 OutSize;

in vec2 texCoord;
out vec4 fragColor;

void main() {
    vec2 o = 0.25 / OutSize;
    fragColor = 0.25 * (texture(DiffuseSampler, texCoord + vec2(-o.x, -o.y))
                      + texture(DiffuseSampler, texCoord + vec2( o.x, -o.y))
                      + texture(DiffuseSampler, texCoord + vec2(-o.x,  o.y))
                      + texture(DiffuseSampler, texCoord + vec2( o.x,  o.y)));
}
