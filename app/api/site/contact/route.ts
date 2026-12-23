import { requestJson } from "../../../../lib/site-public-api";

export const dynamic = "force-dynamic";

// The storefront origin must not receive feedback. Enabled forms submit directly to the Russian service.
export function POST() {
  return requestJson({ error: "contact_disabled" }, 503);
}
