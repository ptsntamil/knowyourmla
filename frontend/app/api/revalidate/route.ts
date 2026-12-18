import crypto from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

const MAX_ITEMS_PER_CALL = 25;
const MAX_ITEM_LENGTH = 200;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 15;
const ALLOWED_PATH_PREFIXES = ["/tn/", "/parties", "/sitemap"];

const GLOBAL_TAGS = [
  "all-mla",
  "all-constituencies",
  "elections",
  "parties",
  "districts",
  "polling-results",
  "pre-election-dashboard",
  "sitemaps",
];

// Best-effort per-instance sliding-window rate limiter
const requestLog = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const timestamps = (requestLog.get(clientKey) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX_REQUESTS) {
    requestLog.set(clientKey, timestamps);
    return true;
  }
  timestamps.push(now);
  requestLog.set(clientKey, timestamps);
  return false;
}

function verifyBearerSecret(authHeader: string | null, expectedSecret: string): boolean {
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  if (!provided) {
    return false;
  }

  // Hash both values so buffers are always equal length for timingSafeEqual
  const providedDigest = crypto.createHash("sha256").update(provided).digest();
  const expectedDigest = crypto.createHash("sha256").update(expectedSecret).digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function isValidPath(p: unknown): p is string {
  if (typeof p !== "string") return false;
  if (p.length === 0 || p.length > MAX_ITEM_LENGTH) return false;
  if (!p.startsWith("/") || p.includes("..") || p.includes("://")) return false;
  if (p === "/tn") return true;
  return ALLOWED_PATH_PREFIXES.some((prefix) => p.startsWith(prefix));
}

function isValidTag(t: unknown): t is string {
  if (typeof t !== "string") return false;
  if (t.length === 0 || t.length > MAX_ITEM_LENGTH) return false;
  return /^[a-zA-Z0-9:#_-]+$/.test(t);
}

export async function POST(request: NextRequest) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "REVALIDATE_SECRET is not configured on the server." },
      { status: 500 }
    );
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (isRateLimited(clientIp)) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again in 60 seconds." },
      { status: 429 }
    );
  }

  if (!verifyBearerSecret(request.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { paths?: unknown; tags?: unknown; all?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const rawPaths = body.paths === undefined ? [] : body.paths;
  const rawTags = body.tags === undefined ? [] : body.tags;
  const revalidateAll = body.all === true;

  if (!Array.isArray(rawPaths) || !Array.isArray(rawTags)) {
    return NextResponse.json(
      { error: "`paths` and `tags` must be arrays of strings." },
      { status: 400 }
    );
  }

  if (rawPaths.length + rawTags.length > MAX_ITEMS_PER_CALL) {
    return NextResponse.json(
      { error: `Maximum ${MAX_ITEMS_PER_CALL} items allowed per request.` },
      { status: 400 }
    );
  }

  const invalidPaths = rawPaths.filter((p) => !isValidPath(p));
  if (invalidPaths.length > 0) {
    return NextResponse.json(
      {
        error: "Invalid path(s). Allowed prefixes: /tn/, /parties, /sitemap.",
        invalidPaths,
      },
      { status: 400 }
    );
  }

  const invalidTags = rawTags.filter((t) => !isValidTag(t));
  if (invalidTags.length > 0) {
    return NextResponse.json(
      { error: "Invalid tag(s) format.", invalidTags },
      { status: 400 }
    );
  }

  const paths = rawPaths as string[];
  const tags = rawTags as string[];

  if (!revalidateAll && paths.length === 0 && tags.length === 0) {
    return NextResponse.json(
      { error: "Provide at least one path, tag, or set `all: true`." },
      { status: 400 }
    );
  }

  for (const p of paths) {
    revalidatePath(p);
  }

  const tagsToRevalidate = revalidateAll
    ? Array.from(new Set([...tags, ...GLOBAL_TAGS]))
    : tags;

  for (const tag of tagsToRevalidate) {
    revalidateTag(tag, "max");
  }

  return NextResponse.json({
    revalidated: true,
    paths,
    tags: tagsToRevalidate,
    all: revalidateAll,
    ...(revalidateAll
      ? {
          warning:
            "Global revalidation triggered: every cached page will re-render on its next visit, which causes a temporary Fluid CPU and DynamoDB burst.",
        }
      : {}),
    timestamp: new Date().toISOString(),
  });
}
