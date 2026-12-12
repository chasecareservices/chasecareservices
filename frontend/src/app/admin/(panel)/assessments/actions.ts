"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/admin/session";
import {
  cleanAnswers,
  isService,
  missingRequired,
  toSections,
  validateSections,
  type Section,
} from "@/lib/assessments";
import { buildCarePlan } from "@/lib/care-plan-builder";
import { assessmentLinkUrl, linkExpiry } from "@/lib/assessment-link";
import { newLinkToken } from "@/lib/assessment-link.server";
import { getSiteSettings } from "@/lib/content";
import { assessmentLinkEmail } from "@/lib/email/alerts";
import { siteUrl } from "@/lib/email/notify";
import { sendEmail } from "@/lib/email/send";
import { cleanEmail } from "@/lib/newsletter";
import { sendPush } from "@/lib/push";
import {
  assessmentBookedMessage,
  assessmentReturnedMessage,
} from "@/lib/push-messages";

type Result = { error: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;
const str = (f: FormData, k: string, max: number) =>
  String(f.get(k) ?? "")
    .trim()
    .slice(0, max);

const STARTER: Section[] = [
  {
    id: "s_about",
    title: "About the person",
    questions: [{ id: "q_name", label: "Preferred name", type: "short" }],
  },
];

// ---------- Templates ----------

export async function createTemplate(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const name = str(formData, "name", 120);
  const service = String(formData.get("service") ?? "");
  if (name.length < 2) return { error: "Give the template a name." };
  if (!isService(service)) return { error: "Choose the service." };
  const copyFrom = String(formData.get("copy_from") ?? "");
  let sections = STARTER;
  if (UUID.test(copyFrom)) {
    const { data } = await staff.supabase
      .from("assessment_templates")
      .select("sections")
      .eq("id", copyFrom)
      .maybeSingle();
    if (data) sections = toSections(data.sections);
  }
  const { data, error } = await staff.supabase
    .from("assessment_templates")
    .insert({
      name,
      service,
      kind: "assessment",
      sections,
      updated_by: staff.user.id,
    })
    .select("id")
    .single();
  if (error?.code === "23505")
    return { error: "There is already a template with this name." };
  if (error || !data)
    return { error: "The template could not be created. Please try again." };
  revalidatePath("/admin/assessments/templates");
  redirect(`/admin/assessments/templates/${data.id}?saved=new`);
}

export async function saveTemplate(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "This template could not be found." };
  const name = str(formData, "name", 120);
  const service = String(formData.get("service") ?? "");
  if (name.length < 2) return { error: "Give the template a name." };
  if (!isService(service)) return { error: "Choose the service." };
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(formData.get("sections") ?? ""));
  } catch {
    return { error: "The form could not be read. Please try again." };
  }
  const checked = validateSections(parsed);
  if ("error" in checked) return checked;
  const { error } = await staff.supabase
    .from("assessment_templates")
    .update({
      name,
      service,
      description: str(formData, "description", 500) || null,
      is_active: formData.get("is_active") === "on",
      sections: checked.sections,
    })
    .eq("id", id);
  if (error?.code === "23505")
    return { error: "There is already a template with this name." };
  if (error)
    return { error: "The template could not be saved. Please try again." };
  revalidatePath("/admin/assessments", "layout");
  redirect(`/admin/assessments/templates/${id}?saved=1`);
}

// ---------- Booking ----------

/** Books an assessment visit: copies the template's questions in, and tells the nurse. */
const NOT_ASSESSOR =
  "That person isn't set up to do assessments. Tick “Does assessment visits” on their page in Care workers first.";

