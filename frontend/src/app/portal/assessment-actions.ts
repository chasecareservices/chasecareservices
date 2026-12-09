"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { notifyAssessmentSubmitted } from "@/lib/email/notify";
import { cleanAnswers, missingRequired, toSections } from "@/lib/assessments";
import { requireWorker } from "@/lib/portal/session";

const UUID = /^[0-9a-f-]{36}$/;
const SIGNATURE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

async function load(id: string) {
  const worker = await requireWorker();
  if (!UUID.test(id)) return { worker, a: null };
  const { data: a } = await worker.supabase.from("care_assessments").select("id, sections, status").eq("id", id).maybeSingle();
  return { worker, a };
}

/** Autosave while the nurse fills in the form. Returns when it was saved. */
export async function saveAssessmentDraft(id: string, answers: unknown): Promise<{ savedAt: string } | { error: string }> {
  const { worker, a } = await load(id);
  if (!a) return { error: "This assessment could not be found." };
  const { data, error } = await worker.supabase.rpc("save_assessment_answers", { assessment: id, answers: cleanAnswers(toSections(a.sections), answers) });
  if (error) return { error: error.code === "42501" ? "This assessment has been sent to the office and can no longer be changed." : "Not saved. Check your connection." };
  return { savedAt: String(data) };
}

/** The nurse signs and sends the finished assessment to the office. */
export async function submitAssessmentVisit(
  id: string,
  answers: unknown,
  nurseSignature: string,
  familySignerName: string,
  familySignature: string,
): Promise<{ error: string } | undefined> {
  const { worker, a } = await load(id);
  if (!a) return { error: "This assessment could not be found." };
  const sections = toSections(a.sections);
  const clean = cleanAnswers(sections, answers);
  const missing = missingRequired(sections, clean);
  if (missing.length) return { error: `Please answer: ${missing[0].question.label} (${missing[0].section.title}).` };
  if (!SIGNATURE.test(nurseSignature) || nurseSignature.length > 150000) return { error: "Please sign in the nurse's box." };
  const family = SIGNATURE.test(familySignature) && familySignature.length <= 150000 ? familySignature : null;
  const familyName = familySignerName.trim().slice(0, 120) || null;
  if (family && !familyName) return { error: "Enter the name of the family member who signed." };

  const saved = await worker.supabase.rpc("save_assessment_answers", { assessment: id, answers: clean });
  if (saved.error) return { error: saved.error.code === "42501" ? "This assessment can no longer be changed." : "Not sent. Check your connection and try again." };
  const { error } = await worker.supabase.rpc("submit_assessment", {
    assessment: id,
    nurse_signature: nurseSignature,
    family_signer_name: family && familyName ? familyName : undefined,
    family_signature: family ?? undefined,
  });
  if (error) return { error: error.code === "42501" ? "This assessment can no longer be changed." : "Not sent. Check your connection and try again." };
  await notifyAssessmentSubmitted(id).catch(() => undefined);
  revalidatePath("/portal", "layout");
  revalidatePath("/admin", "layout");
  redirect(`/portal/assessments/${id}?sent=1`);
}
