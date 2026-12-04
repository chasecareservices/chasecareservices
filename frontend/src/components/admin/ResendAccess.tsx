import { resendAccess } from "@/app/admin/(panel)/access-actions";
import { ActionForm } from "@/components/admin/ActionForm";
import type { InviteKind } from "@/lib/email/invite";

/**
 * "Resend invitation" for someone who hasn't signed in yet, or "Send new password link" for
 * someone who has. The email goes to the address on their account.
 */
export function ResendAccess({
  kind,
  userId,
  signedIn,
  back,
  contextId,
  name,
}: {
  kind: InviteKind;
  userId: string;
  signedIn: boolean;
  /** The page to come back to, e.g. /admin/users. */
  back: string;
  /** The client (family) or course (learner) the person was invited for. */
  contextId?: string;
  name: string;
}) {
  return (
    <ActionForm
      action={resendAccess}
      inline
      submitLabel={signedIn ? "Send new password link" : "Resend invitation"}
      pendingLabel="Sending…"
      confirm={
        signedIn
          ? `Email ${name} a link to choose a new password? Their current password keeps working until they change it.`
          : `Send ${name} a new invitation email? The link in any earlier invitation stops working.`
      }
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="back" value={back} />
      {contextId && <input type="hidden" name="context_id" value={contextId} />}
    </ActionForm>
  );
}

/** Small "Invited, not signed in yet" badge. */
export function NotSignedInBadge() {
  return <span className="rounded-full bg-accent-100 px-2 py-0.5 text-xs font-semibold text-accent-700">Invited · not signed in yet</span>;
}

export const ACCESS_MESSAGES: Record<string, string> = {
  "invite-resent": "A new invitation email has been sent. The link in any earlier invitation no longer works.",
  "password-link": "A link to choose a new password has been sent to their email.",
};
