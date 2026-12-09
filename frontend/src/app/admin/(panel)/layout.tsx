import Link from "next/link";
import { PendingButton } from "@/components/feedback/PendingButton";
import { AdminNav, type AdminNavGroup } from "@/components/admin/AdminNav";
import { IdleSignOut } from "@/components/admin/IdleSignOut";
import { LogoMark } from "@/components/LogoMark";
import { signOut } from "@/app/admin/actions";
import { requireStaff } from "@/lib/admin/session";
import { RESOURCES } from "@/lib/admin/resources";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();

  const { data: security } = await staff.supabase.rpc("security_options");
  const idleMinutes = Number(security?.[0]?.staff_idle_minutes ?? 30);

  let newEnquiries = 0;
  if (staff.can("enquiries.view")) {
    const { count } = await staff.supabase.from("enquiries").select("id", { count: "exact", head: true }).eq("status", "new");
    newEnquiries = count ?? 0;
  }

  let careToRead = 0;
  let missedVisits = 0;
  let openIncidents = 0;
  if (staff.can("care_ops.view")) {
    const [{ data }, { data: missed }, { data: incidents }] = await Promise.all([
      staff.supabase.rpc("care_report_counts"),
      staff.supabase.rpc("missed_visit_count"),
      staff.supabase.rpc("care_incident_counts"),
    ]);
    careToRead = Number(data?.[0]?.to_read ?? 0);
    missedVisits = Number(missed ?? 0);
    openIncidents = Number(incidents?.[0]?.open ?? 0);
  }

  let locationRequests = 0;
  if (staff.can("clients.view")) {
    const { data } = await staff.supabase.rpc("pending_location_requests_count");
    locationRequests = Number(data ?? 0);
  }

  let assessmentsToReview = 0;
  if (staff.can("clients.view") || staff.can("care_ops.view")) {
    const { data } = await staff.supabase.rpc("assessments_to_review");
    assessmentsToReview = Number(data ?? 0);
  }

  let newApplications = 0;
  if (staff.can("workforce.view")) {
    const { data } = await staff.supabase.rpc("recruitment_new_applications");
    newApplications = Number(data ?? 0);
  }

  let docsAttention = 0;
  if (staff.can("workforce.view") || staff.can("care_ops.view")) {
    const { data } = await staff.supabase.rpc("credential_counts");
    const c = data?.[0];
    docsAttention = Number(c?.expired ?? 0) + Number(c?.expiring ?? 0) + Number(c?.to_check ?? 0);
  }

  let newCourseRegistrations = 0;
  if (staff.can("academy.view")) {
    const { data } = await staff.supabase.rpc("course_registration_counts");
    newCourseRegistrations = Number((data as { new?: number } | null)?.new ?? 0);
  }

  let overdueBills = 0;
  if (staff.can("payments.view")) {
    const { count } = await staff.supabase.from("care_bills").select("id", { count: "exact", head: true }).eq("status", "open").lt("due_date", new Date().toISOString().slice(0, 10));
    overdueBills = count ?? 0;
  }

  let wellbeingNew = 0;
  if (staff.can("wellbeing.view")) {
    const { data } = await staff.supabase.rpc("wellbeing_counts");
    wellbeingNew = Number(data?.[0]?.new_requests ?? 0);
  }

  const contentLinks = RESOURCES.filter((r) => r.section !== "wellbeing" && r.section !== "workforce" && staff.can(`${r.section}.view`)).map((r) => ({
    label: r.title,
    href: `/admin/content/${r.key}`,
  }));

  const groups: AdminNavGroup[] = [
    {
      items: [
        { label: "Overview", href: "/admin" },
        ...(staff.can("enquiries.view") ? [{ label: "Enquiries", href: "/admin/enquiries", badge: newEnquiries }] : []),
      ],
    },
    {
      title: "Care",
      items: [
        ...(staff.can("care_ops.view") ? [{ label: "Care reports", href: "/admin/care-reports", badge: careToRead }] : []),
        ...(staff.can("care_ops.view") ? [{ label: "Visit schedule", href: "/admin/care-schedule", badge: missedVisits }] : []),
        ...(staff.can("care_ops.view") ? [{ label: "Find a care worker", href: "/admin/matching" }] : []),
        ...(staff.can("care_ops.view") ? [{ label: "Availability", href: "/admin/availability" }] : []),
        ...(staff.can("care_ops.view") ? [{ label: "Incidents", href: "/admin/incidents", badge: openIncidents }] : []),
        ...(staff.can("clients.view") || staff.can("care_ops.view") ? [{ label: "Assessments", href: "/admin/assessments", badge: assessmentsToReview }] : []),
        ...(staff.can("clients.view") ? [{ label: "Clients", href: "/admin/clients", badge: locationRequests }] : []),
        ...(staff.can("clients.view") ? [{ label: "Agreements", href: "/admin/agreements" }] : []),
        ...(staff.can("payments.view") ? [{ label: "Payments", href: "/admin/payments", badge: overdueBills }] : []),
        ...(staff.can("clients.view") || staff.can("care_ops.view") ? [{ label: "Care workers", href: "/admin/care-workers" }] : []),
        ...(staff.can("workforce.view") ? [{ label: "Recruitment", href: "/admin/recruitment", badge: newApplications }] : []),
        ...(staff.can("workforce.view") ? [{ label: "Job vacancies", href: "/admin/content/jobs" }] : []),
        ...(staff.can("workforce.view") || staff.can("care_ops.view") ? [{ label: "Worker documents", href: "/admin/worker-documents", badge: docsAttention }] : []),
      ],
    },
    {
      title: "Academy",
      items: staff.can("academy.view")
        ? [
            { label: "Course registrations", href: "/admin/learning/registrations", badge: newCourseRegistrations },
            { label: "Courses & learning", href: "/admin/learning" },
            { label: "Certificates", href: "/admin/learning/certificates" },
          ]
        : [],
    },
    {
      title: "Community",
      items: staff.can("community.view") ? [{ label: "Events & Monthly Forum", href: "/admin/events" }] : [],
    },
    {
      title: "Wellbeing Hub",
      items: staff.can("wellbeing.view")
        ? [
            { label: "Support requests", href: "/admin/wellbeing", badge: wellbeingNew },
            { label: "Services & partners", href: "/admin/content/wellbeing-services" },
            { label: "Resources & webinars", href: "/admin/content/wellbeing-resources" },
          ]
        : [],
    },
    {
      title: "Website",
      items: [
        ...(staff.can("content.edit") ? [{ label: "Homepage & banners", href: "/admin/homepage" }] : []),
        ...contentLinks,
        ...(staff.can("media.view") ? [{ label: "Media library", href: "/admin/media" }] : []),
        ...(staff.can("communications.view") ? [{ label: "Subscribers", href: "/admin/subscribers" }] : []),
        ...(staff.can("communications.view") ? [{ label: "Flyers", href: "/admin/flyers" }] : []),
        ...(staff.can("communications.view") ? [{ label: "Website pop-up", href: "/admin/flyers/popups" }] : []),
      ],
    },
    {
      title: "Communications",
      items: [
        ...(staff.can("communications.view") ? [{ label: "Announcements", href: "/admin/communications/announcements" }] : []),
        ...(staff.can("communications.view") || staff.can("workforce.view") ? [{ label: "Policies", href: "/admin/communications/policies" }] : []),
        ...(staff.can("communications.view") ? [{ label: "Email templates", href: "/admin/communications/templates" }] : []),
      ],
    },
    {
      title: "Admin",
      items: [
        ...(staff.can("reports.view") ? [{ label: "Reports", href: "/admin/reports" }] : []),
        ...(staff.can("settings.view") ? [{ label: "Site settings", href: "/admin/settings" }] : []),
        ...(staff.can("users.view") ? [{ label: "Staff & roles", href: "/admin/users" }] : []),
        ...(staff.can("users.view") ? [{ label: "Security & sign-ins", href: "/admin/security" }] : []),
        ...(staff.can("users.view") ? [{ label: "Data requests", href: "/admin/data-requests" }] : []),
        ...(staff.can("audit.view") ? [{ label: "Activity log", href: "/admin/audit" }] : []),
      ],
    },
  ].filter((g) => g.items.length);

  return (
    <div className="lg:grid lg:min-h-screen lg:grid-cols-[16rem_1fr] print:block">
      <IdleSignOut minutes={idleMinutes} />
      <aside className="relative flex print:hidden items-center justify-between gap-4 bg-brand-900 px-4 py-3 text-white lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto lg:px-5 lg:py-6">
        <Link href="/admin" className="flex items-center gap-2.5">
          <LogoMark inverted className="h-9 w-auto" />
          <span>
            <span className="block font-display text-lg font-bold tracking-[0.18em]">
              C<span className="text-accent-400">H</span>A<span className="text-accent-400">S</span>E
            </span>
            <span className="block text-[0.65rem] font-semibold uppercase tracking-widest text-brand-200">Staff dashboard</span>
          </span>
        </Link>
        <div className="lg:mt-8">
          <AdminNav groups={groups} />
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-3 print:hidden border-b border-gray-200 bg-white px-4 py-3 sm:px-8">
          <p className="text-sm text-muted">
            Signed in as <strong className="text-brand-900">{staff.displayName}</strong>
          </p>
          <div className="flex items-center gap-3">
            <Link href="/" target="_blank" className="text-sm font-medium text-brand-700 underline">
              View website
            </Link>
            <form action={signOut}>
              <PendingButton pendingLabel="Signing out…" className="rounded-full border border-gray-300 px-4 py-1.5 text-sm font-semibold text-brand-800 hover:bg-brand-50">
                Sign out
              </PendingButton>
            </form>
          </div>
        </header>
        <main id="main" className="px-4 py-8 sm:px-8 print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
