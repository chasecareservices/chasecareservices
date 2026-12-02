"use client";

import { useEffect } from "react";

/**
 * Safety net for password-reset and invitation emails. If Supabase sends someone to
 * the homepage instead of /admin/set-password (it does that when the link's address
 * isn't on its Redirect URLs list), forward them there with the sign-in details, so
 * they can still set their password.
 */
export function shouldRescue(pathname: string, search: string, hash: string) {
  const q = new URLSearchParams(search);
  const h = new URLSearchParams(hash.replace(/^#/, ""));
  const fromHash = Boolean(h.get("access_token") && h.get("refresh_token")) || Boolean(h.get("error_code"));
  const fromQuery = pathname === "/" && (Boolean(q.get("code")) || Boolean(q.get("error_code")));
  return fromHash || fromQuery;
}

export function AuthLinkRescue() {
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    if (shouldRescue(pathname, search, hash)) window.location.replace(`/admin/set-password${search}${hash}`);
  }, []);
  return null;
}
