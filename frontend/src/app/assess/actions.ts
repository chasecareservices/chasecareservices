"use server";

import { createClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Database } from "@/lib/database.types";
import { LINK_TOKEN } from "@/lib/assessment-link";
import { cleanAnswers, missingRequired, toSections } from "@/lib/assessments";
import { notifyAssessmentSubmitted } from "@/lib/email/notify";

const SIGNATURE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const GONE = "This link no longer works. The form may have been sent already, or the office turned the link off. Please call the office.";

/** No sign-in: the database checks the link code. Never cached. */
function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function load(token: string) {
  const client = db();
  if (!client || !LINK_TOKEN.test(token)) return { client, a: null };
  const { data } = await client.rpc("assessment_by_link", { token });
  return { client, a: data?.[0] ?? null };
}

/** Autosave while the assessor fills in the form. */
export async function saveLinkDraft(token: string, answers: unknown): Promise<{ savedAt: string } | { error: string }> {
  const { client, a } = await load(token);
  if (!client || !a) return { error: GONE };
  const { data, error } = await client.rpc("save_assessment_by_link", { token, answers: cleanAnswers(toSections(a.sections), answers) });
  if (error) return { error: error.code === "42501" ? GONE : "Not saved. Check your connection." };
  return { savedAt: String(data) };
}

/** The assessor enters their name, signs and sends the form to the office. */
export async function submitLinkVisit(
  token: string,
  answers: unknown,
  signature: string,
  familySignerName: string,
  familySignature: string,
  assessorName?: string,
): Promise<{ error: string } | undefined> {
  const { client, a } = await load(token);
  if (!client || !a) return { error: GONE };
  const name = (assessorName ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  if (name.length < 2) return { error: "Please enter your full name." };
  const sections = toSections(a.sections);
  const clean = cleanAnswers(sections, answers);
  const missing = missingRequired(sections, clean);
  if (missing.length) return { error: `Please answer: ${missing[0].question.label} (${missing[0].section.title}).` };
  if (!SIGNATURE.test(signature) || signature.length > 150000) return { error: "Please sign in your box." };
  const family = SIGNATURE.test(familySignature) && familySignature.length <= 150000 ? familySignature : null;
  const familyName = familySignerName.trim().slice(0, 120) || null;
  if (family && !familyName) return { error: "Enter the name of the family member who signed." };

  const saved = await client.rpc("save_assessment_by_link", { token, answers: clean });
  if (saved.error) return { error: saved.error.code === "42501" ? GONE : "Not sent. Check your connection and try again." };
  const { data: id, error } = await client.rpc("submit_assessment_by_link", {
    token,
    assessor_name: name,
    assessor_signature: signature,
    family_signer_name: family && familyName ? familyName : undefined,
    family_signature: family ?? undefined,
  });
  if (error) return { error: error.code === "42501" ? GONE : "Not sent. Check your connection and try again." };
  if (id) await notifyAssessmentSubmitted(String(id)).catch(() => undefined);
  revalidatePath("/admin", "layout");
  redirect("/assess/sent");
}
