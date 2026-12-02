"use client";

import { Suspense } from "react";
import { AuthCard } from "@/components/admin/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";

export default function LoginPage() {
  return (
    <AuthCard area="staff" title="Sign in" intro="For Chase Care Services staff only.">
      <Suspense>
        <LoginForm home="/admin" area="staff" />
      </Suspense>
    </AuthCard>
  );
}
