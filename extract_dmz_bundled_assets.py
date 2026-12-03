# -*- coding: utf-8 -*-
"""Extrator e construtor do cache de assets embutidos do Capsule Studio (Etapa 0).

Extrai dos 8 arquivos .jar de referência em `_referencia_dmz/`:
1. Cabelos reais (`hairs/*.geo.json`):
   - Decodifica os presets binários Base62/Base64 + Zlib + NBT de `HairPresets.class`
     (`dragonminez-2.2.1.jar`) em geometrias Bedrock/GeckoLib `.geo.json` (`base.geo.json`,
     `ssj.geo.json`, `ssj2.geo.json`, `ssj3.geo.json`, `ssj3_long.geo.json`, `ssj4.geo.json`,
     `preset_01.geo.json`..`preset_28.geo.json`).
   - Extrai também `form_parts*.geo.json` e `accesories.geo.json`.
2. Corpos reais das raças (`bodies/*.geo.json`) de `dragonminez` e `dmzultra`.
3. Skins e Overlays faciais/corporais (`skins/`, `overlays/`) das raças.
4. As 3 Auras reais (`auras/dragonminez/`, `auras/dmzultra/`, `auras/dmzsparking/`):
   texturas, modelos `.geo.json`, definições `.json` e shaders.
5. `asset_manifest.json`: manifesto completo indexado para o motor 3D e UI.
"""

from __future__ import annotations

import base64
import json
import math
import re
import struct
import zlib
import zipfile
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


BASE_DIR = Path(__file__).resolve().parent
REF_DIR = BASE_DIR / "_referencia_dmz"
CACHE_DIR = BASE_DIR / "assets" / "dmz_bundled_cache"
LIVE_MODPACK_MODS_DIR = (
    Path.home()
    / "curseforge"
    / "minecraft"
    / "Instances"
    / "Dragon Mine Z - Lite Definitive Edition"
    / "mods"
)


def _discover_mod_search_dirs() -> List[Path]:
    """Retorna todos os diretórios de mods candidatos (referência local + instâncias CurseForge DMZ)."""
    dirs: List[Path] = [
        REF_DIR / "mods",
        REF_DIR / "mods" / "principais",
        LIVE_MODPACK_MODS_DIR,
    ]
    cf_root = Path.home() / "curseforge" / "minecraft" / "Instances"
    if cf_root.is_dir():
        try:
            for inst in sorted(cf_root.iterdir()):
                if inst.is_dir() and "dragon mine z" in inst.name.lower():
                    mdir = inst / "mods"
                    if mdir.is_dir() and mdir not in dirs:
                        dirs.append(mdir)
        except OSError:
            pass
    return dirs


def _jar_semver_key(jar_path: Path) -> Tuple[Tuple[int, ...], str]:
    """Chave de ordenação por versão numérica extraída do nome do JAR (ex.: 0.7.0 > 0.6.2)."""
    nums = tuple(int(m) for m in re.findall(r"\d+", jar_path.stem))
    return (nums, jar_path.name.lower())


def _resolve_mod_jar(prefix: str, fallback_name: str) -> Path:
    """Localiza o .jar mais recente do mod entre `_referencia_dmz/mods/` e instâncias live do CurseForge."""
    search_dirs = _discover_mod_search_dirs()
    candidates: List[Path] = []
    for folder in search_dirs:
        if folder.is_dir():
            for match in folder.glob(f"{prefix}*.jar"):
                if match.is_file():
                    candidates.append(match)
    if candidates:
        candidates.sort(key=_jar_semver_key)
        return candidates[-1]
    for folder in search_dirs:
        exact_ref = folder / fallback_name
        if exact_ref.is_file():
            return exact_ref
    return (REF_DIR / "mods") / fallback_name

BASE62_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

# Posições base na cabeça (em unidades de modelo 1/16, relativas ao pivô da cabeça [0, 24, 0])
COL_X = [-3.0, -1.0, 1.0, 3.0]
ROW_Z = [-3.0, -1.0, 1.0, 3.0]
ROW_Y = [0.0, -1.5, -3.0, -4.5]

FACE_META = {
    "F": {"ordinal": 0, "base_rot": (-90.0, 0.0, 0.0)},
    "B": {"ordinal": 1, "base_rot": (90.0, 0.0, 0.0)},
    "L": {"ordinal": 2, "base_rot": (0.0, 0.0, 90.0)},
    "R": {"ordinal": 3, "base_rot": (0.0, 0.0, -90.0)},
    "T": {"ordinal": 4, "base_rot": (0.0, 0.0, 0.0)},
}


def decode_base62(text: str) -> bytes:
    """Decodifica string Base62 (formato DMZ_v1:) para bytes brutos."""
    value = 0
    for ch in text:
        idx = BASE62_CHARS.find(ch)
        if idx < 0:
            continue
        value = value * 62 + idx
    if value == 0:
        return b""
    byte_len = (value.bit_length() + 7) // 8
    raw = value.to_bytes(byte_len, "big")
    leading_zeros = 0
    for ch in text:
        if ch == "0":
            leading_zeros += 1
        else:
            break
    return (b"\x00" * leading_zeros) + raw


def decode_dmz_hair_code(code: str) -> bytes:
    """Descompacta código DMZ1:/DMZF1: (Base62) ou DMZ22:/DMZF22: (Base64url) para bytes NBT."""
    clean = (code or "").strip()
    for prefix in ("DMZF22:", "DMZ22:"):
        if clean.startswith(prefix):
            payload = clean[len(prefix) :]
            padding = "=" * ((4 - len(payload) % 4) % 4)
            compressed = base64.urlsafe_b64decode(payload + padding)
            return zlib.decompress(compressed, -15)
    for prefix in ("DMZF1:", "DMZ1:", "DMZ_v1:"):
        if clean.startswith(prefix):
            payload = clean[len(prefix) :]
            compressed = decode_base62(payload)
            return zlib.decompress(compressed, -15)
    raise ValueError(f"Prefixo de código de cabelo desconhecido: {clean[:12]}")


class _NBTReader:
    """Leitor mínimo de NBT binário (Big-Endian) do Minecraft."""

    def __init__(self, data: bytes) -> None:
        self.data = data
        self.pos = 0

    def read_u8(self) -> int:
        val = self.data[self.pos]
        self.pos += 1
        return val

    def read_i8(self) -> int:
        val = struct.unpack_from(">b", self.data, self.pos)[0]
        self.pos += 1
        return val

    def read_i16(self) -> int:
        val = struct.unpack_from(">h", self.data, self.pos)[0]
        self.pos += 2
        return val

    def read_u16(self) -> int:
        val = struct.unpack_from(">H", self.data, self.pos)[0]
        self.pos += 2
        return val

    def read_i32(self) -> int:
        val = struct.unpack_from(">i", self.data, self.pos)[0]
        self.pos += 4
        return val

    def read_i64(self) -> int:
        val = struct.unpack_from(">q", self.data, self.pos)[0]
        self.pos += 8
        return val

    def read_f32(self) -> float:
        val = struct.unpack_from(">f", self.data, self.pos)[0]
        self.pos += 4
        return float(val)

    def read_f64(self) -> float:
        val = struct.unpack_from(">d", self.data, self.pos)[0]
        self.pos += 8
        return float(val)

    def read_string(self) -> str:
        length = self.read_u16()
        raw = self.data[self.pos : self.pos + length]
        self.pos += length
        return raw.decode("utf-8", errors="replace")

    def read_payload(self, tag_type: int) -> Any:
        if tag_type == 0:
            return None
        if tag_type == 1:
            return self.read_i8()
        if tag_type == 2:
            return self.read_i16()
        if tag_type == 3:
            return self.read_i32()
        if tag_type == 4:
            return self.read_i64()
        if tag_type == 5:
            return round(self.read_f32(), 4)
        if tag_type == 6:
            return round(self.read_f64(), 4)
        if tag_type == 7:
            length = self.read_i32()
            arr = list(struct.unpack_from(f">{length}b", self.data, self.pos))
            self.pos += length
            return arr
        if tag_type == 8:
            return self.read_string()
        if tag_type == 9:
            elem_type = self.read_u8()
            length = self.read_i32()
            return [self.read_payload(elem_type) for _ in range(max(0, length))]
        if tag_type == 10:
            out: Dict[str, Any] = {}
            while self.pos < len(self.data):
                sub_type = self.read_u8()
                if sub_type == 0:
                    break
                name = self.read_string()
                out[name] = self.read_payload(sub_type)
            return out
        if tag_type == 11:
            length = self.read_i32()
            arr = list(struct.unpack_from(f">{length}i", self.data, self.pos))
            self.pos += length * 4
            return arr
        if tag_type == 12:
            length = self.read_i32()
            arr = list(struct.unpack_from(f">{length}q", self.data, self.pos))
            self.pos += length * 8
            return arr
        raise ValueError(f"Tag NBT desconhecida: {tag_type}")


def parse_nbt_bytes(data: bytes) -> Dict[str, Any]:
    reader = _NBTReader(data)
    root_type = reader.read_u8()
    if root_type != 10:
        raise ValueError(f"Root NBT inesperado: {root_type}")
    _ = reader.read_string()
    return reader.read_payload(10)


def _get_strand_base_offset(face_key: str, strand_index: int) -> Tuple[float, float, float]:
    """Retorna a posição base [x, y, z] da mecha em relação à base da cabeça [0, 24, 0]."""
    idx = max(0, min(15, int(strand_index)))
    col = idx % 4
    row = idx // 4
    if face_key == "F":
        if idx >= 4:
            return (0.0, 0.0, 0.0)
        return (COL_X[col], 7.25, -4.0)
    if face_key == "B":
        return (COL_X[col], 7.25 + ROW_Y[row], 4.0)
    if face_key == "L":
        return (-3.95, 7.25 + ROW_Y[row], COL_X[col])
    if face_key == "R":
        return (3.95, 7.25 + ROW_Y[row], -COL_X[col])
    if face_key == "T":
        return (COL_X[col], 7.85, ROW_Z[row])
    return (0.0, 7.5, 0.0)


def _clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _quat_mul(a: Tuple[float, float, float, float], b: Tuple[float, float, float, float]) -> Tuple[float, float, float, float]:
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    )


def _quat_rotate_xyz_rad(q: Tuple[float, float, float, float], rx: float = 0.0, ry: float = 0.0, rz: float = 0.0) -> Tuple[float, float, float, float]:
    """Réplica exata de `org.joml.Quaternionf.rotateX(rx).rotateY(ry).rotateZ(rz)`."""
    out = q
    if rx != 0.0:
        hx = rx * 0.5
        out = _quat_mul(out, (math.sin(hx), 0.0, 0.0, math.cos(hx)))
    if ry != 0.0:
        hy = ry * 0.5
        out = _quat_mul(out, (0.0, math.sin(hy), 0.0, math.cos(hy)))
    if rz != 0.0:
        hz = rz * 0.5
        out = _quat_mul(out, (0.0, 0.0, math.sin(hz), math.cos(hz)))
    return out


def _quat_invert(q: Tuple[float, float, float, float]) -> Tuple[float, float, float, float]:
    n2 = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]
    if n2 <= 1e-12:
        return (0.0, 0.0, 0.0, 1.0)
    return (-q[0] / n2, -q[1] / n2, -q[2] / n2, q[3] / n2)


