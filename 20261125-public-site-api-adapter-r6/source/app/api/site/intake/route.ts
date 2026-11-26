import { NextResponse } from "next/server";
import {
  assertSiteOrigin,
  publicSiteError,
  readIntakeRequest,
  submitPublicSiteIntake,
} from "../../../../lib/site-public-api";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSiteOrigin(request);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return NextResponse.json({ error: "json_required" }, {
        status: 415,
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }
    const payload = await readIntakeRequest(request);
    if (process.env.NODE_ENV === "development" && process.env.LIST_SITE_SYNTHETIC_FIXTURE === "true") {
      const { syntheticSiteIntake } = await import("../../../../lib/site-public-preview-fixture");
      const result = syntheticSiteIntake(payload, request.headers.get("idempotency-key") || "");
      return NextResponse.json(result.body, {
        status: result.status,
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }
    const receipt = await submitPublicSiteIntake(payload, request.headers.get("idempotency-key"));
    return NextResponse.json({ mode: "live", receipt }, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const failure = publicSiteError(error);
    return NextResponse.json({ error: failure.code }, {
      status: failure.status,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  }
}
