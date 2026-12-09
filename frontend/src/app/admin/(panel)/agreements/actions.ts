"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/admin/session";
import { fillAgreement, longDate, unfilled } from "@/lib/agreements";
import { getSiteSettings } from "@/lib/content";
import { notifyAgreementSent } from "@/lib/email/notify";

type Result = { error: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;
const str = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);

// ---------- Templates ----------

export async function createAgreementTemplate(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const name = str(formData, "name", 120);
  if (name.length < 2) return { error: "Give the agreement a name." };
  const copyFrom = String(formData.get("copy_from") ?? "");
  let body = "CARE SERVICES AGREEMENT\n\nThis agreement is between {{organisation}} and {{family_name}} for the care of {{client_name}}.\n\n{{services}}\n\n{{fees}}";
  if (UUID.test(copyFrom)) {
    const { data } = await staff.supabase.from("agreement_templates").select("body").eq("id", copyFrom).maybeSingle();
    if (data) body = data.body;
  }
  const { data, error } = await staff.supabase.from("agreement_templates").insert({ name, body, updated_by: staff.user.id }).select("id").single();
  if (error?.code === "23505") return { error: "There is already an agreement with this name." };
  if (error || !data) return { error: "The agreement could not be created. Please try again." };
  redirect(`/admin/agreements/templates/${data.id}?saved=new`);
}

export async function saveAgreementTemplate(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const name = str(formData, "name", 120);
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!UUID.test(id)) return { error: "This agreement could not be found." };
  if (name.length < 2) return { error: "Give the agreement a name." };
  if (body.length < 20) return { error: "Write the agreement." };
  if (body.length > 30000) return { error: "The agreement is too long (30,000 characters at most)." };
  const { error } = await staff.supabase
    .from("agreement_templates")
    .update({ name, body, is_active: formData.get("is_active") === "on" })
    .eq("id", id);
  if (error?.code === "23505") return { error: "There is already an agreement with this name." };
  if (error) return { error: "The agreement could not be saved. Please try again." };
  revalidatePath("/admin/agreements", "layout");
  redirect(`/admin/agreements/templates/${id}?saved=1`);
}

// ---------- Agreements for a client ----------

/** Fills in the template for this client and saves it as a draft to check. */
export async function createAgreement(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const clientId = String(formData.get("client_id") ?? "");
  const templateId = String(formData.get("template_id") ?? "");
  const familyId = String(formData.get("family_user_id") ?? "");
  const start = String(formData.get("start_date") ?? "");
  if (!UUID.test(clientId)) return { error: "Something went wrong. Please reload the page." };
  if (!UUID.test(templateId)) return { error: "Choose the agreement." };
  if (!UUID.test(familyId)) return { error: "Choose the family member who will sign. Give them a family portal login first if needed." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return { error: "Enter the date care starts." };
  const services = str(formData, "services", 5000);
  const fees = str(formData, "fees", 5000);
  if (services.length < 5) return { error: "Describe the care to be provided." };
  if (fees.length < 5) return { error: "Write the fees and how to pay." };

  const [{ data: t }, { data: client }, { data: contacts }, settings] = await Promise.all([
    staff.supabase.from("agreement_templates").select("id, name, body, version, is_active").eq("id", templateId).maybeSingle(),
    staff.supabase.from("care_clients").select("full_name").eq("id", clientId).maybeSingle(),
    staff.supabase.rpc("list_family_contacts", { client: clientId }),
    getSiteSettings(),
  ]);
  if (!t || !t.is_active) return { error: "That agreement is no longer available. Choose another." };
  if (!client) return { error: "This client could not be found." };
  const link = (contacts ?? []).find((c) => c.user_id === familyId);
  if (!link || !link.is_active) return { error: "That family member doesn't have access to this client's family portal." };
  const familyName = link.full_name ?? "";

  const body = fillAgreement(t.body, {
    organisation: settings.organisation_name,
    client_name: client.full_name,
    family_name: familyName,
    start_date: longDate(start),
    services,
    fees,
    date: longDate(new Date().toISOString().slice(0, 10)),
  });
  const { data, error } = await staff.supabase
    .from("service_agreements")
    .insert({ client_id: clientId, template_id: t.id, template_version: t.version, title: t.name, body: body.slice(0, 40000), family_user_id: familyId, created_by: staff.user.id })
    .select("id")
    .single();
  if (error || !data) return { error: "The agreement could not be created. Please try again." };
  revalidatePath(`/admin/care-clients/${clientId}`);
  redirect(`/admin/agreements/${data.id}?saved=draft`);
}

export async function saveAgreementDraft(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const title = str(formData, "title", 160);
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (title.length < 2) return { error: "Give the agreement a title." };
  if (body.length < 20 || body.length > 40000) return { error: "The agreement must be between 20 and 40,000 characters." };
  const { error } = await staff.supabase.from("service_agreements").update({ title, body }).eq("id", id).eq("status", "draft");
  if (error) return { error: "The agreement could not be saved. Please try again." };
  redirect(`/admin/agreements/${id}?saved=1`);
}

/** Sends the agreement to the family member: it can no longer be changed. */
export async function sendAgreement(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const { data: a } = await staff.supabase.from("service_agreements").select("id, status, body, client_id, family_user_id").eq("id", id).maybeSingle();
  if (!a || a.status !== "draft") return { error: "Only a draft can be sent." };
  const missing = unfilled(a.body);
  if (missing.length) return { error: `Fill in or remove these first: ${missing.map((m) => `{{${m}}}`).join(", ")}` };
  if (!a.family_user_id) return { error: "Choose who will sign." };
  const { data: link } = await staff.supabase.from("care_family_links").select("is_active").eq("client_id", a.client_id).eq("user_id", a.family_user_id).maybeSingle();
  if (!link?.is_active) return { error: "That family member no longer has access to the family portal. Make this agreement void and create a new one." };
  const { error } = await staff.supabase.from("service_agreements").update({ status: "sent", sent_at: new Date().toISOString(), sent_by: staff.user.id }).eq("id", id).eq("status", "draft");
  if (error) return { error: "The agreement could not be sent. Please try again." };
  await notifyAgreementSent(id).catch(() => undefined);
  revalidatePath("/admin", "layout");
  revalidatePath("/family", "layout");
  redirect(`/admin/agreements/${id}?saved=sent`);
}

/** Agreements are never deleted: a mistaken or replaced one is made void, with a reason. */
export async function voidAgreement(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const reason = str(formData, "void_reason", 500);
  if (reason.length < 3) return { error: "Say why this agreement is being made void." };
  const { error } = await staff.supabase
    .from("service_agreements")
    .update({ status: "void", voided_at: new Date().toISOString(), void_reason: reason })
    .eq("id", id)
    .neq("status", "void");
  if (error) return { error: "The agreement could not be made void. Please try again." };
  revalidatePath("/admin", "layout");
  revalidatePath("/family", "layout");
  redirect(`/admin/agreements/${id}?saved=void`);
}
