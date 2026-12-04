# Build evidence — R6 catalog UX draft

Date: 2026-12-04 (Europe/Moscow)

- Source: isolated staging copy of the exact R6-root PR source. The build scratch was populated from all 76 listed Docker-context files; SHA comparison against the branch found zero mismatches. Candidate directories, verification files, release evidence and .next were not copied.
- Command: `npm run build -- --webpack`
- Environment: no `LIST_SITE_*` variables were present in the child PowerShell environment. No live API requests were made.
- Result: exit code 0. Next.js 16.4.6 compiled with webpack, TypeScript passed, and 12/12 static pages prerendered. Build ID: 9FHWxZhKhLDzAlmN1whRq.
- Build output manifest: `BUILD_OUTPUT_MANIFEST.json`, SHA-256 1bb852873f4219040e7d4459bef4a9765d7c3ccaa2e644f0f62d0eb6e4166593; output tree SHA-256 0a3d66d4e001ae7823737d8542c521162f8a35f991f6302c4de12118846bba23 (215 files, 2975538 bytes; .next/cache/** excluded).
- Synthetic marker scan: 7 fixture-specific markers had 0 hits in compiled .next/server output (excluding NFT trace metadata) and .next/static. One NFT trace JSON contains the fixture source filename as path metadata only. This build did not emit a .next/standalone directory; Dockerfile removes both source fixture files before the runtime copy. The actual Docker image was not built or inspected.
- Latest build attempt in the ordinary sandbox stopped with `EPERM` creating `.next/types/app/catalog`; the same exact isolated build then passed with the approved elevated command, writing only to the scratch `.next` directory.
- Docker: the Docker CLI is unavailable, so no Docker image was built or inspected. Docker ignore patterns, fixture-removal ordering and related tests were checked statically; actual image contents remain unverified.
- Visual preview: approved in-app browser returned `ERR_CONNECTION_TIMED_OUT` for `http://127.0.0.1:32199/catalog`. Desktop and 390×844 mobile visual acceptance are unverified.

No Production, DNS, Platform, ERP, CRM, CMS or live API changes occurred.
