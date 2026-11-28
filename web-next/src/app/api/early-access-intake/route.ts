import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";

// Private intake receiver for POST /api/early-access. Verifies the
// X-Keelway-Signature-256 HMAC (EARLY_ACCESS_WEBHOOK_SECRET, shared with the
// sender) and inserts into Neon (EARLY_ACCESS_INTAKE_DATABASE_URL).
// Fail-closed on missing config; never logs submitter PII.

const MAX_BODY_BYTES = 8192;
const REFERENCE_RE = /^KW-[0-9A-F]{8}$/;

function verifySignature(body: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const expected = `sha256=${createHmac("sha256", secret).update(body, "utf8").digest("hex")}`;
  const a = Buffer.from(expected);
  const b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const dbUrl = (process.env.EARLY_ACCESS_INTAKE_DATABASE_URL || "").trim();
  const secret = (process.env.EARLY_ACCESS_WEBHOOK_SECRET || "").trim();
  if (!dbUrl || !secret) {
    console.error("early-access-intake: missing config; failing closed");
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json({ ok: false }, { status: 413 });
  }
  if (!verifySignature(raw, req.headers.get("x-keelway-signature-256"), secret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const referenceId = typeof body.reference_id === "string" ? body.reference_id.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const interest = typeof body.interest === "string" ? body.interest.trim() : "unspecified";
  const role = typeof body.role === "string" ? body.role.trim() : "unspecified";
  const region = typeof body.region === "string" ? body.region.trim() : "GLOBAL";

  if (!REFERENCE_RE.test(referenceId) || !email.includes("@") || email.length > 254) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  try {
    const sql = neon(dbUrl);
    await sql`
      INSERT INTO early_access_submissions (reference_id, email, interest, role, region, source)
      VALUES (${referenceId}, ${email}, ${interest}, ${role}, ${region}, ${JSON.stringify(body)})
      ON CONFLICT (reference_id) DO NOTHING
    `;
  } catch (err) {
    console.error("early-access-intake: insert failed", {
      referenceId,
      reason: err instanceof Error ? err.message : "unknown",
    });
    return NextResponse.json({ ok: false }, { status: 502 });
  }

  return NextResponse.json({ ok: true, referenceId });
}
