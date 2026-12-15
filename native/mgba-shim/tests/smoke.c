#include "kotobaboy_mgba.h"

#include <stdio.h>
#include <stdlib.h>

static uint8_t* read_fixture(const char* path, size_t* length) {
    FILE* file = fopen(path, "rb");
    if (!file || fseek(file, 0, SEEK_END) != 0) {
        if (file) fclose(file);
        return NULL;
    }
    const long file_size = ftell(file);
    if (file_size <= 0 || fseek(file, 0, SEEK_SET) != 0) {
        fclose(file);
        return NULL;
    }
    uint8_t* bytes = (uint8_t*) malloc((size_t) file_size);
    if (!bytes) {
        fclose(file);
        return NULL;
    }
    const size_t read_size = fread(bytes, 1, (size_t) file_size, file);
    fclose(file);
    if (read_size != (size_t) file_size) {
        free(bytes);
        return NULL;
    }
    *length = read_size;
    return bytes;
}

static int run_fixture(const char* path, kb_mgba_platform platform, uint32_t expected_width, uint32_t expected_height, int check_homebrew_pixels, int check_audio) {
    size_t rom_size = 0;
    uint8_t* rom = read_fixture(path, &rom_size);
    if (!rom) return 10;
    kb_mgba_core* core = NULL;
    if (kb_mgba_core_create(platform, &core) != KB_MGBA_OK) { free(rom); return 11; }
    const kb_mgba_status load_status = kb_mgba_core_load_rom(core, rom, rom_size);
    free(rom);
    if (load_status != KB_MGBA_OK) { kb_mgba_core_destroy(core); return 12; }

    uint32_t cycles = 0;
    uint32_t frequency = 0;
    if (kb_mgba_core_frame_timing(core, &cycles, &frequency) != KB_MGBA_OK || cycles == 0 || frequency == 0) {
        kb_mgba_core_destroy(core);
        return 13;
    }
    int non_silent_audio = 0;
    for (unsigned i = 0; i < 3; ++i) {
        if (kb_mgba_core_run_frame(core) != KB_MGBA_OK) { kb_mgba_core_destroy(core); return 14; }
        if (check_audio) {
            int16_t samples[4096 * 2] = {0};
            uint32_t frames_read = 0;
            if (kb_mgba_core_read_audio(core, samples, 4096, &frames_read) != KB_MGBA_OK || frames_read == 0) {
                kb_mgba_core_destroy(core);
                return 19;
            }
            for (uint32_t sample = 0; sample < frames_read * 2; ++sample) {
                if (samples[sample] != 0) {
                    non_silent_audio = 1;
                    break;
                }
            }
        }
    }
    if (check_audio && !non_silent_audio) { kb_mgba_core_destroy(core); return 20; }

    uint8_t* rgba = (uint8_t*) malloc(256u * 160u * 4u);
    if (!rgba) { kb_mgba_core_destroy(core); return 15; }
    uint32_t width = 0;
    uint32_t height = 0;
    uint64_t stride = 0;
    const kb_mgba_status frame_status = kb_mgba_core_copy_rgba(core, rgba, 256u * 160u * 4u, &width, &height, &stride);
    int result = 0;
    if (frame_status != KB_MGBA_OK) result = 16;
    else if (width != expected_width || height != expected_height || stride != (uint64_t) width * 4u) result = 17;
    else if (check_homebrew_pixels) {
        unsigned non_black = 0;
        for (size_t i = 0; i < (size_t) width * height; ++i) {
            if (rgba[i * 4] != 0 || rgba[i * 4 + 1] != 0 || rgba[i * 4 + 2] != 0) ++non_black;
        }
        if (non_black < (width * height) / 2u) result = 18;
    }
    free(rgba);
    uint8_t wram_sample[4] = {0};
    if (kb_mgba_core_read_memory(core, KB_MGBA_MEM_WRAM, 0, wram_sample, 4) != KB_MGBA_OK) {
        result = 19;
    }
    kb_mgba_core_destroy(core);
    return result;
}

int main(int argc, char** argv) {
    if (kb_mgba_abi_version() != KOTOBA_MGBA_ABI_VERSION) {
        fprintf(stderr, "ABI mismatch: shim=%u header=%u\n", kb_mgba_abi_version(), KOTOBA_MGBA_ABI_VERSION);
        return 1;
    }
    if (kb_mgba_core_create(KB_MGBA_PLATFORM_GBA, NULL) != KB_MGBA_INVALID_ARGUMENT) return 2;
    if (kb_mgba_core_run_frame(NULL) != KB_MGBA_INVALID_ARGUMENT) return 3;
    if (argc != 5) return 4;

    int result = run_fixture(argv[1], KB_MGBA_PLATFORM_GB, 160, 144, 1, 0);
    if (result != 0) return 20 + result;
    result = run_fixture(argv[2], KB_MGBA_PLATFORM_GB, 160, 144, 0, 0);
    if (result != 0) return 40 + result;
    result = run_fixture(argv[3], KB_MGBA_PLATFORM_GBA, 240, 160, 0, 0);
    if (result != 0) return 60 + result;
    result = run_fixture(argv[4], KB_MGBA_PLATFORM_GB, 160, 144, 0, 1);
    if (result != 0) return 80 + result;
    return 0;
}
