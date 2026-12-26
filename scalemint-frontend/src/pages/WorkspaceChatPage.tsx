import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { api, getAll } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type Member = { id: string; name: string; role: string; roleName?: string };
type Attachment = { id: string; originalFileName: string; mediaType: string; sizeBytes: number; url: string };
type Message = { id: string; authorId: string; authorName: string; body: string; mentionedUserIds: string[]; attachments: Attachment[]; createdAt: string };
type MessagePage = { items: Message[]; total: number };
type MentionMatch = { start: number; end: number; query: string };

async function fetchMembers(workspaceId: string): Promise<Member[]> {
  const { data } = await api.get<unknown>(`/workspaces/${workspaceId}/chat/members`);
  if (Array.isArray(data)) return data as Member[];
  if (data && typeof data === 'object') {
    const result = data as { items?: unknown; content?: unknown; members?: unknown };
    for (const value of [result.items, result.content, result.members]) if (Array.isArray(value)) return value as Member[];
  }
  throw new Error('Could not load workspace members.');
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || '?';
}

function roleLabel(role: string) {
  return role.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getMentionMatch(value: string, cursor: number): MentionMatch | null {
  const match = value.slice(0, cursor).match(/(?:^|\s)@([^\s@]*)$/);
  return match ? { start: cursor - match[1].length - 1, end: cursor, query: match[1] } : null;
}

function apiError(error: unknown) {
  const response = (error as { response?: { data?: { error?: string; message?: string } } })?.response?.data;
  return response?.error ?? response?.message ?? 'Please try again in a moment.';
}

function ChatImage({ attachment }: { attachment: Attachment }) {
  const [source, setSource] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let objectUrl = '';
    let cancelled = false;
    api.get<Blob>(attachment.url, { responseType: 'blob' }).then(({ data }) => {
      objectUrl = URL.createObjectURL(data);
      if (cancelled) URL.revokeObjectURL(objectUrl);
      else setSource(objectUrl);
    }).catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [attachment.url]);

  if (failed) return <p className="text-xs text-gray-500">Image unavailable</p>;
  if (!source) return <div className="grid h-28 w-40 place-items-center rounded-md bg-gray-100 text-xs text-gray-500">Loading image…</div>;
  return <a href={source} target="_blank" rel="noreferrer" aria-label={`Open ${attachment.originalFileName}`}><img src={source} alt={attachment.originalFileName} loading="lazy" className="max-h-64 max-w-full rounded-md border border-gray-200 object-contain" /></a>;
}

type WorkspaceChatPageProps = { embedded?: boolean; workspaceId?: string; participantId?: string };

