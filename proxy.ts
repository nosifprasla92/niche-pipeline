import { NextRequest, NextResponse } from "next/server";

// Single-user password gate (Next.js 16 proxy). The whole dashboard + API are
// public on Vercel, so without this anyone with the URL can read every idea and
// hit the mutation/AI endpoints. Restored ahead of going to prod.
//
// Exemptions:
//   - Authorization: Bearer CRON_SECRET — lets Vercel Cron reach /api/sweep-runs
//     (which does its own CRON_SECRET check). No path-specific logic needed.
//   - DASHBOARD_PASSWORD unset — gate disabled (local dev convenience).
//
// Auth model: a cookie holding the password. Append ?password=… once and the
// proxy sets the cookie + redirects to the clean URL; thereafter the cookie
// carries it. Single-user tool, so a shared-secret cookie is proportionate.

const COOKIE_NAME = "np_auth";

function loginPage(): NextResponse {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Niche pipeline</title></head><body style="font-family:ui-sans-serif,system-ui;display:grid;place-items:center;min-height:100vh;margin:0;background:#FAFAF7;color:#1A1A18"><form method="GET" style="display:flex;gap:8px"><input name="password" type="password" autofocus placeholder="Password" style="padding:10px 12px;border:1px solid #E8E5DE;border-radius:6px;background:#fff;font-size:16px"><button type="submit" style="padding:10px 18px;border:0;border-radius:6px;background:#C2410C;color:#fff;font-size:14px;cursor:pointer">Enter</button></form></body></html>`;
  return new NextResponse(html, {
    status: 401,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export function proxy(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.get("authorization") === `Bearer ${cronSecret}`) {
    return NextResponse.next();
  }

  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) return NextResponse.next();

  const { pathname, searchParams } = req.nextUrl;
  if (pathname.startsWith("/_next") || pathname.startsWith("/favicon")) {
    return NextResponse.next();
  }

  const cookie = req.cookies.get(COOKIE_NAME)?.value;
  if (cookie === password) return NextResponse.next();

  const query = searchParams.get("password");
  if (query && query === password) {
    const url = req.nextUrl.clone();
    url.searchParams.delete("password");
    const res = NextResponse.redirect(url);
    res.cookies.set(COOKIE_NAME, password, {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  }

  return loginPage();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