export async function bookAssessment(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const templateId = String(formData.get("template_id") ?? "");
  const assessorId = String(formData.get("assessor_id") ?? "");
  const enquiryId = String(formData.get("enquiry_id") ?? "");
  const clientId = String(formData.get("client_id") ?? "");
  const personName = str(formData, "person_name", 120);
  const date = String(formData.get("visit_date") ?? "");
  const time = String(formData.get("visit_time") ?? "");
  if (personName.length < 2)
    return { error: "Enter the name of the person to be assessed." };
  if (!UUID.test(templateId)) return { error: "Choose the assessment form." };
  const byLink = assessorId === "link";
  if (!byLink && !UUID.test(assessorId))
    return { error: "Choose the assessor, or choose to send a link." };
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    return { error: "Enter the date and time of the visit." };
  // Times are entered in Ghana time (GMT, no daylight saving).
  const visitAt = new Date(`${date}T${time}:00Z`);
  if (Number.isNaN(visitAt.getTime()))
    return { error: "Enter the date and time of the visit." };

  const { data: t } = await staff.supabase
    .from("assessment_templates")
    .select("id, name, version, service, sections, is_active")
    .eq("id", templateId)
    .maybeSingle();
  if (!t || !t.is_active)
    return {
      error: "That assessment form is no longer available. Choose another.",
    };

  const { data, error } = await staff.supabase
    .from("care_assessments")
    .insert({
      template_id: t.id,
      template_name: t.name,
      template_version: t.version,
      service: t.service,
      sections: t.sections,
      person_name: personName,
      assessor_id: byLink ? null : assessorId,
      ...(byLink ? { link_token: newLinkToken(), link_expires_at: linkExpiry(visitAt.toISOString()) } : {}),
      visit_at: visitAt.toISOString(),
      visit_address: str(formData, "visit_address", 300) || null,
      enquiry_id: UUID.test(enquiryId) ? enquiryId : null,
      client_id: UUID.test(clientId) ? clientId : null,
      office_notes: str(formData, "office_notes", 2000) || null,
      created_by: staff.user.id,
    })
    .select("id")
    .single();
  if (error?.code === "23514" && /assessments/.test(error.message))
    return { error: NOT_ASSESSOR };
  if (error || !data)
    return { error: "The assessment could not be booked. Please try again." };

  if (UUID.test(enquiryId) && staff.can("enquiries.edit")) {
    await staff.supabase.from("enquiry_notes").insert({
      enquiry_id: enquiryId,
      body: `Assessment visit booked for ${visitAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Accra" })}.`,
      author_id: staff.user.id,
    });
    await staff.supabase
      .from("enquiries")
      .update({ status: "in_progress" })
      .eq("id", enquiryId)
      .eq("status", "new");
  }
  if (byLink) {
    revalidatePath("/admin", "layout");
    redirect(`/admin/assessments/${data.id}?saved=booked-link#link`);
  }
  await sendPush(
    [assessorId],
    "worker",
    assessmentBookedMessage(visitAt.toISOString()),
  );
  revalidatePath("/admin", "layout");
  revalidatePath("/portal", "layout");
  redirect(`/admin/assessments/${data.id}?saved=booked`);
}

// ---------- Links for the assessor (no password) ----------

async function linkVisit(staff: Awaited<ReturnType<typeof requirePermission>>, id: string) {
  if (!UUID.test(id)) return null;
  const { data } = await staff.supabase.from("care_assessments").select("id, status, person_name, visit_at, link_token, link_expires_at").eq("id", id).maybeSingle();
  return data;
}

/** Makes a link (or a new one, which stops the old one working). */
export async function makeAssessmentLink(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const a = await linkVisit(staff, id);
  if (!a) return { error: "This assessment could not be found." };
  if (!["booked", "in_progress"].includes(a.status)) return { error: "A link can only be made while the visit is still to be done." };
  const { error } = await staff.supabase.from("care_assessments").update({ link_token: newLinkToken(), link_expires_at: linkExpiry(a.visit_at) }).eq("id", id);
  if (error) return { error: "The link could not be made. Please try again." };
  revalidatePath(`/admin/assessments/${id}`);
  redirect(`/admin/assessments/${id}?saved=link#link`);
}

/** Turns the link off. */
export async function stopAssessmentLink(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "This assessment could not be found." };
  const { error } = await staff.supabase.from("care_assessments").update({ link_token: null, link_expires_at: null }).eq("id", id);
  if (error) return { error: "The link could not be turned off. Please try again." };
  revalidatePath(`/admin/assessments/${id}`);
  redirect(`/admin/assessments/${id}?saved=link-off#link`);
}

