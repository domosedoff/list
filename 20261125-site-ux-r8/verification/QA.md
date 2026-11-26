# Local site UX r8 verification

- Base release: installed site r6; manifest SHA-256 1b1380bf056e5af34472b758b8b8b8918529e73536cef178f9002023be0c3424.
- Source: 62 files; canonical tree SHA-256 124bb313a298dcc081141fd1ff2eb959b33d0ee61822cd0199d6b6f1e0fc64b9.
- Reproducible file manifest: verification/SOURCE_MANIFEST.json; SHA-256 84ffe8f2322d384560a17eba764be654f757b18c42a74cd6551f2cef49b50ce9. This is a local review manifest, not a Production release manifest.
- Regression command: node --experimental-strip-types --test verification/cart-quantity.test.mjs — 3/3 PASS. Covers linear metres, square metres, minimum one board, unknown width fails closed, and hardware whole quantities.
- Next.js 16.4.6 webpack production build: PASS; TypeScript PASS; 12/12 routes including /cart; BUILD_EXIT=0. Scratch: clients/listvennitsa/site/.tmp-site-ux-r8-build-20261125b. Ordinary sandbox retry failed with Windows EPERM before compile.
- Desktop/mobile browser visual QA and exact 390×844 viewport were not performed.
- No site API or CRM submit is included. No Production, DNS, server, ERP or CRM changes. Platform r7 is NO-GO; platform r8 and verified warehouse mapping/profile are pending.
