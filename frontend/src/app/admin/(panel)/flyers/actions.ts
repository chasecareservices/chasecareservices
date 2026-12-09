"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { UploadError, photoFromForm } from "@/lib/admin/media";
import { requirePermission } from "@/lib/admin/session";
import { getSiteSettings } from "@/lib/content";
import { siteUrl } from "@/lib/email/notify";
import { sendEmail } from "@/lib/email/send";
import {
  FLYER_PHOTOS,
  cleanLinkPath,
  cleanPoints,
  flyerImageUrl,
  flyerPageUrl,
  isFlyerTheme,
  slugify,
} from "@/lib/flyers";
import { cleanEmail, flyerEmail } from "@/lib/newsletter";

type Result = { error: string } | undefined;
const UUID = /^[0-9a-f-]{36}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (f: FormData, k: string, max: number) =>
  String(f.get(k) ?? "")
    .trim()
    .slice(0, max);
const SUBSCRIBER_GAP_DAYS = 7;

function photoFrom(formData: FormData) {
  const v = str(formData, "photo_path", 300);
  if (!v) return null;
  if (FLYER_PHOTOS.some((p) => p.path === v)) return v;
  return /^[A-Za-z0-9/_.-]+$/.test(v) && !v.startsWith("/") && !v.includes("..")
    ? v
    : null; // a media library file
}

type Staff = Awaited<ReturnType<typeof requirePermission>>;

/**
 * A picture chosen in a file field: the stored path, null when none was chosen,
 * or an error message. Needs the Media library permission to upload.
 */
async function uploadedPicture(
  staff: Staff,
  formData: FormData,
  field: string,
  alt: string,
  kinds: RegExp,
): Promise<{ path: string | null } | { error: string }> {
  const chosen =
    formData.getAll(`${field}__uploaded`).length > 0 ||
    (formData.get(field) instanceof File &&
      (formData.get(field) as File).size > 0);
  if (!chosen) return { path: null };
  if (!staff.can("media.create"))
    return {
      error:
        "You need permission to upload to the Media library to add a picture.",
    };
  try {
    const path = await photoFromForm(
      staff.supabase,
      formData,
      field,
      "flyers",
      staff.user.id,
      alt,
    );
    if (path && !kinds.test(path))
      return { error: "Please use a JPG or PNG picture." };
    return { path };
  } catch (e) {
    return {
      error:
        e instanceof UploadError
          ? e.message
          : "The picture could not be uploaded. Please try again.",
    };
  }
}

// ---------- Flyers ----------

/** Adds a flyer someone designed themselves (e.g. in Canva), uploaded as a picture. */
export async function uploadFlyer(formData: FormData): Promise<Result> {
  const staff = await requirePermission("communications.create");
  const headline = str(formData, "headline", 80);
  if (headline.length < 2)
    return { error: "Give the flyer a title, e.g. Open day at the Academy." };
  const link = cleanLinkPath(str(formData, "link_path", 300) || "/contact");
  if (!link)
    return { error: "The link must be a page on this website, e.g. /academy." };
  const up = await uploadedPicture(
    staff,
    formData,
    "design",
    headline,
    /\.(jpg|png)$/,
  );
  if ("error" in up) return { error: up.error };
  if (!up.path)
    return { error: "Choose the flyer picture to upload (JPG or PNG)." };
  const base = slugify(headline) || "flyer";
  for (let i = 0; i < 20; i++) {
    const slug = i ? `${base}-${i + 1}`.slice(0, 80) : base;
    const { data, error } = await staff.supabase
      .from("flyers")
      .insert({
        slug,
        name: headline,
        headline,
        subheading: str(formData, "subheading", 220) || null,
        points: [],
        link_path: link,
        design_path: up.path,
        is_published: formData.get("is_published") === "on",
        updated_by: staff.user.id,
      })
      .select("id")
      .single();
    if (data) {
      revalidatePath("/admin/flyers", "layout");
      redirect(`/admin/flyers/${data.id}?saved=uploaded`);
    }
    if (error?.code !== "23505")
      return { error: "The flyer could not be added. Please try again." };
  }
  return { error: "The flyer could not be added. Please try again." };
}

