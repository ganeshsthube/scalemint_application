import { api } from './api';
import type { LeadSourceOption } from '../types/lead';

const fallbackSources: LeadSourceOption[] = [
  { value: 'META', label: 'Meta instant form' },
  { value: 'GOOGLE', label: 'Google' },
  { value: 'WEBSITE', label: 'Website' },
  { value: 'MANUAL', label: 'Manual' },
];

function isSourceOption(value: unknown): value is LeadSourceOption {
  if (typeof value !== 'object' || value === null) return false;
  const option = value as Record<string, unknown>;
  return typeof option.value === 'string' && typeof option.label === 'string';
}

function sourceOptionsFrom(payload: unknown): LeadSourceOption[] | null {
  if (Array.isArray(payload)) return payload.filter(isSourceOption);
  if (typeof payload !== 'object' || payload === null) return null;

  const response = payload as Record<string, unknown>;
  for (const key of ['items', 'content', 'sources', 'data']) {
    const value = response[key];
    if (Array.isArray(value)) return value.filter(isSourceOption);
  }
  return null;
}

export async function fetchLeadSources(): Promise<LeadSourceOption[]> {
  try {
    const response = await api.get<unknown>('/lead-sources');
    const options = sourceOptionsFrom(response.data);
    return options?.length ? options : fallbackSources;
  } catch {
    // Source choices are small and stable enough to keep lead entry usable during
    // a temporary API outage; the backend remains the source of truth when available.
    return fallbackSources;
  }
}
