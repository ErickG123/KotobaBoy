#include "kotobaboy_mgba.h"

#include <mgba/core/core.h>
#include <mgba/core/blip_buf.h>
#include <mgba/core/cheats.h>
#include <mgba/internal/gb/cheats.h>
#include <mgba/internal/gba/cheats.h>
#include <mgba/internal/gb/input.h>
#include <mgba/internal/gba/input.h>
#include <mgba-util/vfs.h>

#include <stdlib.h>
#include <string.h>

#define KB_MAX_ROM_BYTES (64u * 1024u * 1024u)
#define KB_VIDEO_STRIDE 256u
#define KB_VIDEO_HEIGHT 160u

struct kb_mgba_core {
    struct mCore* core;
    kb_mgba_platform platform;
    color_t* video;
    bool loaded;
};

uint32_t kb_mgba_abi_version(void) {
    return KOTOBA_MGBA_ABI_VERSION;
}

uint32_t kb_mgba_audio_sample_rate_hz(void) {
    return KOTOBA_MGBA_AUDIO_SAMPLE_RATE_HZ;
}

kb_mgba_status kb_mgba_core_create(kb_mgba_platform platform, kb_mgba_core** out_core) {
    if (!out_core) {
        return KB_MGBA_INVALID_ARGUMENT;
    }
    *out_core = NULL;

    enum mPlatform native_platform;
    switch (platform) {
    case KB_MGBA_PLATFORM_GBA:
        native_platform = mPLATFORM_GBA;
        break;
    case KB_MGBA_PLATFORM_GB:
        native_platform = mPLATFORM_GB;
        break;
    default:
        return KB_MGBA_UNSUPPORTED_PLATFORM;
    }

    struct mCore* native_core = mCoreCreate(native_platform);
    if (!native_core) {
        return KB_MGBA_CORE_CREATE_FAILED;
    }
    if (!native_core->init(native_core)) {
        free(native_core);
        return KB_MGBA_CORE_INIT_FAILED;
    }
    mCoreInitConfig(native_core, "kotobaboy");
    mCoreLoadConfig(native_core);
    /* mCoreCreate zero-initializes options; mGBA frontends normally supply
       a non-zero volume. Keep game audio enabled and control user mute/gain
       in the output backend instead of inheriting a silent default. */
    mCoreConfigSetOverrideIntValue(&native_core->config, "volume", 0x100);
    mCoreConfigSetOverrideValue(&native_core->config, "mute", "false");
    mCoreConfigSetUIntValue(&native_core->config, "sampleRate", KOTOBA_MGBA_AUDIO_SAMPLE_RATE_HZ);
    mCoreConfigSetUIntValue(&native_core->config, "audioBuffers", 4096);
    mCoreLoadForeignConfig(native_core, &native_core->config);

    kb_mgba_core* handle = calloc(1, sizeof(*handle));
    if (!handle) {
        native_core->deinit(native_core);
        return KB_MGBA_CORE_INIT_FAILED;
    }
    handle->core = native_core;
    handle->platform = platform;
    handle->video = calloc(KB_VIDEO_STRIDE * KB_VIDEO_HEIGHT, sizeof(color_t));
    if (!handle->video) {
        mCoreConfigDeinit(&native_core->config);
        native_core->deinit(native_core);
        free(handle);
        return KB_MGBA_CORE_INIT_FAILED;
    }
    native_core->setVideoBuffer(native_core, handle->video, KB_VIDEO_STRIDE);
    *out_core = handle;
    return KB_MGBA_OK;
}

void kb_mgba_core_destroy(kb_mgba_core* handle) {
    if (!handle) {
        return;
    }
    if (handle->core) {
        /* mGBA's core deinit callback releases the core allocation itself. */
        mCoreConfigDeinit(&handle->core->config);
        handle->core->deinit(handle->core);
    }
    free(handle->video);
    free(handle);
}

kb_mgba_platform kb_mgba_core_platform(const kb_mgba_core* handle) {
    return handle ? handle->platform : (kb_mgba_platform)-1;
}

