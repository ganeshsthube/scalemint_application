import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { Workspace } from '../types/workspace';
import type { Employee } from '../types/employee';
import type { Meeting, MeetingType } from '../types/meeting';
import type { Staff } from '../types/staff';
import { TIMEZONE_GROUPS, ALL_TIMEZONES, getBrowserTimezone, formatMeetingTime, isMeetingInFuture } from '../lib/timezone';

async function fetchWorkspace(id: string): Promise<Workspace> {
  const response = await api.get(`/workspaces/${id}`);
  return response.data;
}

async function fetchMeetings(workspaceId: string): Promise<Meeting[]> {
  return getAll(`/workspaces/${workspaceId}/meetings`);
}

async function fetchEmployees(): Promise<Employee[]> {
  return getAll('/employees');
}

async function fetchStaff(): Promise<Staff[]> {
  return getAll('/staff');
}

async function scheduleMeeting(
  workspaceId: string,
  payload: {
    type: MeetingType;
    assignedUserId?: string;
    scheduledAt: string;
    timezone: string;
    meetingLink?: string;
    attendeeIds: string[];
  }
): Promise<Meeting> {
  const response = await api.post(`/workspaces/${workspaceId}/meetings`, payload);
  return response.data;
}

async function completeMeeting(meetingId: string, outcome: string): Promise<Meeting> {
  const response = await api.patch(`/meetings/${meetingId}/status`, { status: 'COMPLETED', outcome });
  return response.data;
}

async function cancelMeeting(meetingId: string): Promise<Meeting> {
  const response = await api.patch(`/meetings/${meetingId}/status`, { status: 'CANCELLED' });
  return response.data;
}

const meetingTypeLabels: Record<MeetingType, string> = {
  SALES_CALL: 'Sales Call',
  ONBOARDING_CALL: 'Onboarding Call',
  WEBSITE_REVIEW: 'Website Review',
  CAMPAIGN_REVIEW: 'Campaign Review',
  MONTHLY_REVIEW: 'Monthly Review',
  SUPPORT_CALL: 'Support Call',
};

const meetingStatusColors: Record<Meeting['status'], string> = {
  SCHEDULED: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-gray-200 text-gray-600',
  RESCHEDULED: 'bg-amber-100 text-amber-800',
  NO_SHOW: 'bg-red-100 text-red-800',
};

function MeetingTime({ scheduledAt, timezone }: { scheduledAt: string; timezone: string }) {
  const { original, converted } = formatMeetingTime(scheduledAt, timezone);
  return (
    <div className="text-sm">
      <div className="text-gray-700">{original}</div>
      {converted && <div className="text-xs text-gray-400">{converted}</div>}
    </div>
  );
}

