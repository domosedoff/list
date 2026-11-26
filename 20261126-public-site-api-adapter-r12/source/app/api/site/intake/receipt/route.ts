import { NextResponse } from "next/server";
import {
  assertSiteOrigin,
  publicSiteError,
  recoverPublicSiteIntakeReceipt,
} from "../../../../../lib/site-public-api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    assertSiteOrigin(request, true);
    const key = request.headers.get("idempotency-key");
    if (process.env.NODE_ENV === "development" && process.env.LIST_SITE_SYNTHETIC_FIXTURE === "true") {
      const { syntheticSiteIntakeReceipt } = await import("../../../../../lib/site-public-preview-fixture");
      const result = syntheticSiteIntakeReceipt(key || "");
      return NextResponse.json(result.body, {
        status: result.status,
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }
    const receipt = await recoverPublicSiteIntakeReceipt(key);
    if (!receipt) {
      return NextResponse.json({ error: "intake_receipt_not_found" }, {
        status: 404,
        headers: { "Cache-Control": "no-store, max-age=0" },
      });
    }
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
