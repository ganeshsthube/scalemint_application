import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { DateTimePicker } from '../components/DateTimePicker';
import type { Workspace } from '../types/workspace';
import type { Employee } from '../types/employee';
import type { Meeting, MeetingInvitationDelivery, MeetingType } from '../types/meeting';
import { TIMEZONE_GROUPS, ALL_TIMEZONES, getBrowserTimezone, formatMeetingTime, isMeetingInFuture } from '../lib/timezone';
import { showToast } from '../lib/mutationFeedback';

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

async function scheduleMeeting(
  workspaceId: string,
  payload: {
    type: MeetingType;
    scheduledAt: string;
    timezone: string;
    durationMinutes: number;
    meetingLink?: string;
    attendeeIds: string[];
  }
): Promise<Meeting> {
  const response = await api.post(`/workspaces/${workspaceId}/meetings`, payload);
  return response.data;
}

async function rescheduleMeeting(meetingId: string, payload: { scheduledAt: string; timezone: string; durationMinutes: number; meetingLink?: string }): Promise<Meeting> {
  const response = await api.patch(`/meetings/${meetingId}/schedule`, payload);
  return response.data;
}

async function retryMeetingInvitations(meetingId: string): Promise<Meeting> {
  const response = await api.post(`/meetings/${meetingId}/invitations/retry`);
  return response.data;
}

async function fetchMeetingInvitationDeliveries(meetingId: string): Promise<MeetingInvitationDelivery[]> {
  return getAll(`/meetings/${meetingId}/invitations`);
}

async function completeMeeting(meetingId: string): Promise<Meeting> {
  const response = await api.patch(`/meetings/${meetingId}/status`, { status: 'COMPLETED' });
  return response.data;
}

async function cancelMeeting(meetingId: string): Promise<Meeting> {
  const response = await api.patch(`/meetings/${meetingId}/status`, { status: 'CANCELLED' });
  return response.data;
}

