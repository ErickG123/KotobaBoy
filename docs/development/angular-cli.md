# Angular desktop frontend

The Angular application lives in `apps/desktop` and is hosted by Tauri. From the repository root:

```powershell
npm ci --prefix apps/desktop
npm --prefix apps/desktop run start
npm --prefix apps/desktop run lint
npm --prefix apps/desktop test -- --watch=false
npm --prefix apps/desktop run build
```

For a complete desktop build, build the pinned mGBA native dependency first and then run `npm run build:desktop`. See the [root README](../../README.md) for the Windows toolchain and native build steps.
