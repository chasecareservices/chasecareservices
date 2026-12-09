"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { notifyAgreementSigned } from "@/lib/email/notify";
import { requireFamily } from "@/lib/family/session";

const UUID = /^[0-9a-f-]{36}$/;

/** The family member signs the agreement in their portal. The office is emailed. */
export async function signAgreement(id: string, signerName: string, signature: string, agreed: boolean): Promise<{ error: string } | undefined> {
  const family = await requireFamily();
  if (!UUID.test(id)) return { error: "This agreement could not be found." };
  if (!agreed) return { error: "Tick the box to say you have read and agree to the agreement." };
  if (signerName.trim().length < 2) return { error: "Type your full name." };
  if (!signature) return { error: "Please sign in the box." };
  const { error } = await family.supabase.rpc("sign_service_agreement", { agreement: id, signer_name: signerName.trim().slice(0, 120), signature });
  if (error) {
    if (error.code === "22023") return { error: error.message };
    if (error.code === "42501") return { error: "This agreement is no longer waiting to be signed. Please call the office." };
    return { error: "Not signed. Check your connection and try again." };
  }
  await notifyAgreementSigned(id).catch(() => undefined);
  revalidatePath("/family", "layout");
  revalidatePath("/admin", "layout");
  redirect(`/family/agreements/${id}?signed=1`);
}
