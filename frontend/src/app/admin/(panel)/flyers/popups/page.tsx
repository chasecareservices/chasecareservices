import Link from "next/link";
import { deletePopup, savePopup } from "../actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, Notice, PageHeader, adminInput } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";
import { shortDate } from "@/lib/billing";
import { todayInGhana } from "@/lib/care";

export const metadata = { title: "Website pop-up" };

type Popup = {
  id: string;
  title: string;
  body: string | null;
  button_label: string | null;
  button_href: string | null;
  flyer_id: string | null;
  pages: string;
  starts_on: string;
  ends_on: string | null;
  delay_seconds: number;
  is_active: boolean;
};

function PopupForm({ p, flyers, today }: { p?: Popup; flyers: { id: string; name: string; is_published: boolean }[]; today: string }) {
  return (
    <ActionForm action={savePopup} submitLabel={p ? "Save pop-up" : "Create pop-up"}>
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="space-y-4">
        <label className="block text-sm font-medium text-brand-900">
          Title
          <input name="title" defaultValue={p?.title ?? ""} required minLength={2} maxLength={80} placeholder="e.g. New Academy courses start in January" className={adminInput} />
        </label>
        <label className="block text-sm font-medium text-brand-900">
          Message <span className="font-normal text-muted">(optional, short)</span>
          <textarea name="body" defaultValue={p?.body ?? ""} rows={3} maxLength={300} className={adminInput} />
        </label>
        <label className="block text-sm font-medium text-brand-900">
          Show a flyer <span className="font-normal text-muted">(optional)</span>
          <select name="flyer_id" defaultValue={p?.flyer_id ?? ""} className={adminInput}>
            <option value="">No flyer</option>
            {flyers.map((f) => (
              <option key={f.id} value={f.id} disabled={!f.is_published}>
                {f.name}
                {f.is_published ? "" : " (draft: publish it first)"}
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-brand-900">
            Button wording
            <input name="button_label" defaultValue={p?.button_label ?? ""} maxLength={40} placeholder="e.g. See the courses" className={adminInput} />
          </label>
          <label className="block text-sm font-medium text-brand-900">
            Button goes to
            <input name="button_href" defaultValue={p?.button_href ?? ""} maxLength={300} placeholder="/academy" className={adminInput} />
          </label>
        </div>
        <p className="-mt-2 text-xs text-muted">With a flyer and no button, the button says “Find out more” and opens the flyer.</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block text-sm font-medium text-brand-900">
            From
            <input type="date" name="starts_on" defaultValue={p?.starts_on ?? today} required className={adminInput} />
          </label>
          <label className="block text-sm font-medium text-brand-900">
            Until <span className="font-normal text-muted">(optional)</span>
            <input type="date" name="ends_on" defaultValue={p?.ends_on ?? ""} className={adminInput} />
          </label>
          <label className="block text-sm font-medium text-brand-900">
            Wait (seconds)
            <input type="number" name="delay_seconds" min={0} max={60} defaultValue={p?.delay_seconds ?? 6} className={adminInput} />
          </label>
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-brand-900">Show on</legend>
          <div className="mt-2 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="pages" value="all" defaultChecked={(p?.pages ?? "all") === "all"} className="h-4 w-4" /> Every page
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="pages" value="home" defaultChecked={p?.pages === "home"} className="h-4 w-4" /> Home page only
            </label>
          </div>
        </fieldset>
        <label className="flex items-center gap-2 text-sm font-medium text-brand-900">
          <input type="checkbox" name="is_active" defaultChecked={p?.is_active ?? true} className="h-4 w-4" /> Switched on
        </label>
      </div>
    </ActionForm>
  );
}

export default async function PopupsPage({ searchParams }: { searchParams: Promise<{ saved?: string; edit?: string }> }) {
  const [{ saved, edit }, staff] = await Promise.all([searchParams, requirePermission("communications.view")]);
  const [{ data: popups }, { data: flyers }] = await Promise.all([
    staff.supabase.from("site_popups").select("*").order("updated_at", { ascending: false }),
    staff.supabase.from("flyers").select("id, name, is_published").order("sort_order").order("created_at"),
  ]);
  const today = todayInGhana();
  const live = (popups ?? []).find((p) => p.is_active && p.starts_on <= today && (!p.ends_on || p.ends_on >= today));
  const editing = (popups ?? []).find((p) => p.id === edit);
  const canEdit = staff.can("communications.edit");

  return (
    <>
      <p className="mb-4">
        <Link href="/admin/flyers" className="text-sm font-medium text-brand-700 underline">
          ← Flyers
        </Link>
      </p>
      {saved === "1" && <Notice>Saved. Visitors see it on their next page visit.</Notice>}
      {saved === "deleted" && <Notice>Pop-up deleted.</Notice>}
      <PageHeader
        title="Website pop-up"
        intro="A short message that appears once for each website visitor, after they have answered the cookie question. It never shows in the staff dashboard, the apps or on application forms. If you change it, everyone sees it again."
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
        <div className="space-y-6">
          <Card title="Pop-ups">
            {!popups?.length ? (
              <p className="text-sm text-muted">No pop-ups yet.</p>
            ) : (
              <ul className="divide-y divide-gray-100 text-sm">
                {popups.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                    <span>
                      <span className="block font-semibold text-brand-900">{p.title}</span>
                      <span className="block text-xs text-muted">
                        {p.id === live?.id ? "Showing now" : p.is_active ? (p.starts_on > today ? "Starts later" : "Finished or replaced") : "Switched off"} · from {shortDate(p.starts_on)}
                        {p.ends_on ? ` until ${shortDate(p.ends_on)}` : ""} · {p.pages === "home" ? "home page" : "every page"}
                      </span>
                    </span>
                    {canEdit && (
                      <span className="flex items-center gap-3">
                        <Link href={`/admin/flyers/popups?edit=${p.id}`} className="font-semibold text-brand-700 underline">
                          Change
                        </Link>
                        {staff.can("communications.delete") && (
                          <ActionForm action={deletePopup} submitLabel="Delete" inline secondary confirm="Delete this pop-up?">
                            <input type="hidden" name="id" value={p.id} />
                          </ActionForm>
                        )}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-muted">If more than one is on at the same time, the most recently changed one shows.</p>
          </Card>
        </div>
        {canEdit && (
          <Card title={editing ? `Change: ${editing.title}` : "New pop-up"}>
            <PopupForm key={editing?.id ?? "new"} p={editing as Popup | undefined} flyers={flyers ?? []} today={today} />
            {editing && (
              <p className="mt-3 text-sm">
                <Link href="/admin/flyers/popups" className="text-brand-700 underline">
                  Make a new one instead
                </Link>
              </p>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