kb_mgba_status kb_mgba_core_load_rom(kb_mgba_core* handle, const uint8_t* bytes, uint64_t length) {
    if (!handle || !handle->core || !bytes || length == 0 || length > KB_MAX_ROM_BYTES || length > SIZE_MAX) {
        return KB_MGBA_INVALID_ARGUMENT;
    }
    /* mGBA retains the VFile for the ROM lifetime; copy so Rust can release its input slice. */
    struct VFile* file = VFileMemChunk(bytes, (size_t) length);
    if (!file) {
        return KB_MGBA_ROM_REJECTED;
    }
    const bool loaded = handle->core->loadROM(handle->core, file);
    if (!loaded) {
        file->close(file);
        handle->loaded = false;
        return KB_MGBA_ROM_REJECTED;
    }
    handle->core->reset(handle->core);
    handle->core->setVideoBuffer(handle->core, handle->video, KB_VIDEO_STRIDE);
    handle->loaded = true;
    return KB_MGBA_OK;
}

kb_mgba_status kb_mgba_core_run_frame(kb_mgba_core* handle) {
    if (!handle || !handle->core) {
        return KB_MGBA_INVALID_ARGUMENT;
    }
    if (!handle->loaded) {
        return KB_MGBA_NOT_LOADED;
    }
    handle->core->runFrame(handle->core);
    return KB_MGBA_OK;
}

kb_mgba_status kb_mgba_core_frame_timing(kb_mgba_core* handle, uint32_t* cycles, uint32_t* frequency) {
    if (!handle || !handle->core || !cycles || !frequency) {
        return KB_MGBA_INVALID_ARGUMENT;
    }
    if (!handle->loaded) {
        return KB_MGBA_NOT_LOADED;
    }
    const int32_t native_cycles = handle->core->frameCycles(handle->core);
    const int32_t native_frequency = handle->core->frequency(handle->core);
    if (native_cycles <= 0 || native_frequency <= 0) {
        return KB_MGBA_CORE_INIT_FAILED;
    }
    *cycles = (uint32_t) native_cycles;
    *frequency = (uint32_t) native_frequency;
    return KB_MGBA_OK;
}

kb_mgba_status kb_mgba_core_copy_rgba(kb_mgba_core* handle, uint8_t* output, uint64_t capacity, uint32_t* width, uint32_t* height, uint64_t* stride) {
    if (!handle || !handle->core || !output || !width || !height || !stride) {
        return KB_MGBA_INVALID_ARGUMENT;
    }
    if (!handle->loaded) {
        return KB_MGBA_NOT_LOADED;
    }
    unsigned frame_width = 0;
    unsigned frame_height = 0;
    const void* pixels = NULL;
    size_t pixel_stride = 0;
    handle->core->desiredVideoDimensions(handle->core, &frame_width, &frame_height);
    handle->core->getPixels(handle->core, &pixels, &pixel_stride);
    const uint64_t output_stride = (uint64_t) frame_width * 4u;
    const uint64_t required = output_stride * frame_height;
    if (!pixels || frame_width == 0 || frame_height == 0 || frame_width > KB_VIDEO_STRIDE || frame_height > KB_VIDEO_HEIGHT || pixel_stride < frame_width) {
        return KB_MGBA_CORE_INIT_FAILED;
    }
    if (capacity < required) {
        return KB_MGBA_BUFFER_TOO_SMALL;
    }
    const color_t* source = (const color_t*) pixels;
    uint8_t* destination = output;
    for (unsigned y = 0; y < frame_height; ++y) {
        for (unsigned x = 0; x < frame_width; ++x) {
            const uint32_t color = (uint32_t) source[(size_t) y * pixel_stride + x];
#ifdef COLOR_16_BIT
            const uint32_t red = ((color & 0x001Fu) * 255u + 15u) / 31u;
            const uint32_t green = (((color >> 5) & 0x001Fu) * 255u + 15u) / 31u;
            const uint32_t blue = (((color >> 10) & 0x001Fu) * 255u + 15u) / 31u;
#else
            const uint32_t red = color & 0xFFu;
            const uint32_t green = (color >> 8) & 0xFFu;
            const uint32_t blue = (color >> 16) & 0xFFu;
#endif
            const size_t offset = ((size_t) y * frame_width + x) * 4u;
            destination[offset] = (uint8_t) red;
            destination[offset + 1] = (uint8_t) green;
            destination[offset + 2] = (uint8_t) blue;
            destination[offset + 3] = 0xFFu;
        }
    }
    *width = frame_width;
    *height = frame_height;
    *stride = output_stride;
    return KB_MGBA_OK;
}

