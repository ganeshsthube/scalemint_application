export interface ClientIntakeForm {
  id: string;
  workspaceId: string;

  legalBusinessName: string | null;
  dbaName: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  businessHours: string | null;
  servicesOffered: string | null;
  serviceArea: string | null;
  licenseNumbers: string | null;

  brandColors: string | null;
  tagline: string | null;

  aboutUsContent: string | null;
  testimonials: string | null;
  ctaPreference: string | null;
  domainName: string | null;
  existingSiteUrl: string | null;
  mediaFolderLink: string | null;

  gbpExistingListing: boolean;
  gbpCategory: string | null;
  gbpDescription: string | null;

  domainAccessStatus: string | null;
  domainAccessNotes: string | null;
  gbpAccessStatus: string | null;
  gbpAccessNotes: string | null;
  publicBusinessName?: string | null;
  timeZone?: string | null;
  languages?: string | null;
  approvalContact?: string | null;
  businessModel?: string | null;
  publicAddress?: string | null;
  priorityService?: string | null;
  idealCustomer?: string | null;
  excludedJobs?: string | null;
  capacity?: string | null;
  leadExamples?: string | null;
  buyingReasons?: string | null;
  bookingUrl?: string | null;
  sitePreservation?: string | null;
  publicationRestrictions?: string | null;
  mapsUrl?: string | null;
  verificationStatus?: string | null;
  holidayHours?: string | null;
  listingIssues?: string | null;
  customerQuestions?: string | null;
  searchConsoleUrl?: string | null;
  campaignOffer?: string | null;
  targetAreas?: string | null;
  excludedAreas?: string | null;
  adBudget?: string | null;
  leadDestination?: string | null;
  qualificationQuestions?: string | null;
  leadRecipient?: string | null;
  backupRecipient?: string | null;
  responseWindow?: string | null;
  qualifiedDefinition?: string | null;
  bookedDefinition?: string | null;
  wonDefinition?: string | null;
  hostingProvider?: string | null;
  hostingAccessStatus?: string | null;
  metaAccessStatus?: string | null;
  searchConsoleAccessStatus?: string | null;
  analyticsAccessStatus?: string | null;
  sheetAccessStatus?: string | null;
  websiteStatus?: string | null;
  googleStatus?: string | null;
  adsStatus?: string | null;
  discoveryStatus?: string | null;
  businessStatus?: string | null;
  leadTestStatus?: string | null;
  websiteScope?: string | null;
  googleScope?: string | null;
  adsScope?: string | null;
  missingRequiredInformation: string[];
  readyForClientInfoCompletion: boolean;
}

export type UpdateClientIntakeFormInput = Partial<
  Omit<ClientIntakeForm, 'id' | 'workspaceId' | 'missingRequiredInformation' | 'readyForClientInfoCompletion'>
>;
