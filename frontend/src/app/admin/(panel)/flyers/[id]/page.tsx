import Link from "next/link";
import { notFound } from "next/navigation";
import {
  deleteFlyer,
  emailFlyerToPerson,
  emailFlyerToSubscribers,
  saveFlyer,
} from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import {
  Card,
  Notice,
  PageHeader,
  adminInput,
  formatDateTime,
} from "@/components/admin/ui";
import { CopyLink } from "@/components/flyers/CopyLink";
import { requirePermission } from "@/lib/admin/session";
import { siteUrl } from "@/lib/email/notify";
import { FLYER_PHOTOS, FLYER_THEMES, shareLinks } from "@/lib/flyers";

export const metadata = { title: "Flyer" };

const SAVED: Record<string, string> = {
  new: "Flyer made. Change the words and photo, tick “Show on the website”, then save.",
  "1": "Saved.",
  uploaded:
    "Flyer uploaded. Share it, email it, or show it in the website pop-up.",
  "sent-person": "Sent.",
};

export default async function FlyerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; n?: string }>;
}) {
  const [{ id }, { saved, n }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const staff = await requirePermission("communications.view");
  const [
    { data: f },
    { data: sends },
    { data: media },
    { count: subscribers },
    site,
  ] = await Promise.all([
    staff.supabase.from("flyers").select("*").eq("id", id).maybeSingle(),
    staff.supabase
      .from("flyer_sends")
      .select(
        "id, channel, recipients, to_email, sent_at, sender:profiles!flyer_sends_sent_by_fkey(full_name)",
      )
      .eq("flyer_id", id)
      .order("sent_at", { ascending: false })
      .limit(20),
    staff.supabase
      .from("media_assets")
      .select("object_path, alt_text")
      .in("mime_type", ["image/jpeg", "image/png"])
      .order("created_at", { ascending: false })
      .limit(60),
    staff.supabase
      .from("newsletter_subscribers")
      .select("id", { count: "exact", head: true })
      .eq("status", "subscribed"),
    siteUrl(),
  ]);
  if (!f) notFound();
  const canEdit = staff.can("communications.edit");
  const v = encodeURIComponent(f.updated_at);
  const share = shareLinks(site, f);
  const btn =
    "inline-flex min-h-10 items-center justify-center rounded-full px-4 text-sm font-semibold";

  return (
    <>
      <p className="mb-4">
        <Link
          href="/admin/flyers"
          className="text-sm font-medium text-brand-700 underline"
        >
          ← Flyers
        </Link>
      </p>
      {saved === "sent-subscribers" && (
        <Notice>
          Emailed to {n} {n === "1" ? "subscriber" : "subscribers"}.
        </Notice>
      )}
      {saved && SAVED[saved] && <Notice>{SAVED[saved]}</Notice>}
      <PageHeader
        title={f.name}
        intro={
          f.is_published
            ? "On the website: it can be shared and emailed."
            : "Draft: only staff can see it. Tick “Show on the website” and save to share or email it."
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
        <div className="space-y-6">
          {canEdit ? (
            <ActionForm action={saveFlyer} submitLabel="Save flyer">
              <input type="hidden" name="id" value={f.id} />
              <Card title="Your own design" className="mb-6">
                {f.design_path ? (
                  <p className="mb-3 text-sm text-muted">
                    This flyer uses the picture you uploaded. The words below go
                    in emails and on its web page; the colours and photo are not
                    used.
                  </p>
                ) : (
                  <p className="mb-3 text-sm text-muted">
                    Made this flyer in Canva or another app? Upload it as a JPG
                    or PNG and it will be used instead of the ready-made layout.
                  </p>
                )}
                {staff.can("media.create") ? (
                  <label className="block text-sm font-medium text-brand-900">
                    {f.design_path
                      ? "Replace with a new picture"
                      : "Upload your design"}{" "}
                    <span className="font-normal text-muted">(JPG or PNG)</span>
                    <input
                      name="design"
                      type="file"
                      data-folder="flyers"
                      accept="image/jpeg,image/png"
                      className="mt-1 block w-full text-sm"
                    />
                  </label>
                ) : (
                  <p className="text-sm text-muted">
                    Uploading needs the Media library permission.
                  </p>
                )}
                {f.design_path && (
                  <label className="mt-3 flex items-center gap-2 text-sm font-medium text-brand-900">
                    <input
                      type="checkbox"
                      name="remove_design"
                      className="h-4 w-4"
                    />{" "}
                    Stop using my design and go back to the ready-made layout
                  </label>
                )}
              </Card>
              <Card title="Words">
                <div className="space-y-4">
                  <label className="block text-sm font-medium text-brand-900">
                    Headline
                    <input
                      name="headline"
                      defaultValue={f.headline}
                      required
                      minLength={2}
                      maxLength={80}
                      className={adminInput}
                    />
                    {f.design_path && (
                      <span className="mt-1 block text-xs font-normal text-muted">
                        Used as the email subject and read out by screen
                        readers.
                      </span>
                    )}
                  </label>
                  <label className="block text-sm font-medium text-brand-900">
                    Short description{" "}
                    <span className="font-normal text-muted">
                      (one or two sentences)
                    </span>
                    <textarea
                      name="subheading"
                      defaultValue={f.subheading ?? ""}
                      rows={2}
                      maxLength={220}
                      className={adminInput}
                    />
                  </label>
                  <label className="block text-sm font-medium text-brand-900">
                    Points{" "}
                    <span className="font-normal text-muted">
                      (one per line, up to 5)
                    </span>
                    <textarea
                      name="points"
                      defaultValue={(f.points ?? []).join("\n")}
                      rows={5}
                      className={adminInput}
                    />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-brand-900">
                      Button wording
                      <input
                        name="call_to_action"
                        defaultValue={f.call_to_action}
                        required
                        minLength={2}
                        maxLength={60}
                        className={adminInput}
                      />
                    </label>
                    <label className="block text-sm font-medium text-brand-900">
                      Page it links to
                      <input
                        name="link_path"
                        defaultValue={f.link_path}
                        required
                        maxLength={200}
                        placeholder="/care-services/home-care"
                        className={adminInput}
                      />
                    </label>
                  </div>
                  <p className="text-xs text-muted">
                    Your phone number and website are added from Site settings.
                    The QR code on the printed flyer opens the flyer&apos;s
                    page.
                  </p>
                </div>
              </Card>

              <Card
                title={
                  f.design_path
                    ? "Look (not used with your own design)"
                    : "Look"
                }
                className="mt-6"
              >
                <fieldset>
                  <legend className="text-sm font-medium text-brand-900">
                    Colours
                  </legend>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {Object.entries(FLYER_THEMES).map(([k, t]) => (
                      <label
                        key={k}
                        className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 ring-1 ring-gray-300 has-[:checked]:ring-2 has-[:checked]:ring-brand-700"
                      >
                        <input
                          type="radio"
                          name="theme"
                          value={k}
                          defaultChecked={f.theme === k}
                          className="h-4 w-4"
                        />
                        <span
                          aria-hidden="true"
                          className="h-5 w-5 rounded-full ring-1 ring-gray-300"
                          style={{ background: t.panel }}
                        />
                        {t.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="mt-4 block text-sm font-medium text-brand-900">
                  Photo
                  <select
                    name="photo_path"
                    defaultValue={f.photo_path ?? ""}
                    className={adminInput}
                  >
                    <option value="">No photo</option>
                    <optgroup label="Photos on the website">
                      {FLYER_PHOTOS.map((p) => (
                        <option key={p.path} value={p.path}>
                          {p.label}
                        </option>
                      ))}
                    </optgroup>
                    {!!media?.length && (
                      <optgroup label="Media library">
                        {media.map((m) => (
                          <option key={m.object_path} value={m.object_path}>
                            {m.alt_text || m.object_path.split("/").pop()}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <span className="mt-1 block text-xs font-normal text-muted">
                    Only use photos you have the rights to, and photos of
                    clients only with their consent. Upload new ones in the
                    Media library (JPG or PNG).
                  </span>
                </label>
              </Card>

              <Card title="On the website" className="mt-6">
                <label className="flex items-center gap-2 text-sm font-medium text-brand-900">
                  <input
                    type="checkbox"
                    name="is_published"
                    defaultChecked={f.is_published}
                    className="h-4 w-4"
                  />
                  Show on the website (needed to share or email it)
                </label>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-medium text-brand-900">
                    Web address
                    <span className="mt-1 flex items-center text-sm font-normal text-muted">
                      /flyers/
                      <input
                        name="slug"
                        defaultValue={f.slug}
                        maxLength={80}
                        pattern="[a-z0-9-]+"
                        className={`${adminInput} mt-0 ml-1`}
                      />
                    </span>
                  </label>
                  <label className="block text-sm font-medium text-brand-900">
                    Name in the dashboard
                    <input
                      name="name"
                      defaultValue={f.name}
                      maxLength={120}
                      className={adminInput}
                    />
                  </label>
                </div>
              </Card>
            </ActionForm>
          ) : (
            <Card title={f.headline}>
              <p className="text-sm">{f.subheading}</p>
            </Card>
          )}

          {staff.can("communications.delete") && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted underline">
                Delete this flyer
              </summary>
              <div className="mt-2">
                <ActionForm
                  action={deleteFlyer}
                  submitLabel="Delete flyer"
                  secondary
                  confirm="Delete this flyer? Links to it will stop working."
                >
                  <input type="hidden" name="id" value={f.id} />
                </ActionForm>
              </div>
            </details>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/admin/flyers-preview/${f.id}?size=square&v=${v}`}
              alt={`Flyer preview: ${f.headline}`}
              width={540}
              height={540}
              className="h-auto w-full rounded-lg ring-1 ring-gray-200"
            />
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href={`/admin/flyers-preview/${f.id}?size=square&download=1&v=${v}`}
                className={`${btn} bg-brand-800 text-white hover:bg-brand-700`}
              >
                Download image
              </a>
              <a
                href={`/admin/flyers-preview/${f.id}?pdf=1&v=${v}`}
                className={`${btn} border border-gray-300 bg-white text-brand-800 hover:bg-brand-50`}
              >
                Download A4 PDF to print
              </a>
              {!f.design_path && (
                <a
                  href={`/admin/flyers-preview/${f.id}?size=a4&v=${v}`}
                  target="_blank"
                  rel="noopener"
                  className={`${btn} text-brand-700 underline`}
                >
                  See the A4 version
                </a>
              )}
            </div>
          </Card>

          <section id="send" className="scroll-mt-24 space-y-6">
            <Card title="Share">
              {f.is_published ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={share.whatsapp}
                      target="_blank"
                      rel="noopener"
                      className={`${btn} bg-[#1f7a3d] text-white hover:bg-[#17612f]`}
                    >
                      Share on WhatsApp
                    </a>
                    <a
                      href={share.facebook}
                      target="_blank"
                      rel="noopener"
                      className={`${btn} bg-[#1b4fa8] text-white hover:bg-[#143d85]`}
                    >
                      Share on Facebook
                    </a>
                    <a
                      href={`/flyers/${f.slug}`}
                      target="_blank"
                      rel="noopener"
                      className={`${btn} text-brand-700 underline`}
                    >
                      Open the flyer page
                    </a>
                  </div>
                  <CopyLink url={share.url} />
                  <p className="text-xs text-muted">
                    The link shows the flyer picture when pasted into WhatsApp,
                    Facebook or a message. For Instagram, download the image and
                    post it from your phone.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  Tick “Show on the website” and save first.
                </p>
              )}
            </Card>

            {canEdit && (
              <Card title="Email to one person">
                <ActionForm action={emailFlyerToPerson} submitLabel="Send">
                  <input type="hidden" name="id" value={f.id} />
                  <label className="block text-sm font-medium text-brand-900">
                    Email address
                    <input
                      type="email"
                      name="to"
                      required
                      maxLength={254}
                      autoComplete="off"
                      className={adminInput}
                    />
                  </label>
                  <label className="mt-4 block text-sm font-medium text-brand-900">
                    Your message{" "}
                    <span className="font-normal text-muted">(optional)</span>
                    <textarea
                      name="note"
                      rows={3}
                      maxLength={1000}
                      placeholder="e.g. Hello Ama, as we discussed on the phone, here are the details."
                      className={adminInput}
                    />
                  </label>
                  <p className="mt-2 text-xs text-muted">
                    Only send to people who asked about it, or who you know
                    would want it.
                  </p>
                </ActionForm>
              </Card>
            )}

            {canEdit && (
              <Card title="Email to subscribers">
                <ActionForm
                  action={emailFlyerToSubscribers}
                  submitLabel={`Email to ${subscribers ?? 0} ${subscribers === 1 ? "subscriber" : "subscribers"}`}
                  secondary
                  confirm={`Email this flyer to ${subscribers ?? 0} subscribers now?`}
                >
                  <input type="hidden" name="id" value={f.id} />
                  <p className="text-sm text-muted">
                    People who signed up for news on the website. Each gets
                    their own email with an unsubscribe link. A flyer can go to
                    subscribers once a week at most.
                  </p>
                </ActionForm>
              </Card>
            )}

            <Card title="Sent">
              {!sends?.length ? (
                <p className="text-sm text-muted">Not emailed yet.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {sends.map((s) => (
                    <li key={s.id}>
                      {s.channel === "subscribers"
                        ? `To ${s.recipients} subscribers`
                        : `To ${s.to_email}`}
                      <span className="block text-xs text-muted">
                        {formatDateTime(s.sent_at)}
                        {(
                          s.sender as unknown as {
                            full_name: string | null;
                          } | null
                        )?.full_name
                          ? ` by ${(s.sender as unknown as { full_name: string }).full_name}`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </div>
      </div>
    </>
  );
}