void kb_mgba_core_reset(kb_mgba_core* handle) {
    if (handle && handle->core && handle->loaded) {
        handle->core->reset(handle->core);
        handle->core->setVideoBuffer(handle->core, handle->video, KB_VIDEO_STRIDE);
    }
}

kb_mgba_status kb_mgba_core_set_keys(kb_mgba_core* handle, uint32_t keys) {
    if (!handle || !handle->core) return KB_MGBA_INVALID_ARGUMENT;
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    const uint32_t valid = handle->platform == KB_MGBA_PLATFORM_GBA
        ? ((1u << GBA_KEY_MAX) - 1u) : ((1u << GB_KEY_MAX) - 1u);
    if (keys & ~valid) return KB_MGBA_INVALID_ARGUMENT;
    handle->core->setKeys(handle->core, keys);
    return KB_MGBA_OK;
}

static size_t kb_bounded_string_length(const char* value, size_t limit) {
    if (!value) return limit + 1;
    size_t length = 0;
    while (length <= limit && value[length] != '\0') ++length;
    return length;
}

static void kb_destroy_prepared_cheats(struct mCheatSet** sets, uint32_t count) {
    if (!sets) return;
    for (uint32_t i = 0; i < count; ++i) {
        if (sets[i]) mCheatSetDeinit(sets[i]);
    }
    free(sets);
}

kb_mgba_status kb_mgba_core_replace_cheats(kb_mgba_core* handle, const kb_mgba_cheat_entry* entries, uint32_t count) {
    if (!handle || !handle->core || (count > 0 && !entries) || count > 128u) {
        return KB_MGBA_INVALID_ARGUMENT;
    }
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    struct mCheatDevice* device = handle->core->cheatDevice(handle->core);
    if (!device || !device->createSet) return KB_MGBA_CORE_INIT_FAILED;
    struct mCheatSet** prepared = calloc(count, sizeof(*prepared));
    if (count > 0 && !prepared) return KB_MGBA_CORE_INIT_FAILED;

    for (uint32_t i = 0; i < count; ++i) {
        const kb_mgba_cheat_entry* entry = &entries[i];
        if (kb_bounded_string_length(entry->name, 64u) == 0 ||
            kb_bounded_string_length(entry->name, 64u) > 64u ||
            kb_bounded_string_length(entry->code, 128u) == 0 ||
            kb_bounded_string_length(entry->code, 128u) > 128u || entry->enabled > 1u) {
            kb_destroy_prepared_cheats(prepared, count);
            return KB_MGBA_INVALID_ARGUMENT;
        }
        int native_format;
        if (handle->platform == KB_MGBA_PLATFORM_GBA) {
            switch (entry->format) {
            case KB_MGBA_CHEAT_GBA_AUTO: native_format = GBA_CHEAT_AUTODETECT; break;
            case KB_MGBA_CHEAT_GBA_CODEBREAKER: native_format = GBA_CHEAT_CODEBREAKER; break;
            case KB_MGBA_CHEAT_GBA_GAMESHARK: native_format = GBA_CHEAT_GAMESHARK; break;
            case KB_MGBA_CHEAT_GBA_ACTION_REPLAY: native_format = GBA_CHEAT_PRO_ACTION_REPLAY; break;
            case KB_MGBA_CHEAT_GBA_VBA: native_format = GBA_CHEAT_VBA; break;
            default:
                kb_destroy_prepared_cheats(prepared, count);
                return KB_MGBA_INVALID_ARGUMENT;
            }
        } else {
            switch (entry->format) {
            case KB_MGBA_CHEAT_GB_AUTO: native_format = GB_CHEAT_AUTODETECT; break;
            case KB_MGBA_CHEAT_GB_GAMESHARK: native_format = GB_CHEAT_GAMESHARK; break;
            case KB_MGBA_CHEAT_GB_GAME_GENIE: native_format = GB_CHEAT_GAME_GENIE; break;
            case KB_MGBA_CHEAT_GB_VBA: native_format = GB_CHEAT_VBA; break;
            default:
                kb_destroy_prepared_cheats(prepared, count);
                return KB_MGBA_INVALID_ARGUMENT;
            }
        }
        prepared[i] = device->createSet(device, entry->name);
        if (!prepared[i]) {
            kb_destroy_prepared_cheats(prepared, count);
            return KB_MGBA_CORE_INIT_FAILED;
        }
        if (!mCheatAddLine(prepared[i], entry->code, native_format)) {
            kb_destroy_prepared_cheats(prepared, count);
            return KB_MGBA_INVALID_ARGUMENT;
        }
        prepared[i]->enabled = entry->enabled != 0;
    }

    while (mCheatSetsSize(&device->cheats) > 0) {
        struct mCheatSet* old_set = *mCheatSetsGetPointer(&device->cheats, 0);
        mCheatRemoveSet(device, old_set);
        mCheatSetDeinit(old_set);
    }
    for (uint32_t i = 0; i < count; ++i) {
        mCheatAddSet(device, prepared[i]);
    }
    free(prepared);
    return KB_MGBA_OK;
}

