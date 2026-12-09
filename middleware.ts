import { NextRequest, NextResponse } from "next/server";

// Protect /admin and /account; homepage is public.
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isAdmin = pathname.startsWith("/admin");
  const isAccount = pathname.startsWith("/account") || pathname.startsWith("/checkout") || pathname.startsWith("/payment");
  if (!isAdmin && !isAccount) return NextResponse.next();

  const token = req.cookies.get("sd_session")?.value;
  if (!token) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  // role check for /admin is done in layout/handler (needs DB), but if no token redirect already
  return NextResponse.next();
}

export const config = { matcher: ["/admin/:path*", "/account/:path*", "/checkout/:path*", "/payment/:path*"] };
