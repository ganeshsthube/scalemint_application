import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type CollectionPage } from '../lib/api';
import { INQUIRIES_PATH, INQUIRIES_QUERY_KEY, INQUIRY_SERVICES, type WebsiteInquiry } from '../lib/inquiries';
const control = 'min-h-10 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm';
const action = 'rounded-md border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-40';

export function InquiriesPage() {
  const [search, setSearch] = useState('');
  const [q, setQuery] = useState('');
  const [service, setService] = useState('');
  const [sort, setSort] = useState('createdAt,desc');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: [...INQUIRIES_QUERY_KEY, q, service, sort, page, size],
    queryFn: async ({ signal }) => {
      const result = await api.get<CollectionPage<WebsiteInquiry>>(INQUIRIES_PATH, {
        signal,
        params: { q, sort, page, size, 'filter.service': service || undefined },
      });
      return result.data;
    },
  });

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">Website inquiries</h1>
        <p className="mt-1 text-sm text-gray-600">Contact details and project information submitted on the public website.</p>
      </div>
      <form
        className="grid gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr]"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery(search.trim());
          setPage(0);
        }}
      >
        <label className="block space-y-1 text-sm">
          <span>Search inquiries</span>
          <span className="flex gap-2">
            <input className={control} value={search} onChange={(event) => setSearch(event.target.value)} maxLength={254} placeholder="Name, business, email or message" />
            <button className={action}>Search</button>
          </span>
        </label>
        <label className="block space-y-1 text-sm">Service
          <select className={control} value={service} onChange={(event) => { setService(event.target.value); setPage(0); }}>
            <option value="">All services</option>
            {Object.entries(INQUIRY_SERVICES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="block space-y-1 text-sm">Sort by
          <select className={control} value={sort} onChange={(event) => { setSort(event.target.value); setPage(0); }}>
            <option value="createdAt,desc">Newest first</option>
            <option value="createdAt,asc">Oldest first</option>
            <option value="name,asc">Name A–Z</option>
            <option value="business,asc">Business A–Z</option>
            <option value="service,asc">Service A–Z</option>
          </select>
        </label>
        <label className="block space-y-1 text-sm">Per page
          <select className={control} value={size} onChange={(event) => { setSize(Number(event.target.value)); setPage(0); }}>
            {[10, 25, 50, 100].map((count) => <option key={count}>{count}</option>)}
          </select>
        </label>
      </form>

      {isPending && <p role="status">Loading inquiries…</p>}
      {isError && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p>Couldn’t load inquiries.</p>
          <button type="button" className={action} onClick={() => void refetch()}>Retry</button>
        </div>
      )}
      {data && (
        <>
          <p className="text-sm text-gray-600" aria-live="polite">{data.total} {data.total === 1 ? 'inquiry' : 'inquiries'}</p>
          {data.items.length === 0 && <p className="text-sm text-gray-600">No inquiries on this page.</p>}
          <ul className="grid gap-4">
            {data.items.map((inquiry) => (
              <li key={inquiry.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-3 border-b border-gray-100 px-4 py-4 sm:px-5">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-gray-900 wrap-anywhere">{inquiry.name}</h2>
                    <p className="mt-0.5 text-sm text-gray-600 wrap-anywhere">{inquiry.business}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">{INQUIRY_SERVICES[inquiry.service] ?? inquiry.service}</span>
                    <time className="text-xs text-gray-600" dateTime={inquiry.createdAt}>
                      {new Date(inquiry.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                    </time>
                  </div>
                </div>
                <dl className="grid gap-x-5 gap-y-3 px-4 py-4 text-sm sm:grid-cols-2 sm:px-5">
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-gray-600">Email</dt>
                    <dd className="mt-1 wrap-anywhere">
                      <a className="font-medium text-emerald-800 underline-offset-2 hover:underline" href={`mailto:${encodeURIComponent(inquiry.email)}`}>{inquiry.email}</a>
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs font-semibold text-gray-600">Phone</dt>
                    <dd className="mt-1 wrap-anywhere">{inquiry.phone || 'Not provided'}</dd>
                  </div>
                  <div className="min-w-0 rounded-md bg-gray-50 px-3.5 py-3 sm:col-span-2">
                    <dt className="text-xs font-semibold text-gray-600">Project details</dt>
                    <dd className="mt-1 whitespace-pre-wrap leading-relaxed wrap-anywhere">{inquiry.message || 'No project details provided.'}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          <nav className="flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Inquiry pages">
            <button type="button" className={action} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>{data.totalPages ? `Page ${page + 1} of ${data.totalPages}` : 'No pages'}</span>
            <button type="button" className={action} disabled={page + 1 >= data.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </nav>
        </>
      )}
    </section>
  );
}
