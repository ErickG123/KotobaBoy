# KB-10 — Audio playback startup

## Status

PARTIAL. The startup regression is fixed and code-level validations pass. Audible output has not been confirmed against a ROM in the installed desktop app or on the user's audio device.

## Finding

`EmulatorPage` listened for pointer/keyboard gestures and called `EmulatorAudioService.activate`, but the service returned immediately unless a ROM was already active. The gesture used to select or launch the first ROM therefore did not create/resume an `AudioContext`. A gamepad-first session might never produce another keyboard/pointer gesture that unlocks Web Audio in WebView2.

## Change

- The service now creates/resumes Web Audio on the first app user gesture, before or after ROM load.
- PCM polling remains gated on an active ROM and playback remains gated on an unpaused session.
- Added a regression test for pre-ROM activation and for making no PCM IPC request while there is no ROM.
- No Rust IPC, PCM packet, sample-rate, mGBA, or ROM behavior was changed.

## Validation evidence

- `npm test -- --watch=false` — passed, 19/19. The sandbox attempt failed with esbuild `spawn EPERM`; rerunning with the required process permission passed.
- `npm run lint` — passed.
- `npm run format:check` — passed.
- `npm run check:architecture` — passed, 32 TypeScript files.
- `npm run build` — passed; production Angular bundle and `cargo build -p kotobaboy-desktop --release --locked` completed.
- No ROM was opened and no audible-output measurement was performed in this validation.

## Acceptance still needed

1. Open the rebuilt app, load a legally owned/local ROM, and start playback.
2. Confirm the toolbar speaker is not muted and the volume slider is above zero.
3. Test keyboard and gamepad input, including a game with known audio.
4. Confirm the KotobaBoy/WebView2 output is not muted or routed to another device in Windows Volume Mixer.

If audio remains silent after this change, collect the game/platform, whether the video and input work, toolbar mute/volume state, and any visible emulator error. Do not send the ROM or save file.
