import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import type { ContainerAlert, ContainerPin, ContainerSnapshot } from './api';
import { fetchAlerts, fetchContainerHistory, fetchContainers } from './api';

type Lang = 'en' | 'no';

const STATUS_LABELS: Record<string, Record<Lang, string>> = {
  overflow_risk: { en: 'Overflow risk', no: 'Overfyllingsfare' },
  high: { en: 'High', no: 'Høy' },
  medium: { en: 'Medium', no: 'Middels' },
  low: { en: 'Low', no: 'Lav' },
  zero_unverified: { en: 'Empty / No live sensor', no: 'Tom / uten aktiv måler' },
  stale_offline: { en: 'Stale / Offline', no: 'Utdatert / frakoblet' },
};

const STATUS_COLORS: Record<string, string> = {
  overflow_risk: '#dc2626',
  high: '#ea580c',
  medium: '#eab308',
  low: '#16a34a',
  zero_unverified: '#0284c7',
  stale_offline: '#6b7280',
};

const COPY: Record<
  Lang,
  {
    searchPlaceholder: string;
    findNearest: string;
    searchingAddress: string;
    noExactMatch: string;
    allStatuses: string;
    allFractions: string;
    shown: string;
    searchedAddress: string;
    nearestTo: string;
    clear: string;
    sharedPointNote: string;
    selectedPrefix: string;
    close: string;
    noAddress: string;
    historyCaveat: string;
    loadingHistory: string;
    failedHistory: string;
    batch: string;
    alertsTitle: string;
    includeStale: string;
    inspect: string;
    fillZeroNote: string;
    statusLabel: string;
    readingLabel: string;
    unknownFraction: string;
    apiErrorPrefix: string;
    legendTitle: string;
    showPanel: string;
    hidePanel: string;
  }
> = {
  en: {
    searchPlaceholder: 'House address (e.g. Nedre Stokkavei 11) or ID...',
    findNearest: 'Find nearest',
    searchingAddress: 'Looking up address in Stavanger (Kartverket)...',
    noExactMatch: 'No exact address match found — showing nearest shared collection points.',
    allStatuses: 'All statuses',
    allFractions: 'All fractions',
    shown: 'shown',
    searchedAddress: 'Searched address',
    nearestTo: 'Nearest to',
    clear: 'Clear',
    sharedPointNote:
      'Container address values represent shared collection points, not individual apartment numbers.',
    selectedPrefix: 'Selected',
    close: 'Close',
    noAddress: 'No address',
    historyCaveat:
      '0 fill = Empty / No live sensor. Thermal spikes (e.g. 4077 / 2909) need verification, not assumed fires.',
    loadingHistory: 'Loading snapshot history...',
    failedHistory: 'Failed to load history',
    batch: 'batch',
    alertsTitle: 'Municipal Alerts',
    includeStale: 'Include stale_offline alerts',
    inspect: 'Inspect →',
    fillZeroNote: '0 = Empty / No live sensor',
    statusLabel: 'Status',
    readingLabel: 'Reading',
    unknownFraction: 'Unknown',
    apiErrorPrefix: 'Failed to load API data',
    legendTitle: 'Fill status',
    showPanel: 'Show list ▲',
    hidePanel: 'Full map ▼',
  },
  no: {
    searchPlaceholder: 'Adresse (f.eks. Nedre Stokkavei 11) eller ID...',
    findNearest: 'Finn nærmeste',
    searchingAddress: 'Søker etter adresse i Stavanger (Kartverket)...',
    noExactMatch: 'Fant ingen eksakt adressetreff — viser nærmeste felles hentepunkter.',
    allStatuses: 'Alle statuser',
    allFractions: 'Alle fraksjoner',
    shown: 'vist',
    searchedAddress: 'Søkt adresse',
    nearestTo: 'Nærmest',
    clear: 'Nullstill',
    sharedPointNote:
      'Adressefeltet på containere viser felles hentepunkter, ikke enkeltleiligheter.',
    selectedPrefix: 'Valgt',
    close: 'Lukk',
    noAddress: 'Ingen adresse',
    historyCaveat:
      '0 fyll = Tom / uten aktiv måler. Temperaturtopper (f.eks. 4077 / 2909) må verifiseres, ikke antas som brann.',
    loadingHistory: 'Laster historikk...',
    failedHistory: 'Kunne ikke laste historikk',
    batch: 'batch',
    alertsTitle: 'Kommunale varsler',
    includeStale: 'Ta med stale_offline-varsler',
    inspect: 'Se →',
    fillZeroNote: '0 = Tom / uten aktiv måler',
    statusLabel: 'Status',
    readingLabel: 'Måling',
    unknownFraction: 'Ukjent',
    apiErrorPrefix: 'Kunne ikke hente API-data',
    legendTitle: 'Fyllstatus',
    showPanel: 'Vis liste ▲',
    hidePanel: 'Fullt kart ▼',
  },
};