/** Emails the link to the assessor. */
export async function emailAssessmentLink(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const to = cleanEmail(str(formData, "to", 254));
  if (!to) return { error: "Enter a valid email address." };
  const a = await linkVisit(staff, id);
  if (!a?.link_token || !a.link_expires_at || !["booked", "in_progress"].includes(a.status)) return { error: "Make a link first." };
  const [site, settings] = await Promise.all([siteUrl(), getSiteSettings()]);
  const res = await sendEmail({
    to: [to],
    ...assessmentLinkEmail({
      person_name: a.person_name,
      visit_at: a.visit_at,
      url: assessmentLinkUrl(site, a.link_token),
      expires_at: a.link_expires_at,
      organisation: settings.organisation_name || "Chase Care Services",
    }),
  });
  if (res.reason === "not-configured") return { error: "Email isn't set up yet. Copy the link or send it on WhatsApp instead." };
  if (!res.sent) return { error: "The email could not be sent. Please check the address and try again." };
  redirect(`/admin/assessments/${id}?saved=link-emailed#link`);
}

// ---------- Office: filling in, reviewing ----------

/** The office can also fill in (or correct) the answers from the dashboard. */
export async function saveOfficeAnswers(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const { data: a } = await staff.supabase
    .from("care_assessments")
    .select("sections")
    .eq("id", id)
    .maybeSingle();
  if (!a) return { error: "This assessment could not be found." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("answers") ?? "{}"));
  } catch {
    return { error: "The answers could not be read. Please try again." };
  }
  const { error } = await staff.supabase.rpc("save_assessment_answers", {
    assessment: id,
    answers: cleanAnswers(toSections(a.sections), raw),
  });
  if (error)
    return {
      error:
        error.code === "42501"
          ? "This assessment can no longer be changed."
          : "The answers could not be saved. Please try again.",
    };
  redirect(`/admin/assessments/${id}?saved=answers`);
}

