# R27 local build and harness attempts

Append-only record for R27 local verification. The final source-only build is the only successful R27 Next build.

- Initial synthetic runner used absolute Windows paths in Node `--test`; Node 22.16 treated `C:\...` as an unsupported ESM URL scheme (`ERR_UNSUPPORTED_ESM_URL_SCHEME`). No application test ran in that attempt. Runner was corrected to use relative test paths; final suite is 40/40 Node and 7/7 Python.
- First scratch build attempt was blocked while creating a temporary dependency Junction (`Access denied`); no Next build ran. The exact scratch was cleaned.
- A scratch without a local dependency link failed during Turbopack root resolution (`Could not find the Next.js package`), output SHA-256 `43306056bb9d74008df3ad3727006e807fbb0ad439943db961bab417af9adbcb`. Scratch was cleaned.
- A scratch Junction build did not help because Turbopack kept the project root at the scratch source and refused the dependency outside that root; output SHA-256 `85c8949c3c834ca96eb30a261b3d75582a9450eef09a1532aac0de7cdc439972`. Scratch was cleaned.
- A scratch-only `turbopack.root` override compiled and passed TypeScript, then hit Windows `EPERM` while prerendering `/contacts`; output SHA-256 `8a7d462e8d59fa246bd2ab57527e2aad64ef13d59eebc89e6dd55d506b45c826`. Scratch was cleaned; override was not applied to candidate source.
- The exact R25/R26 source-only direct-child method (cwd `clients/listvennitsa/site`, `node node_modules/next/dist/bin/next build ./.r27-source-20261129`) compiled and passed TypeScript, then default sandbox denied creating `.next/server/app/catalog.segments/catalog` (`EPERM`). Output SHA-256 `5b13ce50a2c6ed3a89ed48a45a99ffdd3252f1c1bae3e37324c97d74d1ca8939`, retained as `R27_BUILD_ATTEMPT_1_OUTPUT.log` and `R27_BUILD_ATTEMPT_1_RESULT.json`.
- After the owner-approved local sandbox escalation for one exact disposable scratch build, the same source-only command completed successfully: 12 static pages, output SHA-256 `a1eef16d8ae9b9020cdcbbb2d22213ef10cbd7be10be6a7aead5cd96714b99ca`. No `LIST_SITE_*` values were present in the build process; telemetry was disabled. Scratch cleanup succeeded.

All attempts used local scratch copies only. No Docker image, platform API, live profile, token, feed, or Production service was used or changed.
