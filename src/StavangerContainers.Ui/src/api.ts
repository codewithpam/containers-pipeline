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
  lidAlertReason: string;
}

export interface ContainerSnapshot {
  snapshotBatchId: number | string;
  readingDate: string | null;
  fillheightRaw: number | null;
  temperatureRaw: number | null;
  counterRaw: number | null;
}
const BASE_URL = import.meta.env.BASE_URL || '/';
const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
const DEMO_MODE =
  import.meta.env.VITE_DEMO_MODE === 'true' ||
  (import.meta.env.PROD && !import.meta.env.VITE_API_BASE_URL);
  
async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request failed (${res.status}) for ${url}`);
  return res.json() as Promise<T>;
}

export async function fetchContainers(params?: {
  fraction?: string;
  status?: string;
}): Promise<ContainerPin[]> {
  if (DEMO_MODE) {
    const rows = await fetchJson<ContainerPin[]>(`${BASE_URL}demo-data/containers.json`);
    return rows.filter((c) => {
      if (params?.fraction && c.fraction !== params.fraction) return false;
      if (params?.status && c.fillStatus !== params.status) return false;
      return true;
    });
  }

  const qs = new URLSearchParams();
  if (params?.fraction) qs.set('fraction', params.fraction);
  if (params?.status) qs.set('status', params.status);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return fetchJson<ContainerPin[]>(`${API_BASE}/api/containers${suffix}`);
}

export async function fetchAlerts(includeStale = false): Promise<ContainerAlert[]> {
  if (DEMO_MODE) {
    const rows = await fetchJson<ContainerAlert[]>(`${BASE_URL}demo-data/alerts.json`);
    return includeStale ? rows : rows.filter((a) => a.fillStatus !== 'stale_offline');
  }
  return fetchJson<ContainerAlert[]>(`${API_BASE}/api/alerts?includeStale=${includeStale}`);
}

export async function fetchContainerHistory(containerNumber: string): Promise<ContainerSnapshot[]> {
  if (DEMO_MODE) {
    const map = await fetchJson<Record<string, ContainerSnapshot[]>>(
      `${BASE_URL}demo-data/history.json`
    );
    return map[containerNumber] ?? [];
  }
  return fetchJson<ContainerSnapshot[]>(
    `${API_BASE}/api/containers/${encodeURIComponent(containerNumber)}/history`
  );
}