kb_mgba_status kb_mgba_core_state_size(kb_mgba_core* handle, uint64_t* size) {
    if (!handle || !handle->core || !size) return KB_MGBA_INVALID_ARGUMENT;
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    const size_t native_size = handle->core->stateSize(handle->core);
    if (native_size == 0 || native_size > 64u * 1024u * 1024u) return KB_MGBA_CORE_INIT_FAILED;
    *size = (uint64_t) native_size;
    return KB_MGBA_OK;
}

kb_mgba_status kb_mgba_core_save_state(kb_mgba_core* handle, uint8_t* output, uint64_t capacity) {
    if (!handle || !handle->core || !output) return KB_MGBA_INVALID_ARGUMENT;
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    const size_t required = handle->core->stateSize(handle->core);
    if (required == 0 || required > 64u * 1024u * 1024u) return KB_MGBA_CORE_INIT_FAILED;
    if (capacity < required) return KB_MGBA_BUFFER_TOO_SMALL;
    return handle->core->saveState(handle->core, output) ? KB_MGBA_OK : KB_MGBA_CORE_INIT_FAILED;
}

kb_mgba_status kb_mgba_core_load_state(kb_mgba_core* handle, const uint8_t* state, uint64_t length) {
    if (!handle || !handle->core || !state) return KB_MGBA_INVALID_ARGUMENT;
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    const size_t required = handle->core->stateSize(handle->core);
    if (required == 0 || length != required) return KB_MGBA_INVALID_ARGUMENT;
    return handle->core->loadState(handle->core, state) ? KB_MGBA_OK : KB_MGBA_ROM_REJECTED;
}

kb_mgba_status kb_mgba_core_savedata_size(kb_mgba_core* handle, uint64_t* size) {
    if (!handle || !handle->core || !size) return KB_MGBA_INVALID_ARGUMENT;
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    void* data = NULL;
    const size_t length = handle->core->savedataClone(handle->core, &data);
    free(data);
    if (length > 1024u * 1024u) return KB_MGBA_CORE_INIT_FAILED;
    *size = (uint64_t) length;
    return KB_MGBA_OK;
}

kb_mgba_status kb_mgba_core_savedata_copy(kb_mgba_core* handle, uint8_t* output, uint64_t capacity) {
    if (!handle || !handle->core || !output) return KB_MGBA_INVALID_ARGUMENT;
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    void* data = NULL;
    const size_t length = handle->core->savedataClone(handle->core, &data);
    if (!data || length == 0 || length > 1024u * 1024u) { free(data); return KB_MGBA_CORE_INIT_FAILED; }
    if (capacity < length) { free(data); return KB_MGBA_BUFFER_TOO_SMALL; }
    memcpy(output, data, length);
    free(data);
    return KB_MGBA_OK;
}