const HOME_ICON = L.divIcon({
  className: 'home-pin',
  html: '<div style="width:14px;height:14px;border-radius:999px;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 2px #1d4ed8;"></div>',
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

interface SearchedHome {
  label: string;
  lat: number;
  lon: number;
}

interface SearchAnchor {
  label: string;
  lat: number;
  lon: number;
  exactMatch: boolean;
}

interface FlyTarget {
  lat: number;
  lon: number;
  zoom?: number;
  seq: number;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function MapController({
  target,
  panelCollapsed,
}: {
  target: FlyTarget | null;
  panelCollapsed: boolean;
}) {
  const map = useMap();

  useEffect(() => {
    if (target) {
      map.flyTo([target.lat, target.lon], target.zoom ?? 16, { duration: 0.7 });
    }
  }, [map, target]);

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => clearTimeout(timer);
  }, [map, panelCollapsed]);

  return null;
}

function formatStatusLabel(statusKey: string | null | undefined, lang: Lang): string {
  if (!statusKey) return 'n/a';
  return STATUS_LABELS[statusKey]?.[lang] ?? statusKey;
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem('stavanger_lang');
    return saved === 'no' || saved === 'en' ? saved : 'en';
  });
  const t = COPY[lang];

  useEffect(() => {
    localStorage.setItem('stavanger_lang', lang);
  }, [lang]);

  const [fraction, setFraction] = useState('');
  const [status, setStatus] = useState('');
  const [includeStale, setIncludeStale] = useState(false);
  const [mobilePanelCollapsed, setMobilePanelCollapsed] = useState(false);

  const [addressQuery, setAddressQuery] = useState('');
  const [searchedHome, setSearchedHome] = useState<SearchedHome | null>(null);
  const [searchAnchor, setSearchAnchor] = useState<SearchAnchor | null>(null);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [searchStatusKey, setSearchStatusKey] = useState<'searching' | 'noMatch' | null>(null);

  const [containers, setContainers] = useState<ContainerPin[]>([]);
  const [alerts, setAlerts] = useState<ContainerAlert[]>([]);
  const [selectedContainer, setSelectedContainer] = useState<ContainerPin | null>(null);
  const [history, setHistory] = useState<ContainerSnapshot[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const markerRefs = useRef<Record<string, L.CircleMarker | null>>({});
  const asideRef = useRef<HTMLElement | null>(null);
  const flySeq = useRef(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchContainers({ fraction: fraction || undefined, status: status || undefined }),
      fetchAlerts(includeStale),
    ])
      .then(([pins, alertRows]) => {
        if (cancelled) return;
        setContainers(pins);
        setAlerts(alertRows);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : t.apiErrorPrefix);
      });
    return () => {
      cancelled = true;
    };
  }, [fraction, status, includeStale, t.apiErrorPrefix]);

  const visibleContainers = useMemo(() => {
    const q = addressQuery.trim().toLowerCase();
    if (!q || searchedHome || searchAnchor) return containers;
    return containers.filter(
      (c) =>
        c.containerNumber.toLowerCase().includes(q) ||
        (c.address ?? '').toLowerCase().includes(q)
    );
  }, [containers, addressQuery, searchedHome, searchAnchor]);

  const nearestContainers = useMemo(() => {
    if (!searchAnchor || containers.length === 0) return [];
    return containers
      .map((c) => ({
        ...c,
        distanceMeters: Math.round(
          haversineMeters(searchAnchor.lat, searchAnchor.lon, c.latitude, c.longitude)
        ),
      }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, 5);
  }, [containers, searchAnchor]);

  async function handleAddressSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = addressQuery.trim();
    if (!q) {
      setSearchedHome(null);
      setSearchAnchor(null);
      setSearchStatusKey(null);
      return;
    }

    const normalized = q.replace(/\b(leil\.?|apt\.?|h\d+|u\d+)\b/gi, '').trim();
    setSearchStatusKey('searching');
    setMobilePanelCollapsed(false);

    try {
      const queries = [
        `https://ws.geonorge.no/adresser/v1/sok?sok=${encodeURIComponent(q)}&kommunenummer=1103&treffPerSide=1`,
        normalized !== q
          ? `https://ws.geonorge.no/adresser/v1/sok?sok=${encodeURIComponent(normalized)}&kommunenummer=1103&treffPerSide=1`
          : null,
        `https://ws.geonorge.no/adresser/v1/sok?sok=${encodeURIComponent(normalized)}&treffPerSide=1`,
      ].filter((u): u is string => Boolean(u));

      let hit: {
        adressetekst?: string;
        postnummer?: string;
        poststed?: string;
        representasjonspunkt?: { lat: number; lon: number };
      } | null = null;

      for (const url of queries) {
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        hit = data?.adresser?.[0] ?? null;
        if (hit?.representasjonspunkt) break;
      }

      if (hit?.representasjonspunkt) {
        const lat = Number(hit.representasjonspunkt.lat);
        const lon = Number(hit.representasjonspunkt.lon);
        const label = `${hit.adressetekst}, ${hit.postnummer} ${hit.poststed}`;
        setSearchedHome({ label, lat, lon });
        setSearchAnchor({ label, lat, lon, exactMatch: true });
        flySeq.current += 1;
        setFlyTarget({ lat, lon, zoom: 16, seq: flySeq.current });
        setSearchStatusKey(null);
        asideRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    } catch {
      // Fall through to local/map-center nearest containers
    }

    const localMatch = containers.find(
      (c) =>
        c.containerNumber.toLowerCase().includes(q.toLowerCase()) ||
        (c.address ?? '').toLowerCase().includes(q.toLowerCase())
    );

    const fallbackLat = localMatch?.latitude ?? 58.97;
    const fallbackLon = localMatch?.longitude ?? 5.73;
    const fallbackLabel = localMatch?.address ?? q;

    setSearchedHome(null);
    setSearchAnchor({ label: fallbackLabel, lat: fallbackLat, lon: fallbackLon, exactMatch: false });
    flySeq.current += 1;
    setFlyTarget({ lat: fallbackLat, lon: fallbackLon, zoom: 15, seq: flySeq.current });
    setSearchStatusKey('noMatch');
    asideRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function selectContainer(pin: ContainerPin, shouldFly = true) {
    setSelectedContainer(pin);
    setHistoryLoading(true);
    setHistoryError(null);
    setMobilePanelCollapsed(false);
    asideRef.current?.scrollTo({ top: 0, behavior: 'smooth' });

    if (shouldFly) {
      flySeq.current += 1;
      setFlyTarget({ lat: pin.latitude, lon: pin.longitude, zoom: 16, seq: flySeq.current });
      setTimeout(() => {
        markerRefs.current[pin.containerNumber]?.openPopup();
      }, 350);
    }

    fetchContainerHistory(pin.containerNumber)
      .then((rows) => {
        setHistory(rows);
        setHistoryLoading(false);
      })
      .catch((err: unknown) => {
        setHistory([]);
        setHistoryError(err instanceof Error ? err.message : t.failedHistory);
        setHistoryLoading(false);
      });
  }

  const searchStatusText =
    searchStatusKey === 'searching'
      ? t.searchingAddress
      : searchStatusKey === 'noMatch'
        ? t.noExactMatch
        : null;

  return (
    <div className={`app-layout${mobilePanelCollapsed ? ' panel-collapsed' : ''}`}>
      <div className="map-pane">
        <div className="top-toolbar">
          <form onSubmit={handleAddressSearch} style={{ display: 'flex', gap: 6, flex: '1 1 210px' }}>
            <input
              type="text"
              value={addressQuery}
              onChange={(e) => {
                setAddressQuery(e.target.value);
                if (!e.target.value.trim()) {
                  setSearchedHome(null);
                  setSearchAnchor(null);
                  setSearchStatusKey(null);
                }
              }}
              placeholder={t.searchPlaceholder}
              style={{ padding: '5px 8px', flex: 1, minWidth: 130 }}
            />
            <button type="submit">{t.findNearest}</button>
          </form>

          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t.allStatuses}</option>
            {Object.keys(STATUS_LABELS).map((key) => (
              <option key={key} value={key}>
                {formatStatusLabel(key, lang)}
              </option>
            ))}
          </select>

          <select value={fraction} onChange={(e) => setFraction(e.target.value)}>
            <option value="">{t.allFractions}</option>
            <option value="Restavfall">Restavfall</option>
            <option value="Papir">Papir</option>
            <option value="Bio">Bio</option>
            <option value="Glass/metall">Glass/metall</option>
            <option value="Rest-næring">Rest-næring</option>
            <option value="Papir-næring">Papir-næring</option>
          </select>

          <span style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
            {visibleContainers.length} {t.shown}
          </span>

          <div
            role="group"
            aria-label="Language"
            style={{
              display: 'inline-flex',
              border: '1px solid #cbd5e1',
              borderRadius: 6,
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => setLang('en')}
              style={{
                padding: '4px 8px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: lang === 'en' ? 700 : 400,
                background: lang === 'en' ? '#1d4ed8' : '#fff',
                color: lang === 'en' ? '#fff' : '#0f172a',
              }}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('no')}
              style={{
                padding: '4px 8px',
                border: 'none',
                cursor: 'pointer',
                fontWeight: lang === 'no' ? 700 : 400,
                background: lang === 'no' ? '#1d4ed8' : '#fff',
                color: lang === 'no' ? '#fff' : '#0f172a',
              }}
            >
              NO
            </button>
          </div>
        </div>

        <MapContainer center={[58.97, 5.73]} zoom={12} style={{ height: '100%', width: '100%' }}>
          <MapController target={flyTarget} panelCollapsed={mobilePanelCollapsed} />
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {searchedHome && (
            <Marker position={[searchedHome.lat, searchedHome.lon]} icon={HOME_ICON}>
              <Popup>
                <strong>{t.searchedAddress}</strong>
                <br />
                {searchedHome.label}
              </Popup>
            </Marker>
          )}

          {visibleContainers.map((c) => {
            const isSelected = selectedContainer?.containerNumber === c.containerNumber;
            const isUnverifiedZero = c.fillStatus === 'zero_unverified';
            const baseColor = STATUS_COLORS[c.fillStatus ?? ''] ?? '#334155';
            return (
              <CircleMarker
                key={c.containerNumber}
                ref={(el) => {
                  markerRefs.current[c.containerNumber] = el;
                }}
                center={[c.latitude, c.longitude]}
                radius={isSelected ? 9 : isUnverifiedZero ? 4 : 6}
                pathOptions={{
                  color: isSelected ? '#1d4ed8' : baseColor,
                  weight: isSelected ? 3 : 1.5,
                  fillColor: baseColor,
                  fillOpacity: isSelected ? 0.95 : isUnverifiedZero ? 0.4 : 0.88,
                }}
                eventHandlers={{ click: () => selectContainer(c, false) }}
              >
                <Popup>
                  <strong>#{c.containerNumber}</strong> — {c.fraction ?? t.unknownFraction}
                  <br />
                  {c.address ?? t.noAddress}
                  <br />
                  {t.statusLabel}: {formatStatusLabel(c.fillStatus, lang)} | Fill: {c.fillPercent ?? 0} (
                  {t.fillZeroNote})
                  <br />
                  {t.readingLabel}: {c.readingDate ?? 'n/a'}
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>

        <div className="map-legend">
          <strong>{t.legendTitle}</strong>
          {Object.keys(STATUS_LABELS).map((key) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '999px',
                  background: STATUS_COLORS[key],
                  display: 'inline-block',
                }}
              />
              <span>{formatStatusLabel(key, lang)}</span>
            </div>
          ))}
        </div>
      </div>

      <aside ref={asideRef} className="side-panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            marginBottom: mobilePanelCollapsed ? 0 : 8,
          }}
        >
          <h2 style={{ margin: 0, fontSize: 17 }}>
            {t.alertsTitle} ({alerts.length})
          </h2>
          <button
            type="button"
            className="mobile-panel-toggle"
            onClick={() => setMobilePanelCollapsed((v) => !v)}
          >
            {mobilePanelCollapsed ? t.showPanel : t.hidePanel}
          </button>
        </div>

        {!mobilePanelCollapsed && (
          <>
            {searchStatusText && (
              <p style={{ fontSize: 12, color: '#475569', marginTop: 0 }}>{searchStatusText}</p>
            )}

            {searchAnchor && (
              <div
                style={{
                  marginBottom: 14,
                  padding: 10,
                  background: '#fff',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>
                    {t.nearestTo} {searchAnchor.label}
                  </strong>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchedHome(null);
                      setSearchAnchor(null);
                      setSearchStatusKey(null);
                      setAddressQuery('');
                    }}
                  >
                    {t.clear}
                  </button>
                </div>
                <p style={{ fontSize: 12, color: '#475569', margin: '6px 0 8px' }}>{t.sharedPointNote}</p>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
                  {nearestContainers.map((c) => (
                    <li
                      key={c.containerNumber}
                      onClick={() => selectContainer(c, true)}
                      style={{
                        fontSize: 12,
                        padding: 6,
                        background: '#f8fafc',
                        borderRadius: 4,
                        border: '1px solid #e2e8f0',
                        cursor: 'pointer',
                      }}
                    >
                      <strong>{c.distanceMeters} m</strong> · <strong>{c.fraction}</strong> (#{c.containerNumber})
                      <div style={{ color: '#475569' }}>
                        {c.address ?? t.noAddress} · {formatStatusLabel(c.fillStatus, lang)}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {selectedContainer && (
              <div
                style={{
                  marginBottom: 16,
                  padding: 10,
                  background: '#eff6ff',
                  borderRadius: 8,
                  border: '1px solid #93c5fd',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>
                    {t.selectedPrefix} #{selectedContainer.containerNumber}
                  </strong>
                  <button type="button" onClick={() => setSelectedContainer(null)}>
                    {t.close}
                  </button>
                </div>
                <div style={{ fontSize: 12, color: '#1e3a8a', marginTop: 4 }}>
                  {selectedContainer.fraction} · {selectedContainer.address ?? t.noAddress}
                </div>
                <p style={{ fontSize: 11, color: '#475569', margin: '6px 0' }}>{t.historyCaveat}</p>
                {historyLoading && <div style={{ fontSize: 12 }}>{t.loadingHistory}</div>}
                {historyError && <div style={{ fontSize: 12, color: '#b91c1c' }}>{historyError}</div>}
                {!historyLoading &&
                  history.map((h) => (
                    <div
                      key={h.snapshotBatchId}
                      style={{ fontSize: 12, padding: '4px 0', borderTop: '1px solid #bfdbfe' }}
                    >
                      <strong>{h.readingDate ?? 'n/a'}</strong> · {t.batch} {h.snapshotBatchId}
                      <div>
                        fillRaw: {h.fillheightRaw ?? '–'} · tempRaw: {h.temperatureRaw ?? '–'} · counter:{' '}
                        {h.counterRaw ?? '–'}
                      </div>
                    </div>
                  ))}
              </div>
            )}

            <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 10, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={includeStale}
                onChange={(e) => setIncludeStale(e.target.checked)}
              />
              {t.includeStale}
            </label>

            {error && <p style={{ color: '#b91c1c', fontSize: 13 }}>{error}</p>}

            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 8 }}>
              {alerts.map((a) => {
                const active = selectedContainer?.containerNumber === a.containerNumber;
                return (
                  <li
                    key={a.containerNumber}
                    onClick={() => selectContainer(a, true)}
                    style={{
                      border: active ? '2px solid #2563eb' : '1px solid #e5e7eb',
                      borderRadius: 6,
                      padding: 8,
                      cursor: 'pointer',
                      background: active ? '#eff6ff' : '#fff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>
                        #{a.containerNumber} · {a.fraction} · {a.temperatureRaw ?? '–'}°C
                      </strong>
                      <span style={{ fontSize: 11, color: '#2563eb' }}>{t.inspect}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#475569' }}>{a.address ?? t.noAddress}</div>
                    <div style={{ fontSize: 12, color: '#991b1b' }}>{a.lidAlertReason}</div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </aside>
    </div>
  );
}

export default App;