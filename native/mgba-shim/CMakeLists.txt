cmake_minimum_required(VERSION 3.25)
project(kotobaboy_mgba_shim VERSION 1.0.0 LANGUAGES C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreadedDLL")

set(MGBA_SOURCE_DIR "${CMAKE_CURRENT_LIST_DIR}/../dependencies/mgba" CACHE PATH "Pinned mGBA source")
if(NOT EXISTS "${MGBA_SOURCE_DIR}/CMakeLists.txt")
  message(FATAL_ERROR "Pinned mGBA source missing at ${MGBA_SOURCE_DIR}. Run scripts/fetch-mgba.ps1 first.")
endif()

set(LIBMGBA_ONLY ON CACHE BOOL "Build mGBA core only" FORCE)
set(M_CORE_GB ON CACHE BOOL "Include GB/GBC cores" FORCE)
set(M_CORE_GBA ON CACHE BOOL "Include GBA core" FORCE)
set(BUILD_STATIC ON CACHE BOOL "Build static mGBA library" FORCE)
set(BUILD_SHARED OFF CACHE BOOL "Do not build mGBA DLL" FORCE)
set(BUILD_TEST OFF CACHE BOOL "Do not build upstream harness" FORCE)
set(BUILD_SUITE OFF CACHE BOOL "Do not build upstream suite" FORCE)
set(BUILD_SDL OFF CACHE BOOL "No SDL frontend" FORCE)
set(BUILD_QT OFF CACHE BOOL "No Qt frontend" FORCE)
set(BUILD_LIBRETRO OFF CACHE BOOL "No Libretro frontend" FORCE)
set(BUILD_PYTHON OFF CACHE BOOL "No Python frontend" FORCE)

add_subdirectory("${MGBA_SOURCE_DIR}" "mgba")

add_library(kotobaboy_mgba_shim STATIC src/mgba_shim.c)
target_include_directories(kotobaboy_mgba_shim PUBLIC include)
target_link_libraries(kotobaboy_mgba_shim PUBLIC mgba)
target_compile_definitions(kotobaboy_mgba_shim PRIVATE KOTOBA_MGBA_BUILD)
if(MSVC)
  target_compile_options(kotobaboy_mgba_shim PRIVATE /W4 /WX)
else()
  target_compile_options(kotobaboy_mgba_shim PRIVATE -Wall -Wextra -Werror)
endif()

add_executable(mgba-shim-smoke tests/smoke.c)
target_link_libraries(mgba-shim-smoke PRIVATE kotobaboy_mgba_shim)
enable_testing()
set(KOTOBA_FIXTURES "${CMAKE_CURRENT_LIST_DIR}/../../tests/fixtures/generated")
add_test(NAME mgba-shim-smoke COMMAND mgba-shim-smoke
  "${KOTOBA_FIXTURES}/kotobaboy-homebrew.gb"
  "${KOTOBA_FIXTURES}/kotobaboy-homebrew.gbc"
  "${KOTOBA_FIXTURES}/kotobaboy-homebrew.gba"
  "${KOTOBA_FIXTURES}/kotobaboy-homebrew-audio.gb")