export async function createFlyer(formData: FormData): Promise<Result> {
  const staff = await requirePermission("communications.create");
  const copyFrom = String(formData.get("copy_from") ?? "");
  const headline = str(formData, "headline", 80) || "New flyer";
  let row: Record<string, unknown> = {
    headline,
    name: headline,
    points: [],
    theme: "purple",
  };
  if (UUID.test(copyFrom)) {
    const { data } = await staff.supabase
      .from("flyers")
      .select(
        "headline, subheading, points, call_to_action, link_path, photo_path, theme",
      )
      .eq("id", copyFrom)
      .maybeSingle();
    if (data) row = { ...data, name: `${data.headline} (copy)` };
  }
  const base = slugify(String(row.headline)) || "flyer";
  for (let i = 0; i < 20; i++) {
    const slug = i ? `${base}-${i + 1}`.slice(0, 80) : base;
    const { data, error } = await staff.supabase
      .from("flyers")
      .insert({
        ...(row as { headline: string; name: string }),
        slug,
        is_published: false,
        updated_by: staff.user.id,
      })
      .select("id")
      .single();
    if (data) redirect(`/admin/flyers/${data.id}?saved=new`);
    if (error?.code !== "23505")
      return { error: "The flyer could not be made. Please try again." };
  }
  return { error: "The flyer could not be made. Please try again." };
}

export async function saveFlyer(formData: FormData): Promise<Result> {
  const staff = await requirePermission("communications.edit");
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "This flyer could not be found." };
  const headline = str(formData, "headline", 80);
  const name = str(formData, "name", 120) || headline;
  const link = cleanLinkPath(str(formData, "link_path", 300) || "/contact");
  const theme = String(formData.get("theme") ?? "");
  const cta = str(formData, "call_to_action", 60);
  const slug = slugify(str(formData, "slug", 80) || headline);
  if (headline.length < 2) return { error: "Write the headline." };
  if (!link)
    return {
      error:
        "The link must be a page on this website, e.g. /care-services/home-care.",
    };
  if (!isFlyerTheme(theme)) return { error: "Choose the colours." };
  if (cta.length < 2)
    return { error: "Write the button wording, e.g. Call or WhatsApp us." };
  if (!slug) return { error: "Give the flyer a web address." };
  const up = await uploadedPicture(
    staff,
    formData,
    "design",
    headline,
    /\.(jpg|png)$/,
  );
  if ("error" in up) return { error: up.error };
  const design = up.path
    ? { design_path: up.path }
    : formData.get("remove_design") === "on"
      ? { design_path: null }
      : {};
  const { error } = await staff.supabase
    .from("flyers")
    .update({
      name,
      slug,
      headline,
      subheading: str(formData, "subheading", 220) || null,
      points: cleanPoints(String(formData.get("points") ?? "")),
      call_to_action: cta,
      link_path: link,
      photo_path: photoFrom(formData),
      theme,
      ...design,
      is_published: formData.get("is_published") === "on",
      updated_by: staff.user.id,
    })
    .eq("id", id);
  if (error?.code === "23505")
    return { error: "Another flyer already uses that web address." };
  if (error)
    return { error: "The flyer could not be saved. Please try again." };
  revalidatePath("/admin/flyers", "layout");
  revalidatePath(`/flyers/${slug}`);
  redirect(`/admin/flyers/${id}?saved=1`);
}

export async function deleteFlyer(formData: FormData): Promise<Result> {
  const staff = await requirePermission("communications.delete");
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "This flyer could not be found." };
  const { error } = await staff.supabase.from("flyers").delete().eq("id", id);
  if (error)
    return { error: "The flyer could not be deleted. Please try again." };
  revalidatePath("/admin/flyers", "layout");
  redirect("/admin/flyers?saved=deleted");
}

// ---------- Sending ----------

