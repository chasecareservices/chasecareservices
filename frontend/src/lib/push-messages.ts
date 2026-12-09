/** Wording of phone notifications. No health details: they can show on a locked screen. Unit tested. */
import type { PushMessage } from "@/lib/push";

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const hm = (t: string) => t.slice(0, 5);

export function visitsBookedMessage(dates: string[], start: string, end: string): PushMessage {
  const first = [...dates].sort()[0];
  return dates.length === 1
    ? { title: "New visit booked", body: `${day(first)}, ${hm(start)}–${hm(end)}. Open the app for the details.`, url: "/portal", tag: "visits" }
    : { title: `${dates.length} new visits booked`, body: `From ${day(first)}, ${hm(start)}–${hm(end)}. Open the app for the details.`, url: "/portal", tag: "visits" };
}

export function visitCancelledMessage(date: string, start: string): PushMessage {
  return { title: "Visit cancelled", body: `Your visit on ${day(date)} at ${hm(start)} has been cancelled by the office.`, url: "/portal", tag: "visits" };
}

export function reportReviewedMessage(reportId: string, date: string): PushMessage {
  return { title: "Daily log reviewed", body: `The office has read your daily log for ${day(date)}.`, url: `/portal/report/${reportId}`, tag: `report-${reportId}` };
}

export function familyUpdateMessage(reportId: string, date: string): PushMessage {
  return { title: "New visit update", body: `The care team has shared an update from the visit on ${day(date)}.`, url: `/family/report/${reportId}`, tag: `report-${reportId}` };
}

export function announcementMessage(title: string, app: "worker" | "family"): PushMessage {
  return { title: "News from Chase Care", body: title, url: app === "worker" ? "/portal" : "/family", tag: "news" };
}

export function documentMessage(label: string, expiresOn: string, today: string): PushMessage {
  const expired = expiresOn < today;
  return {
    title: expired ? "Document expired" : "Document expiring soon",
    body: expired ? `Your ${label} expired on ${day(expiresOn)}. Please send the new details.` : `Your ${label} expires on ${day(expiresOn)}. Please renew it.`,
    url: "/portal/documents",
    tag: "documents",
  };
}

export function documentsMessage(count: number, anyExpired: boolean): PushMessage {
  return {
    title: anyExpired ? "Documents expired" : "Documents expiring soon",
    body: `${count} of your documents ${anyExpired ? "have expired or expire soon" : "expire soon"}. Please send the new details.`,
    url: "/portal/documents",
    tag: "documents",
  };
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Accra" });

export function assessmentBookedMessage(visitAt: string | null): PushMessage {
  return {
    title: "New assessment visit",
    body: visitAt ? `${when(visitAt)}. Open the app for the details.` : "Open the app for the details.",
    url: "/portal/assessments",
    tag: "assessments",
  };
}

export function assessmentReturnedMessage(): PushMessage {
  return { title: "Assessment sent back", body: "The office has asked for changes to an assessment. Open the app to see their note.", url: "/portal/assessments", tag: "assessments" };
}

/** A service agreement is waiting for the family to read and sign. */
export function agreementSentMessage(id: string): PushMessage {
  return { title: "Your care agreement is ready", body: "Please read and sign it in the family app.", url: `/family/agreements/${id}`, tag: "agreement" };
}

export function paymentReceivedMessage(receiptNumber: string): PushMessage {
  return { title: "Payment received", body: `Thank you. Your receipt ${receiptNumber} is in the family app.`, url: "/family/payments", tag: `receipt-${receiptNumber}` };
}

/** Overdue payment reminder: no amounts or health details on a locked screen. */
export function paymentReminderMessage(final: boolean): PushMessage {
  return {
    title: final ? "Payment still overdue" : "Payment reminder",
    body: final ? "This is our last reminder. Please pay or call the office." : "A payment for care is overdue. Open the family app to see your bills.",
    url: "/family/payments",
    tag: "payment-reminder",
  };
}
