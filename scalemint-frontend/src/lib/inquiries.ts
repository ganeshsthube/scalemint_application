export const INQUIRIES_PATH = '/inquiries';
export const INQUIRIES_QUERY_KEY = ['website-inquiries'] as const;

export const INQUIRY_SERVICES = {
  'Paid Ads': 'Paid Ads',
  'Website Design': 'Website Design',
  'Google Presence': 'Google Presence, SEO, GEO & AEO',
  'IT Services': 'IT Services',
} as const;

export type InquiryService = keyof typeof INQUIRY_SERVICES;

export interface WebsiteInquiry {
  id: string;
  name: string;
  email: string;
  business: string;
  phone: string | null;
  service: InquiryService;
  message: string | null;
  createdAt: string;
}
