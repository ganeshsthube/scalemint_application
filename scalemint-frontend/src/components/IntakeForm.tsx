import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { ClientIntakeForm, UpdateClientIntakeFormInput } from '../types/intakeForm';

async function fetchIntakeForm(workspaceId: string): Promise<ClientIntakeForm> {
  const response = await api.get(`/workspaces/${workspaceId}/intake-form`);
  return response.data;
}

async function updateIntakeForm(workspaceId: string, input: UpdateClientIntakeFormInput): Promise<ClientIntakeForm> {
  const response = await api.patch(`/workspaces/${workspaceId}/intake-form`, input);
  return response.data;
}

const emptyForm: UpdateClientIntakeFormInput = {
  legalBusinessName: '',
  dbaName: '',
  address: '',
  phone: '',
  email: '',
  businessHours: '',
  servicesOffered: '',
  serviceArea: '',
  licenseNumbers: '',
  brandColors: '',
  tagline: '',
  aboutUsContent: '',
  testimonials: '',
  ctaPreference: '',
  domainName: '',
  existingSiteUrl: '',
  mediaFolderLink: '',
  gbpExistingListing: false,
  gbpCategory: '',
  gbpDescription: '',
  domainAccessStatus: '',
  domainAccessNotes: '',
  gbpAccessStatus: '',
  gbpAccessNotes: '',
  websiteScope: 'Included',
  googleScope: 'Included',
  adsScope: 'Included',
};

function Field({
  label,
  value,
  onChange,
  placeholder,
  textarea,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  textarea?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-700">{label}</label>
      {textarea ? (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={3}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
        />
      )}
    </div>
  );
}

const readiness = ['Not started', 'Waiting on client', 'In progress', 'Ready'];
const accessStages = ['Not requested', 'Requested', 'Granted', 'Verified', 'Not applicable'];
const scopeOptions = ['Included', 'Out of scope'];
type TextKey = Exclude<keyof UpdateClientIntakeFormInput, 'gbpExistingListing'>;

