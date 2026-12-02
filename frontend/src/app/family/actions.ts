"use server";

import { redirect } from "next/navigation";
import { notifyEnquiry } from "@/lib/email/notify";
import { cleanDigitalAddress } from "@/lib/ghana-address";
import { requireFamily } from "@/lib/family/session";
import { createAuthClient } from "@/lib/supabase/server-auth";

export async function signOutFamily() {
  const supabase = await createAuthClient();
  await supabase.auth.signOut();
  redirect("/family/login");
}

/** A family member sends the office a message. It arrives as an enquiry and is emailed to the office. */
export async function messageOffice(formData: FormData): Promise<{ error: string } | undefined> {
  const family = await requireFamily();
  const client = String(formData.get("client_id") ?? "");
  const message = String(formData.get("message") ?? "").trim();
  if (message.length < 2) return { error: "Write your message first." };
  if (message.length > 2000) return { error: "Please keep your message under 2000 characters." };
  const { data, error } = await family.supabase.rpc("family_message_office", { client, message });
  if (error || !data) {
    return { error: /Too many/i.test(error?.message ?? "") ? "You've sent a lot of messages today. Please call the office." : "Your message could not be sent. Please try again or call the office." };
  }
  await notifyEnquiry(data).catch(() => undefined);
  redirect("/family?sent=1#message");
}

/** A family member adds (or asks to change) the home location of their loved one. */
export async function familySaveLocation(formData: FormData): Promise<{ error: string } | undefined> {
  const family = await requireFamily();
  const client = String(formData.get("client_id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(client)) return { error: "Something went wrong. Please reload the page." };
  const address = String(formData.get("address") ?? "").trim().slice(0, 300);
  const digital = cleanDigitalAddress(String(formData.get("digital_address") ?? ""));
  if (digital === undefined) return { error: "The Ghana Post digital address should look like GA-183-8164." };
  const latText = String(formData.get("care_lat") ?? "");
  const lngText = String(formData.get("care_lng") ?? "");
  const lat = latText ? Number(latText) : null;
  const lng = lngText ? Number(lngText) : null;
  if ((lat === null) !== (lng === null) || (lat !== null && (!Number.isFinite(lat) || !Number.isFinite(lng!)))) return { error: "The map pin isn't valid. Please drop it again." };
  if (!address && !digital && lat === null) return { error: "Add the house address, the digital address or a pin on the map." };
  const { data, error } = await family.supabase.rpc("family_submit_location", {
    client,
    new_address: address || undefined,
    new_digital: digital ?? undefined,
    lat: lat ?? undefined,
    lng: lng ?? undefined,
  });
  if (error) return { error: /digital address/i.test(error.message) ? "The Ghana Post digital address should look like GA-183-8164." : "The location couldn't be saved. Please try again or call the office." };
  redirect(`/family?client=${client}&location=${data === "saved" ? "saved" : "sent"}#location`);
}
