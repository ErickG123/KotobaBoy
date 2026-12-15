use std::{ptr::NonNull, time::Duration};

use emulator_contracts::{
    EmulatorCheat, EmulatorCheatFormat, EmulatorError, FrameSnapshot, Platform,
};
pub use emulator_mgba_sys::KbMgbaMemoryDomain as MemoryDomain;
use emulator_mgba_sys::{
    self as sys, KbMgbaCheatEntry, KbMgbaMemoryDomain, KbMgbaPlatform, KbMgbaStatus,
};
use std::ffi::CString;

const ABI_VERSION: u32 = 4;
const MAX_ROM_BYTES: usize = 64 * 1024 * 1024;
const MAX_FRAME_BYTES: usize = 256 * 160 * 4;
const MAX_STATE_BYTES: usize = 64 * 1024 * 1024;

pub struct MgbaCore {
    handle: NonNull<std::ffi::c_void>,
    platform: Platform,
    loaded: bool,
    sequence: u64,
}

impl MgbaCore {
    pub fn audio_sample_rate_hz() -> u32 {
        // SAFETY: the shim returns a compile-time constant and has no pointer or lifetime requirements.
        unsafe { sys::kb_mgba_audio_sample_rate_hz() }
    }

    pub fn new(platform: Platform) -> Result<Self, EmulatorError> {
        // SAFETY: ABI version and platform enum are fixed by our C shim header and tested at build.
        let abi = unsafe { sys::kb_mgba_abi_version() };
        if abi != ABI_VERSION {
            return Err(EmulatorError::CoreUnavailable(format!(
                "incompatibilidade ABI do shim: esperado {ABI_VERSION}, recebido {abi}"
            )));
        }
        let native_platform = match platform {
            Platform::Gba => KbMgbaPlatform::Gba,
            Platform::Gb | Platform::Gbc => KbMgbaPlatform::Gb,
        };
        let mut raw = std::ptr::null_mut();
        // SAFETY: `raw` is a valid out-pointer; enum mapping uses values declared by the pinned C ABI.
        let status = unsafe { sys::kb_mgba_core_create(native_platform, &mut raw) };
        check_status(status)?;
        let handle = NonNull::new(raw).ok_or_else(|| {
            EmulatorError::CoreUnavailable(
                "mGBA retornou handle nulo após criação bem-sucedida".into(),
            )
        })?;
        Ok(Self {
            handle,
            platform,
            loaded: false,
            sequence: 0,
        })
    }

    pub fn platform(&self) -> Platform {
        self.platform
    }

