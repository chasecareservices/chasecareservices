"use client";

import type { ButtonHTMLAttributes } from "react";
import { useFormStatus } from "react-dom";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Shown while the form is being sent, e.g. "Saving…". */
  pendingLabel: string;
};

/**
 * A submit button for server forms that greys out and says what is happening
 * while the form is being sent, so it can't be pressed twice.
 */
export function PendingButton({ pendingLabel, children, className = "", disabled, ...props }: Props) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      {...props}
      disabled={pending || disabled}
      aria-busy={pending || undefined}
      className={`${className} disabled:cursor-wait disabled:opacity-60`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
