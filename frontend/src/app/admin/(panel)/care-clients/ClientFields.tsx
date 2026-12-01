import { adminInput } from "@/components/admin/ui";
import { GUARDIAN_RELATIONSHIPS } from "@/lib/care";

type Client = {
  full_name?: string;
  preferred_name?: string | null;
  area?: string | null;
  care_summary?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  is_active?: boolean;
  home_lat?: number | null;
  home_lng?: number | null;
  address?: string | null;
  digital_address?: string | null;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  guardian_relationship?: string | null;
};

/** The client form fields, shared by "Add a client" and the client page. */
export function ClientFields({ client = {}, showActive = false }: { client?: Client; showActive?: boolean }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <p className="text-sm font-bold uppercase tracking-wide text-brand-700 md:col-span-2">Patient</p>
      <label className="text-sm font-medium text-brand-900">
        Patient&apos;s full name <span className="text-red-700">*</span>
        <input name="full_name" required maxLength={120} defaultValue={client.full_name ?? ""} className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900">
        Name they like to be called
        <input name="preferred_name" maxLength={60} defaultValue={client.preferred_name ?? ""} placeholder="e.g. Auntie Akosua" className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900">
        Area
        <input name="area" maxLength={120} defaultValue={client.area ?? ""} placeholder="e.g. Spintex Road" className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900">
        Ghana Post digital address
        <input name="digital_address" maxLength={14} defaultValue={client.digital_address ?? ""} placeholder="e.g. GA-183-8164" className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900 md:col-span-2">
        House address or directions
        <input name="address" maxLength={300} defaultValue={client.address ?? ""} placeholder="e.g. Blue gate opposite the Shell station" className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900 md:col-span-2">
        Care notes for the care worker
        <textarea
          name="care_summary"
          rows={4}
          maxLength={2000}
          defaultValue={client.care_summary ?? ""}
          placeholder="What the care worker needs to know: conditions, routines, likes, risks."
          className={adminInput}
        />
        <span className="mt-1 block text-xs font-normal text-muted">Care workers assigned to this client can read these notes in their portal.</span>
      </label>
      <p className="mt-2 text-sm font-bold uppercase tracking-wide text-brand-700 md:col-span-2">Guardian</p>
      <label className="text-sm font-medium text-brand-900">
        Guardian&apos;s full name
        <input name="guardian_name" maxLength={120} defaultValue={client.guardian_name ?? ""} placeholder="e.g. Margaret Yeboah" className={adminInput} />
        <span className="mt-1 block text-xs font-normal text-muted">The family member responsible for the patient. Leave empty if they arrange their own care.</span>
      </label>
      <label className="text-sm font-medium text-brand-900">
        The patient is the guardian&apos;s
        <select name="guardian_relationship" defaultValue={client.guardian_relationship ?? ""} className={adminInput}>
          <option value="">Choose…</option>
          {GUARDIAN_RELATIONSHIPS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium text-brand-900">
        Guardian&apos;s phone
        <input name="guardian_phone" type="tel" maxLength={40} defaultValue={client.guardian_phone ?? ""} className={adminInput} />
      </label>
      <span className="hidden md:block" />
      <label className="text-sm font-medium text-brand-900">
        Emergency contact
        <input name="emergency_contact_name" maxLength={120} defaultValue={client.emergency_contact_name ?? ""} placeholder="e.g. Yaw Boateng (son)" className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900">
        Emergency contact phone
        <input name="emergency_contact_phone" type="tel" maxLength={40} defaultValue={client.emergency_contact_phone ?? ""} className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900 md:col-span-2">
        Home location (for checking visits)
        <input
          name="home_location"
          maxLength={2000}
          defaultValue={client.home_lat != null && client.home_lng != null ? `${client.home_lat}, ${client.home_lng}` : ""}
          placeholder="Paste a Google Maps link, or coordinates like 5.6037, -0.1870"
          className={adminInput}
        />
        <span className="mt-1 block text-xs font-normal text-muted">
          In Google Maps, find the home, tap Share and copy the link. Or leave empty and set it later from a care report sent at the home.
        </span>
      </label>
      {showActive && (
        <label className="flex items-center gap-2 text-sm font-medium text-brand-900 md:col-span-2">
          <input type="checkbox" name="is_active" defaultChecked={client.is_active !== false} className="h-5 w-5 accent-brand-800" />
          Receiving care now (untick when care ends; their reports are kept)
        </label>
      )}
    </div>
  );
}