    pub fn frame_period(&self) -> Result<Duration, EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        let mut cycles = 0;
        let mut frequency = 0;
        // SAFETY: scalar out pointers are valid and the opaque core belongs to self.
        check_status(unsafe {
            sys::kb_mgba_core_frame_timing(self.handle.as_ptr(), &mut cycles, &mut frequency)
        })?;
        let nanoseconds = u64::from(cycles)
            .checked_mul(1_000_000_000)
            .ok_or_else(|| EmulatorError::CoreUnavailable("overflow no timing do frame".into()))?
            / u64::from(frequency);
        Ok(Duration::from_nanos(nanoseconds.max(1)))
    }

    pub fn load_rom(&mut self, bytes: &[u8]) -> Result<(), EmulatorError> {
        if bytes.is_empty() || bytes.len() > MAX_ROM_BYTES {
            return Err(EmulatorError::InvalidRom(
                "tamanho de ROM fora do limite aceito".into(),
            ));
        }
        // SAFETY: bytes remain valid for the call; the shim opens and closes an in-memory VFile synchronously.
        let status = unsafe {
            sys::kb_mgba_core_load_rom(self.handle.as_ptr(), bytes.as_ptr(), bytes.len() as u64)
        };
        check_status(status).map_err(|error| EmulatorError::InvalidRom(format!("{error:?}")))?;
        self.loaded = true;
        self.sequence = 0;
        Ok(())
    }

    pub fn run_frame(&mut self) -> Result<FrameSnapshot, EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        // SAFETY: the opaque handle is owned by self and only accessed on the owning thread.
        check_status(unsafe { sys::kb_mgba_core_run_frame(self.handle.as_ptr()) })?;
        let mut rgba = vec![0; MAX_FRAME_BYTES];
        let mut width = 0;
        let mut height = 0;
        let mut stride = 0;
        // SAFETY: output points to an initialized buffer with its exact capacity; metadata pointers are valid.
        check_status(unsafe {
            sys::kb_mgba_core_copy_rgba(
                self.handle.as_ptr(),
                rgba.as_mut_ptr(),
                rgba.len() as u64,
                &mut width,
                &mut height,
                &mut stride,
            )
        })?;
        let length = usize::try_from(stride.checked_mul(u64::from(height)).ok_or_else(|| {
            EmulatorError::CoreUnavailable("overflow no tamanho do framebuffer".into())
        })?)
        .map_err(|_| {
            EmulatorError::CoreUnavailable("framebuffer excede o espaço endereçável".into())
        })?;
        if length > rgba.len() || stride != u64::from(width) * 4 {
            return Err(EmulatorError::CoreUnavailable(
                "layout de framebuffer inválido".into(),
            ));
        }
        rgba.truncate(length);
        self.sequence = self.sequence.saturating_add(1);
        Ok(FrameSnapshot {
            sequence: self.sequence,
            width,
            height,
            stride: stride as u32,
            rgba,
        })
    }

    pub fn reset(&mut self) -> Result<(), EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        // SAFETY: the opaque handle is valid and owned exclusively by self.
        unsafe { sys::kb_mgba_core_reset(self.handle.as_ptr()) };
        self.sequence = 0;
        Ok(())
    }

    pub fn set_keys(&mut self, keys: u32) -> Result<(), EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        // SAFETY: mask validity is checked by the C shim against the active platform.
        check_status(unsafe { sys::kb_mgba_core_set_keys(self.handle.as_ptr(), keys) })
    }

    pub fn replace_cheats(&mut self, cheats: &[EmulatorCheat]) -> Result<(), EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        if cheats.len() > 128 {
            return Err(EmulatorError::InvalidRom(
                "limite de 128 cheats por ROM excedido".into(),
            ));
        }
        let mut names = Vec::with_capacity(cheats.len());
        let mut codes = Vec::with_capacity(cheats.len());
        for cheat in cheats {
            if cheat.name.trim().is_empty()
                || cheat.name.len() > 64
                || cheat.code.trim().is_empty()
                || cheat.code.len() > 128
            {
                return Err(EmulatorError::InvalidRom(
                    "nome ou codigo de cheat invalido".into(),
                ));
            }
            names.push(CString::new(cheat.name.as_str()).map_err(|_| {
                EmulatorError::InvalidRom("nome do cheat contem caractere nulo".into())
            })?);
            codes.push(CString::new(cheat.code.as_str()).map_err(|_| {
                EmulatorError::InvalidRom("codigo do cheat contem caractere nulo".into())
            })?);
        }
        let mut entries = Vec::with_capacity(cheats.len());
        for ((cheat, name), code) in cheats.iter().zip(&names).zip(&codes) {
            let format = cheat_format_code(self.platform, &cheat.format)?;
            entries.push(KbMgbaCheatEntry {
                name: name.as_ptr(),
                code: code.as_ptr(),
                format,
                enabled: u8::from(cheat.enabled),
            });
        }
        let count = u32::try_from(entries.len())
            .map_err(|_| EmulatorError::InvalidRom("quantidade de cheats invalida".into()))?;
        // SAFETY: C strings and entry pointers stay alive for the synchronous shim call; the shim
        // validates formats and builds every native set before replacing the existing sets.
        check_status(unsafe {
            sys::kb_mgba_core_replace_cheats(self.handle.as_ptr(), entries.as_ptr(), count)
        })
    }

    pub fn save_state(&mut self) -> Result<Vec<u8>, EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        let mut length = 0_u64;
        // SAFETY: core handle and size output pointer are valid and owned by this thread.
        check_status(unsafe { sys::kb_mgba_core_state_size(self.handle.as_ptr(), &mut length) })?;
        let length = usize::try_from(length).map_err(|_| {
            EmulatorError::CoreUnavailable("save state excede limite endereçável".into())
        })?;
        if length == 0 || length > MAX_STATE_BYTES {
            return Err(EmulatorError::CoreUnavailable(
                "tamanho de save state inválido".into(),
            ));
        }
        let mut state = vec![0; length];
        // SAFETY: output buffer is allocated to the validated core state size.
        check_status(unsafe {
            sys::kb_mgba_core_save_state(
                self.handle.as_ptr(),
                state.as_mut_ptr(),
                state.len() as u64,
            )
        })?;
        Ok(state)
    }

    pub fn load_state(&mut self, state: &[u8]) -> Result<(), EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        if state.is_empty() || state.len() > MAX_STATE_BYTES {
            return Err(EmulatorError::InvalidRom(
                "tamanho de save state inválido".into(),
            ));
        }
        // SAFETY: input slice remains live for the call and is validated by mGBA before applying.
        check_status(unsafe {
            sys::kb_mgba_core_load_state(self.handle.as_ptr(), state.as_ptr(), state.len() as u64)
        })?;
        self.sequence = 0;
        Ok(())
    }

    pub fn save_sram(&mut self) -> Result<Vec<u8>, EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        let mut length = 0_u64;
        // SAFETY: core handle and output pointer are valid on the owning thread.
        check_status(unsafe {
            sys::kb_mgba_core_savedata_size(self.handle.as_ptr(), &mut length)
        })?;
        let length = usize::try_from(length)
            .map_err(|_| EmulatorError::CoreUnavailable("SRAM excede limite enderecavel".into()))?;
        if length == 0 {
            return Ok(Vec::new());
        }
        if length > 1024 * 1024 {
            return Err(EmulatorError::CoreUnavailable(
                "tamanho de SRAM invalido".into(),
            ));
        }
        let mut data = vec![0; length];
        // SAFETY: output buffer capacity is the validated cloned save-data size.
        check_status(unsafe {
            sys::kb_mgba_core_savedata_copy(
                self.handle.as_ptr(),
                data.as_mut_ptr(),
                data.len() as u64,
            )
        })?;
        Ok(data)
    }

    pub fn load_sram(&mut self, data: &[u8]) -> Result<(), EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        if data.is_empty() || data.len() > 1024 * 1024 {
            return Err(EmulatorError::InvalidRom("tamanho de SRAM invalido".into()));
        }
        // SAFETY: input slice is live and the shim bounds-checks before restoring.
        check_status(unsafe {
            sys::kb_mgba_core_savedata_restore(
                self.handle.as_ptr(),
                data.as_ptr(),
                data.len() as u64,
            )
        })
    }

    pub fn read_audio(&mut self) -> Result<Vec<i16>, EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        let mut samples = vec![0_i16; 4096 * 2];
        let mut frames = 0_u32;
        // SAFETY: the interleaved stereo buffer has 4096 frames and the output pointer is valid.
        check_status(unsafe {
            sys::kb_mgba_core_read_audio(
                self.handle.as_ptr(),
                samples.as_mut_ptr(),
                4096,
                &mut frames,
            )
        })?;
        samples.truncate(frames as usize * 2);
        Ok(samples)
    }

    pub fn read_memory(
        &mut self,
        domain: KbMgbaMemoryDomain,
        offset: u32,
        length: u32,
    ) -> Result<Vec<u8>, EmulatorError> {
        if !self.loaded {
            return Err(EmulatorError::InvalidState("nenhuma ROM carregada".into()));
        }
        if length == 0 || length > 4096 {
            return Err(EmulatorError::InvalidState(
                "leitura de memória deve ter entre 1 e 4096 bytes".into(),
            ));
        }
        let mut buffer = vec![0_u8; length as usize];
        // SAFETY: core handle is valid on owning thread, buffer has exact `length` capacity,
        // and the C shim validates domain bounds before reading.
        check_status(unsafe {
            sys::kb_mgba_core_read_memory(
                self.handle.as_ptr(),
                domain,
                offset,
                buffer.as_mut_ptr(),
                length,
            )
        })?;
        Ok(buffer)
    }
}