export async function reviewAssessment(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = str(formData, "office_notes", 2000) || null;
  const { data: a } = await staff.supabase
    .from("care_assessments")
    .select("id, status, sections, answers, assessor_id")
    .eq("id", id)
    .maybeSingle();
  if (!a) return { error: "This assessment could not be found." };

  if (decision === "approve") {
    if (a.status !== "submitted")
      return { error: "Only a submitted assessment can be approved." };
    const missing = missingRequired(
      toSections(a.sections),
      cleanAnswers(toSections(a.sections), a.answers),
    );
    if (missing.length)
      return {
        error: `Some required questions are not answered yet: ${missing
          .slice(0, 3)
          .map((m) => m.question.label)
          .join(
            "; ",
          )}${missing.length > 3 ? "…" : ""}. Fill them in, or send it back to the nurse.`,
      };
    const { error } = await staff.supabase
      .from("care_assessments")
      .update({
        status: "approved",
        approved_at: new Date().toISOString(),
        approved_by: staff.user.id,
        ...(note ? { office_notes: note } : {}),
      })
      .eq("id", id)
      .eq("status", "submitted");
    if (error)
      return {
        error: "The assessment could not be approved. Please try again.",
      };
  } else if (decision === "return") {
    if (a.status !== "submitted")
      return { error: "Only a submitted assessment can be sent back." };
    if (!note)
      return {
        error: "Write a note for the nurse saying what needs changing.",
      };
    // A visit done by link gets a new link, to send back to the assessor.
    const relink = !a.assessor_id;
    const { error } = await staff.supabase
      .from("care_assessments")
      .update({
        status: "in_progress",
        office_notes: note,
        ...(relink ? { link_token: newLinkToken(), link_expires_at: linkExpiry(null) } : {}),
      })
      .eq("id", id);
    if (error)
      return {
        error: "The assessment could not be sent back. Please try again.",
      };
    if (a.assessor_id)
      await sendPush([a.assessor_id], "worker", assessmentReturnedMessage());
    else {
      revalidatePath("/admin", "layout");
      redirect(`/admin/assessments/${id}?saved=return-link#link`);
    }
  } else if (decision === "cancel") {
    if (a.status === "approved" || a.status === "cancelled")
      return { error: "This assessment can no longer be cancelled." };
    const { error } = await staff.supabase
      .from("care_assessments")
      .update({ status: "cancelled", ...(note ? { office_notes: note } : {}) })
      .eq("id", id);
    if (error)
      return {
        error: "The assessment could not be cancelled. Please try again.",
      };
  } else {
    return { error: "Choose what to do." };
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/portal", "layout");
  redirect(`/admin/assessments/${id}?saved=${decision}`);
}

/** Change the nurse or the visit time (before it is submitted). */
export async function rebookAssessment(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const assessorId = String(formData.get("assessor_id") ?? "");
  const date = String(formData.get("visit_date") ?? "");
  const time = String(formData.get("visit_time") ?? "");
  const byLink = assessorId === "link";
  if (!byLink && !UUID.test(assessorId)) return { error: "Choose the assessor." };
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    return { error: "Enter the date and time of the visit." };
  const visitAt = new Date(`${date}T${time}:00Z`).toISOString();
  const { data: a } = await staff.supabase
    .from("care_assessments")
    .select("status, assessor_id, visit_at, link_token")
    .eq("id", id)
    .maybeSingle();
  if (!a || !["booked", "in_progress"].includes(a.status))
    return { error: "This visit can no longer be changed." };
  const { error } = await staff.supabase
    .from("care_assessments")
    .update({
      assessor_id: byLink ? null : assessorId,
      ...(byLink && !a.link_token ? { link_token: newLinkToken(), link_expires_at: linkExpiry(visitAt) } : {}),
      visit_at: visitAt,
      visit_address: str(formData, "visit_address", 300) || null,
    })
    .eq("id", id);
  if (error?.code === "23514" && /assessments/.test(error.message))
    return { error: NOT_ASSESSOR };
  if (error)
    return { error: "The visit could not be changed. Please try again." };
  if (!byLink && (assessorId !== a.assessor_id || visitAt !== a.visit_at))
    await sendPush([assessorId], "worker", assessmentBookedMessage(visitAt));
  if (byLink) {
    revalidatePath("/admin", "layout");
    redirect(`/admin/assessments/${id}?saved=rebooked-link#link`);
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/portal", "layout");
  redirect(`/admin/assessments/${id}?saved=rebooked`);
}

// ---------- Care plan templates ----------

const listLines = (f: FormData, k: string, max: number) =>
  String(f.get(k) ?? "")
    .split("\n")
    .map((l) => l.replace(/^[-*•]\s*/, "").trim())
    .filter(Boolean)
    .slice(0, max);

export async function createCarePlanTemplate(
  formData: FormData,
): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const name = str(formData, "name", 120);
  const service = String(formData.get("service") ?? "");
  if (name.length < 2) return { error: "Give the care plan template a name." };
  if (!isService(service)) return { error: "Choose the service." };
  const copyFrom = String(formData.get("copy_from") ?? "");
  let base = {};
  if (UUID.test(copyFrom)) {
    const { data } = await staff.supabase
      .from("care_plan_templates")
      .select(
        "about_me, goals, visit_tasks, risks, medication_notes, review_months",
      )
      .eq("id", copyFrom)
      .maybeSingle();
    if (data) base = data;
  }
  const { data, error } = await staff.supabase
    .from("care_plan_templates")
    .insert({ ...base, name, service, updated_by: staff.user.id })
    .select("id")
    .single();
  if (error?.code === "23505")
    return { error: "There is already a care plan template with this name." };
  if (error || !data)
    return { error: "The template could not be created. Please try again." };
  revalidatePath("/admin/assessments/care-plans");
  redirect(`/admin/assessments/care-plans/${data.id}?saved=new`);
}

export async function saveCarePlanTemplate(
  formData: FormData,
): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "This template could not be found." };
  const name = str(formData, "name", 120);
  const service = String(formData.get("service") ?? "");
  if (name.length < 2) return { error: "Give the care plan template a name." };
  if (!isService(service)) return { error: "Choose the service." };
  const goals = listLines(formData, "goals", 15);
  const tasks = listLines(formData, "visit_tasks", 30);
  const tooLong = [...goals, ...tasks].find((t) => t.length > 200);
  if (tooLong)
    return {
      error: `Please shorten “${tooLong.slice(0, 40)}…” to 200 characters or fewer.`,
    };
  const months = Number(formData.get("review_months"));
  if (!Number.isInteger(months) || months < 1 || months > 24)
    return { error: "Choose how often to review the plan (1 to 24 months)." };
  const { error } = await staff.supabase
    .from("care_plan_templates")
    .update({
      name,
      service,
      about_me: str(formData, "about_me", 2000) || null,
      goals,
      visit_tasks: tasks,
      risks: str(formData, "risks", 2000) || null,
      medication_notes: str(formData, "medication_notes", 2000) || null,
      review_months: months,
      is_active: formData.get("is_active") === "on",
      updated_by: staff.user.id,
    })
    .eq("id", id);
  if (error?.code === "23505")
    return { error: "There is already a care plan template with this name." };
  if (error)
    return { error: "The template could not be saved. Please try again." };
  revalidatePath("/admin/assessments", "layout");
  redirect(`/admin/assessments/care-plans/${id}?saved=1`);
}

