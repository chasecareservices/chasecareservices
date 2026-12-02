"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { enrolByEmail } from "@/lib/admin/enrol";
import { requirePermission } from "@/lib/admin/session";

type Result = { error: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max) || null;
const back = (id: string, saved: string, hash = "") => redirect(`/admin/learning/${id}?saved=${saved}${hash}`);

export async function saveLearningSettings(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.edit");
  const id = String(formData.get("id") ?? "");
  const pass = Number(formData.get("pass_mark") ?? 80);
  const cpdRaw = String(formData.get("cpd_hours") ?? "").trim();
  const cpd = cpdRaw ? Number(cpdRaw) : null;
  if (!UUID.test(id)) return { error: "Something went wrong. Please reload the page." };
  if (!Number.isInteger(pass) || pass < 1 || pass > 100) return { error: "The pass mark must be between 1 and 100." };
  if (cpd !== null && (!Number.isFinite(cpd) || cpd < 0 || cpd > 999)) return { error: "CPD hours must be a number, e.g. 3 or 1.5." };
  const whatsapp = text(formData, "whatsapp_group_url", 300);
  const materials = text(formData, "materials_url", 500);
  if (whatsapp && !/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//i.test(whatsapp))
    return { error: "The WhatsApp group link should start with https://chat.whatsapp.com/ (in WhatsApp: group info → Invite via link → Copy link)." };
  if (materials && !/^https:\/\//i.test(materials)) return { error: "The materials link must start with https://" };
  const professions = formData.getAll("eligible_professions").map(String).filter((p) => p === "health_worker" || p === "teacher");
  const { error: linkError } = await staff.supabase
    .from("course_links")
    .upsert({ course_id: id, whatsapp_group_url: whatsapp, materials_url: materials }, { onConflict: "course_id" });
  if (linkError) return { error: "Couldn't save the links. Please try again." };
  const { error } = await staff.supabase
    .from("courses")
    .update({
      online_enabled: formData.get("online_enabled") === "on",
      self_enrol: formData.get("self_enrol") === "on",
      pass_mark: pass,
      cpd_hours: cpd,
      practical_required: formData.get("practical_required") === "on",
      practical_description: text(formData, "practical_description", 1000),
      eligible_professions: professions,
    })
    .eq("id", id);
  if (error) return { error: "Couldn't save. Please try again." };
  revalidatePath("/", "layout");
  back(id, "settings");
}

export async function saveLesson(formData: FormData): Promise<Result> {
  const course = String(formData.get("course") ?? "");
  const lesson = String(formData.get("lesson") ?? "");
  const staff = await requirePermission(lesson ? "academy.edit" : "academy.create");
  const title = text(formData, "title", 200);
  const video = text(formData, "video_url", 500);
  const resource = text(formData, "resource_url", 500);
  const captions = text(formData, "captions_url", 500);
  const minutesRaw = String(formData.get("minutes") ?? "").trim();
  const sortRaw = String(formData.get("sort_order") ?? "").trim();
  if (!UUID.test(course) || (lesson && !UUID.test(lesson))) return { error: "Something went wrong. Please reload the page." };
  if (!title || title.length < 2) return { error: "Give the lesson a title." };
  if ([video, resource, captions].some((u) => u && !/^https:\/\//i.test(u))) return { error: "Links must start with https://" };
  const minutes = minutesRaw ? Number(minutesRaw) : null;
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 600)) return { error: "Minutes must be a whole number between 1 and 600." };
  const values = {
    title,
    section: text(formData, "section", 120),
    body: text(formData, "body", 30000),
    video_url: video,
    resource_url: resource,
    resource_label: text(formData, "resource_label", 120),
    minutes,
    published: formData.get("published") === "on",
    transcript: text(formData, "transcript", 60000),
    captions_url: captions,
  };
  if (lesson) {
    const { error } = await staff.supabase.from("course_lessons").update({ ...values, ...(sortRaw ? { sort_order: Number(sortRaw) || 0 } : {}) }).eq("id", lesson).eq("course_id", course);
    if (error) return { error: "The lesson couldn't be saved. Please try again." };
  } else {
    const { data: last } = await staff.supabase.from("course_lessons").select("sort_order").eq("course_id", course).order("sort_order", { ascending: false }).limit(1).maybeSingle();
    const { error } = await staff.supabase.from("course_lessons").insert({ ...values, course_id: course, sort_order: sortRaw ? Number(sortRaw) || 0 : (last?.sort_order ?? 0) + 1 });
    if (error) return { error: "The lesson couldn't be saved. Please try again." };
  }
  revalidatePath(`/admin/learning/${course}`);
  back(course, lesson ? "lesson" : "lesson-added", "#lessons");
}

export async function deleteLesson(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.delete");
  const course = String(formData.get("course") ?? "");
  const lesson = String(formData.get("lesson") ?? "");
  if (!UUID.test(course) || !UUID.test(lesson)) return { error: "Something went wrong. Please reload the page." };
  const { error } = await staff.supabase.from("course_lessons").delete().eq("id", lesson).eq("course_id", course);
  if (error) return { error: "The lesson couldn't be deleted." };
  back(course, "lesson-deleted", "#lessons");
}

export async function saveQuestion(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.edit");
  const course = String(formData.get("course") ?? "");
  const qid = String(formData.get("question_id") ?? "");
  const question = text(formData, "question", 1000);
  const raw = [0, 1, 2, 3, 4, 5].map((i) => String(formData.get(`option_${i}`) ?? "").trim().slice(0, 300));
  const correctRaw = Number(formData.get("correct") ?? -1);
  if (!UUID.test(course) || (qid && !UUID.test(qid))) return { error: "Something went wrong. Please reload the page." };
  if (!question || question.length < 5) return { error: "Write the question (at least 5 characters)." };
  // Keep the answers in order without gaps, remembering which one is right.
  const filled = raw.map((o, i) => ({ o, i })).filter((x) => x.o);
  if (filled.length < 2) return { error: "Give at least two answers." };
  const correct = filled.findIndex((x) => x.i === correctRaw);
  if (correct < 0) return { error: "Choose which answer is correct." };
  const lessonId = String(formData.get("lesson_id") ?? "");
  if (lessonId) {
    if (!UUID.test(lessonId)) return { error: "Something went wrong. Please reload the page." };
    const { data: l } = await staff.supabase.from("course_lessons").select("id").eq("id", lessonId).eq("course_id", course).maybeSingle();
    if (!l) return { error: "That lesson isn't part of this course." };
  }
  const values = {
    question,
    options: filled.map((x) => x.o),
    correct_option: correct,
    explanation: text(formData, "explanation", 1000),
    scenario: text(formData, "scenario", 2000),
    lesson_id: lessonId || null,
    sort_order: Number(formData.get("sort_order") ?? 0) || 0,
  };
  const { error } = qid
    ? await staff.supabase.from("course_quiz_questions").update(values).eq("id", qid).eq("course_id", course)
    : await staff.supabase.from("course_quiz_questions").insert({ ...values, course_id: course });
  if (error) return { error: "The question couldn't be saved. Please try again." };
  back(course, qid ? "question" : "question-added", "#assessment");
}

export async function deleteQuestion(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.edit");
  const course = String(formData.get("course") ?? "");
  const qid = String(formData.get("question_id") ?? "");
  if (!UUID.test(course) || !UUID.test(qid)) return { error: "Something went wrong. Please reload the page." };
  const { error } = await staff.supabase.from("course_quiz_questions").delete().eq("id", qid).eq("course_id", course);
  if (error) return { error: "The question couldn't be deleted." };
  back(course, "question-deleted", "#assessment");
}

/**
 * Enrols someone by email. Existing accounts are enrolled (and given the Learner role if they
 * have no learning role yet) and emailed; new people get a ChaseCare Academy invitation.
 */
export async function enrolLearner(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.create");
  const course = String(formData.get("course") ?? "");
  const fullName = text(formData, "full_name", 120);
  const email = text(formData, "email", 254)?.toLowerCase() ?? "";
  if (!UUID.test(course)) return { error: "Something went wrong. Please reload the page." };
  if (!fullName || fullName.length < 2) return { error: "Enter their full name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: "Enter a valid email address." };
  const result = await enrolByEmail(staff, course, fullName, email);
  if ("error" in result) return result;
  revalidatePath(`/admin/learning/${course}`);
  back(course, result.invited ? "invited" : "enrolled", "#learners");
}

export async function setEnrolmentStatus(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.edit");
  const course = String(formData.get("course") ?? "");
  const enrolment = String(formData.get("enrolment") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!UUID.test(course) || !UUID.test(enrolment) || !["enrolled", "withdrawn"].includes(status)) return { error: "Something went wrong. Please reload the page." };
  const { error } = await staff.supabase.from("course_enrolments").update({ status }).eq("id", enrolment).eq("course_id", course).neq("status", "completed");
  if (error) return { error: "Couldn't save. Please try again." };
  back(course, status === "withdrawn" ? "withdrawn" : "reenrolled", "#learners");
}

/** A certificate for an in-person course (or a learner who completed outside the website). */
export async function issueCertificate(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.create");
  const course = String(formData.get("course_id") ?? "");
  const name = text(formData, "learner_name", 120);
  const date = String(formData.get("completed_on") ?? "");
  if (!UUID.test(course)) return { error: "Choose the course." };
  if (!name || name.length < 2) return { error: "Enter the learner's full name, as it should appear on the certificate." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Date.parse(date) > Date.now() + 86400_000) return { error: "Choose the date they completed the course." };
  const { data: c } = await staff.supabase.from("courses").select("id, title, certification_type, accrediting_body, cpd_hours").eq("id", course).maybeSingle();
  if (!c) return { error: "Course not found." };
  const { data, error } = await staff.supabase
    .from("certificates")
    .insert({
      course_id: c.id,
      learner_name: name,
      course_title: c.title,
      certification_type: c.certification_type,
      accrediting_body: c.certification_type === "externally_accredited" ? c.accrediting_body : null,
      cpd_hours: c.cpd_hours,
      completed_on: date,
      issued_by: staff.user.id,
    })
    .select("number")
    .single();
  if (error || !data) return { error: "The certificate couldn't be issued. Please try again." };
  revalidatePath("/admin/learning/certificates");
  redirect(`/admin/learning/certificates?issued=${data.number}`);
}

export async function revokeCertificate(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.edit");
  const id = String(formData.get("id") ?? "");
  const reason = text(formData, "reason", 300);
  const undo = formData.get("undo") === "1";
  if (!UUID.test(id)) return { error: "Something went wrong. Please reload the page." };
  if (!undo && !reason) return { error: "Give a reason for revoking it." };
  const { error } = await staff.supabase
    .from("certificates")
    .update(undo ? { revoked_at: null, revoked_reason: null } : { revoked_at: new Date().toISOString(), revoked_reason: reason })
    .eq("id", id);
  if (error) return { error: "Couldn't save. Please try again." };
  revalidatePath("/admin/learning/certificates");
  redirect(`/admin/learning/certificates?saved=${undo ? "restored" : "revoked"}`);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SESSION_STATUSES = ["open", "closed", "cancelled"];
const DELIVERIES = ["in_person", "online", "blended"];

/** Add or change a course date. */
export async function saveSession(formData: FormData): Promise<Result> {
  const sessionId = String(formData.get("session_id") ?? "");
  const staff = await requirePermission(sessionId ? "academy.edit" : "academy.create");
  const course = String(formData.get("course") ?? "");
  if (!UUID.test(course) || (sessionId && !UUID.test(sessionId))) return { error: "Something went wrong. Please reload the page." };
  const startsOn = String(formData.get("starts_on") ?? "");
  const endsOn = String(formData.get("ends_on") ?? "");
  if (!DATE.test(startsOn)) return { error: "Choose the start date." };
  if (endsOn && (!DATE.test(endsOn) || endsOn < startsOn)) return { error: "The end date must be on or after the start date." };
  const placesRaw = String(formData.get("places") ?? "").trim();
  const places = placesRaw ? Number(placesRaw) : null;
  if (places !== null && (!Number.isInteger(places) || places < 1 || places > 500)) return { error: "Places must be a whole number from 1 to 500, or empty for no limit." };
  const trainer = String(formData.get("trainer_id") ?? "");
  const status = String(formData.get("status") ?? "open");
  const delivery = String(formData.get("delivery") ?? "in_person");
  if (!SESSION_STATUSES.includes(status) || !DELIVERIES.includes(delivery) || (trainer && !UUID.test(trainer))) return { error: "Something went wrong. Please reload the page." };
  const row = {
    course_id: course,
    starts_on: startsOn,
    ends_on: endsOn || null,
    time_text: text(formData, "time_text", 120),
    location: text(formData, "location", 300),
    delivery,
    places,
    trainer_id: trainer || null,
    status,
    note: text(formData, "note", 300),
  };
  const { error } = sessionId
    ? await staff.supabase.from("course_sessions").update(row).eq("id", sessionId).eq("course_id", course)
    : await staff.supabase.from("course_sessions").insert(row);
  if (error) return { error: "Couldn't save the date. Please try again." };
  revalidatePath(`/admin/learning/${course}`);
  back(course, sessionId ? "date" : "date-added", "#dates");
}

export async function deleteSession(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.delete");
  const course = String(formData.get("course") ?? "");
  const sessionId = String(formData.get("session_id") ?? "");
  if (!UUID.test(course) || !UUID.test(sessionId)) return { error: "Something went wrong. Please reload the page." };
  const { error } = await staff.supabase.from("course_sessions").delete().eq("id", sessionId).eq("course_id", course);
  if (error) return { error: "Couldn't delete the date. Please try again." };
  revalidatePath(`/admin/learning/${course}`);
  back(course, "date-deleted", "#dates");
}

/** Which trainers teach this course (shown with their profiles on the course page). */
export async function saveCourseTrainers(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.edit");
  const course = String(formData.get("course") ?? "");
  if (!UUID.test(course)) return { error: "Something went wrong. Please reload the page." };
  const chosen = formData.getAll("trainer").map(String).filter((t) => UUID.test(t)).slice(0, 20);
  const { error: delError } = await staff.supabase.from("course_trainers").delete().eq("course_id", course);
  if (delError) return { error: "Couldn't save the trainers. Please try again." };
  if (chosen.length) {
    const { error } = await staff.supabase.from("course_trainers").insert(chosen.map((trainer_id, i) => ({ course_id: course, trainer_id, sort_order: i })));
    if (error) return { error: "Couldn't save the trainers. Please try again." };
  }
  revalidatePath(`/admin/learning/${course}`);
  back(course, "trainers", "#trainers");
}

/** A trainer records a learner's practical assessment: passed (issues the certificate once the theory is passed too) or not yet. */
export async function recordPractical(formData: FormData): Promise<Result> {
  const staff = await requirePermission("academy.edit");
  const course = String(formData.get("course") ?? "");
  const enrolment = String(formData.get("enrolment") ?? "");
  const passed = formData.get("result") === "passed";
  if (!UUID.test(course) || !UUID.test(enrolment)) return { error: "Something went wrong. Please reload the page." };
  const { data, error } = await staff.supabase.rpc("record_practical", { enrolment, passed, note: text(formData, "note", 1000) ?? undefined });
  if (error) return { error: error.code === "55000" ? error.message : "Couldn't save the practical result. Please try again." };
  revalidatePath(`/admin/learning/${course}`);
  back(course, passed ? (data ? "practical-certified" : "practical-passed") : "practical-not-yet", "#learners");
}
