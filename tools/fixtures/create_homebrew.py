"""Generate tiny original ROM fixtures for KotobaBoy's integration smoke tests.

These are deliberately minimal synthetic test programs, not game dumps. The GB
fixture disables the LCD, writes one tile, sets the background palette, and
enables the display. The GBA fixture branches into a deterministic idle loop.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "tests" / "fixtures" / "generated"


def gb_rom(color: bool, with_ram: bool = False) -> bytes:
    rom = bytearray(0x8000)
    rom[0x100:0x103] = bytes((0xC3, 0x50, 0x01))  # JP 0x0150
    rom[0x134:0x13F] = b"KOTOBA DEMO"
    rom[0x143] = 0x80 if color else 0x00
    rom[0x147] = 0x08 if with_ram else 0x00  # ROM + external RAM / ROM only
    rom[0x148] = 0x00  # 32 KiB
    rom[0x149] = 0x02 if with_ram else 0x00  # 8 KiB external RAM / no RAM

    # LCD off; fill tile 0 with color index 1; set BGP; enable LCD/background.
    code = bytes((
        0x31, 0xFE, 0xFF,       # LD SP, 0xFFFE
        0x3E, 0x00, 0xE0, 0x40, # LD A,0 ; LDH (0x40),A
        0x21, 0x00, 0x80,       # LD HL,0x8000
        0x06, 0x08,             # LD B,8
        0x3E, 0xFF,             # row low bits
        0x22, 0xAF, 0x22,       # [HL+]=A ; XOR A ; [HL+]=A
        0x05, 0x20, 0xF8,       # DEC B ; JR NZ, loop
        0x3E, 0xE4, 0xE0, 0x47, # BGP = 0xE4
        0x3E, 0x91, 0xE0, 0x40, # LCDC = 0x91
        0xC3, 0x6C, 0x01,       # JP 0x016C
    ))
    rom[0x150:0x150 + len(code)] = code
    checksum = 0
    for value in rom[0x134:0x14D]:
        checksum = (checksum - value - 1) & 0xFF
    rom[0x14D] = checksum
    total = sum(rom[:0x14E]) + sum(rom[0x150:])
    rom[0x14E] = (total >> 8) & 0xFF
    rom[0x14F] = total & 0xFF
    return bytes(rom)


def gb_audio_rom() -> bytes:
    rom = bytearray(gb_rom(False))
    code = bytes((
        0x31, 0xFE, 0xFF,       # LD SP, 0xFFFE
        0x3E, 0x80, 0xE0, 0x26, # NR52: power on APU
        0x3E, 0x77, 0xE0, 0x24, # NR50: maximum left/right volume
        0x3E, 0x11, 0xE0, 0x25, # NR51: route channel 1 to both outputs
        0x3E, 0x80, 0xE0, 0x11, # NR11: 50% square wave duty
        0x3E, 0xF0, 0xE0, 0x12, # NR12: sustained maximum-volume tone
        0x3E, 0x00, 0xE0, 0x13, # NR13: frequency low
        0x3E, 0x87, 0xE0, 0x14, # NR14: trigger channel 1
        0x18, 0xFE,             # JR -2
    ))
    rom[0x150:0x150 + len(code)] = code
    checksum = 0
    for value in rom[0x134:0x14D]:
        checksum = (checksum - value - 1) & 0xFF
    rom[0x14D] = checksum
    total = sum(rom[:0x14E]) + sum(rom[0x150:])
    rom[0x14E] = (total >> 8) & 0xFF
    rom[0x14F] = total & 0xFF
    return bytes(rom)


def gba_rom() -> bytes:
    rom = bytearray(0x200)
    rom[0:4] = bytes((0x2E, 0x00, 0x00, 0xEA))  # B 0x080000C0
    rom[0xA0:0xAC] = b"KOTOBA DEMO "
    rom[0xAC:0xB0] = b"KBHE"
    rom[0xB0:0xB2] = b"01"
    rom[0xB2] = 0x96
    rom[0xC0:0xC4] = bytes((0xFE, 0xFF, 0xFF, 0xEA))  # B .
    rom[0xBD] = (-sum(rom[0xA0:0xBD]) - 0x19) & 0xFF
    return bytes(rom)


def write_fixture(name: str, data: bytes) -> dict[str, object]:
    path = OUTPUT / name
    path.write_bytes(data)
    return {"file": name, "sizeBytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest = [
        write_fixture("kotobaboy-homebrew.gb", gb_rom(False)),
        write_fixture("kotobaboy-homebrew.gbc", gb_rom(True)),
        write_fixture("kotobaboy-homebrew-save.gb", gb_rom(False, with_ram=True)),
        write_fixture("kotobaboy-homebrew-audio.gb", gb_audio_rom()),
        write_fixture("kotobaboy-homebrew.gba", gba_rom()),
    ]
    (OUTPUT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    for item in manifest:
        print(f"{item['file']}: {item['sizeBytes']} bytes SHA-256 {item['sha256']}")


if __name__ == "__main__":
    main()