export function WorkspaceMeetingsPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const targetMeetingId = searchParams.get('meetingId');
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();
  const [highlightedMeetingId, setHighlightedMeetingId] = useState<string | null>(null);

  const browserZone = useMemo(() => getBrowserTimezone(), []);
  const zoneGroups = useMemo(() => {
    if (ALL_TIMEZONES.some((z) => z.value === browserZone)) return TIMEZONE_GROUPS;
    return [...TIMEZONE_GROUPS, { region: 'Other', zones: [{ value: browserZone, label: browserZone }] }];
  }, [browserZone]);

  const [formOpen, setFormOpen] = useState(false);
  const [type, setType] = useState<MeetingType>('SALES_CALL');
  const [attendeeQuery, setAttendeeQuery] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [timezone, setTimezone] = useState(browserZone);
  const [meetingLink, setMeetingLink] = useState('');
  const [selectedAttendeeIds, setSelectedAttendeeIds] = useState<string[]>([]);
  const [outcomeDrafts, setOutcomeDrafts] = useState<Record<string, string>>({});

  const { data: workspace } = useQuery({
    queryKey: ['workspace', id],
    queryFn: () => fetchWorkspace(id!),
    enabled: !!id,
  });

  const { data: meetings, isLoading } = useQuery({
    queryKey: ['meetings', id],
    queryFn: () => fetchMeetings(id!),
    enabled: !!id,
  });

  useEffect(() => {
    if (!targetMeetingId || !meetings?.some((meeting) => meeting.id === targetMeetingId)) return;
    const timer = window.setTimeout(() => {
      const event = document.getElementById(`meeting-${targetMeetingId}`);
      if (!event) return;
      setHighlightedMeetingId(targetMeetingId);
      event.scrollIntoView({ behavior: 'smooth', block: 'center' });
      event.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [meetings, targetMeetingId]);

  useEffect(() => {
    if (!highlightedMeetingId) return;
    const timer = window.setTimeout(() => setHighlightedMeetingId(null), 5000);
    return () => window.clearTimeout(timer);
  }, [highlightedMeetingId]);

  const { data: employees } = useQuery({
    queryKey: ['employees'],
    queryFn: fetchEmployees,
    enabled: isAdmin,
  });

  const { data: staff } = useQuery({
    queryKey: ['staff'],
    queryFn: fetchStaff,
    enabled: isAdmin,
  });

  const matchedAttendee = employees?.find((emp) => (emp.name || emp.email) === attendeeQuery);

  const scheduleMutation = useMutation({
    mutationFn: () =>
      scheduleMeeting(id!, {
        type,
        assignedUserId: matchedAttendee?.id,
        scheduledAt,
        timezone,
        meetingLink: meetingLink || undefined,
        attendeeIds: selectedAttendeeIds,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
      setScheduledAt('');
      setTimezone(browserZone);
      setAttendeeQuery('');
      setMeetingLink('');
      setSelectedAttendeeIds([]);
      setFormOpen(false);
    },
  });

  function toggleAttendee(staffId: string) {
    setSelectedAttendeeIds((prev) =>
      prev.includes(staffId) ? prev.filter((id) => id !== staffId) : [...prev, staffId]
    );
  }

  const completeMutation = useMutation({
    mutationFn: ({ meetingId, outcome }: { meetingId: string; outcome: string }) =>
      completeMeeting(meetingId, outcome),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
      setOutcomeDrafts((prev) => ({ ...prev, [variables.meetingId]: '' }));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (meetingId: string) => cancelMeeting(meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
    },
  });

  function handleScheduleSubmit(e: FormEvent) {
    e.preventDefault();
    scheduleMutation.mutate();
  }

  const upcoming =
    meetings?.filter((m) => m.status === 'SCHEDULED' && isMeetingInFuture(m.scheduledAt, m.timezone)) ?? [];
  const past =
    meetings?.filter((m) => m.status !== 'SCHEDULED' || !isMeetingInFuture(m.scheduledAt, m.timezone)) ?? [];

  return (
    <div>
      <Link to={`/workspaces/${id}`} className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← Back to {workspace?.businessName || 'workspace'}
      </Link>

      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Meetings{workspace ? ` — ${workspace.businessName}` : ''}</h1>
          <p className="mt-1 text-sm text-gray-500">
            Sales calls, onboarding, and recurring reviews with {workspace?.businessName || 'this client'}.
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setFormOpen((open) => !open)}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
          >
            {formOpen ? 'Cancel' : 'Schedule Meeting'}
          </button>
        )}
      </div>

      {formOpen && (
        <form
          onSubmit={handleScheduleSubmit}
          className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-4"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as MeetingType)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              {Object.entries(meetingTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Date & time</label>
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              required
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Timezone of that time</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            >
              {zoneGroups.map((group) => (
                <optgroup key={group.region} label={group.region}>
                  {group.zones.map((zone) => (
                    <option key={zone.value} value={zone.value}>
                      {zone.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">ScaleMint attendee</label>
            <input
              type="text"
              list="attendee-options"
              value={attendeeQuery}
              onChange={(e) => setAttendeeQuery(e.target.value)}
              placeholder="Type to search..."
              className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
            <datalist id="attendee-options">
              {employees?.map((emp) => (
                <option key={emp.id} value={emp.name || emp.email} />
              ))}
            </datalist>
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="mb-1 block text-sm font-medium text-gray-700">Meeting link</label>
            <input
              type="url"
              value={meetingLink}
              onChange={(e) => setMeetingLink(e.target.value)}
              placeholder="https://meet.google.com/..."
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
            />
          </div>
          <div className="w-full">
            <label className="mb-1 block text-sm font-medium text-gray-700">Also invite</label>
            <div className="flex flex-wrap gap-3 rounded-md border border-gray-300 px-3 py-2 text-sm">
              {staff && staff.length === 0 && <span className="text-gray-400">No one else to invite</span>}
              {staff?.map((person) => (
                <label key={person.id} className="flex items-center gap-1.5 text-gray-700">
                  <input
                    type="checkbox"
                    checked={selectedAttendeeIds.includes(person.id)}
                    onChange={() => toggleAttendee(person.id)}
                  />
                  {person.name || person.email}
                  <span className="text-xs text-gray-400">({person.roleName || person.role.replace(/_/g, ' ')})</span>
                </label>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={scheduleMutation.isPending}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {scheduleMutation.isPending ? 'Scheduling...' : 'Schedule'}
          </button>
        </form>
      )}

      {isLoading && <p className="text-sm text-gray-500">Loading meetings...</p>}
      {meetings && meetings.length === 0 && <p className="text-sm text-gray-500">No meetings scheduled yet.</p>}

      {upcoming.length > 0 && (
        <div className="mb-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Upcoming</h2>
          <div className="space-y-3">
            {upcoming.map((meeting) => (
              <div id={`meeting-${meeting.id}`} tabIndex={-1} key={meeting.id} className={`rounded-lg border bg-white p-4 transition-shadow ${highlightedMeetingId === meeting.id ? 'border-blue-400 ring-2 ring-blue-200 shadow-md' : 'border-gray-200'}`}>
                <div className="mb-2 flex items-start justify-between">
                  <div>
                    <span className="font-medium text-gray-900">{meetingTypeLabels[meeting.type]}</span>
                    <div className="mt-1">
                      <MeetingTime scheduledAt={meeting.scheduledAt} timezone={meeting.timezone} />
                    </div>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-xs font-medium ${meetingStatusColors[meeting.status]}`}>
                    {meeting.status}
                  </span>
                </div>
                {meeting.assignedUserName && (
                  <p className="mb-1 text-sm text-gray-500">With: {meeting.assignedUserName}</p>
                )}
                {meeting.attendees.length > 0 && (
                  <p className="mb-1 text-sm text-gray-500">
                    Also invited: {meeting.attendees.map((a) => a.name || a.email).join(', ')}
                  </p>
                )}
                {meeting.meetingLink && (
                  <p className="mb-3 text-sm">
                    <a
                      href={meeting.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:underline"
                    >
                      Join meeting →
                    </a>
                  </p>
                )}
                {isAdmin && (
                  <div className="flex flex-wrap items-end gap-2 border-t border-gray-100 pt-3">
                    <div className="flex-1 min-w-[200px]">
                      <textarea
                        value={outcomeDrafts[meeting.id] ?? ''}
                        onChange={(e) =>
                          setOutcomeDrafts((prev) => ({ ...prev, [meeting.id]: e.target.value }))
                        }
                        placeholder="Call outcome / notes"
                        rows={2}
                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        completeMutation.mutate({ meetingId: meeting.id, outcome: outcomeDrafts[meeting.id] ?? '' })
                      }
                      disabled={completeMutation.isPending}
                      className="rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={() => cancelMutation.mutate(meeting.id)}
                      disabled={cancelMutation.isPending}
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {past.length > 0 && (
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">History</h2>
          <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">With</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Outcome</th>
                </tr>
              </thead>
              <tbody>
                {past.map((meeting) => (
                  <tr id={`meeting-${meeting.id}`} tabIndex={-1} key={meeting.id} className={`border-b last:border-0 ${highlightedMeetingId === meeting.id ? 'bg-blue-50 ring-2 ring-inset ring-blue-200' : 'border-gray-100'}`}>
                    <td className="px-4 py-3 font-medium text-gray-900">{meetingTypeLabels[meeting.type]}</td>
                    <td className="px-4 py-3">
                      <MeetingTime scheduledAt={meeting.scheduledAt} timezone={meeting.timezone} />
                    </td>
                    <td className="px-4 py-3 text-gray-600">{meeting.assignedUserName || '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${meetingStatusColors[meeting.status]}`}>
                        {meeting.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{meeting.outcome || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
