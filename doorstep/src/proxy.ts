// A password on the rep's screens, for when the app is on a public address.
//
// Set DOORSTEP_PASSWORD and the browser asks for it once (any user name). Without it nothing is
// protected, which is how the app runs on a laptop. The owner's page, and the four backend calls
// it makes, stay open: the owner arrives from a QR code and has no password.
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const OWNER_CALLS: [method: string, path: RegExp][] = [
  ["GET", /^\/backend\/pitch\/[^/]+$/],
  ["POST", /^\/backend\/leads\/[^/]+\/stage$/],
  ["POST", /^\/backend\/leads\/[^/]+\/interest$/],
  ["POST", /^\/backend\/leads\/[^/]+\/portal$/],
];

function isOpen(request: NextRequest) {
  const { pathname } = request.nextUrl;
  return pathname.startsWith("/for/") || OWNER_CALLS.some(([method, path]) => request.method === method && path.test(pathname));
}

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function proxy(request: NextRequest) {
  const password = process.env.DOORSTEP_PASSWORD;
  if (!password || isOpen(request)) return NextResponse.next();

  const [scheme, encoded] = (request.headers.get("authorization") ?? "").split(" ");
  if (scheme === "Basic" && encoded) {
    const decoded = Buffer.from(encoded, "base64").toString();
    if (same(decoded.slice(decoded.indexOf(":") + 1), password)) return NextResponse.next();
  }
  return new NextResponse("A password is needed to open Doorstep.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Doorstep", charset="UTF-8"' },
  });
}

// Everything except the build's own static files, which hold no data and which the owner's page needs.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
