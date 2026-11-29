"use client";

import { ErrorScreen, useLogError } from "@/components/feedback/ErrorScreen";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useLogError(error);
  return <ErrorScreen reset={reset} homeHref="/portal" homeLabel="Go to My ChaseCare" />;
}
