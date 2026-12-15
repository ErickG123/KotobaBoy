use std::collections::BTreeMap;

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum TileFormat {
    Gb2bpp,
    Gba4bpp,
    Unsupported(String),
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ExtractionError {
    InvalidTileLength { expected: usize, actual: usize },
    InvalidPaletteLength(usize),
    UnsupportedMode(String),
    RomHashMismatch { expected: String, actual: String },
    UnmappedByte { offset: usize, byte: u8 },
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CharacterTableProfile {
    pub rom_sha256: String,
    pub revision: u8,
    pub terminator: u8,
    pub max_len: usize,
    pub entries: BTreeMap<u8, String>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ExtractionMethod {
    Ocr,
    MemoryCharTable,
    TileAtlas,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ExtractionCandidate {
    pub id: String,
    pub method: ExtractionMethod,
    pub raw: String,
    pub normalized: String,
    pub source_ref: String,
    pub quality_kind: String,
    pub quality_value: Option<f32>,
    pub warnings: Vec<String>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct ExtractionResolution {
    pub candidates: Vec<ExtractionCandidate>,
    pub chosen_id: Option<String>,
    pub rationale: String,
    pub fallback_reason: Option<String>,
}

/// Decodes a 16-byte Game Boy 2bpp 8x8 tile into 64 palette indices (0..3).
pub fn decode_2bpp_tile(bytes: &[u8]) -> Result<[u8; 64], ExtractionError> {
    if bytes.len() != 16 {
        return Err(ExtractionError::InvalidTileLength {
            expected: 16,
            actual: bytes.len(),
        });
    }
    let mut pixels = [0_u8; 64];
    for row in 0..8 {
        let low = bytes[row * 2];
        let high = bytes[row * 2 + 1];
        for col in 0..8 {
            let bit = 7 - col;
            let lo = (low >> bit) & 1;
            let hi = (high >> bit) & 1;
            pixels[row * 8 + col] = (hi << 1) | lo;
        }
    }
    Ok(pixels)
}

/// Decodes a 32-byte GBA 4bpp 8x8 tile into 64 palette indices (0..15) with optional flip.
pub fn decode_4bpp_tile(
    bytes: &[u8],
    flip_h: bool,
    flip_v: bool,
) -> Result<[u8; 64], ExtractionError> {
    if bytes.len() != 32 {
        return Err(ExtractionError::InvalidTileLength {
            expected: 32,
            actual: bytes.len(),
        });
    }
    let mut pixels = [0_u8; 64];
    for row in 0..8 {
        let dst_row = if flip_v { 7 - row } else { row };
        for pair in 0..4 {
            let byte = bytes[row * 4 + pair];
            let left = byte & 0x0f;
            let right = (byte >> 4) & 0x0f;
            let col0 = pair * 2;
            let col1 = pair * 2 + 1;
            let dst_col0 = if flip_h { 7 - col0 } else { col0 };
            let dst_col1 = if flip_h { 7 - col1 } else { col1 };
            pixels[dst_row * 8 + dst_col0] = left;
            pixels[dst_row * 8 + dst_col1] = right;
        }
    }
    Ok(pixels)
}

/// Decodes an explicit tile format, returning `UnsupportedMode` for unknown/unsupported modes.
pub fn decode_tile(
    format: &TileFormat,
    bytes: &[u8],
    flip_h: bool,
    flip_v: bool,
) -> Result<[u8; 64], ExtractionError> {
    match format {
        TileFormat::Gb2bpp => decode_2bpp_tile(bytes),
        TileFormat::Gba4bpp => decode_4bpp_tile(bytes, flip_h, flip_v),
        TileFormat::Unsupported(label) => Err(ExtractionError::UnsupportedMode(label.clone())),
    }
}

/// Decodes little-endian BGR555 palette bytes into RGBA8 tuples.
pub fn decode_bgr555_palette(
    bytes: &[u8],
    transparent_zero: bool,
) -> Result<Vec<[u8; 4]>, ExtractionError> {
    if !bytes.len().is_multiple_of(2) || bytes.is_empty() {
        return Err(ExtractionError::InvalidPaletteLength(bytes.len()));
    }
    let mut colors = Vec::with_capacity(bytes.len() / 2);
    for (idx, chunk) in bytes.as_chunks::<2>().0.iter().enumerate() {
        let raw = u16::from_le_bytes([chunk[0], chunk[1]]);
        let r = ((raw & 0x1f) as u8) << 3;
        let g = (((raw >> 5) & 0x1f) as u8) << 3;
        let b = (((raw >> 10) & 0x1f) as u8) << 3;
        let a = if transparent_zero && idx == 0 { 0 } else { 255 };
        colors.push([r, g, b, a]);
    }
    Ok(colors)
}

/// Decodes bounded memory bytes using a ROM-hash-pinned declarative character table.
pub fn decode_char_table_text(
    rom_sha256: &str,
    bytes: &[u8],
    table: &CharacterTableProfile,
) -> Result<String, ExtractionError> {
    if rom_sha256 != table.rom_sha256 {
        return Err(ExtractionError::RomHashMismatch {
            expected: table.rom_sha256.clone(),
            actual: rom_sha256.to_owned(),
        });
    }
    let mut out = String::new();
    for (offset, &byte) in bytes.iter().take(table.max_len).enumerate() {
        if byte == table.terminator {
            break;
        }
        let mapped = table
            .entries
            .get(&byte)
            .ok_or(ExtractionError::UnmappedByte { offset, byte })?;
        out.push_str(mapped);
    }
    Ok(out)
}

/// Resolves competing extraction candidates conservatively without auto-selecting on unresolved conflict.
pub fn resolve_extraction_candidates(candidates: Vec<ExtractionCandidate>) -> ExtractionResolution {
    if candidates.is_empty() {
        return ExtractionResolution {
            candidates,
            chosen_id: None,
            rationale: "Nenhum candidato extraído.".into(),
            fallback_reason: Some("Sem candidatos disponíveis.".into()),
        };
    }

    if candidates.len() == 1 {
        let chosen = candidates[0].id.clone();
        return ExtractionResolution {
            candidates,
            chosen_id: Some(chosen),
            rationale: "Candidato único selecionado.".into(),
            fallback_reason: None,
        };
    }

    let first_norm = &candidates[0].normalized;
    let all_agree = candidates.iter().all(|c| &c.normalized == first_norm);
    if all_agree {
        let chosen = candidates[0].id.clone();
        return ExtractionResolution {
            candidates,
            chosen_id: Some(chosen),
            rationale: "Todos os métodos convergem para o mesmo texto.".into(),
            fallback_reason: None,
        };
    }

    let ocr_fallback = candidates
        .iter()
        .find(|c| c.method == ExtractionMethod::Ocr)
        .map(|c| c.id.clone());

    ExtractionResolution {
        candidates,
        chosen_id: None,
        rationale: "Divergência entre métodos; revisão manual recomendada sem auto-seleção.".into(),
        fallback_reason: ocr_fallback.map(|id| format!("Fallback OCR disponível: {id}")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decodes_gb_2bpp_and_gba_4bpp_with_flips_and_rejects_unsupported() {
        let mut gb = [0_u8; 16];
        gb[0] = 0b1010_0000;
        gb[1] = 0b1100_0000;
        let decoded_gb = decode_2bpp_tile(&gb).unwrap();
        assert_eq!(decoded_gb[0], 3);
        assert_eq!(decoded_gb[1], 2);
        assert_eq!(decoded_gb[2], 1);
        assert_eq!(decoded_gb[3], 0);

        let mut gba = [0_u8; 32];
        gba[0] = 0x21; // col0=1, col1=2
        let normal = decode_4bpp_tile(&gba, false, false).unwrap();
        assert_eq!(normal[0], 1);
        assert_eq!(normal[1], 2);

        let flipped_h = decode_4bpp_tile(&gba, true, false).unwrap();
        assert_eq!(flipped_h[7], 1);
        assert_eq!(flipped_h[6], 2);

        let flipped_v = decode_4bpp_tile(&gba, false, true).unwrap();
        assert_eq!(flipped_v[7 * 8], 1);

        assert_eq!(
            decode_tile(&TileFormat::Unsupported("mode7".into()), &gba, false, false),
            Err(ExtractionError::UnsupportedMode("mode7".into()))
        );
    }

    #[test]
    fn decodes_bgr555_palette_and_char_table_with_hash_check() {
        let palette = decode_bgr555_palette(&[0x00, 0x00, 0x1f, 0x00], true).unwrap();
        assert_eq!(palette[0], [0, 0, 0, 0]);
        assert_eq!(palette[1], [0x1f << 3, 0, 0, 255]);

        let mut entries = BTreeMap::new();
        entries.insert(0x10, "冒".into());
        entries.insert(0x11, "険".into());
        let table = CharacterTableProfile {
            rom_sha256: "a".repeat(64),
            revision: 0,
            terminator: 0xff,
            max_len: 16,
            entries,
        };

        let text =
            decode_char_table_text(&"a".repeat(64), &[0x10, 0x11, 0xff, 0x99], &table).unwrap();
        assert_eq!(text, "冒険");

        assert!(matches!(
            decode_char_table_text(&"b".repeat(64), &[0x10], &table),
            Err(ExtractionError::RomHashMismatch { .. })
        ));
    }

    #[test]
    fn resolver_never_auto_picks_on_divergent_candidates() {
        let resolution = resolve_extraction_candidates(vec![
            ExtractionCandidate {
                id: "mem-1".into(),
                method: ExtractionMethod::MemoryCharTable,
                raw: "冒険".into(),
                normalized: "冒険".into(),
                source_ref: "wram:0x100".into(),
                quality_kind: "exact-table".into(),
                quality_value: None,
                warnings: vec![],
            },
            ExtractionCandidate {
                id: "ocr-1".into(),
                method: ExtractionMethod::Ocr,
                raw: "冒検".into(),
                normalized: "冒検".into(),
                source_ref: "frame:42".into(),
                quality_kind: "worker-elapsed-ms".into(),
                quality_value: Some(35.0),
                warnings: vec![],
            },
        ]);
        assert!(resolution.chosen_id.is_none());
        assert!(resolution.fallback_reason.is_some());
    }
}