fn cheat_format_code(
    platform: Platform,
    format: &EmulatorCheatFormat,
) -> Result<i32, EmulatorError> {
    let code = match (platform, format) {
        (Platform::Gb | Platform::Gbc, EmulatorCheatFormat::GameBoyAuto) => 0,
        (Platform::Gb | Platform::Gbc, EmulatorCheatFormat::GameBoyGameShark) => 1,
        (Platform::Gb | Platform::Gbc, EmulatorCheatFormat::GameBoyGameGenie) => 2,
        (Platform::Gb | Platform::Gbc, EmulatorCheatFormat::GameBoyVba) => 3,
        (Platform::Gba, EmulatorCheatFormat::GameAdvanceAuto) => 4,
        (Platform::Gba, EmulatorCheatFormat::GameAdvanceCodeBreaker) => 5,
        (Platform::Gba, EmulatorCheatFormat::GameAdvanceGameShark) => 6,
        (Platform::Gba, EmulatorCheatFormat::GameAdvanceActionReplay) => 7,
        (Platform::Gba, EmulatorCheatFormat::GameAdvanceVba) => 8,
        _ => {
            return Err(EmulatorError::InvalidRom(
                "formato de cheat incompativel com a plataforma".into(),
            ));
        }
    };
    Ok(code)
}