def _quat_transform(q: Tuple[float, float, float, float], v: Tuple[float, float, float]) -> Tuple[float, float, float]:
    qx, qy, qz, qw = q
    vx, vy, vz = v
    tx = 2.0 * (qy * vz - qz * vy)
    ty = 2.0 * (qz * vx - qx * vz)
    tz = 2.0 * (qx * vy - qy * vx)
    return (
        vx + qw * tx + (qy * tz - qz * ty),
        vy + qw * ty + (qz * tx - qx * tz),
        vz + qw * tz + (qx * ty - qy * tx),
    )


def _quat_to_euler_xyz_deg(q: Tuple[float, float, float, float]) -> List[float]:
    """Decompõe quaternion unitário em ângulos Euler intrínsecos XYZ (graus), idêntico a `THREE.Euler(..., 'XYZ')`."""
    x, y, z, w = q
    n = math.sqrt(x * x + y * y + z * z + w * w)
    if n > 1e-12:
        x, y, z, w = x / n, y / n, z / n, w / n
    m02 = max(-1.0, min(1.0, 2.0 * (x * z + y * w)))
    ry = math.asin(m02)
    if abs(m02) < 0.999999:
        m12 = 2.0 * (y * z - x * w)
        m22 = 1.0 - 2.0 * (x * x + y * y)
        m01 = 2.0 * (x * y - z * w)
        m00 = 1.0 - 2.0 * (y * y + z * z)
        rx = math.atan2(-m12, m22)
        rz = math.atan2(-m01, m00)
    else:
        m21 = 2.0 * (y * z + x * w)
        m11 = 1.0 - 2.0 * (x * x + z * z)
        rx = math.atan2(m21, m11)
        rz = 0.0
    return [
        round(math.degrees(rx), 4),
        round(math.degrees(ry), 4),
        round(math.degrees(rz), 4),
    ]


