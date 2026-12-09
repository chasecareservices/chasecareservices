import Link from "next/link";
import { createFlyer } from "./actions";
import { ActionForm } from "@/components/admin/ActionForm";
import { Card, Notice, PageHeader, adminInput } from "@/components/admin/ui";
import { requirePermission } from "@/lib/admin/session";

export const metadata = { title: "Flyers" };

export default async function FlyersPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const [{ saved }, staff] = await Promise.all([searchParams, requirePermission("communications.view")]);
  const { data: flyers } = await staff.supabase.from("flyers").select("id, name, headline, is_published, updated_at").order("sort_order").order("created_at");
  const { data: sends } = await staff.supabase.from("flyer_sends").select("flyer_id, recipients");
  const sentCount = new Map<string, number>();
  for (const s of sends ?? []) sentCount.set(s.flyer_id, (sentCount.get(s.flyer_id) ?? 0) + s.recipients);

  return (
    <>
      <PageHeader
        title="Flyers"
        intro="Ready-made flyers for your services and courses. Open one to change the words or photo, download it for printing, share it on WhatsApp or Facebook, or email it."
        actions={
          <Link href="/admin/flyers/popups" className="inline-flex min-h-10 items-center rounded-full border border-gray-300 bg-white px-5 text-sm font-semibold text-brand-800 hover:bg-brand-50">
            Website pop-up
          </Link>
        }
      />
      {saved === "deleted" && <Notice>Flyer deleted.</Notice>}
      <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {(flyers ?? []).map((f) => (
          <li key={f.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-gray-200">
            <Link href={`/admin/flyers/${f.id}`} className="block hover:opacity-90">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/admin/flyers-preview/${f.id}?size=square&v=${encodeURIComponent(f.updated_at)}`} alt="" loading="lazy" width={540} height={540} className="aspect-square w-full bg-brand-50 object-cover" />
              <span className="block p-4">
                <span className="block font-semibold text-brand-900">{f.name}</span>
                <span className="mt-1 block text-xs text-muted">
                  {f.is_published ? "On the website" : "Draft"}
                  {sentCount.get(f.id) ? ` · emailed to ${sentCount.get(f.id)}` : ""}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      {staff.can("communications.create") && (
        <div className="mt-8 max-w-xl">
          <Card title="Make a new flyer">
            <ActionForm action={createFlyer} submitLabel="Make flyer">
              <label className="block text-sm font-medium text-brand-900">
                Headline
                <input name="headline" required minLength={2} maxLength={80} placeholder="e.g. Open day at the Academy" className={adminInput} />
              </label>
              <label className="mt-4 block text-sm font-medium text-brand-900">
                Or start from a copy of
                <select name="copy_from" className={adminInput}>
                  <option value="">A blank flyer</option>
                  {(flyers ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
            </ActionForm>
          </Card>
        </div>
      )}
    </>
  );
}