async function loadForSending(
  staffDb: Awaited<ReturnType<typeof requirePermission>>["supabase"],
  id: string,
) {
  const { data: f } = await staffDb
    .from("flyers")
    .select(
      "id, slug, headline, subheading, points, call_to_action, is_published, updated_at",
    )
    .eq("id", id)
    .maybeSingle();
  return f;
}

export async function emailFlyerToSubscribers(
  formData: FormData,
): Promise<Result> {
  const staff = await requirePermission("communications.edit");
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "This flyer could not be found." };
  const f = await loadForSending(staff.supabase, id);
  if (!f) return { error: "This flyer could not be found." };
  if (!f.is_published)
    return {
      error:
        "Publish the flyer first (tick “Show on the website” and save), so its picture and page can be opened from the email.",
    };
  const since = new Date(
    Date.now() - SUBSCRIBER_GAP_DAYS * 86400_000,
  ).toISOString();
  const { data: recent } = await staff.supabase
    .from("flyer_sends")
    .select("sent_at")
    .eq("flyer_id", id)
    .eq("channel", "subscribers")
    .gte("sent_at", since)
    .limit(1);
  if (recent?.length)
    return {
      error: `This flyer was emailed to subscribers in the last ${SUBSCRIBER_GAP_DAYS} days. Please wait before sending it again.`,
    };
  const { data: subscribers } = await staff.supabase
    .from("newsletter_subscribers")
    .select("email, token")
    .eq("status", "subscribed");
  if (!subscribers?.length)
    return { error: "There are no confirmed subscribers yet." };
  const [site, settings] = await Promise.all([siteUrl(), getSiteSettings()]);
  const base = {
    headline: f.headline,
    subheading: f.subheading,
    points: f.points ?? [],
    imageUrl: flyerImageUrl(site, f.slug, "square", f.updated_at),
    pageUrl: flyerPageUrl(site, f.slug),
    callToAction: f.call_to_action,
    phone: settings.phone ?? settings.whatsapp_number ?? null,
  };
  let sent = 0;
  for (const s of subscribers) {
    const res = await sendEmail({
      to: [s.email],
      ...flyerEmail(base, {
        unsubscribeUrl: `${site}/api/newsletter/unsubscribe/${s.token}`,
      }),
    });
    if (res.reason === "not-configured")
      return { error: "Email isn't set up yet, so nothing was sent." };
    if (res.sent) sent++;
  }
  await staff.supabase
    .from("flyer_sends")
    .insert({
      flyer_id: id,
      channel: "subscribers",
      recipients: sent,
      sent_by: staff.user.id,
    });
  revalidatePath(`/admin/flyers/${id}`);
  redirect(`/admin/flyers/${id}?saved=sent-subscribers&n=${sent}#send`);
}