export function WorkspaceChatPage({ embedded = false, workspaceId, participantId }: WorkspaceChatPageProps) {
  const routeParams = useParams<{ id?: string; participantId?: string; workspaceId?: string }>();
  const id = workspaceId ?? routeParams.id ?? routeParams.workspaceId;
  const directPersonId = participantId ?? routeParams.participantId ?? null;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [body, setBody] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchDraft, setSearchDraft] = useState('');
  const [messageSearch, setMessageSearch] = useState('');
  const [mentionedUserIds, setMentionedUserIds] = useState<string[]>([]);
  const [mentionMatch, setMentionMatch] = useState<MentionMatch | null>(null);
  const [activeMention, setActiveMention] = useState(0);
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [imageError, setImageError] = useState('');
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [peoplePosition, setPeoplePosition] = useState({ top: 0, left: 12, width: 288 });
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const peopleMenuRef = useRef<HTMLDivElement>(null);
  const peopleButtonRef = useRef<HTMLButtonElement>(null);

  const workspaceQuery = useQuery({
    queryKey: ['workspace', id],
    queryFn: async () => (await api.get<{ businessName: string }>(`/workspaces/${id}`)).data,
    enabled: Boolean(id),
  });
  const inboxQuery = useQuery({
    queryKey: ['chat-inbox'],
    queryFn: () => getAll<{ type: string; participantId: string | null; title: string; subtitle: string }>('/chat/inbox'),
    enabled: Boolean(directPersonId),
  });
  const membersQuery = useQuery({
    queryKey: ['workspace-chat-members', id], queryFn: () => fetchMembers(id!), enabled: Boolean(id && !directPersonId),
  });
  const messagesQuery = useQuery({
    queryFn: async () => (await api.get<MessagePage>(directPersonId
      ? `/chat/private/${directPersonId}/messages`
      : `/workspaces/${id}/chat/messages`, { params: { page: 0, size: 100, q: messageSearch || undefined } })).data,
    queryKey: directPersonId ? ['private-chat-messages', directPersonId, messageSearch] : ['workspace-chat-messages', id, messageSearch],
    enabled: Boolean(id || directPersonId), refetchInterval: 5000,
  });
  const sendMutation = useMutation({
    meta: { silent: true },
    mutationFn: async (message: { body: string; mentionedUserIds: string[]; images: File[] }) => {
      const formData = new FormData();
      formData.append('message', new Blob([JSON.stringify({ body: message.body, mentionedUserIds: message.mentionedUserIds })], { type: 'application/json' }));
      message.images.forEach((image) => formData.append('images', image));
      const path = directPersonId ? `/chat/private/${directPersonId}/messages` : `/workspaces/${id}/chat/messages`;
      return (await api.post<Message>(path, formData)).data;
    },
    onSuccess: () => {
      setBody(''); setMentionedUserIds([]); setMentionMatch(null);
      setSelectedImages([]); setImageError('');
      if (imageInputRef.current) imageInputRef.current.value = '';
      if (textareaRef.current) textareaRef.current.style.height = '44px';
      queryClient.invalidateQueries({ queryKey: directPersonId ? ['private-chat-messages', directPersonId] : ['workspace-chat-messages', id] });
      queryClient.invalidateQueries({ queryKey: ['chat-inbox'] });
    },
  });

  const members = membersQuery.data ?? [];
  const directContact = inboxQuery.data?.find((conversation) => conversation.type === 'PERSON' && conversation.participantId === directPersonId);
  const directPerson = directPersonId ? { id: directPersonId, name: directContact?.title ?? 'Conversation', role: directContact?.subtitle ?? '' } : null;
  const messages = useMemo(
    () => [...(messagesQuery.data?.items ?? [])].filter((message) => Boolean(message.body?.trim() || message.attachments?.length)).reverse(),
    [messagesQuery.data?.items],
  );
  const latestId = messages.at(-1)?.id;
  const mentionOptions = useMemo(() => members
    .filter((member) => member.id !== user?.userId)
    .filter((member) => !mentionMatch?.query || member.name.toLowerCase().includes(mentionMatch.query.toLowerCase()))
    .slice(0, 6), [members, mentionMatch?.query, user?.userId]);

  useEffect(() => {
    if (!messageSearch && timelineRef.current && latestId) timelineRef.current.scrollTop = timelineRef.current.scrollHeight;
  }, [latestId, messageSearch]);

  useEffect(() => {
    if (!messagesQuery.isSuccess || (!id && !directPersonId)) return;
    const readUrl = directPersonId
      ? `/chat/private/${directPersonId}/read`
      : `/workspaces/${id}/chat/read`;
    void api.post(readUrl).then(() => queryClient.invalidateQueries({ queryKey: ['chat-inbox'] })).catch(() => {});
  }, [id, directPersonId, latestId, messagesQuery.isSuccess, queryClient]);

  useEffect(() => {
    const urls = selectedImages.map((file) => URL.createObjectURL(file));
    setImagePreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [selectedImages]);

  useEffect(() => {
    if (!peopleOpen) return;
    function placeMenu() {
      const rect = peopleButtonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const viewportPadding = 12;
      const menuWidth = Math.min(288, Math.max(0, window.innerWidth - viewportPadding * 2));
      const menuHeight = peopleMenuRef.current?.getBoundingClientRect().height ?? 320;
      const left = Math.max(viewportPadding, Math.min(
        rect.right - menuWidth,
        window.innerWidth - menuWidth - viewportPadding,
      ));
      const below = rect.bottom + 8;
      const top = below + menuHeight <= window.innerHeight - viewportPadding
        ? below
        : Math.max(viewportPadding, rect.top - menuHeight - 8);
      setPeoplePosition({
        top,
        left,
        width: menuWidth,
      });
    }
    function closeOnOutsideClick(event: PointerEvent) {
      const target = event.target as Node;
      if (!peopleMenuRef.current?.contains(target) && !peopleButtonRef.current?.contains(target)) setPeopleOpen(false);
    }
    function closeOnEscape(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') setPeopleOpen(false);
    }
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', placeMenu);
    window.addEventListener('scroll', placeMenu, true);
    placeMenu();
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', placeMenu);
      window.removeEventListener('scroll', placeMenu, true);
    };
  }, [peopleOpen]);

  function changeBody(value: string, cursor: number) {
    setBody(value);
    setMentionMatch(getMentionMatch(value, cursor));
    setActiveMention(0);
    if (textareaRef.current) {
      textareaRef.current.style.height = '44px';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 112)}px`;
    }
    setMentionedUserIds((ids) => ids.filter((memberId) => {
      const member = members.find((candidate) => candidate.id === memberId);
      return Boolean(member && value.includes(`@${member.name}`));
    }));
  }

  function addImages(files: FileList | null) {
    if (!files?.length) return;
    const next = [...selectedImages, ...Array.from(files)];
    if (next.length > 4) setImageError('Attach up to four images per message.');
    else if (next.some((file) => file.size > 3 * 1024 * 1024)) setImageError('Each image must be 3 MB or smaller.');
    else {
      setSelectedImages(next);
      setImageError('');
    }
    if (imageInputRef.current) imageInputRef.current.value = '';
  }

  function insertMention(member: Member) {
    if (!mentionMatch) return;
    const name = member.name.trim();
    const next = `${body.slice(0, mentionMatch.start)}@${name} ${body.slice(mentionMatch.end)}`;
    const cursor = mentionMatch.start + name.length + 2;
    setBody(next);
    setMentionedUserIds((ids) => ids.includes(member.id) ? ids : [...ids, member.id]);
    setMentionMatch(null);
    requestAnimationFrame(() => { textareaRef.current?.focus(); textareaRef.current?.setSelectionRange(cursor, cursor); });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (mentionMatch && mentionOptions.length && event.key === 'ArrowDown') {
      event.preventDefault(); setActiveMention((index) => (index + 1) % mentionOptions.length);
    } else if (mentionMatch && mentionOptions.length && event.key === 'ArrowUp') {
      event.preventDefault(); setActiveMention((index) => (index - 1 + mentionOptions.length) % mentionOptions.length);
    } else if (mentionMatch && mentionOptions[activeMention] && event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault(); insertMention(mentionOptions[activeMention]);
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault(); sendCurrentMessage();
    } else if (event.key === 'Escape') setMentionMatch(null);
  }

  function sendCurrentMessage() {
    const text = body.trim();
    if ((!text && selectedImages.length === 0) || sendMutation.isPending) return;
    const validIds = mentionedUserIds.filter((memberId) => {
      const member = members.find((candidate) => candidate.id === memberId);
      return Boolean(member && text.includes(`@${member.name}`));
    });
    sendMutation.mutate({ body: text, mentionedUserIds: validIds, images: selectedImages });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    sendCurrentMessage();
  }

  return (
    <main className={`flex ${embedded ? 'h-full' : 'h-[calc(100dvh-6rem)]'} min-h-0 w-full flex-col overflow-hidden`}>
      <Link to="/chat" className={embedded ? "mb-1 inline-block shrink-0 px-3 pt-2 text-sm text-gray-500 hover:text-gray-900 md:hidden" : "mb-3 inline-block shrink-0 text-sm text-gray-500 hover:text-gray-900"}>← Chats</Link>
      <section className="relative isolate flex min-h-0 flex-1 flex-col rounded-lg border border-gray-200 bg-white">
        <header className="relative z-40 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            {directPerson && <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-800">{initials(directPerson.name)}</span>}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-gray-900">{directPerson ? directPerson.name : workspaceQuery.data?.businessName ?? 'Workspace group'}</p>
              <p className="truncate text-xs text-gray-500">{directPerson ? `Private conversation · ${workspaceQuery.data?.businessName ?? 'Client workspace'}` : 'Group conversation · Client and ScaleMint team'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { setSearchOpen((open) => !open); if (searchOpen) { setSearchDraft(''); setMessageSearch(''); } }} aria-label={searchOpen ? 'Close message search' : 'Search messages'} title="Search messages" className="grid h-9 w-9 place-items-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-900">
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="8.8" cy="8.8" r="5.8" /><path strokeLinecap="round" d="m13.2 13.2 4 4" /></svg>
            </button>
          {!directPersonId && <div>
            <button ref={peopleButtonRef} type="button" onClick={() => setPeopleOpen((open) => !open)} aria-expanded={peopleOpen} aria-haspopup="dialog" className="inline-flex items-center gap-2 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50">
              <svg viewBox="0 0 20 20" className="h-4 w-4 text-gray-500" fill="currentColor" aria-hidden="true"><path d="M7 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm6.5-.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM1.5 15.2c0-2.1 2.5-3.7 5.5-3.7s5.5 1.6 5.5 3.7v1.3h-11v-1.3Zm11.8-3.5c2.8.1 5.2 1.5 5.2 3.5v1.3h-4.5v-1.3c0-1.3-.5-2.5-1.5-3.5h.8Z" /></svg>
              <span>People</span><span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">{members.length}</span>
            </button>
            {peopleOpen && createPortal(
              <AnimatePresence>
                <motion.div ref={peopleMenuRef} role="dialog" aria-label="People in this chat" initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.16 }} style={{ position: 'fixed', top: peoplePosition.top, left: peoplePosition.left, zIndex: 10000, width: peoplePosition.width }} className="origin-top-left overflow-hidden rounded-lg border border-gray-200 bg-white shadow-xl">
                  <div className="border-b border-gray-100 px-4 py-3">
                    <p className="text-sm font-semibold text-gray-900">People in this chat</p>
                    <p className="mt-0.5 text-xs text-gray-500">Your client and assigned ScaleMint team</p>
                  </div>
                  <div className="max-h-72 overflow-y-auto p-1.5">
                    {members.map((member) => (
                      <div key={member.id} className="flex items-center gap-3 rounded-md px-2.5 py-2 hover:bg-gray-50">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700">{initials(member.name)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-gray-800">{member.name}{member.id === user?.userId ? ' (you)' : ''}</span>
                          <span className="block text-xs text-gray-500">{member.roleName || roleLabel(member.role)}</span>
                        </span>
                      </div>
                    ))}
                    {members.length === 0 && <p className="px-3 py-4 text-sm text-gray-500">No participants found.</p>}
                  </div>
                </motion.div>
              </AnimatePresence>,
              document.body,
            )}
          </div>}
          </div>
          {searchOpen && <form onSubmit={(event) => { event.preventDefault(); setMessageSearch(searchDraft.trim()); }} className="order-3 flex basis-full items-center gap-2">
            <input autoFocus maxLength={200} value={searchDraft} onChange={(event) => setSearchDraft(event.target.value)} placeholder="Search messages in this conversation" aria-label="Search messages in this conversation" className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-gray-400 focus:bg-white" />
            <button type="submit" disabled={!searchDraft.trim()} className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40">Search</button>
            {messageSearch && <button type="button" onClick={() => { setSearchDraft(''); setMessageSearch(''); }} className="rounded-lg px-2 py-2 text-xs font-medium text-gray-500 hover:bg-gray-100">Clear</button>}
          </form>}
        </header>

        <div ref={timelineRef} className="relative z-0 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto bg-gray-50 px-4 py-5 sm:px-8 sm:py-6" aria-live="polite" aria-label="Conversation">
          {messagesQuery.isPending && <p className="m-auto text-sm text-gray-500">Loading your conversation…</p>}
          {messagesQuery.isError && (
            <div role="alert" className="m-auto max-w-sm rounded-lg border border-red-200 bg-white p-4 text-center">
              <p className="text-sm font-medium text-red-900">We couldn’t load the conversation.</p>
              <p className="mt-1 text-xs text-red-700">{apiError(messagesQuery.error)}</p>
              <button type="button" onClick={() => void messagesQuery.refetch()} className="mt-3 text-sm font-semibold text-[#0b1930] underline">Try again</button>
            </div>
          )}
          {messageSearch && messagesQuery.isSuccess && <p className="-mb-3 text-center text-[11px] text-gray-500">{messagesQuery.data?.total ?? 0} matching {messagesQuery.data?.total === 1 ? 'message' : 'messages'}</p>}
          {!messagesQuery.isPending && !messagesQuery.isError && messages.length === 0 && (
              <div className="m-auto max-w-sm text-center">
              <p className="text-sm font-medium text-gray-700">{messageSearch ? 'No matching messages' : 'No messages yet'}</p>
              <p className="mt-1 text-sm leading-6 text-gray-500">{messageSearch ? 'Try another word or phrase.' : directPerson ? `Send a message to start your private conversation with ${directPerson.name}.` : 'Send a message to start a conversation with your ScaleMint team.'}</p>
            </div>
          )}
          {messages.map((message, index) => {
            const own = message.authorId === user?.userId;
            const previous = messages[index - 1];
            const showAuthor = !previous || previous.authorId !== message.authorId;
            return (
              <motion.div key={message.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className={showAuthor ? '' : '-mt-4'}>
                <article className={`flex w-full min-w-0 items-end gap-2 ${own ? 'justify-start' : 'flex-row-reverse justify-start'}`}>
                  {!own && <span className={`mb-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gray-100 text-[9px] font-bold text-gray-600 ${showAuthor ? '' : 'invisible'}`}>{initials(message.authorName)}</span>}
                  <div className={`flex min-w-0 max-w-[82%] flex-col ${own ? 'items-start' : 'items-end'}`}>
                    {showAuthor && <p className={`mb-1 px-1 text-[11px] font-medium text-gray-600 ${own ? '' : 'text-right'}`}>{message.authorName}</p>}
                    <div className={`flex max-w-full items-end gap-1.5 ${own ? '' : 'flex-row-reverse'}`}>
                      <div className={`min-w-0 max-w-[min(72vw,34rem)] rounded-2xl px-3.5 py-2.5 text-sm leading-5 shadow-sm ${own ? 'rounded-bl-md bg-[#d9fdd3] text-gray-900' : 'rounded-br-md bg-white text-gray-800 ring-1 ring-gray-100'}`}>
                        {message.body?.trim() && <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body.trim()}</p>}
                        {(message.attachments ?? []).length > 0 && <div className={`mt-1 grid gap-2 ${message.attachments.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>{message.attachments.map((attachment) => <ChatImage key={attachment.id} attachment={attachment} />)}</div>}
                      </div>
                      <time className="shrink-0 self-end pb-0.5 text-[10px] text-gray-400" dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</time>
                    </div>
                  </div>
                </article>
              </motion.div>
            );
          })}
        </div>

        <form onSubmit={submit} className="relative z-0 shrink-0 border-t border-gray-100 bg-[#f0f2f5] p-2.5 sm:px-4 sm:py-3">
          {membersQuery.isError && <p className="mb-2 text-xs text-amber-800">Team members aren’t available right now. You can still send a message.</p>}
          {imageError && <p role="alert" className="mb-2 text-xs text-red-700">{imageError}</p>}
          {sendMutation.isError && <p role="alert" className="mb-2 text-xs text-red-700">Message not sent. {apiError(sendMutation.error)}</p>}
          {selectedImages.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {selectedImages.map((image, index) => (
                <div key={`${image.name}-${image.lastModified}-${index}`} className="relative h-16 w-16 overflow-hidden rounded-md border border-gray-200 bg-gray-50">
                  <img src={imagePreviews[index]} alt={`Selected image ${index + 1}`} className="h-full w-full object-cover" />
                  <button type="button" onClick={() => setSelectedImages((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`Remove ${image.name}`} className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-gray-900/80 text-xs text-white">×</button>
                </div>
              ))}
            </div>
          )}
          <div className="relative flex items-end gap-2 rounded-2xl border border-gray-300 bg-white p-1.5 transition focus-within:border-gray-500 focus-within:ring-2 focus-within:ring-gray-100">
            {!directPersonId && mentionMatch && mentionOptions.length > 0 && (
              <div role="listbox" aria-label="Mention a teammate" className="absolute bottom-full left-2 z-10 mb-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-lg border border-gray-200 bg-white p-1.5 shadow-lg">
                <p className="px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400">People in this workspace</p>
                {mentionOptions.map((member, index) => <button key={member.id} type="button" role="option" aria-selected={index === activeMention} onMouseDown={(event) => event.preventDefault()} onClick={() => insertMention(member)} className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left ${index === activeMention ? 'bg-gray-100' : 'hover:bg-gray-50'}`}><span className="grid h-8 w-8 place-items-center rounded-full bg-gray-100 text-[10px] font-bold text-gray-600">{initials(member.name)}</span><span className="truncate text-sm font-medium text-gray-800">{member.name}</span></button>)}
              </div>
            )}
            <input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(event) => addImages(event.currentTarget.files)} />
            <button type="button" onClick={() => imageInputRef.current?.click()} aria-label="Attach images" title="Attach images" className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-gray-500 transition hover:bg-gray-100 hover:text-gray-800">
              <svg viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="m7.8 10.8 5.1-5.1a2.5 2.5 0 0 1 3.5 3.5l-7.1 7.1a4 4 0 0 1-5.7-5.7l7.1-7.1" /></svg>
            </button>
            <label htmlFor="chat-message" className="sr-only">Write a message</label>
            <textarea ref={textareaRef} id="chat-message" value={body} onChange={(event) => changeBody(event.target.value, event.target.selectionStart)} onKeyDown={handleKeyDown} maxLength={5000} rows={1} placeholder={directPersonId ? 'Message privately' : 'Message the group · Type @ to mention someone'} className="max-h-28 min-h-11 flex-1 resize-none rounded-xl bg-transparent px-3 py-2.5 text-sm leading-6 text-gray-800 outline-none placeholder:text-gray-400" />
            <button type="submit" disabled={(!body.trim() && selectedImages.length === 0) || sendMutation.isPending} aria-label={sendMutation.isPending ? 'Sending message' : 'Send message'} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gray-900 text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-40">
              {sendMutation.isPending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M2.4 2.7a.75.75 0 0 1 .82-.13l14 6.5a1 1 0 0 1 0 1.82l-14 6.5a.75.75 0 0 1-1.05-.9l1.7-5.9 7.15-.85-7.15-.84-1.7-5.9a.75.75 0 0 1 .23-.8Z" /></svg>}
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
