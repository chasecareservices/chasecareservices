import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { NONCE_HEADER, contentSecurityPolicy, makeNonce } from "@/lib/security/csp";

const PRIVATE_AREAS = ["/admin", "/portal", "/family", "/learn"];
const PUBLIC_PAGES = ["/admin/login", "/admin/forgot-password", "/admin/set-password", "/portal/login", "/family/login", "/learn/login"];

/**
 * Runs for every page:
 *  - gives the page a one-time code (nonce) and the security policy that only lets scripts
 *    carrying that code run (see lib/security/csp.ts);
 *  - for the staff dashboard (/admin), the care worker portal (/portal), the family portal
 *    (/family) and the learner area (/learn): keeps sign-in sessions fresh and sends signed-out
 *    visitors to the login page. Detailed checks (staff role, two-step) happen in the pages.
 */
export async function middleware(request: NextRequest) {
  const nonce = makeNonce();
  const csp = contentSecurityPolicy(nonce, { dev: process.env.NODE_ENV === "development" });

  // Next.js reads the nonce from the request's policy header and adds it to its own scripts.
  const next = () => {
    const headers = new Headers(request.headers);
    headers.set(NONCE_HEADER, nonce);
    headers.set("Content-Security-Policy", csp);
    const res = NextResponse.next({ request: { headers } });
    res.headers.set("Content-Security-Policy", csp);
    return res;
  };
  let response = next();

  const path = request.nextUrl.pathname;
  const area = PRIVATE_AREAS.find((a) => path === a || path.startsWith(`${a}/`));
  if (!area) return response;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = next();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublicPage = PUBLIC_PAGES.some((p) => path.startsWith(p));
  if (!user && !isPublicPage) {
    const login = request.nextUrl.clone();
    login.pathname = `${area}/login`;
    login.search = path === area ? "" : `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(login);
  }

  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = {
  // Every page, but not API routes, Next.js's own files, or files such as images and the
  // service worker (anything with a dot in its last part).
  matcher: ["/((?!api/|_next/static|_next/image|_vercel|.*\\.[a-zA-Z0-9]+$).*)"],
};
