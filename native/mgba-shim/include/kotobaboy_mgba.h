#ifndef KOTOBA_MGBA_H
#define KOTOBA_MGBA_H

#include <stdint.h>

#if defined(_WIN32) && defined(KOTOBA_MGBA_SHARED)
#  if defined(KOTOBA_MGBA_BUILD)
#    define KOTOBA_MGBA_API __declspec(dllexport)
#  else
#    define KOTOBA_MGBA_API __declspec(dllimport)
#  endif
#else
#  define KOTOBA_MGBA_API
#endif

#ifdef __cplusplus
extern "C" {
#endif

#define KOTOBA_MGBA_ABI_VERSION 4u
#define KOTOBA_MGBA_AUDIO_SAMPLE_RATE_HZ 96000u

typedef struct kb_mgba_core kb_mgba_core;

typedef enum kb_mgba_status {
    KB_MGBA_OK = 0,
    KB_MGBA_INVALID_ARGUMENT = 1,
    KB_MGBA_UNSUPPORTED_PLATFORM = 2,
    KB_MGBA_CORE_CREATE_FAILED = 3,
    KB_MGBA_CORE_INIT_FAILED = 4,
    KB_MGBA_ROM_REJECTED = 5,
    KB_MGBA_NOT_LOADED = 6,
    KB_MGBA_BUFFER_TOO_SMALL = 7
} kb_mgba_status;

typedef enum kb_mgba_platform {
    KB_MGBA_PLATFORM_GBA = 0,
    KB_MGBA_PLATFORM_GB = 1
} kb_mgba_platform;

typedef enum kb_mgba_cheat_format {
    KB_MGBA_CHEAT_GB_AUTO = 0,
    KB_MGBA_CHEAT_GB_GAMESHARK = 1,
    KB_MGBA_CHEAT_GB_GAME_GENIE = 2,
    KB_MGBA_CHEAT_GB_VBA = 3,
    KB_MGBA_CHEAT_GBA_AUTO = 4,
    KB_MGBA_CHEAT_GBA_CODEBREAKER = 5,
    KB_MGBA_CHEAT_GBA_GAMESHARK = 6,
    KB_MGBA_CHEAT_GBA_ACTION_REPLAY = 7,
    KB_MGBA_CHEAT_GBA_VBA = 8
} kb_mgba_cheat_format;

typedef enum kb_mgba_memory_domain {
    KB_MGBA_MEM_WRAM = 0,
    KB_MGBA_MEM_IWRAM = 1,
    KB_MGBA_MEM_VRAM = 2,
    KB_MGBA_MEM_OAM = 3
} kb_mgba_memory_domain;

typedef struct kb_mgba_cheat_entry {
    const char* name;
    const char* code;
    kb_mgba_cheat_format format;
    uint8_t enabled;
} kb_mgba_cheat_entry;

KOTOBA_MGBA_API uint32_t kb_mgba_abi_version(void);
KOTOBA_MGBA_API uint32_t kb_mgba_audio_sample_rate_hz(void);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_create(kb_mgba_platform platform, kb_mgba_core** out_core);
KOTOBA_MGBA_API void kb_mgba_core_destroy(kb_mgba_core* core);
KOTOBA_MGBA_API kb_mgba_platform kb_mgba_core_platform(const kb_mgba_core* core);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_load_rom(kb_mgba_core* core, const uint8_t* bytes, uint64_t length);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_run_frame(kb_mgba_core* core);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_copy_rgba(kb_mgba_core* core, uint8_t* output, uint64_t capacity, uint32_t* width, uint32_t* height, uint64_t* stride);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_frame_timing(kb_mgba_core* core, uint32_t* cycles, uint32_t* frequency);
KOTOBA_MGBA_API void kb_mgba_core_reset(kb_mgba_core* core);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_set_keys(kb_mgba_core* core, uint32_t keys);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_replace_cheats(kb_mgba_core* core, const kb_mgba_cheat_entry* entries, uint32_t count);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_state_size(kb_mgba_core* core, uint64_t* size);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_save_state(kb_mgba_core* core, uint8_t* output, uint64_t capacity);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_load_state(kb_mgba_core* core, const uint8_t* state, uint64_t length);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_savedata_size(kb_mgba_core* core, uint64_t* size);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_savedata_copy(kb_mgba_core* core, uint8_t* output, uint64_t capacity);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_savedata_restore(kb_mgba_core* core, const uint8_t* data, uint64_t length);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_read_audio(kb_mgba_core* core, int16_t* interleaved_stereo, uint32_t capacity_frames, uint32_t* frames_read);
KOTOBA_MGBA_API kb_mgba_status kb_mgba_core_read_memory(kb_mgba_core* core, kb_mgba_memory_domain domain, uint32_t offset, uint8_t* output, uint32_t length);

#ifdef __cplusplus
}
#endif

#endif
