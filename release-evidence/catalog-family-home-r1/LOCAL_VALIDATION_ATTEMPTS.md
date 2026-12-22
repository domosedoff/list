# Validation attempts

Date: 2026-12-05. These records preserve failed attempts as well as the final passing runs.

- The first updated suite run failed 37/38 because the new copy-decision assertion imported `SKU_VARIANT_CROSSWALK.json` instead of `CATEGORY_CROSSWALK.json`. The captured output is preserved at `LOCAL_TESTS_COPY_DECISION_FAIL.log` (original output SHA-256 `35ce9fd046f0223ff7de77383804dbc728a7899b33fed0dbc152a1a9cc8e069e`). The assertion was corrected to use the category crosswalk; the bound rerun passed 38/38, 0 skipped.
- The first default-sandbox Next build attempt on the synchronized exact 76-file scratch exited 1 with a generic Webpack error and no diagnostic details in stdout/stderr (output SHA-256 `d713ef971bcdd721da90f12d667157d560c3068c95c56eb01c962700a0886ea5`). A single approved exact-path build rerun passed; its full output is bound in `LOCAL_NEXT_BUILD.log`.
- The initial hidden preview on port 3430 printed Next “Ready” but the process exited and no listener was present; local HTTP and the IAB were refused. The same exact source was then run in a foreground session on `127.0.0.1:3431`; the host browser rendered it. The foreground server was stopped and port 3431 verified free. No tunnel or external bind was used.
- Desktop visual inspection was limited to the host-provided 1264×720 capture. The required 1440×900 and 390×844 viewport checks could not be performed because this browser surface exposes no viewport override. This remains an open QA gate.
