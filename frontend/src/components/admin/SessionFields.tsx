import { adminInput } from "@/components/admin/ui";

type Session = {
  starts_on: string;
  ends_on: string | null;
  time_text: string | null;
  location: string | null;
  delivery: string;
  places: number | null;
  trainer_id: string | null;
  status: string;
  note: string | null;
};

/** The fields for one course date (used to add a date and to edit one). */
export function SessionFields({ session, trainers }: { session?: Session; trainers: { id: string; full_name: string }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-sm font-medium text-brand-900">
        Start date *
        <input name="starts_on" type="date" required defaultValue={session?.starts_on ?? ""} className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900">
        End date <span className="font-normal text-muted">(if more than one day)</span>
        <input name="ends_on" type="date" defaultValue={session?.ends_on ?? ""} className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900">
        Times
        <input name="time_text" maxLength={120} placeholder="e.g. 9:00am – 4:00pm" defaultValue={session?.time_text ?? ""} className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900 sm:col-span-2">
        Location <span className="font-normal text-muted">(empty: the course&apos;s usual venue)</span>
        <input name="location" maxLength={300} placeholder="e.g. Chase Care training room, East Legon, Accra" defaultValue={session?.location ?? ""} className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900">
        How it&apos;s taught
        <select name="delivery" defaultValue={session?.delivery ?? "in_person"} className={adminInput}>
          <option value="in_person">In person</option>
          <option value="online">Online (live)</option>
          <option value="blended">In person and online</option>
        </select>
      </label>
      <label className="text-sm font-medium text-brand-900">
        Places <span className="font-normal text-muted">(empty: no limit)</span>
        <input name="places" type="number" min={1} max={500} defaultValue={session?.places ?? ""} className={adminInput} />
      </label>
      <label className="text-sm font-medium text-brand-900">
        Trainer
        <select name="trainer_id" defaultValue={session?.trainer_id ?? ""} className={adminInput}>
          <option value="">Not shown</option>
          {trainers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.full_name}
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-medium text-brand-900">
        Status
        <select name="status" defaultValue={session?.status ?? "open"} className={adminInput}>
          <option value="open">Open for registration</option>
          <option value="closed">Closed (hidden)</option>
          <option value="cancelled">Cancelled (hidden)</option>
        </select>
      </label>
      <label className="text-sm font-medium text-brand-900 sm:col-span-2">
        Note on the website <span className="font-normal text-muted">(optional)</span>
        <input name="note" maxLength={300} placeholder="e.g. Saturdays only, lunch provided" defaultValue={session?.note ?? ""} className={adminInput} />
      </label>
    </div>
  );
}
