use std::ffi::c_char;
use std::ffi::c_void;

#[repr(C)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum KbMgbaStatus {
    Ok = 0,
    InvalidArgument = 1,
    UnsupportedPlatform = 2,
    CoreCreateFailed = 3,
    CoreInitFailed = 4,
    RomRejected = 5,
    NotLoaded = 6,
    BufferTooSmall = 7,
}

#[repr(C)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum KbMgbaPlatform {
    Gba = 0,
    Gb = 1,
}

#[repr(C)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum KbMgbaMemoryDomain {
    Wram = 0,
    Iwram = 1,
    Vram = 2,
    Oam = 3,
}

#[repr(C)]
#[derive(Clone, Copy)]
pub struct KbMgbaCheatEntry {
    pub name: *const c_char,
    pub code: *const c_char,
    pub format: i32,
    pub enabled: u8,
}

unsafe extern "C" {
    pub fn kb_mgba_abi_version() -> u32;
    pub fn kb_mgba_audio_sample_rate_hz() -> u32;
    pub fn kb_mgba_core_create(
        platform: KbMgbaPlatform,
        out_core: *mut *mut c_void,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_destroy(core: *mut c_void);
    pub fn kb_mgba_core_platform(core: *const c_void) -> KbMgbaPlatform;
    pub fn kb_mgba_core_load_rom(core: *mut c_void, bytes: *const u8, length: u64) -> KbMgbaStatus;
    pub fn kb_mgba_core_run_frame(core: *mut c_void) -> KbMgbaStatus;
    pub fn kb_mgba_core_copy_rgba(
        core: *mut c_void,
        output: *mut u8,
        capacity: u64,
        width: *mut u32,
        height: *mut u32,
        stride: *mut u64,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_frame_timing(
        core: *mut c_void,
        cycles: *mut u32,
        frequency: *mut u32,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_reset(core: *mut c_void);
    pub fn kb_mgba_core_set_keys(core: *mut c_void, keys: u32) -> KbMgbaStatus;
    pub fn kb_mgba_core_replace_cheats(
        core: *mut c_void,
        entries: *const KbMgbaCheatEntry,
        count: u32,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_state_size(core: *mut c_void, size: *mut u64) -> KbMgbaStatus;
    pub fn kb_mgba_core_save_state(
        core: *mut c_void,
        output: *mut u8,
        capacity: u64,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_load_state(
        core: *mut c_void,
        state: *const u8,
        length: u64,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_savedata_size(core: *mut c_void, size: *mut u64) -> KbMgbaStatus;
    pub fn kb_mgba_core_savedata_copy(
        core: *mut c_void,
        output: *mut u8,
        capacity: u64,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_savedata_restore(
        core: *mut c_void,
        data: *const u8,
        length: u64,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_read_audio(
        core: *mut c_void,
        output: *mut i16,
        capacity_frames: u32,
        frames_read: *mut u32,
    ) -> KbMgbaStatus;
    pub fn kb_mgba_core_read_memory(
        core: *mut c_void,
        domain: KbMgbaMemoryDomain,
        offset: u32,
        output: *mut u8,
        length: u32,
    ) -> KbMgbaStatus;
}
