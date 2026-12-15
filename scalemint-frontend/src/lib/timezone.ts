import { DateTime } from 'luxon';

export interface TimezoneOption {
  value: string;
  label: string;
}

export interface TimezoneGroup {
  region: string;
  zones: TimezoneOption[];
}

export const TIMEZONE_GROUPS: TimezoneGroup[] = [
  {
    region: 'India',
    zones: [{ value: 'Asia/Kolkata', label: 'India Standard Time (Kolkata)' }],
  },
  {
    region: 'United States',
    zones: [
      { value: 'America/New_York', label: 'Eastern Time (New York)' },
      { value: 'America/Chicago', label: 'Central Time (Chicago)' },
      { value: 'America/Denver', label: 'Mountain Time (Denver)' },
      { value: 'America/Phoenix', label: 'Mountain Time (Phoenix, no DST)' },
      { value: 'America/Los_Angeles', label: 'Pacific Time (Los Angeles)' },
      { value: 'America/Anchorage', label: 'Alaska Time (Anchorage)' },
      { value: 'Pacific/Honolulu', label: 'Hawaii Time (Honolulu)' },
    ],
  },
  {
    region: 'United Kingdom',
    zones: [{ value: 'Europe/London', label: 'UK Time (London)' }],
  },
  {
    region: 'Canada',
    zones: [
      { value: 'America/Toronto', label: 'Eastern Time (Toronto)' },
      { value: 'America/Winnipeg', label: 'Central Time (Winnipeg)' },
      { value: 'America/Edmonton', label: 'Mountain Time (Edmonton)' },
      { value: 'America/Regina', label: 'Central Time (Regina, no DST)' },
      { value: 'America/Vancouver', label: 'Pacific Time (Vancouver)' },
      { value: 'America/Whitehorse', label: 'Yukon Time (Whitehorse)' },
      { value: 'America/Halifax', label: 'Atlantic Time (Halifax)' },
      { value: 'America/St_Johns', label: 'Newfoundland Time (St. John’s)' },
    ],
  },
  {
    region: 'Australia',
    zones: [
      { value: 'Australia/Sydney', label: 'Sydney / Melbourne' },
      { value: 'Australia/Brisbane', label: 'Brisbane' },
      { value: 'Australia/Adelaide', label: 'Adelaide' },
      { value: 'Australia/Perth', label: 'Perth' },
      { value: 'Australia/Darwin', label: 'Darwin' },
      { value: 'Australia/Hobart', label: 'Hobart' },
    ],
  },
];

export const ALL_TIMEZONES: TimezoneOption[] = TIMEZONE_GROUPS.flatMap((g) => g.zones);

export function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'Asia/Kolkata';
  }
}

export function timezoneLabel(zone: string): string {
  return ALL_TIMEZONES.find((z) => z.value === zone)?.label ?? zone;
}

/**
 * `scheduledAt` is a naive LocalDateTime string (no offset) that represents wall-clock
 * time in `sourceZone`. Converts it into `viewerZone` (defaults to the browser's zone)
 * so every viewer sees the call on their own clock, Calendly-style.
 */
export function formatMeetingTime(
  scheduledAt: string,
  sourceZone: string,
  viewerZone: string = getBrowserTimezone()
): { original: string; converted: string | null } {
  const sourceDt = DateTime.fromISO(scheduledAt, { zone: sourceZone });
  const original = `${sourceDt.toFormat('ccc, LLL d, yyyy · h:mm a')} (${timezoneLabel(sourceZone)})`;

  if (viewerZone === sourceZone || !sourceDt.isValid) {
    return { original, converted: null };
  }

  const converted = sourceDt.setZone(viewerZone);
  return {
    original,
    converted: `${converted.toFormat('ccc, LLL d, yyyy · h:mm a')} (your time)`,
  };
}

/**
 * `scheduledAt` is a naive wall-clock time in `sourceZone` - interprets it as the actual
 * instant it represents and checks whether that instant is still ahead of now, so a meeting
 * scheduled in a client's timezone is compared correctly regardless of the viewer's own clock.
 */
export function isMeetingInFuture(scheduledAt: string, sourceZone: string): boolean {
  const sourceDt = DateTime.fromISO(scheduledAt, { zone: sourceZone });
  return sourceDt.isValid && sourceDt > DateTime.now();
}
