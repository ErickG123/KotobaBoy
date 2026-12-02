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
}
