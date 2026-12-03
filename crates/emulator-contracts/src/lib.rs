use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Platform {
    Gb,
    Gbc,
    Gba,
}

impl Platform {
    pub const fn framebuffer_size(self) -> (u32, u32) {
        match self {
            Self::Gba => (240, 160),
            Self::Gb | Self::Gbc => (160, 144),
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SessionState {
    Idle,
    Loading,
    Running,
    Paused,
    Stopping,
    Error,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SpeedMode {
    Half,
    #[default]
    Normal,
    Double,
    Quadruple,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RewindPolicy {
    pub enabled: bool,
    pub interval_frames: u16,
    pub history_seconds: u16,
    pub memory_limit_mib: u16,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveSlot {
    pub id: String,
    pub name: String,
    pub rom_sha256: String,
    pub saved_at: String,
    pub width: u32,
    pub height: u32,
    pub thumbnail_png: Vec<u8>,
}

impl Default for RewindPolicy {
    fn default() -> Self {
        Self {
            enabled: false,
            interval_frames: 60,
            history_seconds: 30,
            memory_limit_mib: 64,
        }
    }
}

impl SpeedMode {
    pub const fn factor(self) -> f32 {
        match self {
            Self::Half => 0.5,
            Self::Normal => 1.0,
            Self::Double => 2.0,
            Self::Quadruple => 4.0,
        }
    }
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Support {
    Ready,
    Unavailable,
    Unsupported,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EmulatorCapabilities {
    pub gb: bool,
    pub gbc: bool,
    pub gba: bool,
    pub audio_output: Support,
    pub save_states: Support,
    pub memory_domains: Support,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FrameSnapshot {
    pub sequence: u64,
    pub width: u32,
    pub height: u32,
    pub stride: u32,
    pub rgba: Vec<u8>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RomIdentity {
    pub sha256: String,
    pub platform: Platform,
    pub size_bytes: u64,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EmulatorStatus {
    pub state: SessionState,
    pub rom: Option<RomIdentity>,
    pub frame_sequence: u64,
    pub last_error: Option<String>,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EmulatorCheatFormat {
    GameBoyAuto,
    GameBoyGameShark,
    GameBoyGameGenie,
    GameBoyVba,
    GameAdvanceAuto,
    GameAdvanceCodeBreaker,
    GameAdvanceGameShark,
    GameAdvanceActionReplay,
    GameAdvanceVba,
}

#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EmulatorCheatOrigin {
    Manual,
    ImportedFile,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EmulatorCheat {
    pub id: String,
    pub name: String,
    pub code: String,
    pub format: EmulatorCheatFormat,
    pub origin: EmulatorCheatOrigin,
    pub enabled: bool,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EmulatorCheatPackage {
    pub schema_version: u8,
    pub platform: Platform,
    pub cheats: Vec<EmulatorCheat>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDiagnostics {
    pub sample_rate_hz: u32,
    pub channels: u8,
    pub produced_frames: u64,
    pub dropped_frames: u64,
    pub non_silent_samples: u64,
    pub device_name: Option<String>,
    pub output_sample_rate_hz: Option<u32>,
    pub output_channels: Option<u16>,
    pub stream_active: bool,
    pub callback_frames: u64,
    pub underrun_frames: u64,
    pub buffer_capacity_frames: usize,
    pub buffer_occupancy_frames: usize,
    pub output_error: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "snake_case", tag = "code", content = "message")]
pub enum EmulatorError {
    InvalidRom(String),
    CoreUnavailable(String),
    Unsupported(String),
    InvalidState(String),
    RuntimeStopped,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn platform_dimensions_match_native_modes() {
        assert_eq!(Platform::Gba.framebuffer_size(), (240, 160));
        assert_eq!(Platform::Gb.framebuffer_size(), (160, 144));
        assert_eq!(Platform::Gbc.framebuffer_size(), (160, 144));
    }

    #[test]
    fn unsupported_capabilities_are_explicit() {
        let value = EmulatorCapabilities {
            gb: true,
            gbc: true,
            gba: true,
            audio_output: Support::Unavailable,
            save_states: Support::Unavailable,
            memory_domains: Support::Unavailable,
        };
        assert_eq!(value.audio_output, Support::Unavailable);
    }

    #[test]
    fn speed_modes_are_explicit_and_bounded() {
        assert_eq!(SpeedMode::Half.factor(), 0.5);
        assert_eq!(SpeedMode::Normal.factor(), 1.0);
        assert_eq!(SpeedMode::Double.factor(), 2.0);
        assert_eq!(SpeedMode::Quadruple.factor(), 4.0);
    }
}
