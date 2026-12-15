import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { WorkspaceChatPage } from './WorkspaceChatPage';

type Conversation = {
  id: string;
  type: 'GROUP' | 'PERSON';
  title: string;
  subtitle: string;
  workspaceId: string | null;
  participantId: string | null;
  lastMessage: string;
  lastMessageAt: string | null;
  unreadCount: number;
};

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || '?';
}

function chatUrl(conversation: Conversation) {
  return conversation.type === 'PERSON'
    ? `/chat/direct/${conversation.participantId}`
    : `/chat/group/${conversation.workspaceId}`;
}

export function ChatInboxPage() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'GROUP' | 'PERSON'>('ALL');
  const navigate = useNavigate();
  const { participantId, workspaceId: groupWorkspaceId, id: legacyWorkspaceId } = useParams<{ participantId?: string; workspaceId?: string; id?: string }>();
  const selectedWorkspaceId = groupWorkspaceId ?? legacyWorkspaceId;
  const { user } = useAuth();
  const inboxQuery = useQuery({
    queryKey: ['chat-inbox'],
    queryFn: () => getAll<Conversation>('/chat/inbox'),
    refetchInterval: 10000,
  });
  const conversations = useMemo(() => (inboxQuery.data ?? [])
    .filter((conversation) => filter === 'ALL' || conversation.type === filter)
    .filter((conversation) => `${conversation.title} ${conversation.subtitle} ${conversation.lastMessage}`.toLowerCase().includes(search.toLowerCase())),
  [inboxQuery.data, filter, search]);
  const selectedConversation = (inboxQuery.data ?? []).find((conversation) => conversation.type === 'PERSON'
    ? conversation.participantId === participantId
    : conversation.workspaceId === selectedWorkspaceId);
  const hasSelection = Boolean(participantId || selectedWorkspaceId);

  return (
    <main className="mx-auto flex h-[calc(100dvh-9rem)] min-h-0 w-full max-w-7xl overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      <aside className={`${hasSelection ? 'hidden md:flex' : 'flex'} w-full shrink-0 flex-col border-r border-gray-200 md:w-[360px] lg:w-[390px]`}>
        <header className="border-b border-gray-200 px-5 pb-4 pt-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-gray-400">ScaleMint</p>
              <h1 className="mt-1 text-xl font-semibold tracking-tight text-gray-900">Messages</h1>
            </div>
            <Link to="/workspaces" className="rounded-lg px-3 py-2 text-sm text-gray-500 transition hover:bg-gray-100 hover:text-gray-900">Workspaces</Link>
          </div>
          <label className="mt-4 flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-2.5 focus-within:ring-2 focus-within:ring-gray-300">
            <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-gray-400" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="8.8" cy="8.8" r="5.8" /><path strokeLinecap="round" d="m13.2 13.2 4 4" /></svg>
            <input value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm text-gray-800 outline-none placeholder:text-gray-400" placeholder="Search conversations" aria-label="Search conversations" />
          </label>
          <div className="mt-3 flex gap-1">
            {([['ALL', 'All'], ['GROUP', 'Groups'], ['PERSON', 'People']] as const).map(([value, label]) => (
              <button key={value} type="button" onClick={() => setFilter(value)} className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${filter === value ? 'bg-gray-900 text-white' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-800'}`}>{label}</button>
            ))}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {inboxQuery.isPending && <div className="space-y-4 p-5"><div className="h-14 animate-pulse rounded-lg bg-gray-100" /><div className="h-14 animate-pulse rounded-lg bg-gray-100" /><div className="h-14 animate-pulse rounded-lg bg-gray-100" /></div>}
          {inboxQuery.isError && <div className="p-5 text-sm text-red-700">Couldn’t load conversations. <button onClick={() => void inboxQuery.refetch()} className="font-medium underline">Try again</button></div>}
          {!inboxQuery.isPending && !inboxQuery.isError && conversations.length === 0 && (
            <div className="px-6 py-12 text-center"><div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-gray-100 text-gray-500"><svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5"><path strokeLinecap="round" strokeLinejoin="round" d="M3 4.5h14v9H9l-4.5 3v-3H3v-9Z" /></svg></div><p className="mt-3 text-sm font-medium text-gray-800">No conversations found</p><p className="mt-1 text-xs leading-5 text-gray-500">Your workspace group and client conversations will appear here.</p></div>
          )}
          {conversations.map((conversation) => (
            <button key={conversation.id} type="button" onClick={() => navigate(chatUrl(conversation))} aria-current={selectedConversation?.id === conversation.id ? 'true' : undefined} className={`group flex w-full items-center gap-3 border-b border-gray-100 px-4 py-3.5 text-left transition focus:outline-none ${selectedConversation?.id === conversation.id ? 'bg-gray-100' : 'hover:bg-gray-50 focus:bg-gray-50'}`}>
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-semibold ${conversation.type === 'GROUP' ? 'bg-gray-900 text-white' : 'bg-emerald-50 text-emerald-800'}`}>
                {conversation.type === 'GROUP' ? <svg viewBox="0 0 20 20" className="h-5 w-5" fill="currentColor"><path d="M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6.5-.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM1.5 15.2c0-2.1 2.5-3.7 5.5-3.7s5.5 1.6 5.5 3.7v1.3h-11v-1.3Zm11.8-3.5c2.8.1 5.2 1.5 5.2 3.5v1.3h-4.5v-1.3c0-1.3-.5-2.5-1.5-3.5h.8Z" /></svg> : initials(conversation.title)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2"><span className="truncate text-sm font-semibold text-gray-900">{conversation.title}</span><span className="flex shrink-0 items-center gap-2"><span className="text-[11px] text-gray-400">{conversation.lastMessageAt ? new Date(conversation.lastMessageAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : ''}</span>{conversation.unreadCount > 0 && <span aria-label={`${conversation.unreadCount} unread messages`} className="grid h-5 min-w-5 place-items-center rounded-full bg-emerald-600 px-1.5 text-[10px] font-semibold text-white">{conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}</span>}</span></span>
                <span className="mt-0.5 block truncate text-xs text-gray-500">{conversation.type === 'GROUP' ? 'Group · ' : ''}{conversation.lastMessage}</span>
                <span className="mt-1 block truncate text-[11px] text-gray-400">{conversation.subtitle}</span>
              </span>
            </button>
          ))}
        </div>
        <footer className="border-t border-gray-100 px-4 py-3 text-xs text-gray-400">Signed in as {user?.email}</footer>
      </aside>

      {hasSelection ? (
        <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-white">
          <div className="flex min-h-0 flex-1 flex-col">
            <WorkspaceChatPage key={selectedConversation?.id ?? participantId ?? selectedWorkspaceId} embedded workspaceId={selectedConversation?.type === 'GROUP' ? selectedConversation.workspaceId ?? undefined : undefined} participantId={selectedConversation?.type === 'PERSON' ? selectedConversation.participantId ?? undefined : undefined} />
          </div>
        </section>
      ) : (
      <section className="hidden min-w-0 flex-1 flex-col items-center justify-center bg-[#f8faf9] px-8 text-center md:flex">
        <div className="grid h-20 w-20 place-items-center rounded-full bg-white text-gray-500 shadow-sm ring-1 ring-gray-200">
          <svg viewBox="0 0 32 32" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="1.4"><path strokeLinecap="round" strokeLinejoin="round" d="M5 7h22v15H14l-7 5v-5H5V7Z" /><path strokeLinecap="round" d="M10 12h12M10 17h8" /></svg>
        </div>
        <h2 className="mt-5 text-lg font-semibold text-gray-800">Your ScaleMint conversations</h2>
        <p className="mt-2 max-w-sm text-sm leading-6 text-gray-500">Choose a group to talk with your whole team, or open a private conversation with a client or admin.</p>
      </section>
      )}
    </main>
  );
}
