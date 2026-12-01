"use client";

import { Suspense } from "react";
import { AuthCard } from "@/components/admin/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";

export default function PortalLoginPage() {
  return (
    <AuthCard
      area="worker"
      title="Sign in to your visits and daily logs"
      intro="Use the email and password from your Chase Care invitation."
    >
      <Suspense>
        <LoginForm home="/portal" area="worker" />
      </Suspense>
    </AuthCard>
  );
}
