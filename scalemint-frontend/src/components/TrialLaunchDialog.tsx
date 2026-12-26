import { useState, type FormEvent } from 'react';
import { DateTime } from 'luxon';
import { ALL_TIMEZONES, getBrowserTimezone } from '../lib/timezone';
import { DateTimePicker } from './DateTimePicker';

export interface TrialLaunchPayload {
  startedAt: string;
  timeZone: string;
  launchEvidence: string;
}

interface TrialLaunchDialogProps {
  initialStartedAt?: string | null;
  initialTimeZone?: string | null;
  initialEvidence?: string | null;
  isPending: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (payload: TrialLaunchPayload) => void;
}

function asClientWallTime(instant: string | null | undefined, zone: string): string {
  const parsed = instant ? DateTime.fromISO(instant, { setZone: true }).setZone(zone) : DateTime.now().setZone(zone);
  return (parsed.isValid ? parsed : DateTime.now().setZone(zone)).toFormat("yyyy-MM-dd'T'HH:mm");
}

export function TrialLaunchDialog({
  initialStartedAt,
  initialTimeZone,
  initialEvidence,
  isPending,
  errorMessage,
  onClose,
  onSubmit,
}: TrialLaunchDialogProps) {
  const requestedZone = initialTimeZone || getBrowserTimezone();
  const initialZone = DateTime.now().setZone(requestedZone).isValid ? requestedZone : getBrowserTimezone();
  const [startedAt, setStartedAt] = useState(() => asClientWallTime(initialStartedAt, initialZone));
  const [timeZone, setTimeZone] = useState(initialZone);
  const [evidence, setEvidence] = useState(initialEvidence ?? '');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!DateTime.fromISO(startedAt, { zone: timeZone }).isValid || !evidence.trim()) return;
    onSubmit({ startedAt, timeZone, launchEvidence: evidence.trim() });
  }

  const estimatedServiceStart = DateTime.fromISO(startedAt, { zone: timeZone }).plus({ days: 15 });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/45 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isPending) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="trial-launch-title" className="w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="trial-launch-title" className="text-lg font-semibold text-gray-900">{initialStartedAt ? 'Update trial start' : 'Record first ad delivery'}</h2>
            <p className="mt-1 text-sm text-gray-600">The 15-day trial begins when the ads first deliver, not when they are scheduled.</p>
          </div>
          <button type="button" onClick={onClose} disabled={isPending} aria-label="Close" className="rounded-md px-2 py-1 text-gray-500 hover:bg-gray-100">✕</button>
        </div>

        <form onSubmit={submit} className="grid gap-4">
          <div>
            <label htmlFor="trial-first-delivery" className="mb-1 block text-sm font-medium text-gray-800">First delivery date and time</label>
            <DateTimePicker id="trial-first-delivery" ariaLabel="First delivery date and time" value={startedAt} max={DateTime.now().setZone(timeZone).toFormat("yyyy-MM-dd'T'HH:mm")} onChange={setStartedAt} />
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-emerald-800">Estimated paid-service start</p>
            <p className="mt-1 text-sm font-semibold text-emerald-950">
              {estimatedServiceStart.isValid ? estimatedServiceStart.toLocaleString(DateTime.DATE_MED) : 'Choose a valid trial start date'}
            </p>
            <p className="mt-1 text-xs text-emerald-800">Calculated as 15 days after first ad delivery. You can adjust the date later in Service Tracking.</p>
          </div>
          <div>
            <label htmlFor="trial-client-timezone" className="mb-1 block text-sm font-medium text-gray-800">Client’s time zone</label>
            <select id="trial-client-timezone" required value={timeZone} onChange={(event) => {
              const oldZone = timeZone;
              const instant = DateTime.fromISO(startedAt, { zone: oldZone });
              const nextZone = event.target.value;
              setTimeZone(nextZone);
              setStartedAt(instant.isValid ? instant.setZone(nextZone).toFormat("yyyy-MM-dd'T'HH:mm") : asClientWallTime(null, nextZone));
            }} className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 focus:border-gray-500 focus:outline-none">
              {!ALL_TIMEZONES.some((zone) => zone.value === timeZone) && <option value={timeZone}>{timeZone} (from client intake)</option>}
              {ALL_TIMEZONES.map((zone) => <option key={zone.value} value={zone.value}>{zone.label}</option>)}
            </select>
            <p className="mt-1 text-xs text-gray-500">The date and time above are interpreted in this timezone.</p>
            {initialTimeZone && initialZone !== initialTimeZone && <p className="mt-1 text-xs text-amber-700">The timezone saved in client intake was not recognized. Please select the client’s timezone.</p>}
          </div>
          <div>
            <label htmlFor="trial-delivery-proof" className="mb-1 block text-sm font-medium text-gray-800">Delivery proof</label>
            <textarea id="trial-delivery-proof" required maxLength={2000} rows={3} value={evidence} onChange={(event) => setEvidence(event.target.value)} placeholder="Campaign name, Ads Manager link, or a short note describing the first impressions" className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm" />
            <p className="mt-1 text-xs text-gray-500">Do not include passwords or access tokens.</p>
          </div>
          {errorMessage && <p role="alert" className="text-sm text-red-700">{errorMessage}</p>}
          <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
            <button type="button" onClick={onClose} disabled={isPending} className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
            <button type="submit" disabled={isPending || !evidence.trim()} className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50">
              {isPending ? 'Saving…' : initialStartedAt ? 'Save trial start' : 'Confirm and start 15-day trial'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
