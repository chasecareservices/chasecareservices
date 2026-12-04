"use client";

import { Suspense } from "react";
import { AuthCard } from "@/components/admin/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";
import { InstallApp } from "@/components/portal/InstallApp";

export default function FamilyLoginPage() {
  return (
    <AuthCard area="family" title="Sign in to follow your loved one's care" intro="Use the email and password from your Chase Care invitation.">
      <Suspense>
        <LoginForm home="/family" area="family" />
      </Suspense>
      <InstallApp app="family" place="login" />
    </AuthCard>
  );
}
