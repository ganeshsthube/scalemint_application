import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getAll } from '../lib/api';
import { useClickOutside } from '../hooks/useClickOutside';
import type { Meeting } from '../types/meeting';
import { formatMeetingTime, isMeetingInFuture } from '../lib/timezone';

async function fetchMyMeetings(): Promise<Meeting[]> {
  return getAll('/meetings/my');
}

export function UpcomingMeetingsButton() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useClickOutside(containerRef, open, () => setOpen(false));

  const { data: meetings } = useQuery({
    queryKey: ['my-meetings-nav'],
    queryFn: fetchMyMeetings,
    refetchInterval: 60000,
  });

  const upcoming = meetings?.filter((m) => isMeetingInFuture(m.scheduledAt, m.timezone)) ?? [];

  function handleClick(meeting: Meeting) {
    setOpen(false);
    navigate(`/workspaces/${meeting.workspaceId}/meetings`);
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`relative flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium ${
          upcoming.length > 0
            ? 'border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100'
            : 'border-gray-300 text-gray-600 hover:bg-gray-100'
        }`}
        aria-label="Upcoming meetings"
      >
        📅 Upcoming Meetings
        {upcoming.length > 0 && (
          <span className="flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-blue-600 px-1 text-[11px] font-semibold text-white">
            {upcoming.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-10 mt-2 w-96 rounded-md border border-gray-200 bg-white shadow-lg">
          <div className="border-b border-gray-100 px-3 py-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Upcoming Meetings</span>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {upcoming.length === 0 && (
              <p className="px-3 py-4 text-sm text-gray-500">No upcoming meetings scheduled.</p>
            )}
            {upcoming.map((m) => {
              const { converted, original } = formatMeetingTime(m.scheduledAt, m.timezone);
              return (
                <div
                  key={m.id}
                  className="relative border-b border-gray-50 last:border-0 hover:bg-gray-50"
                >
                  <button
                    type="button"
                    onClick={() => handleClick(m)}
                    className="block w-full px-3 py-2 pr-16 text-left text-sm"
                  >
                    <p className="font-medium text-gray-900">{m.workspaceName}</p>
                    <p className="text-xs text-gray-500">{m.type.replace('_', ' ')}</p>
                    <p className="mt-0.5 text-xs text-gray-600">{converted ?? original}</p>
                  </button>
                  {m.meetingLink && (
                    <a
                      href={m.meetingLink}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-blue-600 underline hover:text-blue-800"
                    >
                      Join
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