kb_mgba_status kb_mgba_core_savedata_restore(kb_mgba_core* handle, const uint8_t* data, uint64_t length) {
    if (!handle || !handle->core || !data || length == 0 || length > 1024u * 1024u) return KB_MGBA_INVALID_ARGUMENT;
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    return handle->core->savedataRestore(handle->core, data, (size_t) length, true) ? KB_MGBA_OK : KB_MGBA_ROM_REJECTED;
}

kb_mgba_status kb_mgba_core_read_audio(kb_mgba_core* handle, int16_t* output, uint32_t capacity_frames, uint32_t* frames_read) {
    if (!handle || !handle->core || !output || !frames_read || capacity_frames > 4096) return KB_MGBA_INVALID_ARGUMENT;
    if (!handle->loaded) return KB_MGBA_NOT_LOADED;
    blip_t* left = handle->core->getAudioChannel(handle->core, 0);
    blip_t* right = handle->core->getAudioChannel(handle->core, 1);
    if (!left || !right) return KB_MGBA_CORE_INIT_FAILED;
    int available = blip_samples_avail(left);
    const int right_available = blip_samples_avail(right);
    if (right_available < available) available = right_available;
    if (available < 0) return KB_MGBA_CORE_INIT_FAILED;
    if ((uint32_t) available > capacity_frames) available = (int) capacity_frames;
    const int read_left = blip_read_samples(left, output, available, 1);
    const int read_right = blip_read_samples(right, output + 1, available, 1);
    if (read_left != read_right) return KB_MGBA_CORE_INIT_FAILED;
    *frames_read = (uint32_t) read_left;
    return KB_MGBA_OK;
}

kb_mgba_status kb_mgba_core_read_memory(kb_mgba_core* handle, kb_mgba_memory_domain domain, uint32_t offset, uint8_t* output, uint32_t length) {
    if (!handle || !handle->core || !output || length == 0 || length > 4096u) {
        return KB_MGBA_INVALID_ARGUMENT;
    }
    if (!handle->loaded) {
        return KB_MGBA_NOT_LOADED;
    }
    uint32_t base = 0;
    uint32_t size = 0;
    if (handle->platform == KB_MGBA_PLATFORM_GB) {
        switch (domain) {
        case KB_MGBA_MEM_WRAM:
            base = 0xC000u;
            size = 0x2000u;
            break;
        case KB_MGBA_MEM_IWRAM:
            base = 0xFF80u;
            size = 0x007Fu;
            break;
        case KB_MGBA_MEM_VRAM:
            base = 0x8000u;
            size = 0x2000u;
            break;
        case KB_MGBA_MEM_OAM:
            base = 0xFE00u;
            size = 0x00A0u;
            break;
        default:
            return KB_MGBA_INVALID_ARGUMENT;
        }
    } else if (handle->platform == KB_MGBA_PLATFORM_GBA) {
        switch (domain) {
        case KB_MGBA_MEM_WRAM:
            base = 0x02000000u;
            size = 0x00040000u;
            break;
        case KB_MGBA_MEM_IWRAM:
            base = 0x03000000u;
            size = 0x00008000u;
            break;
        case KB_MGBA_MEM_VRAM:
            base = 0x06000000u;
            size = 0x00018000u;
            break;
        case KB_MGBA_MEM_OAM:
            base = 0x07000000u;
            size = 0x00000400u;
            break;
        default:
            return KB_MGBA_INVALID_ARGUMENT;
        }
    } else {
        return KB_MGBA_UNSUPPORTED_PLATFORM;
    }
    if (offset >= size || length > size - offset) {
        return KB_MGBA_INVALID_ARGUMENT;
    }
    for (uint32_t i = 0; i < length; ++i) {
        output[i] = (uint8_t) (handle->core->busRead8(handle->core, base + offset + i) & 0xFFu);
    }
    return KB_MGBA_OK;
}