// ---------- From an approved assessment to the client ----------

/** Links an approved assessment to an existing client record. */
export async function linkAssessmentClient(
  formData: FormData,
): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const clientId = String(formData.get("client_id") ?? "");
  if (!UUID.test(clientId)) return { error: "Choose the client." };
  const { error } = await staff.supabase
    .from("care_assessments")
    .update({ client_id: clientId })
    .eq("id", id);
  if (error)
    return { error: "The assessment could not be linked. Please try again." };
  revalidatePath("/admin", "layout");
  redirect(`/admin/assessments/${id}?saved=linked`);
}

/** Writes the client's care plan from a care plan template and the assessment's answers. */
export async function startCarePlan(formData: FormData): Promise<Result> {
  const staff = await requirePermission("clients.edit");
  const id = String(formData.get("id") ?? "");
  const templateId = String(formData.get("template_id") ?? "");
  if (!UUID.test(templateId))
    return { error: "Choose the care plan template." };
  const [{ data: a }, { data: t }] = await Promise.all([
    staff.supabase
      .from("care_assessments")
      .select("id, status, client_id, sections, answers")
      .eq("id", id)
      .maybeSingle(),
    staff.supabase
      .from("care_plan_templates")
      .select(
        "about_me, goals, visit_tasks, risks, medication_notes, review_months",
      )
      .eq("id", templateId)
      .maybeSingle(),
  ]);
  if (!a || a.status !== "approved")
    return { error: "Approve the assessment first." };
  if (!a.client_id) return { error: "Create or link the client record first." };
  if (!t) return { error: "That care plan template could not be found." };
  const { data: existing } = await staff.supabase
    .from("care_plans")
    .select("client_id")
    .eq("client_id", a.client_id)
    .maybeSingle();
  if (existing && formData.get("replace") !== "on") {
    return {
      error:
        "This client already has a care plan. Tick “Replace the current care plan” to overwrite it.",
    };
  }
  const sections = toSections(a.sections);
  const plan = buildCarePlan(
    t,
    sections,
    cleanAnswers(sections, a.answers),
    new Date().toISOString().slice(0, 10),
  );
  const { error } = await staff.supabase
    .from("care_plans")
    .upsert({ client_id: a.client_id, ...plan, updated_by: staff.user.id });
  if (error)
    return { error: "The care plan could not be saved. Please try again." };
  revalidatePath("/admin", "layout");
  revalidatePath("/portal", "layout");
  redirect(`/admin/care-clients/${a.client_id}?saved=plan-started#care-plan`);
}