export async function emailFlyerToPerson(formData: FormData): Promise<Result> {
  const staff = await requirePermission("communications.edit");
  const id = String(formData.get("id") ?? "");
  const to = cleanEmail(str(formData, "to", 254));
  const note = str(formData, "note", 1000);
  if (!UUID.test(id)) return { error: "This flyer could not be found." };
  if (!to) return { error: "Enter a valid email address." };
  const f = await loadForSending(staff.supabase, id);
  if (!f) return { error: "This flyer could not be found." };
  if (!f.is_published)
    return {
      error:
        "Publish the flyer first (tick “Show on the website” and save), so its picture and page can be opened from the email.",
    };
  // Stops the form being used to send lots of emails quickly.
  const { count } = await staff.supabase
    .from("flyer_sends")
    .select("id", { count: "exact", head: true })
    .eq("channel", "email")
    .eq("sent_by", staff.user.id)
    .gte("sent_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= 30)
    return {
      error:
        "You have sent a lot of flyers in the last hour. Please try again later.",
    };
  const [site, settings] = await Promise.all([siteUrl(), getSiteSettings()]);
  const res = await sendEmail({
    to: [to],
    ...flyerEmail(
      {
        headline: f.headline,
        subheading: f.subheading,
        points: f.points ?? [],
        imageUrl: flyerImageUrl(site, f.slug, "square", f.updated_at),
        pageUrl: flyerPageUrl(site, f.slug),
        callToAction: f.call_to_action,
        phone: settings.phone ?? settings.whatsapp_number ?? null,
      },
      { note, senderName: staff.displayName.replace(/\s*\(.*\)$/, "") },
    ),
  });
  if (res.reason === "not-configured")
    return { error: "Email isn't set up yet, so nothing was sent." };
  if (!res.sent)
    return {
      error:
        "The email could not be sent. Please check the address and try again.",
    };
  await staff.supabase
    .from("flyer_sends")
    .insert({
      flyer_id: id,
      channel: "email",
      recipients: 1,
      to_email: to,
      sent_by: staff.user.id,
    });
  revalidatePath(`/admin/flyers/${id}`);
  redirect(`/admin/flyers/${id}?saved=sent-person#send`);
}

// ---------- Website pop-up ----------

export async function savePopup(formData: FormData): Promise<Result> {
  const id = String(formData.get("id") ?? "");
  const staff = await requirePermission(
    UUID.test(id) ? "communications.edit" : "communications.create",
  );
  const title = str(formData, "title", 80);
  const flyerId = String(formData.get("flyer_id") ?? "");
  const label = str(formData, "button_label", 40);
  let href: string | null = str(formData, "button_href", 300);
  const starts = String(formData.get("starts_on") ?? "");
  const ends = String(formData.get("ends_on") ?? "");
  const pages = formData.get("pages") === "home" ? "home" : "all";
  const delay = Math.max(
    0,
    Math.min(60, Number(formData.get("delay_seconds") ?? 6) || 0),
  );
  if (title.length < 2) return { error: "Write a title." };
  if (href) {
    href =
      /^https:\/\//i.test(href) && !href.includes(" ")
        ? href
        : cleanLinkPath(href);
    if (!href)
      return {
        error:
          "The button link must be a page on this website (e.g. /academy) or start with https://.",
      };
  }
  if (label && !href)
    return {
      error: "Add the link for the button, or remove the button wording.",
    };
  if (!DATE.test(starts)) return { error: "Choose the date it starts." };
  if (ends && (!DATE.test(ends) || ends < starts))
    return { error: "The end date must be on or after the start date." };
  const imageAlt = str(formData, "image_alt", 300);
  const up = await uploadedPicture(
    staff,
    formData,
    "image",
    imageAlt || title,
    /\.(jpg|png|webp|gif)$/,
  );
  if ("error" in up) return { error: up.error };
  const picture = up.path
    ? { image_path: up.path }
    : formData.get("remove_image") === "on"
      ? { image_path: null }
      : {};
  const row = {
    title,
    body: str(formData, "body", 300) || null,
    button_label: label || null,
    button_href: href || null,
    flyer_id: UUID.test(flyerId) ? flyerId : null,
    ...picture,
    image_alt: imageAlt || null,
    pages,
    starts_on: starts,
    ends_on: ends || null,
    delay_seconds: delay,
    is_active: formData.get("is_active") === "on",
    updated_by: staff.user.id,
  };
  const { error } = UUID.test(id)
    ? await staff.supabase.from("site_popups").update(row).eq("id", id)
    : await staff.supabase.from("site_popups").insert(row);
  if (error)
    return { error: "The pop-up could not be saved. Please try again." };
  revalidatePath("/", "layout");
  redirect("/admin/flyers/popups?saved=1");
}

export async function deletePopup(formData: FormData): Promise<Result> {
  const staff = await requirePermission("communications.delete");
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "This pop-up could not be found." };
  const { error } = await staff.supabase
    .from("site_popups")
    .delete()
    .eq("id", id);
  if (error)
    return { error: "The pop-up could not be deleted. Please try again." };
  revalidatePath("/", "layout");
  redirect("/admin/flyers/popups?saved=deleted");
}
