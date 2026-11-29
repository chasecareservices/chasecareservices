"use server";

import { announceCourseRegistration } from "@/lib/email/courses-send";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Called by the registration form right after it is saved: confirmation email and office alert (once). */
export async function confirmCourseRegistration(id: string) {
  if (typeof id !== "string" || !UUID.test(id)) return;
  await announceCourseRegistration(id);
}