def _mat4_identity() -> List[List[float]]:
    return [
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [0.0, 0.0, 1.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]


def _mat4_mul(a: List[List[float]], b: List[List[float]]) -> List[List[float]]:
    out = [[0.0] * 4 for _ in range(4)]
    for r in range(4):
        for c in range(4):
            out[r][c] = (
                a[r][0] * b[0][c]
                + a[r][1] * b[1][c]
                + a[r][2] * b[2][c]
                + a[r][3] * b[3][c]
            )
    return out


def _mat4_translate(m: List[List[float]], x: float, y: float, z: float) -> List[List[float]]:
    t = [
        [1.0, 0.0, 0.0, x],
        [0.0, 1.0, 0.0, y],
        [0.0, 0.0, 1.0, z],
        [0.0, 0.0, 0.0, 1.0],
    ]
    return _mat4_mul(m, t)


def _mat4_scale(m: List[List[float]], x: float, y: float, z: float) -> List[List[float]]:
    s = [
        [x, 0.0, 0.0, 0.0],
        [0.0, y, 0.0, 0.0],
        [0.0, 0.0, z, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]
    return _mat4_mul(m, s)


def _mat4_rotate_x(m: List[List[float]], rad: float) -> List[List[float]]:
    c, s = math.cos(rad), math.sin(rad)
    r = [
        [1.0, 0.0, 0.0, 0.0],
        [0.0, c, -s, 0.0],
        [0.0, s, c, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]
    return _mat4_mul(m, r)


def _mat4_rotate_y(m: List[List[float]], rad: float) -> List[List[float]]:
    c, s = math.cos(rad), math.sin(rad)
    r = [
        [c, 0.0, s, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [-s, 0.0, c, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]
    return _mat4_mul(m, r)


def _mat4_rotate_z(m: List[List[float]], rad: float) -> List[List[float]]:
    c, s = math.cos(rad), math.sin(rad)
    r = [
        [c, -s, 0.0, 0.0],
        [s, c, 0.0, 0.0],
        [0.0, 0.0, 1.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]
    return _mat4_mul(m, r)


def _mat4_transform_pos(m: List[List[float]], v: Tuple[float, float, float]) -> Tuple[float, float, float]:
    x, y, z = v
    return (
        m[0][0] * x + m[0][1] * y + m[0][2] * z + m[0][3],
        m[1][0] * x + m[1][1] * y + m[1][2] * z + m[1][3],
        m[2][0] * x + m[2][1] * y + m[2][2] * z + m[2][3],
    )


def _build_hair_segment_pose(
    seg_count: int,
    total_len: float,
    length_ratio: float,
    base_w: float,
    base_d: float,
    taper: float,
    taper_curve: float,
    rx: float,
    ry: float,
    rz: float,
    bend_x: float,
    bend_y: float,
    bend_z: float,
    twist: float,
    so_map: Dict[int, Dict[str, Any]],
) -> Tuple[List[Dict[str, Any]], float]:
    """Réplica exata de `HairPoseBuilder.buildGeometry` em unidades de pixel (1/16 de bloco)."""
    div_segs = float(max(1, seg_count - 1))
    params_t = [(s / div_segs) if seg_count > 1 else 0.0 for s in range(seg_count)]
    weight_sum = sum(math.pow(length_ratio, t) for t in params_t)
    if weight_sum <= 1e-6:
        weight_sum = 1.0

    bx_step = math.radians(bend_x / div_segs) if seg_count > 1 else 0.0
    by_step = math.radians(bend_y / div_segs) if seg_count > 1 else 0.0
    bz_step = math.radians(bend_z / div_segs) if seg_count > 1 else 0.0
    tw_step = math.radians(twist / div_segs) if seg_count > 1 else 0.0

    q_base = _quat_rotate_xyz_rad(
        (0.0, 0.0, 0.0, 1.0),
        math.radians(rx),
        math.radians(ry),
        math.radians(rz),
    )

    cum_ls = 1.0
    cum_ws = 1.0
    cum_ds = 1.0
    seg_defs: List[Dict[str, Any]] = []
    for seg in range(seg_count):
        t_val = params_t[seg]
        ov = so_map.get(seg, {})
        len_frac = math.pow(length_ratio, t_val) / weight_sum
        taper_factor = math.pow(taper, math.pow(t_val, taper_curve))
        if ov:
            cum_ls *= float(ov.get("ls", 1.0))
            cum_ws *= float(ov.get("ws", 1.0))
            cum_ds *= float(ov.get("ds", 1.0))
        h = total_len * len_frac * cum_ls
        w = base_w * taper_factor * cum_ws
        d = base_d * taper_factor * cum_ds

        q_rel = (0.0, 0.0, 0.0, 1.0)
        if seg > 0:
            q_rel = _quat_rotate_xyz_rad(q_rel, bx_step, by_step, bz_step)
            q_rel = _quat_rotate_xyz_rad(q_rel, 0.0, tw_step, 0.0)
        if ov:
            ov_off = (
                float(ov.get("ox", 0.0)),
                float(ov.get("oy", 0.0)),
                float(ov.get("oz", 0.0)),
            )
            local_off = _quat_transform(q_rel, ov_off)
            q_rel = _quat_rotate_xyz_rad(
                q_rel,
                math.radians(float(ov.get("rx", 0.0))),
                math.radians(float(ov.get("ry", 0.0))),
                math.radians(float(ov.get("rz", 0.0))),
            )
        else:
            local_off = (0.0, 0.0, 0.0)

        seg_defs.append(
            {
                "h": h,
                "w": w,
                "d": d,
                "q_rel": q_rel,
                "local_off": local_off,
                "t": t_val,
            }
        )
    return seg_defs, weight_sum


def _legacy_centerline_and_migrate(
    bx_pos: float,
    by_pos: float,
    bz_pos: float,
    st: Dict[str, Any],
    seg_count: int,
) -> Dict[int, Dict[str, Any]]:
    """Porta `HairLegacyMigrator.legacyCenterline` + `fitCenterline` para precisão exata de mechas v1..v5."""
    seg_count = min(32, seg_count)
    sx = float(st.get("sx", 1.0))
    sy = float(st.get("sy", 1.0))
    sz = float(st.get("sz", 1.0))
    ls = float(st.get("ls", 1.0))
    cw = float(st.get("cw", 2.0))
    ch = float(st.get("ch", 2.0))
    cd = float(st.get("cd", 2.0))
    rx = float(st.get("rx", 0.0))
    ry = float(st.get("ry", 0.0))
    rz = float(st.get("rz", 0.0))
    cx = float(st.get("cx", st.get("bx", 0.0)))
    cy = float(st.get("cy", st.get("by", 0.0)))
    cz = float(st.get("cz", st.get("bz", 0.0)))

    # 1. Centerline legada via org.joml.Matrix4f (em coordenadas de cabeça relativas a [0, 24, 0])
    mat = _mat4_identity()
    mat = _mat4_translate(mat, bx_pos, by_pos, bz_pos)
    mat = _mat4_rotate_x(mat, math.radians(rx))
    mat = _mat4_rotate_y(mat, math.radians(ry))
    mat = _mat4_rotate_z(mat, math.radians(rz))
    mat = _mat4_scale(mat, sx, sy, sz)

    legacy_pts: List[Tuple[float, float, float]] = []
    decay = 1.0
    prev_len = 0.0
    for s in range(seg_count):
        seg_h = ch * decay * ls
        if s > 0:
            mat = _mat4_translate(mat, 0.0, prev_len, 0.0)
            mat = _mat4_rotate_x(mat, math.radians(cx))
            mat = _mat4_rotate_y(mat, math.radians(cy))
            mat = _mat4_rotate_z(mat, math.radians(cz))
        legacy_pts.append(_mat4_transform_pos(mat, (0.0, 0.0, 0.0)))
        prev_len = seg_h
        decay *= 0.85
    legacy_pts.append(_mat4_transform_pos(mat, (0.0, prev_len, 0.0)))

    # 2. Conversão inicial idêntica a HairLegacyMigrator.migrateStrand
    decay_sum = (1.0 - math.pow(0.85, seg_count)) / 0.1499999761581421 if seg_count > 0 else 1.0
    total_len = ch * ls * sy * decay_sum
    length_ratio = math.pow(0.85, max(0, seg_count - 1))
    taper = length_ratio
    taper_curve = 1.0
    base_w = cw * sx
    base_d = cd * sz
    bend_x = cx * (seg_count - 1) if seg_count > 1 else 0.0
    bend_y = cy * (seg_count - 1) if seg_count > 1 else 0.0
    bend_z = cz * (seg_count - 1) if seg_count > 1 else 0.0

    # Verifica maxDeviationPx antes de ajustar
    base_segs, _ = _build_hair_segment_pose(
        seg_count, total_len, length_ratio, base_w, base_d, taper, taper_curve,
        rx, ry, rz, bend_x, bend_y, bend_z, 0.0, {},
    )
    q_parent = _quat_rotate_xyz_rad((0.0, 0.0, 0.0, 1.0), math.radians(rx), math.radians(ry), math.radians(rz))
    cur = (bx_pos, by_pos, bz_pos)
    max_dev = 0.0
    for idx, sd in enumerate(base_segs):
        lx, ly, lz = legacy_pts[idx]
        max_dev = max(max_dev, math.dist(cur, (lx, ly, lz)))
        q_parent = _quat_mul(q_parent, sd["q_rel"])
        step = _quat_transform(q_parent, (0.0, sd["h"], 0.0))
        cur = (cur[0] + step[0], cur[1] + step[1], cur[2] + step[2])
    lx, ly, lz = legacy_pts[seg_count]
    max_dev = max(max_dev, math.dist(cur, (lx, ly, lz)))

    if max_dev <= 0.1:
        return {}

    # 3. `fitCenterline` exato quando a escala não-uniforme/bend desvia > 0.1 px
    so_out: Dict[int, Dict[str, Any]] = {}
    q_parent = _quat_rotate_xyz_rad((0.0, 0.0, 0.0, 1.0), math.radians(rx), math.radians(ry), math.radians(rz))
    div_segs = float(max(1, seg_count - 1))
    bx_step = math.radians(bend_x / div_segs) if seg_count > 1 else 0.0
    by_step = math.radians(bend_y / div_segs) if seg_count > 1 else 0.0
    bz_step = math.radians(bend_z / div_segs) if seg_count > 1 else 0.0
    for seg in range(seg_count):
        q_cand = q_parent
        if seg > 0:
            q_cand = _quat_rotate_xyz_rad(q_cand, bx_step, by_step, bz_step)
        p0 = legacy_pts[seg]
        p1 = legacy_pts[seg + 1]
        dvec = (p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2])
        seg_len = math.sqrt(dvec[0] * dvec[0] + dvec[1] * dvec[1] + dvec[2] * dvec[2])
        exp_len = base_segs[seg]["h"]
        if seg_len < 1e-5 or exp_len < 1e-5:
            q_parent = q_cand
            continue
        inv_q = _quat_invert(q_cand)
        local_dir = _quat_transform(inv_q, dvec)
        local_dir = (local_dir[0] / seg_len, local_dir[1] / seg_len, local_dir[2] / seg_len)
        angle_z = math.asin(_clamp(-local_dir[0], -1.0, 1.0))
        angle_x = math.atan2(local_dir[2], local_dir[1])
        ov_rx = math.degrees(angle_x)
        ov_rz = math.degrees(angle_z)
        ov_ls = seg_len / exp_len
        if abs(ov_rx) > 1e-4 or abs(ov_rz) > 1e-4 or abs(ov_ls - 1.0) > 1e-4:
            so_out[seg] = {"rx": ov_rx, "ry": 0.0, "rz": ov_rz, "ls": ov_ls}
        q_parent = _quat_rotate_xyz_rad(q_cand, angle_x, 0.0, angle_z)
    return so_out


def hair_slot_nbt_to_bedrock_geo(
    hair_nbt: Dict[str, Any],
    geometry_id: str,
    hair_name: str = "",
) -> Dict[str, Any]:
    """Converte um composto NBT de CustomHair (formato legado v1..v5 ou moderno v6/v7) em `.geo.json`."""
    bones: List[Dict[str, Any]] = [
        {
            "name": "Head",
            "pivot": [0.0, 24.0, 0.0],
            "cubes": [],
        }
    ]
    global_color = str(hair_nbt.get("gc") or hair_nbt.get("GC") or hair_nbt.get("GlobalColor") or "#0E1016")
    nbt_version = int(hair_nbt.get("v") or hair_nbt.get("Version") or 1)
    full_hair_uv = {
        "north": {"uv": [0, 0], "uv_size": [16, 16]},
        "south": {"uv": [0, 0], "uv_size": [16, 16]},
        "east": {"uv": [0, 0], "uv_size": [16, 16]},
        "west": {"uv": [0, 0], "uv_size": [16, 16]},
        "up": {"uv": [0, 0], "uv_size": [16, 16]},
        "down": {"uv": [0, 0], "uv_size": [16, 16]},
    }

    for face_key, meta in FACE_META.items():
        strands = hair_nbt.get(face_key)
        if not isinstance(strands, list):
            continue
        face_ord = meta["ordinal"]
        default_rx, default_ry, default_rz = meta["base_rot"]

        for raw_idx, st in enumerate(strands):
            if not isinstance(st, dict):
                continue
            seg_count = min(32, int(st.get("sg") or st.get("l") or 0))
            if seg_count <= 0:
                continue

            if nbt_version >= 2 and "i" in st:
                raw_id = int(st["i"])
                strand_idx = raw_id - face_ord * 100 if raw_id >= face_ord * 100 else raw_id
            else:
                strand_idx = raw_idx
            strand_idx = max(0, min(15, strand_idx))

            bx_pos, by_pos, bz_pos = _get_strand_base_offset(face_key, strand_index=strand_idx)
            ox = float(st.get("ox", 0.0))
            oy = float(st.get("oy", 0.0))
            oz = float(st.get("oz", 0.0))
            root_pivot = [bx_pos + ox, 24.0 + by_pos + oy, bz_pos + oz]

            is_v6_plus = nbt_version >= 6

            if is_v6_plus:
                rx = float(st.get("rx", 0.0))
                ry = float(st.get("ry", 0.0))
                rz = float(st.get("rz", 0.0))
                bend_x = float(st.get("bx", 0.0))
                bend_y = float(st.get("by", 0.0))
                bend_z = float(st.get("bz", 0.0))
                twist = float(st.get("tw", 0.0))
                total_len = _clamp(float(st.get("ln", 6.0)), 0.1, 64.0)
                length_ratio = _clamp(float(st.get("lr", 1.0)), 0.1, 4.0)
                base_w = _clamp(float(st.get("w", 2.0)), 0.1, 16.0)
                base_d = _clamp(float(st.get("d", 2.0)), 0.1, 16.0)
                taper = _clamp(float(st.get("tp", 1.0)), 0.05, 2.0)
                taper_curve = _clamp(float(st.get("tg", 1.0)), 0.25, 4.0)
                so_map: Dict[int, Dict[str, Any]] = {}
                if isinstance(st.get("so"), list):
                    for ov in st["so"]:
                        if isinstance(ov, dict) and ("i" in ov or "k" in ov):
                            ov_idx = int(ov.get("k", ov.get("i", 0)))
                            so_map[ov_idx] = ov
            else:
                rx = float(st.get("rx", default_rx))
                ry = float(st.get("ry", default_ry))
                rz = float(st.get("rz", default_rz))
                sx = float(st.get("sx", 1.0))
                sy = float(st.get("sy", 1.0))
                sz = float(st.get("sz", 1.0))
                ls = float(st.get("ls", 1.0))
                cw = float(st.get("cw", 2.0))
                ch = float(st.get("ch", 2.0))
                cd = float(st.get("cd", 2.0))
                cx = float(st.get("cx", st.get("bx", 0.0)))
                cy = float(st.get("cy", st.get("by", 0.0)))
                cz = float(st.get("cz", st.get("bz", 0.0)))
                twist = float(st.get("tw", 0.0))
                decay_sum = (1.0 - math.pow(0.85, seg_count)) / 0.1499999761581421 if seg_count > 0 else 1.0
                total_len = ch * ls * sy * decay_sum
                length_ratio = math.pow(0.85, max(0, seg_count - 1))
                taper = length_ratio
                taper_curve = 1.0
                base_w = cw * sx
                base_d = cd * sz
                bend_x = cx * (seg_count - 1) if seg_count > 1 else 0.0
                bend_y = cy * (seg_count - 1) if seg_count > 1 else 0.0
                bend_z = cz * (seg_count - 1) if seg_count > 1 else 0.0
                so_map = _legacy_centerline_and_migrate(bx_pos, by_pos, bz_pos, st, seg_count)

            seg_defs, _ = _build_hair_segment_pose(
                seg_count, total_len, length_ratio, base_w, base_d, taper, taper_curve,
                rx, ry, rz, bend_x, bend_y, bend_z, twist, so_map,
            )

            q_base = _quat_rotate_xyz_rad((0.0, 0.0, 0.0, 1.0), math.radians(rx), math.radians(ry), math.radians(rz))
            cur_pivot = list(root_pivot)
            parent_name = "Head"

            for seg, sd in enumerate(seg_defs):
                h = max(0.08, sd["h"])
                w = max(0.08, sd["w"])
                d = max(0.08, sd["d"])
                lox, loy, loz = sd["local_off"]

                if seg == 0:
                    blox, bloy, bloz = _quat_transform(q_base, (lox, loy, loz))
                    cur_pivot = [
                        cur_pivot[0] + blox,
                        cur_pivot[1] + bloy,
                        cur_pivot[2] + bloz,
                    ]
                    rot = _quat_to_euler_xyz_deg(_quat_mul(q_base, sd["q_rel"]))
                else:
                    # Pivot deslocado no referencial local do osso pai: (lo_x, h_prev + lo_y, lo_z)
                    cur_pivot = [
                        cur_pivot[0] + lox,
                        cur_pivot[1] + loy,
                        cur_pivot[2] + loz,
                    ]
                    rot = _quat_to_euler_xyz_deg(sd["q_rel"])

                bone_name = f"strand_{face_key}_{strand_idx}_seg_{seg}"
                cube_origin = [
                    round(cur_pivot[0] - w / 2.0, 4),
                    round(cur_pivot[1], 4),
                    round(cur_pivot[2] - d / 2.0, 4),
                ]
                cube_size = [round(w, 4), round(h, 4), round(d, 4)]

                bones.append(
                    {
                        "name": bone_name,
                        "parent": parent_name,
                        "pivot": [round(cur_pivot[0], 4), round(cur_pivot[1], 4), round(cur_pivot[2], 4)],
                        "rotation": rot,
                        "capsule_seg_t": round(sd["t"], 4),
                        "capsule_seg_idx": seg,
                        "capsule_face": face_key,
                        "cubes": [
                            {
                                "origin": cube_origin,
                                "size": cube_size,
                                "uv": full_hair_uv,
                            }
                        ],
                    }
                )
                parent_name = bone_name
                cur_pivot = [cur_pivot[0], cur_pivot[1] + h, cur_pivot[2]]

    return {
        "format_version": "1.12.0",
        "capsule_meta": {
            "hair_name": hair_name or geometry_id,
            "global_color": global_color,
            "source": "dragonminez:HairPresets",
        },
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": f"geometry.dmz.hair.{geometry_id}",
                    "texture_width": 16,
                    "texture_height": 16,
                    "visible_bounds_width": 4.0,
                    "visible_bounds_height": 4.5,
                    "visible_bounds_offset": [0.0, 1.5, 0.0],
                },
                "bones": bones,
            }
        ],
    }


def extract_hair_codes_from_jar(dmz_jar_path: Path) -> List[str]:
    """Extrai todas as strings `DMZ1:`, `DMZF1:`, `DMZ22:` e `DMZF22:` de `HairPresets.class`."""
    with zipfile.ZipFile(dmz_jar_path, "r") as zf:
        raw = zf.read("com/dragonminez/common/hair/HairPresets.class")
    matches = re.findall(rb"(DMZF?(?:22|1):[A-Za-z0-9+/=_-]+)", raw)
    return [m.decode("ascii") for m in matches]


def _extract_slot_from_full_nbt(full_nbt: Dict[str, Any], *keys: str) -> Optional[Dict[str, Any]]:
    for key in keys:
        val = full_nbt.get(key)
        if isinstance(val, dict):
            return val
    return None


def build_bundled_hairs(dmz_jar_path: Path, ultra_jar_path: Path, hairs_dir: Path) -> List[Dict[str, Any]]:
    """Gera os `.geo.json` de cabelos reais na pasta `assets/dmz_bundled_cache/hairs/`."""
    hairs_dir.mkdir(parents=True, exist_ok=True)
    manifest_hairs: List[Dict[str, Any]] = []

    codes = extract_hair_codes_from_jar(dmz_jar_path)
    # Em HairPresets.class:
    # codes[0] = DEFAULT_SSJ4_CODE (single hair)
    # codes[1] = DEFAULT_SSJ3_CODE (single hair)
    # codes[2] = LONG_SSJ3_CODE (single hair)
    # codes[3] = DEV_NARUK_SSJ4 (single hair)
    # codes[4] = DEV_YUSEI_SSJ4 (single hair)
    # codes[5..32] = Presets 1..28 (onde codes[9] é Preset 5 = Careca/BALD_PRESET_ID)
    full_presets: Dict[int, Dict[str, Any]] = {}
    for idx, code in enumerate(codes[5:33], start=1):
        try:
            nbt = parse_nbt_bytes(decode_dmz_hair_code(code))
            full_presets[idx] = nbt
        except Exception:
            continue

    # 1. Cabelos canônicos das formas (base, ssj, ssj2, ssj3, ssj3_long, ssj4)
    preset_1 = full_presets.get(1, {})
    canonical_slots = [
        ("base", "Cabelo Base (Saiyajin / Humano)", _extract_slot_from_full_nbt(preset_1, "B", "Base", "base") or preset_1),
        ("ssj", "Super Saiyajin (SSJ1)", _extract_slot_from_full_nbt(preset_1, "S", "SSJ", "ssj")),
        ("ssj2", "Super Saiyajin 2 (SSJ2 Espetado)", _extract_slot_from_full_nbt(preset_1, "S2", "SSJ2", "ssj2")),
    ]
    for slug, label, slot_nbt in canonical_slots:
        if isinstance(slot_nbt, dict):
            geo = hair_slot_nbt_to_bedrock_geo(slot_nbt, slug, label)
            out_file = hairs_dir / f"{slug}.geo.json"
            out_file.write_text(json.dumps(geo, indent=2), encoding="utf-8")
            manifest_hairs.append(
                {
                    "id": slug,
                    "label": label,
                    "file": f"hairs/{out_file.name}",
                    "category": "canonical_form",
                    "source": "dragonminez-2.2.1.jar:HairPresets",
                }
            )

    single_specials = [
        ("ssj3", "Super Saiyajin 3 (Longo Canônico)", codes[1] if len(codes) > 1 else None),
        ("ssj3_long", "Super Saiyajin 3 (Extra Longo)", codes[2] if len(codes) > 2 else None),
        ("ssj4", "Super Saiyajin 4 (Juba Primal)", codes[0] if len(codes) > 0 else None),
    ]
    for slug, label, code in single_specials:
        if not code:
            continue
        nbt = parse_nbt_bytes(decode_dmz_hair_code(code))
        slot_nbt = nbt.get("D", nbt) if isinstance(nbt.get("D"), dict) else nbt
        geo = hair_slot_nbt_to_bedrock_geo(slot_nbt, slug, label)
        out_file = hairs_dir / f"{slug}.geo.json"
        out_file.write_text(json.dumps(geo, indent=2), encoding="utf-8")
        manifest_hairs.append(
            {
                "id": slug,
                "label": label,
                "file": f"hairs/{out_file.name}",
                "category": "canonical_form",
                "source": "dragonminez-2.2.1.jar:HairPresets",
            }
        )

    # 2. Presets numerados (preset_01 .. preset_28) para todas as opções do editor
    for pid, full_nbt in sorted(full_presets.items()):
        base_slot = _extract_slot_from_full_nbt(full_nbt, "B", "Base", "base", "D") or full_nbt
        if not isinstance(base_slot, dict):
            continue
        slug = f"preset_{pid:02d}"
        label = f"Preset Oficial DMZ #{pid:02d}" + (" (Careca)" if pid == 5 else "")
        geo = hair_slot_nbt_to_bedrock_geo(base_slot, slug, label)
        out_file = hairs_dir / f"{slug}.geo.json"
        out_file.write_text(json.dumps(geo, indent=2), encoding="utf-8")
        manifest_hairs.append(
            {
                "id": slug,
                "preset_id": pid,
                "label": label,
                "file": f"hairs/{out_file.name}",
                "category": "hair_preset",
                "source": "dragonminez-2.2.1.jar:HairPresets",
            }
        )

    # 3. Extrair TODAS as partes extras de forma (form_parts*.geo.json, form_parts/*.geo.json e bleach/*.geo.json)
    with zipfile.ZipFile(ultra_jar_path, "r") as zf:
        for entry in zf.namelist():
            if (
                entry.startswith("assets/dmzultra/geo/entity/form_parts")
                or entry.startswith("assets/dmzultra/geo/entity/bleach/")
            ) and entry.endswith(".geo.json"):
                rel_after_entity = entry.split("assets/dmzultra/geo/entity/", 1)[1]
                dest = hairs_dir / rel_after_entity
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(zf.read(entry))
                fp_id = rel_after_entity.replace(".geo.json", "").replace("/", "_")
                manifest_hairs.append(
                    {
                        "id": fp_id,
                        "label": f"Partes de Forma ({fp_id})",
                        "file": f"hairs/{rel_after_entity}",
                        "category": "form_parts",
                        "source": ultra_jar_path.name,
                    }
                )

    with zipfile.ZipFile(dmz_jar_path, "r") as zf:
        for entry in ("assets/dragonminez/geo/entity/races/accesories.geo.json", "assets/dragonminez/geo/entity/races/oozaru.geo.json"):
            if entry in zf.namelist():
                fname = Path(entry).name
                (hairs_dir / fname).write_bytes(zf.read(entry))
                manifest_hairs.append(
                    {
                        "id": fname.replace(".geo.json", ""),
                        "label": f"Modelo Especial ({fname.replace('.geo.json', '')})",
                        "file": f"hairs/{fname}",
                        "category": "special",
                        "source": "dragonminez-2.2.1.jar",
                    }
                )

    return manifest_hairs


def extract_bodies_and_skins(dmz_jar_path: Path, ultra_jar_path: Path) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Extrai `.geo.json` de corpos das raças e texturas `.png` de skins/overlays."""
    bodies_dir = CACHE_DIR / "bodies"
    skins_dir = CACHE_DIR / "skins"
    overlays_dir = CACHE_DIR / "overlays"
    bodies_dir.mkdir(parents=True, exist_ok=True)
    skins_dir.mkdir(parents=True, exist_ok=True)
    overlays_dir.mkdir(parents=True, exist_ok=True)

    bodies_manifest: Dict[str, Dict[str, Any]] = {}
    skins_manifest: List[Dict[str, Any]] = []
    overlays_manifest: List[Dict[str, Any]] = []

    # Primeiro extrai de dragonminez, depois dmzultra (que possui todas as 22 raças e variantes)
    for jar_path, source_mod in ((dmz_jar_path, "dragonminez"), (ultra_jar_path, "dmzultra")):
        with zipfile.ZipFile(jar_path, "r") as zf:
            for entry in zf.namelist():
                low = entry.lower()
                # Corpos .geo.json (inclui raças + raceparts.geo.json + modelos JJK de sagas e entidades icônicas)
                if (
                    "/geo/entity/races/" in low
                    or low.endswith("/geo/entity/raceparts.geo.json")
                    or (
                        source_mod == "dmzultra"
                        and (
                            "/geo/entity/sagas/jjk_" in low
                            or "/geo/entity/sagas/saga_jjk_" in low
                            or low.startswith("assets/dmzultra/geo/entity/jjk_")
                        )
                    )
                ) and low.endswith(".geo.json"):
                    fname = Path(entry).name
                    if fname.startswith("form_parts") or fname == "accesories.geo.json":
                        continue
                    target = bodies_dir / fname
                    target.write_bytes(zf.read(entry))
                    model_id = fname.replace(".geo.json", "")
                    bodies_manifest[model_id] = {
                        "id": model_id,
                        "label": model_id.replace("_", " ").title(),
                        "file": f"bodies/{fname}",
                        "source": source_mod,
                    }

                # Texturas de raças (skins e overlays faciais/olhos/cauda/cabelo)
                elif "/textures/entity/races/" in low and low.endswith(".png"):
                    rel_after_races = entry.split("/textures/entity/races/", 1)[1]
                    if rel_after_races.lower().startswith("aura/"):
                        continue
                    race_key = (
                        rel_after_races.split("/")[0]
                        if "/" in rel_after_races
                        else rel_after_races.replace(".png", "").lower()
                    )
                    is_overlay = any(
                        tok in low
                        for tok in ("/eyes/", "/faces/", "/hair/", "/tail", "/horns", "/tattoo", "/scars", "/overlays", "face_", "eye_")
                    )
                    if is_overlay:
                        dest = overlays_dir / rel_after_races
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        dest.write_bytes(zf.read(entry))
                        overlays_manifest.append(
                            {
                                "id": rel_after_races.replace("/", "_").replace(".png", ""),
                                "race": race_key,
                                "file": f"overlays/{rel_after_races}",
                                "source": source_mod,
                            }
                        )
                    else:
                        dest = skins_dir / rel_after_races
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        dest.write_bytes(zf.read(entry))
                        skins_manifest.append(
                            {
                                "id": rel_after_races.replace("/", "_").replace(".png", ""),
                                "race": race_key,
                                "file": f"skins/{rel_after_races}",
                                "source": source_mod,
                            }
                        )

                # Texturas de form_parts (raiz, form_parts_*.png, form_parts/*.png e bleach/*.png), evil veins e marcas raciais do DMZ Ultra
                elif source_mod == "dmzultra" and low.endswith(".png") and (
                    low.startswith("assets/dmzultra/textures/entity/form_parts")
                    or low.startswith("assets/dmzultra/textures/entity/bleach/")
                    or "/textures/entity/evil/" in low
                    or "/textures/entity/tuffle/" in low
                    or "/textures/entity/yardrat/" in low
                ):
                    rel_ultra = entry.split("/textures/entity/", 1)[1]
                    dest = overlays_dir / "dmzultra" / rel_ultra
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    dest.write_bytes(zf.read(entry))
                    overlays_manifest.append(
                        {
                            "id": ("dmzultra_" + rel_ultra).replace("/", "_").replace(".png", ""),
                            "race": "dmzultra",
                            "file": f"overlays/dmzultra/{rel_ultra}",
                            "source": source_mod,
                        }
                    )

                # Texturas de entidades JJK do DMZ Ultra 0.7.0 (maldições, shikigamis, irmãos útero)
                elif source_mod == "dmzultra" and low.startswith("assets/dmzultra/textures/entity/jjk_") and low.endswith(".png"):
                    fname = Path(entry).name
                    rel_out = f"dmzultra_entities/jjk/{fname}"
                    dest = skins_dir / rel_out
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    dest.write_bytes(zf.read(entry))
                    skins_manifest.append(
                        {
                            "id": Path(entry).stem.lower(),
                            "race": "jjk_sorcerer",
                            "file": f"skins/{rel_out}",
                            "source": source_mod,
                        }
                    )

                # Texturas dedicadas de formas especiais do DMZ Ultra 0.6.2 (assets/dmzultra/textures/entity/forms/<race>/<form>.png)
                elif source_mod == "dmzultra" and low.startswith("assets/dmzultra/textures/entity/forms/") and low.endswith(".png"):
                    rel_form = entry.split("assets/dmzultra/textures/entity/forms/", 1)[1]
                    parts_rf = rel_form.split("/")
                    race_k = parts_rf[0].lower() if len(parts_rf) > 1 else "dmzultra"
                    dest = skins_dir / "dmzultra_forms" / rel_form
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    dest.write_bytes(zf.read(entry))
                    skins_manifest.append(
                        {
                            "id": ("dmzultra_form_" + rel_form).replace("/", "_").replace(".png", "").lower(),
                            "race": race_k,
                            "file": f"skins/dmzultra_forms/{rel_form}",
                            "source": source_mod,
                        }
                    )

                # Texturas de entidades do DMZ Ultra (Hollow/Arrancar/Adjuchas/Release/Segunda/Vasto)
                elif source_mod == "dmzultra" and low.endswith(".png") and any(
                    f"/textures/entity/{ent_lane}/" in low
                    for ent_lane in ("adjuchas", "arrancar", "release", "segunda", "vasto")
                ):
                    for ent_lane in ("adjuchas", "arrancar", "release", "segunda", "vasto"):
                        marker = f"/textures/entity/{ent_lane}/"
                        if marker in low:
                            fname = Path(entry).name
                            rel_out = f"dmzultra_entities/{ent_lane}/{fname}"
                            dest = skins_dir / rel_out
                            dest.parent.mkdir(parents=True, exist_ok=True)
                            dest.write_bytes(zf.read(entry))
                            skins_manifest.append(
                                {
                                    "id": f"bleach_{ent_lane}_{Path(entry).stem}".lower(),
                                    "race": f"bleach_{ent_lane}",
                                    "file": f"skins/{rel_out}",
                                    "source": source_mod,
                                }
                            )
                            break

                # Texturas de chefes/mobs especiais usadas pelos modelos de transformação (Janemba / Saibaman / JJK)
                elif "/textures/entity/sagas/" in low and low.endswith(".png"):
                    fname = Path(entry).name.lower()
                    if fname.startswith(("saga_janemba", "saga_super_janemba", "saga_saibaman", "jjk_", "saga_jjk_")):
                        dest = skins_dir / "sagas" / Path(entry).name
                        dest.parent.mkdir(parents=True, exist_ok=True)
                        dest.write_bytes(zf.read(entry))
                        if "jjk" in fname:
                            race_alias = "jjk_sorcerer"
                        elif "janemba" in fname:
                            race_alias = "janemba"
                        else:
                            race_alias = "saibaman"
                        skins_manifest.append(
                            {
                                "id": Path(entry).stem.lower(),
                                "race": race_alias,
                                "file": f"skins/sagas/{Path(entry).name}",
                                "source": source_mod,
                            }
                        )

    return list(bodies_manifest.values()), skins_manifest, overlays_manifest


def _build_aura_shell_geo(
    identifier: str,
    radius_base: float,
    height_total: float,
    profile_mode: str = "god_flame",
    rings: int = 2,
    sides: int = 8,
) -> Dict[str, Any]:
    """Constrói `.geo.json` da malha cônica/cúpula de aura (`AuraMeshFactory` de `dragonminez-2.2.1.jar`)
    com mapeamento Per-Face UV completo [0..64, 0..64] nas faces frontal/traseira e bordas laterais invisíveis [0,0]."""
    full_face_uv = {
        "north": {"uv": [0, 0], "uv_size": [64, 64]},
        "south": {"uv": [0, 0], "uv_size": [64, 64]},
        "east": {"uv": [0, 0], "uv_size": [0, 0]},
        "west": {"uv": [0, 0], "uv_size": [0, 0]},
        "up": {"uv": [0, 0], "uv_size": [0, 0]},
        "down": {"uv": [0, 0], "uv_size": [0, 0]},
    }
    bones: List[Dict[str, Any]] = [
        {
            "name": "aura_root",
            "pivot": [0.0, 0.0, 0.0],
            "cubes": [],
        }
    ]
    if profile_mode == "ring":
        ring_bone = "ring_ground"
        bones.append(
            {
                "name": ring_bone,
                "parent": "aura_root",
                "pivot": [0.0, 1.0, 0.0],
                "cubes": [],
            }
        )
        for s_idx in range(sides):
            angle_deg = s_idx * (360.0 / sides)
            rad = math.radians(angle_deg)
            px = math.sin(rad) * radius_base * 0.82
            pz = math.cos(rad) * radius_base * 0.82
            panel_w = max(8.0, 2.0 * radius_base * math.tan(math.pi / sides) * 1.35)
            bones.append(
                {
                    "name": f"ring_blade_{s_idx}",
                    "parent": ring_bone,
                    "pivot": [round(px, 3), 1.0, round(pz, 3)],
                    "rotation": [-52.0, round(angle_deg, 3), 0.0],
                    "cubes": [
                        {
                            "origin": [round(px - panel_w / 2.0, 3), 0.2, round(pz - 0.1, 3)],
                            "size": [round(panel_w, 3), round(height_total * 1.6, 3), 0.2],
                            "uv": full_face_uv,
                        }
                    ],
                }
            )
    else:
        shell_name = "shell_main"
        bones.append(
            {
                "name": shell_name,
                "parent": "aura_root",
                "pivot": [0.0, 0.0, 0.0],
                "cubes": [],
            }
        )
        layer_r = radius_base
        blade_h = height_total
        blade_w = max(14.0, layer_r * 1.75)
        tilt_deg = 12.0 if profile_mode == "sparking" else 10.0
        for s_idx in range(sides):
            angle_deg = s_idx * (360.0 / sides)
            rad = math.radians(angle_deg)
            px = math.sin(rad) * layer_r
            pz = math.cos(rad) * layer_r
            bones.append(
                {
                    "name": f"{shell_name}_blade_{s_idx}",
                    "parent": shell_name,
                    "pivot": [round(px, 3), 0.0, round(pz, 3)],
                    "rotation": [round(tilt_deg, 3), round(angle_deg, 3), 0.0],
                    "cubes": [
                        {
                            "origin": [round(px - blade_w / 2.0, 3), -1.0, round(pz - 0.1, 3)],
                            "size": [round(blade_w, 3), round(blade_h, 3), 0.2],
                            "uv": full_face_uv,
                        }
                    ],
                }
            )
    return {
        "format_version": "1.12.0",
        "capsule_meta": {
            "source": "dragonminez:AuraMeshFactory",
            "profile": profile_mode,
        },
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": identifier,
                    "texture_width": 64,
                    "texture_height": 64,
                    "visible_bounds_width": 5.0,
                    "visible_bounds_height": 5.0,
                    "visible_bounds_offset": [0.0, 1.5, 0.0],
                },
                "bones": bones,
            }
        ],
    }


def _build_spark_lightning_geo() -> Dict[str, Any]:
    """Constrói `spark.geo.json` para os arcos de raios elétricos ao redor do personagem."""
    spark_face_uv = {
        "north": {"uv": [0, 0], "uv_size": [32, 32]},
        "south": {"uv": [0, 0], "uv_size": [32, 32]},
        "east": {"uv": [0, 0], "uv_size": [0, 0]},
        "west": {"uv": [0, 0], "uv_size": [0, 0]},
        "up": {"uv": [0, 0], "uv_size": [0, 0]},
        "down": {"uv": [0, 0], "uv_size": [0, 0]},
    }
    bones: List[Dict[str, Any]] = [
        {"name": "spark_root", "pivot": [0.0, 16.0, 0.0], "cubes": []}
    ]
    bolt_specs = [
        ("spark_bolt_0", [-8.5, 18.0, -5.0], [18.0, 35.0, -14.0], [9.0, 16.0, 0.2]),
        ("spark_bolt_1", [8.5, 20.0, -4.5], [-15.0, -35.0, 16.0], [9.0, 16.0, 0.2]),
        ("spark_bolt_2", [-7.0, 10.0, 6.5], [-22.0, 140.0, 12.0], [8.5, 15.0, 0.2]),
        ("spark_bolt_3", [7.5, 12.0, 6.0], [20.0, -145.0, -18.0], [8.5, 15.0, 0.2]),
        ("spark_bolt_4", [0.0, 26.0, -7.5], [25.0, 0.0, 22.0], [9.5, 14.0, 0.2]),
        ("spark_bolt_5", [0.0, 15.0, 8.0], [-20.0, 180.0, -20.0], [9.5, 16.0, 0.2]),
    ]
    for bname, piv, rot, sz in bolt_specs:
        bones.append(
            {
                "name": bname,
                "parent": "spark_root",
                "pivot": piv,
                "rotation": rot,
                "cubes": [
                    {
                        "origin": [round(piv[0] - sz[0] / 2.0, 3), round(piv[1] - sz[1] / 2.0, 3), round(piv[2] - 0.1, 3)],
                        "size": sz,
                        "uv": spark_face_uv,
                    }
                ],
            }
        )
    return {
        "format_version": "1.12.0",
        "capsule_meta": {"source": "dragonminez:SparkRenderer"},
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.dragonminez.spark",
                    "texture_width": 32,
                    "texture_height": 32,
                    "visible_bounds_width": 4.0,
                    "visible_bounds_height": 4.0,
                    "visible_bounds_offset": [0.0, 1.5, 0.0],
                },
                "bones": bones,
            }
        ],
    }


def extract_three_auras(
    dmz_jar_path: Path,
    ultra_jar_path: Path,
    sparking_jar_path: Optional[Path] = None,
) -> Dict[str, Any]:
    """Extrai os sistemas de aura reais (`dragonminez`, `dmzultra` + shaders `au3d_*`, e `dmzsparking` se presente)."""
    auras_root = CACHE_DIR / "auras"
    auras_manifest: Dict[str, Any] = {
        "dragonminez": {
            "id": "dragonminez",
            "label": "Aura Clássica (DragonMineZ)",
            "description": "Malha cônica ki_aura.geo.json (AuraMeshFactory) com texturas animadas aura_0..4.png, god_aura.png e faíscas spark.geo.json + rayo_0..2.png.",
            "models": [],
            "textures": [],
            "shaders": [],
        },
        "dmzultra": {
            "id": "dmzultra",
            "label": "Aura Ultra 3D (DMZ Ultra 0.7.0)",
            "description": "VolumeAuras (au3d_shell + au3d_ribbon) com chamas multi-camadas, faíscas/raios procedurais e 185+ estilos JSON em ultra_aura_bundle.json.",
            "definitions": [],
            "textures": [],
            "shaders": [],
        },
        "dmzsparking": {
            "id": "dmzsparking",
            "label": "Aura Sparking! (Silhouette / Clássica Sparking)",
            "description": "Shaders GLSL de fluxo energético, fresnel rim light e modelos dedicados aura_base.geo.json, aura_outer.geo.json e aura_ring.geo.json.",
            "models": [],
            "textures": [],
            "shaders": [],
        },
    }

    # 1. DragonMineZ (Clássica)
    dmz_aura_dir = auras_root / "dragonminez"
    dmz_aura_dir.mkdir(parents=True, exist_ok=True)
    ki_aura_geo = _build_aura_shell_geo("geometry.dragonminez.ki_aura", radius_base=11.5, height_total=38.0, profile_mode="god_flame", rings=5, sides=8)
    spark_geo = _build_spark_lightning_geo()
    (dmz_aura_dir / "ki_aura.geo.json").write_text(json.dumps(ki_aura_geo, indent=2), encoding="utf-8")
    (dmz_aura_dir / "spark.geo.json").write_text(json.dumps(spark_geo, indent=2), encoding="utf-8")
    auras_manifest["dragonminez"]["models"].extend(["auras/dragonminez/ki_aura.geo.json", "auras/dragonminez/spark.geo.json"])

    with zipfile.ZipFile(dmz_jar_path, "r") as zf:
        for entry in zf.namelist():
            low = entry.lower()
            if (
                entry.startswith("assets/dragonminez/textures/entity/races/aura/")
                or entry.startswith("assets/dragonminez/textures/entity/ki/")
                or (
                    entry.startswith("assets/dragonminez/textures/particle/")
                    and any(k in low for k in ("aura_", "ki_spark_", "spark1", "ki_flash_"))
                )
            ) and low.endswith(".png"):
                fname = Path(entry).name
                raw_bytes = zf.read(entry)
                (dmz_aura_dir / fname).write_bytes(raw_bytes)
                rel_tex = f"auras/dragonminez/{fname}"
                if rel_tex not in auras_manifest["dragonminez"]["textures"]:
                    auras_manifest["dragonminez"]["textures"].append(rel_tex)
                # Alias ki_spark_0..2.png -> rayo_0..2.png conforme nomenclatura clássica DMZ
                if fname.startswith("ki_spark_"):
                    rayo_name = fname.replace("ki_spark_", "rayo_")
                    (dmz_aura_dir / rayo_name).write_bytes(raw_bytes)
                    rel_rayo = f"auras/dragonminez/{rayo_name}"
                    if rel_rayo not in auras_manifest["dragonminez"]["textures"]:
                        auras_manifest["dragonminez"]["textures"].append(rel_rayo)
            elif entry.startswith("assets/dragonminez/shaders/") and not entry.endswith("/"):
                fname = Path(entry).name
                (dmz_aura_dir / fname).write_bytes(zf.read(entry))
                auras_manifest["dragonminez"]["shaders"].append(f"auras/dragonminez/{fname}")

    # 2. DMZ Ultra
    ultra_aura_dir = auras_root / "dmzultra"
    ultra_aura_dir.mkdir(parents=True, exist_ok=True)
    ultra_raw_map: Dict[str, bytes] = {}
    ultra_forms_cfg: Dict[str, Any] = {}
    ultra_styles_map: Dict[str, Any] = {}
    with zipfile.ZipFile(ultra_jar_path, "r") as zf:
        for entry in zf.namelist():
            low = entry.lower()
            if entry.startswith("assets/dmzultra/auras/") and low.endswith(".json"):
                rel_aura = entry.split("assets/dmzultra/auras/", 1)[1]
                dest = ultra_aura_dir / rel_aura
                dest.parent.mkdir(parents=True, exist_ok=True)
                raw_json = zf.read(entry)
                dest.write_bytes(raw_json)
                auras_manifest["dmzultra"]["definitions"].append(f"auras/dmzultra/{rel_aura}")
                try:
                    parsed = json.loads(raw_json.decode("utf-8", "replace"))
                    if rel_aura == "forms.json":
                        ultra_forms_cfg = parsed
                    elif rel_aura.startswith("styles/"):
                        ultra_styles_map[Path(rel_aura).stem] = parsed
                except Exception:
                    pass
            elif (
                entry.startswith("assets/dmzultra/textures/aura/")
                or entry.startswith("assets/dmzultra/textures/vfx/")
                or entry.startswith("assets/dragonminez/textures/entity/races/aura/")
                or (
                    entry.startswith("assets/dmzultra/textures/particle/")
                    and any(k in low for k in ("flame_", "bolt_spark_", "shield_spark_", "demon_flame_", "spark.png"))
                )
            ) and low.endswith(".png"):
                fname = Path(entry).name
                data_bytes = zf.read(entry)
                ultra_raw_map[fname] = data_bytes
                (ultra_aura_dir / fname).write_bytes(data_bytes)
                rel_tex = f"auras/dmzultra/{fname}"
                if rel_tex not in auras_manifest["dmzultra"]["textures"]:
                    auras_manifest["dmzultra"]["textures"].append(rel_tex)
            elif entry.startswith("assets/dmzultra/shaders/core/") and any(
                k in low for k in ("au3d_", "cinema_aura", "vfx_ground", "aura_")
            ) and not entry.endswith("/"):
                fname = Path(entry).name
                (ultra_aura_dir / fname).write_bytes(zf.read(entry))
                rel_sh = f"auras/dmzultra/{fname}"
                if rel_sh not in auras_manifest["dmzultra"]["shaders"]:
                    auras_manifest["dmzultra"]["shaders"].append(rel_sh)

    # Cria os nomes canônicos de camadas do DMZ Ultra a partir das texturas reais extraídas do JAR
    dmz_god_aura_bytes = (dmz_aura_dir / "god_aura.png").read_bytes() if (dmz_aura_dir / "god_aura.png").exists() else None
    ultra_canonical_aliases = {
        "flame_sheet.png": ultra_raw_map.get("base_aura.png") or dmz_god_aura_bytes,
        "flame_tongue.png": dmz_god_aura_bytes or ultra_raw_map.get("base_aura.png") or ultra_raw_map.get("flame_0.png"),
        "pressure_ring.png": ultra_raw_map.get("base_cross.png") or ultra_raw_map.get("shield_spark_0.png"),
        "lightning_arc.png": ultra_raw_map.get("bolt_spark_0.png") or ultra_raw_map.get("shield_spark_1.png"),
        "ember_spark.png": ultra_raw_map.get("spark.png") or ultra_raw_map.get("flame_1.png"),
    }
    for alias_name, alias_bytes in ultra_canonical_aliases.items():
        if alias_bytes:
            (ultra_aura_dir / alias_name).write_bytes(alias_bytes)
            rel_alias = f"auras/dmzultra/{alias_name}"
            if rel_alias not in auras_manifest["dmzultra"]["textures"]:
                auras_manifest["dmzultra"]["textures"].append(rel_alias)

    # Salva bundle consolidado dmzultra (forms.json + todos os styles/*.json em 1 fetch)
    if ultra_forms_cfg or ultra_styles_map:
        bundle_path = ultra_aura_dir / "ultra_aura_bundle.json"
        bundle_path.write_text(
            json.dumps(
                {
                    "default": ultra_forms_cfg.get("default", "ki"),
                    "forms": ultra_forms_cfg.get("forms", {}),
                    "groups": ultra_forms_cfg.get("groups", {}),
                    "races": ultra_forms_cfg.get("races", {}),
                    "bleach": ultra_forms_cfg.get("bleach", {}),
                    "named": ultra_forms_cfg.get("named", {}),
                    "accents": ultra_forms_cfg.get("accents", {}),
                    "styles": ultra_styles_map,
                },
                indent=2,
                ensure_ascii=False,
            ),
            encoding="utf-8",
        )
        auras_manifest["dmzultra"]["definitions"].append("auras/dmzultra/ultra_aura_bundle.json")

    # 3. DMZ Sparking (limpar modelos de NPCs/veículos que não são auras!)
    sparking_aura_dir = auras_root / "dmzsparking"
    sparking_aura_dir.mkdir(parents=True, exist_ok=True)
    for existing_geo in sparking_aura_dir.glob("*.geo.json"):
        if not existing_geo.name.startswith("aura_"):
            existing_geo.unlink(missing_ok=True)

    aura_base_geo = _build_aura_shell_geo("geometry.dmzsparking.aura_base", radius_base=10.5, height_total=36.0, profile_mode="sparking", rings=5, sides=8)
    aura_outer_geo = _build_aura_shell_geo("geometry.dmzsparking.aura_outer", radius_base=14.2, height_total=41.0, profile_mode="sparking", rings=5, sides=10)
    aura_ring_geo = _build_aura_shell_geo("geometry.dmzsparking.aura_ring", radius_base=15.5, height_total=6.5, profile_mode="ring", rings=2, sides=12)
    (sparking_aura_dir / "aura_base.geo.json").write_text(json.dumps(aura_base_geo, indent=2), encoding="utf-8")
    (sparking_aura_dir / "aura_outer.geo.json").write_text(json.dumps(aura_outer_geo, indent=2), encoding="utf-8")
    (sparking_aura_dir / "aura_ring.geo.json").write_text(json.dumps(aura_ring_geo, indent=2), encoding="utf-8")
    auras_manifest["dmzsparking"]["models"].extend(
        [
            "auras/dmzsparking/aura_base.geo.json",
            "auras/dmzsparking/aura_outer.geo.json",
            "auras/dmzsparking/aura_ring.geo.json",
        ]
    )

    if sparking_jar_path and sparking_jar_path.exists():
        with zipfile.ZipFile(sparking_jar_path, "r") as zf:
            for entry in zf.namelist():
                low = entry.lower()
                if (
                    entry.startswith("assets/dmzsparking/textures/entity/aura")
                    or entry.startswith("assets/dmzsparking/textures/entity/form/")
                    or (
                        entry.startswith("assets/dmzsparking/textures/particle/")
                        and any(k in low for k in ("aura_", "spark", "ki_flash_", "kamehameha_spark_"))
                    )
                ) and low.endswith(".png"):
                    fname = Path(entry).name
                    raw_bytes = zf.read(entry)
                    (sparking_aura_dir / fname).write_bytes(raw_bytes)
                    rel_tex = f"auras/dmzsparking/{fname}"
                    if rel_tex not in auras_manifest["dmzsparking"]["textures"]:
                        auras_manifest["dmzsparking"]["textures"].append(rel_tex)
                    if fname == "orange_ring.png":
                        (sparking_aura_dir / "aura_ring.png").write_bytes(raw_bytes)
                        if "auras/dmzsparking/aura_ring.png" not in auras_manifest["dmzsparking"]["textures"]:
                            auras_manifest["dmzsparking"]["textures"].append("auras/dmzsparking/aura_ring.png")
                elif entry.startswith("assets/dmzsparking/shaders/") and not entry.endswith("/"):
                    fname = Path(entry).name
                    (sparking_aura_dir / fname).write_bytes(zf.read(entry))
                    auras_manifest["dmzsparking"]["shaders"].append(f"auras/dmzsparking/{fname}")
                elif entry == "assets/dmzsparking/aura/silhouette_palettes.json":
                    (sparking_aura_dir / "silhouette_palettes.json").write_bytes(zf.read(entry))
                    auras_manifest["dmzsparking"]["definitions"] = ["auras/dmzsparking/silhouette_palettes.json"]
    else:
        # dmzsparking removido do modpack: preservar arquivos em cache se existirem e registrar no manifesto
        for existing_png in sorted(sparking_aura_dir.glob("*.png")):
            rel_tex = f"auras/dmzsparking/{existing_png.name}"
            if rel_tex not in auras_manifest["dmzsparking"]["textures"]:
                auras_manifest["dmzsparking"]["textures"].append(rel_tex)
        for existing_sh in sorted(sparking_aura_dir.glob("*.fsh")) + sorted(sparking_aura_dir.glob("*.vsh")):
            rel_sh = f"auras/dmzsparking/{existing_sh.name}"
            if rel_sh not in auras_manifest["dmzsparking"]["shaders"]:
                auras_manifest["dmzsparking"]["shaders"].append(rel_sh)
        if (sparking_aura_dir / "silhouette_palettes.json").exists():
            auras_manifest["dmzsparking"]["definitions"] = ["auras/dmzsparking/silhouette_palettes.json"]

    # Copia também god_aura.png, sparking_effects.png e aura_0.png para dmzsparking para renderização autônoma
    for shared_tex in ("sparking_effects.png", "god_aura.png", "aura_0.png"):
        src_tex = dmz_aura_dir / shared_tex
        if src_tex.exists():
            (sparking_aura_dir / shared_tex).write_bytes(src_tex.read_bytes())
            rel_shared = f"auras/dmzsparking/{shared_tex}"
            if rel_shared not in auras_manifest["dmzsparking"]["textures"]:
                auras_manifest["dmzsparking"]["textures"].append(rel_shared)

    return auras_manifest


def _resolve_dmzultra_asset_rel(raw_ref: str, default_kind: str) -> str:
    """Converte referência `dmzultra:geo/entity/...` ou `dmzultra:textures/entity/...` para caminho no cache."""
    clean = str(raw_ref or "").strip()
    if clean.startswith("dmzultra:"):
        clean = clean[len("dmzultra:") :]
    if default_kind == "geo":
        if clean.startswith("geo/entity/"):
            clean = clean[len("geo/entity/") :]
        return f"hairs/{clean}" if clean else "hairs/form_parts.geo.json"
    if clean.startswith("textures/entity/"):
        clean = clean[len("textures/entity/") :]
    return f"overlays/dmzultra/{clean}" if clean else "overlays/dmzultra/form_parts.png"


def _compile_form_parts_rules(zf_ultra: zipfile.ZipFile, cache_dir: Path) -> Dict[str, Any]:
    """Compila `form_parts_rules.json` respeitando `sets.json` + todas as tabelas `form_parts/*.json` + `forms.json`."""
    all_names = set(zf_ultra.namelist())
    sets_order: List[str] = []
    sets_paths: Dict[str, str] = {}

    if "assets/dmzultra/form_parts/sets.json" in all_names:
        try:
            sets_doc = json.loads(zf_ultra.read("assets/dmzultra/form_parts/sets.json").decode("utf-8", "replace"))
            raw_sets = sets_doc.get("sets", {})
            if isinstance(raw_sets, dict):
                for s_name, rel_p in raw_sets.items():
                    full_p = f"assets/dmzultra/{rel_p}"
                    if full_p in all_names:
                        sets_order.append(s_name)
                        sets_paths[s_name] = full_p
        except Exception:
            pass

    for entry in sorted(all_names):
        if entry.startswith("assets/dmzultra/form_parts/") and entry.endswith(".json"):
            stem = Path(entry).stem
            if stem in ("sets", "forms") or entry in sets_paths.values():
                continue
            sets_order.append(stem)
            sets_paths[stem] = entry

    compiled_forms: Dict[str, Any] = {}
    tables_meta: Dict[str, Any] = {}

    # Conjuntos nomeados em `sets_order` têm prioridade sobre `forms.json` (contrato FormParts.java)
    ordered_sources: List[Tuple[str, str]] = [(s, sets_paths[s]) for s in sets_order if s in sets_paths]
    if "assets/dmzultra/form_parts/forms.json" in all_names:
        ordered_sources.append(("forms", "assets/dmzultra/form_parts/forms.json"))

    for src_name, zip_entry in ordered_sources:
        try:
            doc = json.loads(zf_ultra.read(zip_entry).decode("utf-8", "replace"))
        except Exception:
            continue
        if not isinstance(doc, dict):
            continue
        default_geo = _resolve_dmzultra_asset_rel(
            doc.get("model", f"geo/entity/form_parts_{src_name}.geo.json" if src_name != "forms" else "geo/entity/form_parts.geo.json"),
            "geo",
        )
        default_tex = _resolve_dmzultra_asset_rel(
            doc.get("texture", f"textures/entity/form_parts_{src_name}.png" if src_name != "forms" else "textures/entity/form_parts.png"),
            "tex",
        )
        motions = doc.get("motions", {}) if isinstance(doc.get("motions"), dict) else {}
        mounts = doc.get("mounts", {}) if isinstance(doc.get("mounts"), dict) else {}
        forms_map = doc.get("forms") if isinstance(doc.get("forms"), dict) else doc
        tables_meta[src_name] = {
            "model": default_geo,
            "texture": default_tex,
            "motions": motions,
            "mounts": mounts,
            "entry_count": len(forms_map) if isinstance(forms_map, dict) else 0,
        }
        if not isinstance(forms_map, dict):
            continue
        for fkey, fval in forms_map.items():
            if not isinstance(fval, dict) or fkey in compiled_forms:
                continue
            entry_out = dict(fval)
            entry_out["_set"] = src_name
            entry_out["model"] = _resolve_dmzultra_asset_rel(fval.get("model"), "geo") if fval.get("model") else default_geo
            entry_out["texture"] = _resolve_dmzultra_asset_rel(fval.get("texture"), "tex") if fval.get("texture") else default_tex
            if motions:
                part_motions = {p: motions[p] for p in entry_out.get("parts", []) if p in motions}
                if part_motions:
                    entry_out["motions"] = part_motions
            compiled_forms[fkey] = entry_out

    payload = {
        "schema_version": "2.1",
        "sets_order": [s for s, _ in ordered_sources],
        "tables": tables_meta,
        "forms": compiled_forms,
    }
    (cache_dir / "form_parts_rules.json").write_text(
        json.dumps(payload, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    return payload


def _extract_sagas_and_passives_catalog(
    dmz_jar: Path,
    ultra_jar: Path,
    revamp_jar: Optional[Path],
    passives_jar: Optional[Path],
    layers_jar: Optional[Path],
    cache_dir: Path,
) -> Tuple[List[Dict[str, str]], Dict[str, Any]]:
    """Extrai catálogo unificado de sagas (dragonminez + dmzultra) e passivas (DMZPassives+, DMZRevamp, DMZUltra, MobEffects)."""
    sagas_map: Dict[str, str] = {}

    def _pretty_saga_label(sid: str) -> str:
        clean = str(sid or "").strip()
        if not clean:
            return ""
        base = clean.split(":")[0]
        step = f" (Quest #{clean.split(':', 1)[1]})" if ":" in clean else ""
        words = base.replace("bl_arc_", "Bleach: ").replace("_", " ").title()
        return f"{words}{step}"

    with zipfile.ZipFile(dmz_jar, "r") as zf:
        for entry in zf.namelist():
            if entry.startswith("data/dragonminez/previousQuests/sagas/") and entry.endswith(".json"):
                try:
                    doc = json.loads(zf.read(entry).decode("utf-8", "replace"))
                    sid = str(doc.get("id") or Path(entry).stem).strip()
                    if sid:
                        sagas_map[sid] = _pretty_saga_label(sid)
                except Exception:
                    pass

    with zipfile.ZipFile(ultra_jar, "r") as zf:
        for entry in zf.namelist():
            if entry.startswith("data/dmzultra/allies/") and entry.endswith(".json"):
                sid = Path(entry).stem.strip()
                if sid and sid not in sagas_map:
                    sagas_map[sid] = _pretty_saga_label(sid)
            elif entry.startswith("data/dmzultra/talk/sagas/") and entry.endswith(".json"):
                parts = entry.split("/")
                if len(parts) >= 5:
                    sid = parts[4].strip()
                    if sid and sid not in sagas_map:
                        sagas_map[sid] = _pretty_saga_label(sid)

    # Também inclui TODAS as missões reais dos JARs (`dragonminez`, `dmzrevamp`, `dmzultra`)
    try:
        from dmz_form_editor_sagas import _scan_jar_sagas

        jar_quests: Dict[str, Dict[int, str]] = {}
        mods_dirs_to_scan = [
            p
            for p in [REF_DIR, *_discover_mod_search_dirs()]
            if p.exists() and p.is_dir()
        ]
        # Collect English translations from scanned JARs for clean quest titles
        jar_trans: Dict[str, str] = {}
        for md in mods_dirs_to_scan:
            for jfile in sorted(md.glob("*.jar")):
                if any(tok in jfile.name.lower() for tok in ("dragonminez", "dmzultra", "dmzrevamp")):
                    try:
                        with zipfile.ZipFile(jfile, "r") as zf_t:
                            for m_t in zf_t.namelist():
                                if m_t.endswith("en_us.json"):
                                    td = json.loads(zf_t.read(m_t).decode("utf-8", "replace"))
                                    if isinstance(td, dict):
                                        jar_trans.update(td)
                    except Exception:
                        pass
            _scan_jar_sagas(str(md), jar_trans, jar_quests)
        for sid_q, qdict in jar_quests.items():
            for qnum, qtitle in qdict.items():
                key_q = f"{sid_q}:{qnum}"
                sagas_map[key_q] = qtitle or _pretty_saga_label(key_q)
    except Exception:
        pass

    # Também inclui todos os sagaRequisite presentes nos exemplos de config_exemplo/dragonminez
    cfg_dmz = REF_DIR / "config_exemplo" / "dragonminez"
    if cfg_dmz.exists():
        for fj in list((cfg_dmz / "races").glob("*/forms/*.json")) + list((cfg_dmz / "forms").glob("*.json")):
            try:
                gd = json.loads(fj.read_text("utf-8-sig"))
                for fd in (gd.get("forms") or {}).values():
                    if isinstance(fd, dict):
                        sr = str(fd.get("sagaRequisite") or "").strip()
                        if sr and sr not in sagas_map:
                            sagas_map[sr] = _pretty_saga_label(sr)
            except Exception:
                pass

    sagas_list = [{"id": k, "label": v} for k, v in sorted(sagas_map.items())]
    (cache_dir / "sagas_catalog.json").write_text(
        json.dumps(sagas_list, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )

    # Catálogo de Passivas (DMZPassives+ + DMZRevamp + DMZUltra LinePassives + FormData MobEffects)
    passives_plus_entries: List[Dict[str, Any]] = [
        {"id": "rage_mode", "name": "Rage Mode", "desc": "Abaixo de X% HP por 5s, multiplica STR/SKP/PWR por 30s (cooldown 300s).", "config_section": "rageMode"},
        {"id": "self_destruction", "name": "Self Destruction", "desc": "Permite autodestruição explosiva abaixo de X% HP escalada por Ki/ENE.", "config_section": "self_destruction"},
        {"id": "ki_master", "name": "Ki Master", "desc": "Aumenta dano de armas de Ki e regenera % da ENE máxima por segundo.", "config_section": "ki_master"},
        {"id": "long_reach", "name": "Long Reach", "desc": "Aumenta alcance dos ataques básicos consumindo mais Stamina (alternável).", "config_section": "long_reach"},
        {"id": "cold_blood", "name": "Cold Blood", "desc": "Bônus multiplicativo de STR/SKP/PWR sob calor/sol.", "config_section": "cold_blood"},
        {"id": "parasitism", "name": "Parasitism", "desc": "Infecta alvos ao golpear, rouba vida e absorve stacks de atributos ao abater.", "config_section": "parasitism"},
        {"id": "ki_absorption", "name": "Ki Absorption", "desc": "Absorve energia de golpes até o limite seguro, convertendo em atributos/regen.", "config_section": "ki_absorption"},
        {"id": "tenacity", "name": "Tenacity", "desc": "Abaixo de 50% HP, eleva progressivamente o multiplicador de resistência.", "config_section": "tenacity"},
    ]
    if passives_jar and passives_jar.exists():
        with zipfile.ZipFile(passives_jar, "r") as zf:
            if "assets/dmz_passives_plus/lang/en_us.json" in zf.namelist():
                try:
                    lang_pp = json.loads(zf.read("assets/dmz_passives_plus/lang/en_us.json").decode("utf-8", "replace"))
                    for item in passives_plus_entries:
                        pid = item["id"]
                        lbl = lang_pp.get(f"skill.dmz_passives_plus.{pid}") or lang_pp.get(f"skill.dragonminez.{pid}")
                        dsc = lang_pp.get(f"skill.dmz_passives_plus.{pid}.desc") or lang_pp.get(f"skill.dragonminez.{pid}.desc")
                        if lbl:
                            item["name"] = lbl
                        if dsc:
                            item["desc_en"] = re.sub(r"§.", "", dsc)
                except Exception:
                    pass

    line_passives: List[Dict[str, Any]] = []
    ultra_toml = REF_DIR / "config_exemplo" / "dmzultra-common.toml"
    if ultra_toml.exists():
        txt = ultra_toml.read_text("utf-8", errors="replace")
        m_lp = re.search(r"\[linepassives\]\s*(.*?)(?=\n\[|\Z)", txt, re.S)
        if m_lp:
            pending_comment = ""
            for ln in m_lp.group(1).splitlines():
                s = ln.strip()
                if s.startswith("#"):
                    pending_comment = s.lstrip("#").strip()
                elif "=" in s:
                    k, v = [p.strip() for p in s.split("=", 1)]
                    if k != "enabled":
                        line_passives.append({
                            "id": k,
                            "enabled_default": v.lower() == "true",
                            "description": pending_comment,
                        })
                    pending_comment = ""

    passives_catalog = {
        "schema_version": "2.2",
        "sources": {
            "dmz_passives_plus": passives_jar.name if (passives_jar and passives_jar.exists()) else None,
            "dmz_revamp": revamp_jar.name if (revamp_jar and revamp_jar.exists()) else None,
            "dmz_layers": layers_jar.name if (layers_jar and layers_jar.exists()) else None,
            "dmz_ultra": ultra_jar.name,
        },
        "dmz_passives_plus": passives_plus_entries,
        "dmz_revamp_racials": [
            {"id": "saiyanrevamp", "label": "Saiyan Revamp (Zenkai / Oozaru)"},
            {"id": "humanrevamp", "label": "Human Revamp (Android Absorption / Potential)"},
            {"id": "namekianrevamp", "label": "Namekian Revamp (Regeneration / Fusion)"},
            {"id": "frostdemonrevamp", "label": "Frost Demon Revamp (Cold Survival / Evolution)"},
            {"id": "majinrevamp", "label": "Majin Revamp (Sleep Recovery / Absorption)"},
            {"id": "bioandroidrevamp", "label": "Bio-Android Revamp (Bio Absorption / Regen)"},
            {"id": "glind", "label": "Glind / Shinjin Racial"},
        ],
        "dmz_revamp_class_passive_types": {
            "1": {"name": "Simple (Sempre ativa)", "effects": [
                "Melee/Strike Defense Penetration", "Ki Defense Penetration", "Incoming Damage Ignored",
                "Strike Attack Cost Reduction", "Ki Attack Cost Reduction", "Strike Cooldown Reduction",
                "Ki Cooldown Reduction", "HP Regen Increase", "Ki Regen Increase", "Stamina Regen Increase"
            ]},
            "2": {"name": "Combo (Stacks por ação)", "triggers": [
                "Melee/Strike Hits", "Ki Attack Hits", "Blocked Hits", "Parried Hits", "Perfect Dodge/Counter"
            ]},
            "3": {"name": "Resource (Baseado em HP/Ki/STM)", "resources": ["HP", "Ki", "Stamina"]},
            "4": {"name": "Special (Mecânica única)", "specials": [
                "Speed -> Melee/Strike Bonus", "Speed -> Ki Damage Bonus",
                "Empower Next Strike", "Empower Next Ki Attack",
                "Parry Damage Reflect", "Low-HP Potential Release Burst"
            ]},
        },
        "dmz_ultra_line_passives": line_passives,
        "mob_effect_presets": [
            {"id": "minecraft:speed", "label": "Velocidade (Speed)"},
            {"id": "minecraft:strength", "label": "Força (Strength)"},
            {"id": "minecraft:resistance", "label": "Resistência (Resistance)"},
            {"id": "minecraft:regeneration", "label": "Regeneração (Regeneration)"},
            {"id": "minecraft:fire_resistance", "label": "Resistência ao Fogo (Fire Resistance)"},
            {"id": "minecraft:jump_boost", "label": "Super Pulo (Jump Boost)"},
            {"id": "minecraft:haste", "label": "Pressa (Haste)"},
            {"id": "minecraft:night_vision", "label": "Visão Noturna (Night Vision)"},
            {"id": "minecraft:absorption", "label": "Absorção (Absorption)"},
            {"id": "minecraft:slow_falling", "label": "Queda Lenta (Slow Falling)"},
            {"id": "minecraft:water_breathing", "label": "Respiração Aquática (Water Breathing)"},
            {"id": "minecraft:glowing", "label": "Brilho (Glowing)"},
            {"id": "minecraft:invisibility", "label": "Invisibilidade (Invisibility)"},
            {"id": "minecraft:weakness", "label": "Fraqueza (Weakness)"},
            {"id": "minecraft:slowness", "label": "Lentidão (Slowness)"},
            {"id": "minecraft:wither", "label": "Decomposição (Wither)"},
        ],
    }
    (cache_dir / "passives_catalog.json").write_text(
        json.dumps(passives_catalog, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    return sagas_list, passives_catalog


def ensure_bundled_cache_populated() -> Dict[str, Any]:
    """Garante que `assets/dmz_bundled_cache/` e `asset_manifest.json` existam e estejam atualizados com todos os mods."""
    manifest_path = CACHE_DIR / "asset_manifest.json"
    dmz_jar = _resolve_mod_jar("dragonminez-", "dragonminez-2.2.1.jar")
    ultra_jar = _resolve_mod_jar("dmzultra-", "dmzultra-0.7.0.jar")
    sparking_jar = _resolve_mod_jar("dmzsparking-", "dmzsparking-1.5.0.9.1.jar")
    revamp_jar = _resolve_mod_jar("dmzrevamp-", "dmzrevamp-2.2.4.jar")
    passives_jar = _resolve_mod_jar("dmz_passives_plus-", "dmz_passives_plus-1.5.1.jar")
    layers_jar = _resolve_mod_jar("dmzlayers-", "dmzlayers-2.2.1.jar")

    if not (dmz_jar.exists() and ultra_jar.exists()):
        if manifest_path.exists():
            return json.loads(manifest_path.read_text(encoding="utf-8"))
        return {"hairs": [], "bodies": [], "skins": [], "overlays": [], "auras": {}}

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    hairs = build_bundled_hairs(dmz_jar, ultra_jar, CACHE_DIR / "hairs")
    bodies, skins, overlays = extract_bodies_and_skins(dmz_jar, ultra_jar)
    auras = extract_three_auras(dmz_jar, ultra_jar, sparking_jar if sparking_jar.exists() else None)

    with zipfile.ZipFile(ultra_jar, "r") as zf_ultra:
        if "assets/dmzultra/glow_skin/rules.json" in zf_ultra.namelist():
            (CACHE_DIR / "glow_skin_rules.json").write_bytes(zf_ultra.read("assets/dmzultra/glow_skin/rules.json"))
        fp_compiled = _compile_form_parts_rules(zf_ultra, CACHE_DIR)

    sagas_list, passives_catalog = _extract_sagas_and_passives_catalog(
        dmz_jar,
        ultra_jar,
        revamp_jar if revamp_jar.exists() else None,
        passives_jar if passives_jar.exists() else None,
        layers_jar if layers_jar.exists() else None,
        CACHE_DIR,
    )

    # Atualiza catálogo offline de itens (dragonminez + dmzultra 0.7.0 com itens JJK + dmzrevamp)
    try:
        from dmz_form_editor_sagas import VANILLA_POPULAR_ITEMS

        items_map: Dict[str, Dict[str, str]] = {}
        for vid, vname in VANILLA_POPULAR_ITEMS:
            mod_ns = "tag" if vid.startswith("#") else "minecraft"
            items_map[vid] = {"id": vid, "name": vname, "mod": mod_ns}
        for jar_p in (dmz_jar, ultra_jar, revamp_jar):
            if not (jar_p and jar_p.exists()):
                continue
            with zipfile.ZipFile(jar_p, "r") as zf_i:
                names_i = zf_i.namelist()
                lang_i: Dict[str, str] = {}
                for mem in names_i:
                    if mem.startswith("assets/") and mem.endswith("/lang/en_us.json"):
                        try:
                            raw_l = json.loads(zf_i.read(mem).decode("utf-8", errors="replace"))
                            if isinstance(raw_l, dict):
                                for lk, lv in raw_l.items():
                                    if isinstance(lv, str):
                                        lang_i[lk] = lv
                        except Exception:
                            pass
                for mem in names_i:
                    if not (mem.startswith("assets/") and "/models/item/" in mem and mem.endswith(".json")):
                        continue
                    parts_i = mem.split("/")
                    if len(parts_i) != 5 or parts_i[2] != "models" or parts_i[3] != "item":
                        continue
                    ns_i = parts_i[1].strip()
                    slug_i = parts_i[4][:-5].strip()
                    if not ns_i or not slug_i or ns_i == "minecraft":
                        continue
                    full_id_i = f"{ns_i}:{slug_i}"
                    raw_lbl = (
                        lang_i.get(f"item.{ns_i}.{slug_i}")
                        or lang_i.get(f"block.{ns_i}.{slug_i}")
                        or slug_i.replace("_", " ").title()
                    )
                    clean_lbl = re.sub(r"§[0-9a-fk-or]", "", str(raw_lbl)).strip() or full_id_i
                    items_map[full_id_i] = {"id": full_id_i, "name": clean_lbl, "mod": ns_i}
        mod_prio = {"dragonminez": 0, "dmzultra": 1, "dmzrevamp": 2, "minecraft": 3, "tag": 4}
        sorted_items = sorted(
            items_map.values(),
            key=lambda x: (mod_prio.get(x["mod"], 5), x["mod"], x["name"].lower(), x["id"]),
        )
        (CACHE_DIR / "items_catalog.json").write_text(
            json.dumps(sorted_items, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
    except Exception:
        pass

    generated_from = [dmz_jar.name, ultra_jar.name]
    for opt_jar in (revamp_jar, passives_jar, layers_jar, sparking_jar):
        if opt_jar.exists():
            generated_from.append(opt_jar.name)

    manifest = {
        "schema_version": "2.2",
        "generated_from": generated_from,
        "verified_formulas": {
            "ticks_per_second": 20,
            "baseline_form_drain": 80.0,
            "ki_drain_per_tick": "(maxKi / baselineFormDrain) * (energyDrain / 20.0) * costFactor * stackDrainMultiplier",
            "stamina_drain_per_tick": "(maxStamina / baselineFormDrain) * (staminaDrain / 20.0) * costFactor * stackDrainMultiplier",
            "health_drain_per_tick": "(maxHealth / baselineFormDrain) * (healthDrain / 20.0) * costFactor * stackDrainMultiplier",
            "cost_factor": "1.0 - (mastery / maxMastery) * (1.0 - maxCostMultiplier)",
            "stat_factor": "1.0 + (mastery / maxMastery) * (maxStatMultiplier - 1.0)",
            "dmzultra_hash_algorithm": "sha256_hex_lowercase",
        },
        "form_parts_count": len(fp_compiled.get("forms", {})),
        "sagas_count": len(sagas_list),
        "passives_count": len(passives_catalog.get("dmz_passives_plus", [])) + len(passives_catalog.get("dmz_ultra_line_passives", [])),
        "hairs": hairs,
        "bodies": bodies,
        "skins": skins,
        "overlays": overlays,
        "auras": auras,
    }
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    result = ensure_bundled_cache_populated()
    print(
        f"Bundled cache gerado com sucesso: "
        f"{len(result['hairs'])} cabelos/partes, "
        f"{len(result['bodies'])} corpos, "
        f"{len(result['skins'])} skins, "
        f"{len(result['overlays'])} overlays, "
        f"{len(result['auras'])} sistemas de aura."
    )
