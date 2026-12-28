const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5114';

export interface ContainerPin {
  containerNumber: string;
  fraction: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  fillPercent: number | null;
  fillStatus: string | null;
  readingDate: string | null;
}

export interface ContainerAlert extends ContainerPin {
  temperatureRaw: number | null;
  lidAlertFlag: number;
  lidAlertReason: string | null;
}

export interface ContainerSnapshot {
  snapshotBatchId: string;
  containerNumber: string;
  fraction: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  counterRaw: number | null;
  fillheightRaw: number | null;
  temperatureRaw: number | null;
  sourceDateRaw: string | null;
  readingDate: string | null;
  ingestedAtUtc: string;
}

export async function fetchContainers(filters?: { fraction?: string; status?: string }) {
  const params = new URLSearchParams();
  if (filters?.fraction) params.set('fraction', filters.fraction);
  if (filters?.status) params.set('status', filters.status);
  const qs = params.toString();
  const res = await fetch(`${API_BASE}/api/containers${qs ? `?${qs}` : ''}`);
  if (!res.ok) throw new Error(`Containers request failed: ${res.status}`);
  return (await res.json()) as ContainerPin[];
}

export async function fetchAlerts(includeStale = false) {
  const res = await fetch(`${API_BASE}/api/alerts?includeStale=${includeStale}`);
  if (!res.ok) throw new Error(`Alerts request failed: ${res.status}`);
  return (await res.json()) as ContainerAlert[];
}

export async function fetchContainerHistory(containerNumber: string) {
  const res = await fetch(`${API_BASE}/api/containers/${encodeURIComponent(containerNumber)}/history`);
  if (!res.ok) throw new Error(`History request failed: ${res.status}`);
  return (await res.json()) as ContainerSnapshot[];
}