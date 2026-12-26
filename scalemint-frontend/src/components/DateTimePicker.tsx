import { useEffect, useRef, useState } from 'react';

interface DateTimePickerProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MINUTE_OPTIONS = [0, 15, 30, 45];

function parseLocal(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
}

function asLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function DateTimePicker({
  id,
  value,
  onChange,
  min,
  max,
  disabled = false,
  placeholder = 'Date',
  ariaLabel = 'Date and time',
}: DateTimePickerProps) {
  const [openPart, setOpenPart] = useState<'date' | 'time' | null>(null);
  const [draft, setDraft] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);
  const [month, setMonth] = useState(() => {
    const date = parseLocal(value) ?? new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1);
  });

  const currentValue = parseLocal(value);
  const selected = parseLocal(draft);
  const minDate = min ? parseLocal(min) : null;
  const maxDate = max ? parseLocal(max) : null;
  const canApply = !!selected && (!minDate || selected >= minDate) && (!maxDate || selected <= maxDate);
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const calendarDays = Array.from({ length: Math.ceil((firstWeekday + dayCount) / 7) * 7 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day >= 1 && day <= dayCount ? day : null;
  });

  useEffect(() => {
    if (!openPart) return;
    function closeOnOutsidePointer(event: PointerEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) setOpenPart(null);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenPart(null);
    }
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openPart]);

  function openPicker(part: 'date' | 'time') {
    if (disabled) return;
    const initial = new Date(currentValue ?? new Date());
    if (part === 'time') initial.setMinutes(Math.round(initial.getMinutes() / 15) * 15, 0, 0);
    setDraft(asLocalValue(initial));
    setMonth(new Date(initial.getFullYear(), initial.getMonth(), 1));
    setOpenPart(part);
  }

  function chooseDay(day: number) {
    const current = selected ?? new Date();
    setDraft(asLocalValue(new Date(month.getFullYear(), month.getMonth(), day, current.getHours(), current.getMinutes())));
  }

  function updateTime(part: 'hour' | 'minute' | 'period', rawValue: string) {
    const current = selected ?? new Date();
    const currentHour12 = current.getHours() % 12 || 12;
    const currentPeriod = current.getHours() >= 12 ? 'PM' : 'AM';
    const hour12 = part === 'hour' ? Number(rawValue) : currentHour12;
    const minute = part === 'minute' ? Number(rawValue) : current.getMinutes();
    const period = part === 'period' ? rawValue : currentPeriod;
    const hour24 = (hour12 % 12) + (period === 'PM' ? 12 : 0);
    setDraft(asLocalValue(new Date(current.getFullYear(), current.getMonth(), current.getDate(), hour24, minute)));
  }

  function applySelection() {
    if (!selected || !canApply) return;
    onChange(asLocalValue(selected));
    setOpenPart(null);
  }

  return (
    <div ref={pickerRef} className="relative min-w-0">
      <div className="grid grid-cols-2 gap-2">
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={`${ariaLabel}: date`}
          aria-expanded={openPart === 'date'}
          aria-haspopup="dialog"
          onClick={() => openPart === 'date' ? setOpenPart(null) : openPicker('date')}
          className={`flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-left text-sm text-gray-800 transition focus:border-gray-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 ${openPart === 'date' ? 'border-gray-500' : 'hover:border-gray-400'}`}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-gray-500" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="4.5" width="14" height="13" rx="2" /><path d="M6.5 2.5v4M13.5 2.5v4M3 8.5h14" />
          </svg>
          <span className={`truncate ${currentValue ? 'text-gray-800' : 'text-gray-500'}`}>
            {currentValue ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(currentValue) : placeholder}
          </span>
        </button>

        <button
          type="button"
          disabled={disabled}
          aria-label={`${ariaLabel}: time`}
          aria-expanded={openPart === 'time'}
          aria-haspopup="dialog"
          onClick={() => openPart === 'time' ? setOpenPart(null) : openPicker('time')}
          className={`flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-left text-sm text-gray-800 transition focus:border-gray-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-400 ${openPart === 'time' ? 'border-gray-500' : 'hover:border-gray-400'}`}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-gray-500" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="10" cy="10" r="7" /><path d="M10 5.8v4.5l3 1.8" />
          </svg>
          <span className={`truncate ${currentValue ? 'text-gray-800' : 'text-gray-500'}`}>
            {currentValue ? new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(currentValue) : 'Time'}
          </span>
        </button>
      </div>

      {openPart === 'date' && selected && (
        <div role="dialog" aria-label={`${ariaLabel} date picker`} className="absolute left-0 top-full z-[70] mt-2 w-[21rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-gray-200 bg-white p-4 shadow-[0_18px_48px_-20px_rgba(15,23,42,0.35)]">
          <div className="mb-3 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">Date</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(selected)}</p>
            </div>
            <span className="rounded-full border border-teal-100 bg-white px-2 py-1 text-[10px] font-semibold text-teal-800">Calendar</span>
          </div>

          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-900">{new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(month)}</p>
            <div className="flex gap-1">
              <button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="grid h-8 w-8 place-items-center rounded-lg border border-gray-200 text-gray-600 transition hover:bg-gray-50"><span aria-hidden="true">‹</span></button>
              <button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="grid h-8 w-8 place-items-center rounded-lg border border-gray-200 text-gray-600 transition hover:bg-gray-50"><span aria-hidden="true">›</span></button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS.map(day => <span key={day} className="py-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500">{day}</span>)}
            {calendarDays.map((day, index) => {
              if (day === null) return <span key={`empty-${index}`} />;
              const date = new Date(month.getFullYear(), month.getMonth(), day, selected.getHours(), selected.getMinutes());
              const dateValue = asLocalValue(date);
              const beforeMin = !!minDate && dateValue.slice(0, 10) < asLocalValue(minDate).slice(0, 10);
              const afterMax = !!maxDate && dateValue.slice(0, 10) > asLocalValue(maxDate).slice(0, 10);
              const isSelected = date.toDateString() === selected.toDateString();
              const isToday = date.toDateString() === new Date().toDateString();
              return <button key={day} type="button" disabled={beforeMin || afterMax} aria-pressed={isSelected} onClick={() => chooseDay(day)} className={`aspect-square min-h-9 rounded-xl text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:text-gray-300 ${isSelected ? 'bg-slate-900 text-white shadow-sm' : isToday ? 'border border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100' : 'text-gray-700 hover:bg-slate-100'}`}>{day}</button>;
            })}
          </div>

          {selected && ((minDate && selected < minDate) || (maxDate && selected > maxDate)) && <p role="alert" className="mt-2 text-xs text-rose-700">Choose a date within the allowed range.</p>}
          <div className="mt-3 flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
            <button type="button" onClick={() => setOpenPart(null)} className="min-h-10 rounded-xl px-3.5 text-sm font-medium text-gray-600 transition hover:bg-gray-100 hover:text-slate-900">Cancel</button>
            <button type="button" disabled={!canApply} onClick={applySelection} className="min-h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40">Apply date</button>
          </div>
        </div>
      )}

      {openPart === 'time' && selected && (
        <div role="dialog" aria-label={`${ariaLabel} time picker`} className="absolute right-0 top-full z-[70] mt-2 w-[19rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-gray-200 bg-white p-4 shadow-[0_18px_48px_-20px_rgba(15,23,42,0.35)]">
          <div className="mb-4 flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500">Time</p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">{new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(selected)}</p>
            </div>
            <span className="rounded-full border border-teal-100 bg-white px-2 py-1 text-[10px] font-semibold text-teal-800">Local time</span>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <label className="grid gap-1.5 text-[11px] font-medium text-gray-600">Hour
              <select aria-label="Hour" value={selected.getHours() % 12 || 12} onChange={event => updateTime('hour', event.target.value)} className="min-h-11 w-full rounded-xl border border-gray-200 bg-white px-2.5 text-sm font-medium text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100">{Array.from({ length: 12 }, (_, index) => index + 1).map(hour => <option key={hour} value={hour}>{String(hour).padStart(2, '0')}</option>)}</select>
            </label>
            <label className="grid gap-1.5 text-[11px] font-medium text-gray-600">Minute
              <select aria-label="Minute" value={selected.getMinutes()} onChange={event => updateTime('minute', event.target.value)} className="min-h-11 w-full rounded-xl border border-gray-200 bg-white px-2.5 text-sm font-medium text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100">{MINUTE_OPTIONS.map(minute => <option key={minute} value={minute}>{String(minute).padStart(2, '0')}</option>)}</select>
            </label>
            <label className="grid gap-1.5 text-[11px] font-medium text-gray-600">AM / PM
              <select aria-label="AM or PM" value={selected.getHours() >= 12 ? 'PM' : 'AM'} onChange={event => updateTime('period', event.target.value)} className="min-h-11 w-full rounded-xl border border-gray-200 bg-white px-2.5 text-sm font-medium text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100">
                <option>AM</option><option>PM</option>
              </select>
            </label>
          </div>

          {selected && ((minDate && selected < minDate) || (maxDate && selected > maxDate)) && <p role="alert" className="mt-2 text-xs text-rose-700">Choose a time within the allowed range.</p>}
          <div className="mt-4 flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
            <button type="button" onClick={() => setOpenPart(null)} className="min-h-10 rounded-xl px-3.5 text-sm font-medium text-gray-600 transition hover:bg-gray-100 hover:text-slate-900">Cancel</button>
            <button type="button" disabled={!canApply} onClick={applySelection} className="min-h-10 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40">Apply time</button>
          </div>
        </div>
      )}
    </div>
  );
}
