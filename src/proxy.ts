import { NextResponse, type NextRequest } from "next/server";

/**
 * Comprobación optimista: sin cookie de sesión no se entra al ERP.
 * La validación real de sesión y permisos ocurre en el servidor (requireCtx / assertCan).
 */
export function proxy(req: NextRequest) {
  const hasSession = req.cookies.has("cm_session");
  if (!hasSession) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = { matcher: ["/app/:path*"] };