impl Drop for MgbaCore {
    fn drop(&mut self) {
        // SAFETY: this handle came from the matching create call and is destroyed exactly once here.
        unsafe { sys::kb_mgba_core_destroy(self.handle.as_ptr()) };
    }
}

fn check_status(status: KbMgbaStatus) -> Result<(), EmulatorError> {
    match status {
        KbMgbaStatus::Ok => Ok(()),
        KbMgbaStatus::InvalidArgument => {
            Err(EmulatorError::InvalidRom("argumento inválido".into()))
        }
        KbMgbaStatus::UnsupportedPlatform => Err(EmulatorError::Unsupported(
            "plataforma não suportada pelo core".into(),
        )),
        KbMgbaStatus::CoreCreateFailed => Err(EmulatorError::CoreUnavailable(
            "mGBA não criou o core".into(),
        )),
        KbMgbaStatus::CoreInitFailed => Err(EmulatorError::CoreUnavailable(
            "mGBA falhou ao inicializar".into(),
        )),
        KbMgbaStatus::RomRejected => Err(EmulatorError::InvalidRom(
            "mGBA rejeitou o conteúdo da ROM".into(),
        )),
        KbMgbaStatus::NotLoaded => Err(EmulatorError::InvalidState("nenhuma ROM carregada".into())),
        KbMgbaStatus::BufferTooSmall => Err(EmulatorError::CoreUnavailable(
            "buffer de frame insuficiente".into(),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use emulator_contracts::EmulatorCheatOrigin;

    #[test]
    fn creates_and_drops_real_gb_and_gba_cores() {
        drop(MgbaCore::new(Platform::Gb).expect("GB core"));
        drop(MgbaCore::new(Platform::Gba).expect("GBA core"));
    }

    #[test]
    fn rejects_empty_rom_before_ffi() {
        let mut core = MgbaCore::new(Platform::Gba).expect("GBA core");
        assert!(matches!(
            core.load_rom(&[]),
            Err(EmulatorError::InvalidRom(_))
        ));
    }

    #[test]
    fn loads_homebrew_fixtures_and_produces_frames() {
        assert_eq!(MgbaCore::audio_sample_rate_hz(), 96_000);
        let root =
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures/generated");
        for (name, platform, expected) in [
            ("kotobaboy-homebrew.gb", Platform::Gb, (160, 144)),
            ("kotobaboy-homebrew.gbc", Platform::Gbc, (160, 144)),
            ("kotobaboy-homebrew.gba", Platform::Gba, (240, 160)),
        ] {
            let bytes = std::fs::read(root.join(name)).expect("generated homebrew fixture");
            let mut core = MgbaCore::new(platform).expect("create core");
            core.load_rom(&bytes).expect("load fixture");
            core.set_keys(if platform == Platform::Gba {
                0x3ff
            } else {
                0xff
            })
            .expect("press platform buttons");
            core.set_keys(0).expect("release platform buttons");
            let frame = core.run_frame().expect("run fixture frame");
            assert_eq!((frame.width, frame.height), expected);
            assert_eq!(frame.rgba.len(), (expected.0 * expected.1 * 4) as usize);
            assert!(core.frame_period().expect("frame timing").as_millis() > 0);
            let samples = core.read_audio().expect("pull stereo audio samples");
            assert_eq!(samples.len() % 2, 0);
            assert!(samples.len() <= 8192);
            assert!(
                !samples.is_empty(),
                "one emulated frame produces stereo samples"
            );
            let savedata = core.save_sram().expect("snapshot cartridge save data");
            assert!(savedata.len() <= 1024 * 1024);
            if !savedata.is_empty() {
                core.load_sram(&savedata)
                    .expect("restore cartridge save data");
            }
        }
    }

    #[test]
    fn real_cores_parse_and_apply_only_platform_compatible_cheats() {
        let root =
            std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../tests/fixtures/generated");
        let gb_rom = std::fs::read(root.join("kotobaboy-homebrew.gb")).expect("GB fixture");
        let mut gb = MgbaCore::new(Platform::Gb).expect("GB core");
        gb.load_rom(&gb_rom).expect("load GB fixture");
        let gb_cheat = EmulatorCheat {
            id: "health".into(),
            name: "Homebrew RAM value".into(),
            code: "C000:42".into(),
            format: EmulatorCheatFormat::GameBoyVba,
            origin: EmulatorCheatOrigin::Manual,
            enabled: true,
        };
        gb.replace_cheats(std::slice::from_ref(&gb_cheat))
            .expect("mGBA parses GB VBA cheat format");
        let gs_cheat = EmulatorCheat {
            id: "wram-write".into(),
            name: "Homebrew WRAM GameShark".into(),
            code: "014200C0".into(),
            format: EmulatorCheatFormat::GameBoyGameShark,
            origin: EmulatorCheatOrigin::Manual,
            enabled: true,
        };
        gb.replace_cheats(std::slice::from_ref(&gs_cheat))
            .expect("mGBA parses GB GameShark cheat format");
        gb.run_frame().expect("GB frame with native cheat active");
        let ram_bytes = gb
            .read_memory(KbMgbaMemoryDomain::Wram, 0, 1)
            .expect("read GB WRAM after cheat");
        assert_eq!(ram_bytes, vec![0x42]);
        assert!(gb.read_memory(KbMgbaMemoryDomain::Wram, 0x2000, 1).is_err());
        let invalid_gb_cheat = EmulatorCheat {
            code: "not a cheat".into(),
            ..gb_cheat
        };
        assert!(gb.replace_cheats(&[invalid_gb_cheat]).is_err());
        gb.replace_cheats(&[]).expect("clear native GB cheats");

        let gba_rom = std::fs::read(root.join("kotobaboy-homebrew.gba")).expect("GBA fixture");
        let mut gba = MgbaCore::new(Platform::Gba).expect("GBA core");
        gba.load_rom(&gba_rom).expect("load GBA fixture");
        let gba_cheat = EmulatorCheat {
            id: "value".into(),
            name: "Homebrew memory value".into(),
            code: "02000000:01".into(),
            format: EmulatorCheatFormat::GameAdvanceVba,
            origin: EmulatorCheatOrigin::Manual,
            enabled: false,
        };
        gba.replace_cheats(&[gba_cheat])
            .expect("mGBA parses GBA VBA cheat format");
        gba.run_frame().expect("GBA frame with disabled cheat set");
        assert!(
            gba.replace_cheats(&[EmulatorCheat {
                id: "wrong-platform".into(),
                name: "Invalid format".into(),
                code: "C000:42".into(),
                format: EmulatorCheatFormat::GameBoyVba,
                origin: EmulatorCheatOrigin::Manual,
                enabled: true,
            }])
            .is_err()
        );
    }

    #[test]
    fn save_state_round_trip_restores_deterministic_frame() {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../tests/fixtures/generated/kotobaboy-homebrew.gba");
        let rom = std::fs::read(path).expect("homebrew GBA fixture");
        let mut core = MgbaCore::new(Platform::Gba).expect("create GBA core");
        core.load_rom(&rom).expect("load homebrew");
        core.run_frame().expect("advance before save");
        let state = core.save_state().expect("serialize core state");
        assert!(!state.is_empty());
        let expected = core.run_frame().expect("advance after save");
        core.load_state(&state).expect("restore core state");
        let restored = core.run_frame().expect("replay restored frame");
        assert_eq!(
            (restored.width, restored.height),
            (expected.width, expected.height)
        );
        assert_eq!(restored.rgba, expected.rgba);
    }

    #[test]
    fn restores_and_snapshots_real_cartridge_ram() {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../tests/fixtures/generated/kotobaboy-homebrew-save.gb");
        let rom = std::fs::read(path).expect("homebrew GB fixture with RAM");
        let mut core = MgbaCore::new(Platform::Gb).expect("create GB core");
        core.load_rom(&rom).expect("load RAM homebrew");
        core.run_frame().expect("execute RAM write");
        let saved = core.save_sram().expect("snapshot GB RAM");
        assert_eq!(saved.len(), 8 * 1024);
        let mut changed = saved.clone();
        changed[0] = 0x19;
        core.load_sram(&changed).expect("restore GB RAM");
        assert_eq!(core.save_sram().expect("snapshot restored RAM")[0], 0x19);
    }
}
