"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireWorker } from "@/lib/portal/session";

/** "I've read and understood this care plan". */
export async function confirmCarePlanRead(formData: FormData): Promise<{ error: string } | undefined> {
  const worker = await requireWorker();
  const client = String(formData.get("client_id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(client)) return { error: "Something went wrong. Please reload the page." };
  const { error } = await worker.supabase.rpc("confirm_care_plan_read", { client });
  if (error) return { error: "That couldn't be saved. Check your connection and try again." };
  revalidatePath("/portal", "layout");
  redirect(`/portal/clients/${client}?read=1`);
}