async function updateMeetingDetails(meetingId: string, payload: { status: Meeting['status']; notes: string }): Promise<Meeting> {
  const response = await api.patch(`/meetings/${meetingId}/status`, payload);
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

function scaleMintParticipants(meeting: Meeting): string[] {
  const people = new Map<string, string>();
  if (meeting.assignedUserId && meeting.assignedUserName) {
    people.set(meeting.assignedUserId, meeting.assignedUserName);
  }
  meeting.attendees.forEach((attendee) => people.set(attendee.id, attendee.name || attendee.email));
  return [...people.values()];
}

export function WorkspaceMeetingsPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const targetMeetingId = searchParams.get('meetingId');
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();
  const [highlightedMeetingId, setHighlightedMeetingId] = useState<string | null>(null);
  const [deliveryDetailsMeetingId, setDeliveryDetailsMeetingId] = useState<string | null>(null);
  const [detailMeetingId, setDetailMeetingId] = useState<string | null>(null);
  const [detailStatus, setDetailStatus] = useState<Meeting['status']>('SCHEDULED');
  const [detailNotes, setDetailNotes] = useState('');

  const browserZone = useMemo(() => getBrowserTimezone(), []);
  const zoneGroups = useMemo(() => {
    if (ALL_TIMEZONES.some((z) => z.value === browserZone)) return TIMEZONE_GROUPS;
    return [...TIMEZONE_GROUPS, { region: 'Other', zones: [{ value: browserZone, label: browserZone }] }];
  }, [browserZone]);

  const [formOpen, setFormOpen] = useState(false);
  const [type, setType] = useState<MeetingType>('SALES_CALL');
  const [scheduledAt, setScheduledAt] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [timezone, setTimezone] = useState(browserZone);
  const [meetingLink, setMeetingLink] = useState('');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [rescheduleMeetingId, setRescheduleMeetingId] = useState<string | null>(null);
  const [rescheduleAt, setRescheduleAt] = useState('');
  const [rescheduleTimezone, setRescheduleTimezone] = useState(browserZone);
  const [rescheduleDuration, setRescheduleDuration] = useState(60);
  const [rescheduleLink, setRescheduleLink] = useState('');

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

  const invitationDeliveriesQuery = useQuery({
    queryKey: ['meeting-invitations', deliveryDetailsMeetingId],
    queryFn: () => fetchMeetingInvitationDeliveries(deliveryDetailsMeetingId!),
    enabled: isAdmin && !!deliveryDetailsMeetingId,
  });

  const scheduleMutation = useMutation({
    mutationFn: () =>
      scheduleMeeting(id!, {
        type,
        scheduledAt,
        timezone,
        durationMinutes,
        meetingLink: meetingLink || undefined,
        attendeeIds: selectedEmployeeIds,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
      setScheduledAt('');
      setTimezone(browserZone);
      setDurationMinutes(60);
      setMeetingLink('');
      setSelectedEmployeeIds([]);
      setFormOpen(false);
    },
  });

  function toggleEmployee(employeeId: string) {
    setSelectedEmployeeIds((prev) =>
      prev.includes(employeeId) ? prev.filter((id) => id !== employeeId) : [...prev, employeeId]
    );
  }

  const completeMutation = useMutation({
    mutationFn: (meetingId: string) => completeMeeting(meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (meetingId: string) => cancelMeeting(meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: (meetingId: string) => rescheduleMeeting(meetingId, {
      scheduledAt: rescheduleAt,
      timezone: rescheduleTimezone,
      durationMinutes: rescheduleDuration,
      meetingLink: rescheduleLink.trim() || undefined,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
      setRescheduleMeetingId(null);
    },
  });

  const invitationRetryMutation = useMutation({
    mutationFn: retryMeetingInvitations,
    meta: { silent: true },
    onSuccess: (meeting) => {
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
      queryClient.invalidateQueries({ queryKey: ['meeting-invitations', meeting.id] });
      if (meeting.invitationFailureCount === 0 && meeting.invitationStatus === 'SENT') {
        showToast('success', `Calendar invitations delivered to ${meeting.invitationRecipientCount} recipient${meeting.invitationRecipientCount === 1 ? '' : 's'}.`);
      } else {
        showToast('error', `Retry finished: ${meeting.invitationFailureCount} of ${meeting.invitationRecipientCount} invitation emails are still undelivered. Open delivery details to see the provider response.`);
      }
    },
  });

  const meetingDetailsMutation = useMutation({
    mutationFn: (payload: { status: Meeting['status']; notes: string }) => updateMeetingDetails(detailMeetingId!, payload),
    onSuccess: (savedMeeting, submitted) => {
      if ((savedMeeting.notes || '').trim() !== submitted.notes.trim()) {
        queryClient.invalidateQueries({ queryKey: ['meetings', id] });
        showToast('error', 'The server did not confirm the meeting notes. Keep this window open and try saving again.');
        return;
      }
      queryClient.setQueryData<Meeting[]>(['meetings', id], (current) =>
        current?.map((meeting) => meeting.id === savedMeeting.id ? savedMeeting : meeting)
      );
      setDetailStatus(savedMeeting.status);
      setDetailNotes(savedMeeting.notes || '');
      queryClient.invalidateQueries({ queryKey: ['meetings', id] });
      showToast('success', 'Meeting details saved.');
    },
  });

  function openMeetingDetails(meeting: Meeting) {
    setDetailMeetingId(meeting.id);
    setDetailStatus(meeting.status);
    setDetailNotes(meeting.notes || '');
    meetingDetailsMutation.reset();
  }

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

      <div className="mb-6 flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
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
          className="mb-6 grid grid-cols-1 items-end gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:flex sm:flex-wrap"
        >
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as MeetingType)}
              className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 focus:border-gray-500 focus:outline-none sm:w-auto"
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
            <DateTimePicker ariaLabel="Meeting date and time" value={scheduledAt} onChange={setScheduledAt} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Duration</label>
            <select value={durationMinutes} onChange={event => setDurationMinutes(Number(event.target.value))} className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 focus:border-gray-500 focus:outline-none sm:w-auto">
              {[15, 30, 45, 60, 90, 120, 180, 240].map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Timezone of that time</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 focus:border-gray-500 focus:outline-none sm:w-auto"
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
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <label className="block text-sm font-medium text-gray-700">ScaleMint employees <span className="font-normal text-gray-500">(optional)</span></label>
              <span className="text-xs text-gray-500">Admin and client are included automatically</span>
            </div>
            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-lg border border-gray-300 bg-white p-2">
              {employees && employees.length === 0 && <span className="px-1 py-1 text-sm text-gray-500">No ScaleMint employees available</span>}
              {employees?.map((employee) => (
                <label key={employee.id} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${selectedEmployeeIds.includes(employee.id) ? 'border-slate-400 bg-slate-50 text-slate-900' : 'border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50'}`}>
                  <input
                    type="checkbox"
                    checked={selectedEmployeeIds.includes(employee.id)}
                    onChange={() => toggleEmployee(employee.id)}
                    className="accent-slate-900"
                  />
                  <span>{employee.name || employee.email}</span>
                  <span className="text-xs text-gray-500">{employee.roleName}</span>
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
      {isAdmin && scheduleMutation.isError && (
        <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          The meeting could not be scheduled. Check the date, time, and attendee details, then try again.
        </p>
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
                <p className="mb-2 text-xs text-gray-500">{meeting.durationMinutes} minutes</p>
                <p className="mb-1 text-sm text-gray-500">
                  Participants: {workspace?.contactName || workspace?.businessName || meeting.workspaceName}
                  {scaleMintParticipants(meeting).length > 0 && `, ${scaleMintParticipants(meeting).join(', ')}`}
                </p>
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
                {isAdmin && meeting.invitationStatus === 'SENT' && (
                  <p role="status" className="mb-3 text-xs text-emerald-700">
                    Calendar invitation sent to {meeting.invitationRecipientCount} recipient{meeting.invitationRecipientCount === 1 ? '' : 's'}.
                  </p>
                )}
                {isAdmin && meeting.invitationStatus === 'NOT_SENT' && (
                  <p className="mb-3 text-xs text-gray-500">No email invitations were sent. Add an email to the client or meeting attendees to send calendar invitations.</p>
                )}
                {isAdmin && ['FAILED', 'PARTIAL'].includes(meeting.invitationStatus) && (
                  <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <span role="status">{meeting.invitationFailureCount} invitation email{meeting.invitationFailureCount === 1 ? '' : 's'} not delivered. The meeting is saved; retry the outstanding invitations.</span>
                      <div className="flex shrink-0 flex-wrap gap-2">
                        <button type="button" aria-expanded={deliveryDetailsMeetingId === meeting.id} onClick={() => setDeliveryDetailsMeetingId(current => current === meeting.id ? null : meeting.id)} className="min-h-10 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100">{deliveryDetailsMeetingId === meeting.id ? 'Hide delivery details' : 'Delivery details'}</button>
                        <button type="button" disabled={invitationRetryMutation.isPending} onClick={() => invitationRetryMutation.mutate(meeting.id)} className="min-h-10 rounded-lg bg-amber-900 px-3 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-50">{invitationRetryMutation.isPending && invitationRetryMutation.variables === meeting.id ? 'Retrying…' : 'Retry invitations'}</button>
                      </div>
                    </div>
                    {deliveryDetailsMeetingId === meeting.id && (
                      <div className="mt-3 grid gap-2 border-t border-amber-200 pt-3">
                        {invitationDeliveriesQuery.isLoading && <p className="text-xs text-amber-800">Loading delivery results…</p>}
                        {invitationDeliveriesQuery.isError && <p role="alert" className="text-xs text-red-700">Could not load invitation delivery results.</p>}
                        {invitationDeliveriesQuery.data?.map(delivery => (
                          <div key={delivery.id} className="rounded-md border border-amber-200 bg-white/80 px-3 py-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium text-slate-800">{delivery.recipientName || delivery.recipientEmail} · {delivery.recipientEmail}</span>
                              <span className={delivery.status === 'SENT' ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>{delivery.status}</span>
                            </div>
                            {delivery.lastError && <p className="mt-1 break-words text-red-800">{delivery.lastError}</p>}
                            {delivery.attemptedAt && <p className="mt-1 text-slate-500">Last attempted {new Date(delivery.attemptedAt).toLocaleString()}</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {isAdmin && invitationRetryMutation.isError && invitationRetryMutation.variables === meeting.id && <p role="alert" className="mb-2 text-xs text-red-700">Could not retry the invitations. Please try again.</p>}
                {isAdmin && rescheduleMeetingId === meeting.id && (
                  <form onSubmit={event => { event.preventDefault(); rescheduleMutation.mutate(meeting.id); }} className="mb-3 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                    <label className="grid gap-1 text-xs font-medium text-gray-600">New date and time
                      <DateTimePicker ariaLabel="New meeting date and time" value={rescheduleAt} onChange={setRescheduleAt} disabled={rescheduleMutation.isPending} />
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-gray-600">Timezone
                      <select value={rescheduleTimezone} onChange={event => setRescheduleTimezone(event.target.value)} disabled={rescheduleMutation.isPending} className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800">
                        {zoneGroups.map(group => <optgroup key={group.region} label={group.region}>{group.zones.map(zone => <option key={zone.value} value={zone.value}>{zone.label}</option>)}</optgroup>)}
                      </select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-gray-600">Duration
                      <select value={rescheduleDuration} onChange={event => setRescheduleDuration(Number(event.target.value))} disabled={rescheduleMutation.isPending} className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800">{[15, 30, 45, 60, 90, 120, 180, 240].map(minutes => <option key={minutes} value={minutes}>{minutes} minutes</option>)}</select>
                    </label>
                    <label className="grid gap-1 text-xs font-medium text-gray-600">Meeting link
                      <input type="url" value={rescheduleLink} onChange={event => setRescheduleLink(event.target.value)} disabled={rescheduleMutation.isPending} placeholder="https://…" className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800" />
                    </label>
                    {rescheduleMutation.isError && <p role="alert" className="text-sm text-red-700 sm:col-span-2">Could not reschedule this meeting. No update invitation was sent.</p>}
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      <button type="submit" disabled={rescheduleMutation.isPending || !rescheduleAt} className="min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">{rescheduleMutation.isPending ? 'Saving…' : 'Save and notify everyone'}</button>
                      <button type="button" disabled={rescheduleMutation.isPending} onClick={() => setRescheduleMeetingId(null)} className="min-h-10 rounded-lg border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700">Keep current time</button>
                    </div>
                  </form>
                )}
                {isAdmin && (
                  <div className="flex flex-wrap items-end gap-2 border-t border-gray-100 pt-3">
                    <button
                      type="button"
                      onClick={() => completeMutation.mutate(meeting.id)}
                      disabled={completeMutation.isPending}
                      className="rounded-md bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRescheduleMeetingId(meeting.id);
                        setRescheduleAt(meeting.scheduledAt.slice(0, 16));
                        setRescheduleTimezone(meeting.timezone);
                        setRescheduleDuration(meeting.durationMinutes);
                        setRescheduleLink(meeting.meetingLink ?? '');
                        rescheduleMutation.reset();
                      }}
                      disabled={rescheduleMutation.isPending}
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      Reschedule
                    </button>
                    <button
                      type="button"
                      onClick={() => cancelMutation.mutate(meeting.id)}
                      disabled={cancelMutation.isPending}
                      className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >
                      Cancel meeting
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
                  <th className="px-4 py-3 font-medium">Notes</th>
                  {isAdmin && <th className="px-4 py-3 font-medium">Invitation</th>}
                </tr>
              </thead>
              <tbody>
                {past.map((meeting) => (
                  <tr id={`meeting-${meeting.id}`} tabIndex={-1} key={meeting.id} className={`border-b last:border-0 transition-colors ${highlightedMeetingId === meeting.id ? 'bg-blue-50 ring-2 ring-inset ring-blue-200' : 'border-gray-100 hover:bg-slate-50/80'}`}>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      <button type="button" onClick={() => openMeetingDetails(meeting)} aria-label={`Open ${meetingTypeLabels[meeting.type]} meeting details`} className="group inline-flex items-center gap-2 rounded-md text-left hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400">
                        {meetingTypeLabels[meeting.type]}
                        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5">
                          <path d="m7.5 4.5 5.5 5.5-5.5 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <MeetingTime scheduledAt={meeting.scheduledAt} timezone={meeting.timezone} />
                    </td>
                    <td className="px-4 py-3 text-gray-600">Client + {scaleMintParticipants(meeting).join(', ') || 'admin'}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${meetingStatusColors[meeting.status]}`}>
                        {meeting.status}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-3 text-gray-600">
                      {meeting.notes?.trim()
                        ? <span title={meeting.notes} className="block max-w-xs truncate">{meeting.notes}</span>
                        : <span className="text-gray-400">No notes</span>}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3">
                        {['FAILED', 'PARTIAL'].includes(meeting.invitationStatus) ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-amber-800">{meeting.invitationFailureCount} email{meeting.invitationFailureCount === 1 ? '' : 's'} not delivered</span>
                            <button type="button" disabled={invitationRetryMutation.isPending} onClick={() => invitationRetryMutation.mutate(meeting.id)} className="rounded-md border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Retry</button>
                          </div>
                        ) : meeting.invitationStatus === 'SENT' ? (
                          <span className="text-xs text-emerald-700">Sent to {meeting.invitationRecipientCount}</span>
                        ) : <span className="text-xs text-gray-400">Not sent</span>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {detailMeetingId && (() => {
        const meeting = meetings?.find((item) => item.id === detailMeetingId);
        if (!meeting) return null;
        const teamParticipants = scaleMintParticipants(meeting);
        const statusOptions: Meeting['status'][] = ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];
        if (meeting.status === 'RESCHEDULED') statusOptions.push('RESCHEDULED');
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setDetailMeetingId(null); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="meeting-details-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
              <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Meeting details</p>
                  <h2 id="meeting-details-title" className="mt-1 text-lg font-semibold text-slate-900">{meetingTypeLabels[meeting.type]}</h2>
                  <p className="mt-1 text-sm text-slate-500">{meeting.workspaceName}</p>
                </div>
                <button type="button" onClick={() => setDetailMeetingId(null)} className="min-h-10 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">Close</button>
              </header>
              <div className="space-y-5 px-5 py-5 sm:px-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Date and time</p>
                    <div className="mt-1"><MeetingTime scheduledAt={meeting.scheduledAt} timezone={meeting.timezone} /></div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Duration</p>
                    <p className="mt-1 text-sm text-slate-800">{meeting.durationMinutes} minutes</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Client</p>
                    <p className="mt-1 text-sm text-slate-800">{workspace?.contactName || workspace?.businessName || meeting.workspaceName}</p>
                    {workspace?.contactEmail && <p className="text-sm text-slate-500">{workspace.contactEmail}</p>}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Current status</p>
                    <span className={`mt-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${meetingStatusColors[meeting.status]}`}>{meeting.status.replaceAll('_', ' ')}</span>
                  </div>
                </div>
                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Participants</p>
                  <p className="mt-1 text-sm text-slate-800">{workspace?.contactName || workspace?.businessName || meeting.workspaceName}{teamParticipants.length > 0 ? ` · ${teamParticipants.join(', ')}` : ''}</p>
                </div>
                {meeting.meetingLink && (
                  <div className="border-t border-slate-100 pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Meeting link</p>
                    <a href={meeting.meetingLink} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm font-medium text-blue-700 hover:underline">{meeting.meetingLink}</a>
                  </div>
                )}
                <div className="border-t border-slate-100 pt-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Calendar invitations</p>
                    <p className="mt-1 text-sm text-slate-800">{meeting.invitationStatus.replaceAll('_', ' ')} · {meeting.invitationRecipientCount} recipient{meeting.invitationRecipientCount === 1 ? '' : 's'}</p>
                  </div>
                </div>
                {isAdmin ? (
                  <form onSubmit={(event) => {
                    event.preventDefault();
                    const formData = new FormData(event.currentTarget);
                    meetingDetailsMutation.mutate({
                      status: String(formData.get('meetingStatus')) as Meeting['status'],
                      notes: String(formData.get('meetingNotes') ?? ''),
                    });
                  }} className="space-y-3 border-t border-slate-100 pt-4">
                    <h3 className="text-sm font-semibold text-slate-900">Update meeting record</h3>
                    <label className="grid gap-1.5 text-sm font-medium text-slate-700">Status
                      <select name="meetingStatus" value={detailStatus} onChange={(event) => setDetailStatus(event.target.value as Meeting['status'])} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900 focus:border-slate-500 focus:outline-none">
                        {statusOptions.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
                      </select>
                    </label>
                    <label className="grid gap-1.5 text-sm font-medium text-slate-700">Meeting notes
                      <span className="font-normal text-slate-500">Detailed discussion, decisions, and next steps</span>
                      <textarea name="meetingNotes" value={detailNotes} onChange={(event) => setDetailNotes(event.target.value)} rows={4} maxLength={10000} placeholder="Write meeting notes" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900 focus:border-slate-500 focus:outline-none" />
                    </label>
                    {meetingDetailsMutation.isError && <p role="alert" className="text-sm text-red-700">Could not save meeting details. Please try again.</p>}
                    <div className="flex justify-end">
                      <button type="submit" disabled={meetingDetailsMutation.isPending} className="min-h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{meetingDetailsMutation.isPending ? 'Saving…' : 'Save changes'}</button>
                    </div>
                  </form>
                ) : (
                  <div className="border-t border-slate-100 pt-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Meeting notes</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800">{meeting.notes || 'No notes recorded'}</p>
                  </div>
                )}
              </div>
            </section>
          </div>
        );
      })()}
    </div>
  );
}
