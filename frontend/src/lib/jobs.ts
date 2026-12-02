/**
 * Job vacancies (/jobs): open positions people can apply for. Managed in
 * Admin → Job vacancies; applications arrive in Recruitment.
 */
import { getLiveServerClient } from "@/lib/supabase/client";

export type Job = {
  id: string;
  title: string;
  role: string | null;
  location: string | null;
  job_type: string | null;
  pay: string | null;
  summary: string | null;
  description: string | null;
  requirements: string[];
  closing_date: string | null;
};

const COLUMNS = "id, title, role, location, job_type, pay, summary, description, requirements, closing_date";

/** Open vacancies (the database hides drafts and ones past their closing date). */
export async function getJobs(): Promise<Job[]> {
  const supabase = getLiveServerClient();
  if (!supabase) return [];
  const { data } = await supabase.from("job_openings").select(COLUMNS).order("sort_order").order("created_at", { ascending: false });
  return (data ?? []) as Job[];
}

export async function getJob(id: string | undefined): Promise<Job | null> {
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = getLiveServerClient();
  if (!supabase) return null;
  const { data } = await supabase.from("job_openings").select(COLUMNS).eq("id", id).maybeSingle();
  return (data as Job | null) ?? null;
}

const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "Apply by Fri 12 December 2026", "Last day to apply: today", or "Open until filled". */
export function closingLabel(closing: string | null, today = new Date().toISOString().slice(0, 10)) {
  if (!closing) return "Open until filled";
  if (closing === today) return "Last day to apply: today";
  return `Apply by ${DAY.format(new Date(`${closing}T00:00:00Z`)).replace(",", "")}`;
}

/** The link to the application form for a job. */
export const applyHref = (job: Pick<Job, "id">) => `/register/worker?job=${job.id}`;