function safeWebUrl(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function Choice({ label, value, options, onChange }: {
  label: string; value: string; options: string[]; onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1 text-xs font-medium text-gray-700">
      {label}
      <select className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm" value={value} onChange={e => onChange(e.target.value)}>
        <option value="">Select…</option>
        {value && !options.includes(value) && <option value={value}>{value}</option>}
        {options.map(option => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}

function Section({ title, status, children, initiallyOpen = false }: {
  title: string; status?: string | null; children: ReactNode; initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details className="mb-4 rounded-xl border border-gray-200 bg-white" open={open}
      onToggle={e => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer p-4 text-sm font-semibold text-gray-900">
        {title}{status && <span className="ml-3 rounded-full bg-teal-50 px-2 py-1 text-xs text-teal-900">{status}</span>}
      </summary>
      <div className="space-y-3 border-t border-gray-100 p-4">{children}</div>
    </details>
  );
}

export function IntakeForm({ workspaceId }: { workspaceId: string }) {
  return <WorkspaceIntakeForm key={workspaceId} workspaceId={workspaceId} />;
}

function WorkspaceIntakeForm({ workspaceId }: { workspaceId: string }) {
  const queryClient = useQueryClient();
  const [changes, setChanges] = useState<UpdateClientIntakeFormInput>({});

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['intake-form', workspaceId],
    queryFn: () => fetchIntakeForm(workspaceId),
  });

  const form = { ...emptyForm, ...data, ...changes };
  const missingRequiredInformation = data?.missingRequiredInformation ?? [];

  const saveMutation = useMutation({
    mutationFn: (patch: UpdateClientIntakeFormInput) => updateIntakeForm(workspaceId, patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(['intake-form', workspaceId], updated);
      setChanges({});
    },
  });

  function set<K extends keyof UpdateClientIntakeFormInput>(key: K, value: UpdateClientIntakeFormInput[K]) {
    setChanges((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (Object.keys(changes).length) saveMutation.mutate(changes);
  }

  function field(key: TextKey, label: string, textarea = false, placeholder?: string) {
    return <Field label={label} value={form[key] ?? ''} onChange={value => set(key, value)} textarea={textarea} placeholder={placeholder} />;
  }

  function choice(key: TextKey, label: string, options: string[]) {
    return <Choice label={label} value={form[key] ?? ''} options={options} onChange={value => set(key, value)} />;
  }

  if (isLoading) return <p className="text-sm text-gray-500">Loading...</p>;
  if (isError) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <p className="mb-2">Couldn't load this form. Check your connection and try again.</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={saveMutation.isPending}>
        <section
          aria-live="polite"
          className={`mb-4 rounded-lg border p-4 ${missingRequiredInformation.length === 0 ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}
        >
          <h3 className="text-sm font-semibold text-gray-900">
            {missingRequiredInformation.length === 0 ? 'Client brief is ready to complete' : 'Client brief progress'}
          </h3>
          {missingRequiredInformation.length === 0 ? (
            <p className="mt-1 text-sm text-gray-700">The saved brief has the core details needed to start the website and Google presence work.</p>
          ) : (
            <>
              <p className="mt-1 text-sm text-gray-700">
                {missingRequiredInformation.length} required {missingRequiredInformation.length === 1 ? 'detail is' : 'details are'} still needed before this checklist step can be completed.
              </p>
              <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm text-gray-700 sm:grid-cols-2">
                {missingRequiredInformation.map((label) => <li key={label}>• {label}</li>)}
              </ul>
            </>
          )}
          {Object.keys(changes).length > 0 && <p className="mt-2 text-xs text-gray-600">Save your changes to refresh this completion check.</p>}
          {saveMutation.isError && <p role="alert" className="mt-2 text-sm text-red-700">The intake could not be saved. Your changes are still here.</p>}
        </section>
        <p className="mb-4 text-xs text-gray-600">Section progress is a team note. The checklist completion check below is based on saved required details.</p>
        <Section title="Business profile and scope" status={form.businessStatus} initiallyOpen>
          <p className="text-sm text-gray-600">Enter business facts once. Select the services included in this engagement.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {choice('websiteScope', 'Website', scopeOptions)}
            {choice('googleScope', 'Google presence', scopeOptions)}
            {choice('adsScope', 'Paid Meta ads', scopeOptions)}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {field('publicBusinessName', 'Public business name')}
            {field('legalBusinessName', 'Legal business name')}
            {field('dbaName', 'Registered trading name (DBA), if different')}
            {field('approvalContact', 'Approver name and work contact')}
            {field('phone', 'Public phone (with country code)')}
            {field('email', 'Public email')}
            {field('businessHours', 'Public business hours')}
            {field('timeZone', 'Time zone', false, 'e.g. America/Toronto')}
            {field('languages', 'Languages served')}
            {field('serviceArea', 'Service areas', false, 'Cities, postcodes or ZIP codes')}
            {field('licenseNumbers', 'Relevant licences or credentials')}
            {choice('businessModel', 'Where do you serve customers?', ['Storefront', 'Service-area business', 'Hybrid', 'Online only'])}
            {['Storefront', 'Hybrid'].includes(form.businessModel ?? '') &&
              field('publicAddress', 'Customer-facing address approved for publication')}
          </div>
          {field('servicesOffered', 'Services offered', true)}
          {choice('businessStatus', 'Business profile readiness', readiness)}
        </Section>

        <Section title="Business discovery · kickoff call" status={form.discoveryStatus}>
          <p className="text-sm text-gray-600">ScaleMint records the answers with the client during kickoff.</p>
          {field('priorityService', 'Which service should we promote first?')}
          {field('idealCustomer', 'Who usually buys this service?', true)}
          {field('buyingReasons', 'Why do customers choose you? What questions or objections come up?', true)}
          {field('excludedJobs', 'Which jobs, customers or areas should we avoid?', true)}
          {field('capacity', 'How many new jobs can you handle, and when?')}
          {field('leadExamples', 'Examples of a good, poor and recently won lead (remove identifying details)', true)}
          {choice('discoveryStatus', 'Discovery readiness', readiness)}
        </Section>

        <Section title="Client media" initiallyOpen>
          <p className="text-sm font-medium text-gray-800">Upload approved media to the client’s Google Drive folder, then paste the folder link below.</p>
          <p className="text-xs text-gray-600">Include: logo files (preferably transparent PNG or SVG), brand assets, team and office photos, service or product photos, before-and-after examples, and approved short videos. Use clear filenames and folders such as Logos, Team, Services, and Videos. Only include material approved for public marketing; do not upload customer personal information, account credentials, or private documents.</p>
          {field('mediaFolderLink', 'Google Drive folder link for approved images and videos', false, 'Paste the shared Google Drive folder link')}
          {safeWebUrl(form.mediaFolderLink) && <a href={safeWebUrl(form.mediaFolderLink)!} target="_blank" rel="noopener noreferrer"
            className="inline-flex rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Open Google Drive folder</a>}
          <p className="text-xs text-gray-500">Give the assigned ScaleMint team access to the folder in Google Drive. The link is saved with this client brief.</p>
        </Section>

        {form.websiteScope !== 'Out of scope' && (
          <Section title="Website brief and assets" status={form.websiteStatus}>
            <p className="text-sm text-gray-600">Share facts and approved materials. ScaleMint drafts the copy for approval.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {field('brandColors', 'Brand colors')}
              {field('tagline', 'Tagline')}
              {field('domainName', 'Domain name')}
              {field('existingSiteUrl', 'Existing website URL')}
              {field('ctaPreference', 'Main visitor action', false, 'Request a quote, call, or book')}
              {field('bookingUrl', 'Booking link, if applicable')}
            </div>
            {field('aboutUsContent', 'Business story and facts to include', true)}
            {field('testimonials', 'Reviews or case studies approved for publication', true)}
            {field('sitePreservation', 'Pages, links or features to preserve from the old site', true)}
            {field('publicationRestrictions', 'Claims requiring approval, disclaimers or material to keep private', true)}
            {choice('websiteStatus', 'Website brief readiness', readiness)}
          </Section>
        )}

        {form.googleScope !== 'Out of scope' && (
          <Section title="Google presence brief" status={form.googleStatus}>
            {field('address', 'Private business or verification address (internal only)')}
            {form.businessModel === 'Service-area business' && <p className="text-sm text-gray-600">Use the public service areas from the business profile. Keep the verification address private.</p>}
            {form.businessModel === 'Online only' ? (
              <p className="text-sm text-gray-600">Focus on the website and Search Console. Google Business Profile generally requires in-person customer contact.</p>
            ) : (
              <>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={!!form.gbpExistingListing} onChange={e => set('gbpExistingListing', e.target.checked)} />
                  A Google Business Profile already exists
                </label>
                {form.gbpExistingListing && field('mapsUrl', 'Existing Google Maps listing URL')}
                {choice('verificationStatus', 'Profile verification', ['Unknown', 'Unverified', 'In progress', 'Verified'])}
                {field('holidayHours', 'Holiday hours or temporary closures')}
                {field('listingIssues', 'Duplicate listings, suspensions or ownership issues', true)}
                {field('gbpCategory', 'Proposed profile category')}
                {field('gbpDescription', 'Draft profile description', true)}
              </>
            )}
            {field('searchConsoleUrl', 'Existing Search Console property, if known')}
            {field('customerQuestions', 'Real customer questions and evidence for published claims', true)}
            {choice('googleStatus', 'Google brief readiness', readiness)}
          </Section>
        )}

        {form.adsScope !== 'Out of scope' && (
          <Section title="Paid Meta ads and lead handling" status={form.adsStatus}>
            {field('campaignOffer', 'Campaign offer')}
            <div className="grid gap-3 sm:grid-cols-2">
              {field('targetAreas', 'Target areas')}
              {field('excludedAreas', 'Excluded areas')}
              {field('adBudget', 'Approved ad budget, currency and period', false, 'e.g. CAD 1,500/month')}
              {choice('leadDestination', 'Lead destination', ['Meta Instant Form', 'Website form', 'Both'])}
              {field('leadRecipient', 'Primary lead recipient and alert email')}
              {field('backupRecipient', 'Backup lead recipient and alert email')}
              {field('responseWindow', 'Expected response time and coverage hours')}
            </div>
            {field('qualificationQuestions', 'Questions to ask on the lead form', true)}
            {field('qualifiedDefinition', 'What counts as Qualified?')}
            {field('bookedDefinition', 'What counts as Booked?')}
            {field('wonDefinition', 'What counts as Won?')}
            {choice('leadTestStatus', 'Test lead received and opened by the assigned recipient', ['Not tested', 'Needs attention', 'Verified'])}
            {choice('adsStatus', 'Ads brief readiness', readiness)}
            <p className="text-xs text-gray-600">Lead contacts and statuses here document the agreed workflow. Configure live delivery and check it with a test lead before launch.</p>
          </Section>
        )}

        <Section title="Access and verification">
          <p className="text-sm text-gray-600">Send invitations through each platform. Record their status here. Keep passwords and verification codes out of this form.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {form.websiteScope !== 'Out of scope' && <>
              {field('hostingProvider', 'Domain registrar and hosting provider')}
              {choice('domainAccessStatus', 'Domain access', accessStages)}
              {choice('hostingAccessStatus', 'Hosting access', accessStages)}
              {field('domainAccessNotes', 'Domain access notes', true)}
            </>}
            {form.googleScope !== 'Out of scope' && <>
              {form.businessModel !== 'Online only' && choice('gbpAccessStatus', 'Google Business Profile Manager invitation', accessStages)}
              {form.businessModel !== 'Online only' && field('gbpAccessNotes', 'Google profile access notes', true)}
              {choice('searchConsoleAccessStatus', 'Search Console access', accessStages)}
              {choice('analyticsAccessStatus', 'GA4 access', accessStages)}
            </>}
            {form.adsScope !== 'Out of scope' && <>
              {choice('metaAccessStatus', 'Meta partner access', accessStages)}
              {form.leadDestination !== 'Website form' && choice('sheetAccessStatus', 'Lead spreadsheet Viewer access', accessStages)}
            </>}
          </div>
        </Section>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!Object.keys(changes).length}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {saveMutation.isPending ? 'Saving…' : 'Save intake'}
          </button>
          {saveMutation.isSuccess && !Object.keys(changes).length && <span role="status" className="text-sm text-green-700">Saved.</span>}
          {saveMutation.isError && <span role="alert" className="text-sm text-red-700">The intake could not be saved. Your changes are still here.</span>}
        </div>
      </fieldset>
    </form>
  );
}
