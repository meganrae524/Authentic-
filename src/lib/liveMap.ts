// Copyright (c) 2026 Megan Ansley. All rights reserved. Proprietary and confidential. See LICENSE.
// Live world map data. Free public feeds, fetched straight from the phone/browser (no keys, no server):
//   quakes  – USGS earthquakes, magnitude 2.5+, last 24h
//   fires   – NASA EONET open events: wildfires, volcanoes, severe storms
//   flights – OpenSky Network aircraft positions (anonymous, rate limited, thinned for drawing)
//   news    – GDELT geolocated conflict / unrest coverage, last 24h
// Each layer fails on its own: if a feed is down or blocked the other layers still draw.
// Traffic cameras are not here: there is no single free, keyless worldwide camera feed.

export type LayerKey = 'quakes' | 'fires' | 'flights' | 'news';

export interface MapPoint {
  id: string;
  layer: LayerKey;
  lon: number;
  lat: number;
  title: string;
  detail?: string;
  href?: string;
  weight?: number; // 0..1, drawn bigger when higher
}

export const LAYERS: { key: LayerKey; label: string; color: string; source: string; sourceHref: string }[] = [
  { key: 'quakes', label: 'Earthquakes', color: '#E5B567', source: 'USGS', sourceHref: 'https://earthquake.usgs.gov/earthquakes/map/' },
  { key: 'fires', label: 'Fires & storms', color: '#E8837A', source: 'NASA EONET', sourceHref: 'https://eonet.gsfc.nasa.gov/' },
  { key: 'flights', label: 'Flights', color: '#8EC5E8', source: 'OpenSky Network', sourceHref: 'https://opensky-network.org/' },
  { key: 'news', label: 'Conflict news', color: '#C9A0E0', source: 'GDELT', sourceHref: 'https://www.gdeltproject.org/' },
];

export const REGIONS: { key: string; label: string; box: [number, number, number, number] }[] = [
  // [west, south, east, north]
  { key: 'world', label: 'World', box: [-180, -90, 180, 90] },
  { key: 'na', label: 'N. America', box: [-170, 5, -50, 75] },
  { key: 'sa', label: 'S. America', box: [-92, -58, -32, 14] },
  { key: 'eu', label: 'Europe', box: [-12, 34, 45, 72] },
  { key: 'af', label: 'Africa', box: [-20, -36, 55, 38] },
  { key: 'me', label: 'Middle East', box: [25, 12, 65, 42] },
  { key: 'as', label: 'Asia', box: [60, -12, 150, 56] },
  { key: 'oc', label: 'Oceania', box: [110, -50, 180, -8] },
];

const TIMEOUT_MS = 15000;

async function getJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { signal: ctrl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const okCoord = (lon: number | null, lat: number | null): lon is number => lon !== null && lat !== null && Math.abs(lon) <= 180 && Math.abs(lat) <= 90;

async function loadQuakes(): Promise<MapPoint[]> {
  const j = await getJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson');
  const out: MapPoint[] = [];
  for (const f of j?.features ?? []) {
    const [lon, lat, depth] = f?.geometry?.coordinates ?? [];
    const p = f?.properties ?? {};
    const mag = num(p.mag);
    if (!okCoord(num(lon), num(lat))) continue;
    out.push({
      id: `q:${f.id}`, layer: 'quakes', lon, lat,
      title: `M${mag !== null ? mag.toFixed(1) : '?'} ${p.place ?? 'Earthquake'}`,
      detail: `${p.time ? new Date(p.time).toLocaleString() : ''}${num(depth) !== null ? ` · ${Math.round(depth)} km deep` : ''}`,
      href: typeof p.url === 'string' ? p.url : undefined,
      weight: mag !== null ? Math.min(1, Math.max(0, (mag - 2.5) / 4.5)) : 0.2,
    });
  }
  return out;
}

function firstPoint(geometry: any[]): [number, number] | null {
  // EONET events carry a list of geometries over time; use the newest one that has a usable position.
  for (let i = geometry.length - 1; i >= 0; i--) {
    const g = geometry[i];
    let c = g?.coordinates;
    if (g?.type === 'Polygon') c = c?.[0]?.[0];
    if (Array.isArray(c) && okCoord(num(c[0]), num(c[1]))) return [c[0], c[1]];
  }
  return null;
}

async function loadFires(): Promise<MapPoint[]> {
  const j = await getJson('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=300&category=wildfires,volcanoes,severeStorms');
  const out: MapPoint[] = [];
  for (const e of j?.events ?? []) {
    const pos = firstPoint(e?.geometry ?? []);
    if (!pos) continue;
    out.push({
      id: `e:${e.id}`, layer: 'fires', lon: pos[0], lat: pos[1],
      title: String(e.title ?? 'Event'),
      detail: (e.categories ?? []).map((c: any) => c?.title).filter(Boolean).join(', '),
      href: typeof e.link === 'string' ? e.link : undefined,
      weight: 0.5,
    });
  }
  return out;
}

async function loadFlights(): Promise<MapPoint[]> {
  const j = await getJson('https://opensky-network.org/api/states/all');
  const states: any[][] = j?.states ?? [];
  const airborne = states.filter((s) => !s[8] && okCoord(num(s[5]), num(s[6])));
  const step = Math.max(1, Math.ceil(airborne.length / 700)); // thin to ~700 dots so the map stays smooth
  const out: MapPoint[] = [];
  for (let i = 0; i < airborne.length; i += step) {
    const s = airborne[i];
    const alt = num(s[7] ?? s[13]);
    const spd = num(s[9]);
    out.push({
      id: `f:${s[0]}`, layer: 'flights', lon: s[5], lat: s[6],
      title: String(s[1] ?? '').trim() || `Aircraft ${s[0]}`,
      detail: `${s[2] ?? ''}${alt !== null ? ` · ${Math.round(alt * 3.281).toLocaleString()} ft` : ''}${spd !== null ? ` · ${Math.round(spd * 1.944)} kt` : ''}`.replace(/^ · /, ''),
      href: `https://opensky-network.org/aircraft-profile?icao24=${encodeURIComponent(String(s[0]))}`,
      weight: 0.1,
    });
  }
  return out;
}

async function loadNews(): Promise<MapPoint[]> {
  const j = await getJson('https://api.gdeltproject.org/api/v2/geo/geo?query=(conflict%20OR%20attack%20OR%20protest%20OR%20strike)&format=GeoJSON&timespan=1d&maxpoints=300');
  const out: MapPoint[] = [];
  let i = 0;
  for (const f of j?.features ?? []) {
    const [lon, lat] = f?.geometry?.coordinates ?? [];
    if (!okCoord(num(lon), num(lat))) continue;
    const p = f?.properties ?? {};
    const href = /href=["']([^"']+)["']/.exec(String(p.html ?? ''))?.[1];
    const titleHtml = /<a[^>]*>([^<]+)<\/a>/.exec(String(p.html ?? ''))?.[1];
    out.push({
      id: `n:${i++}`, layer: 'news', lon, lat,
      title: String(p.name ?? 'Reports'),
      detail: titleHtml ? titleHtml.slice(0, 140) : `${num(p.count) ?? ''} reports`,
      href: href && /^https?:\/\//.test(href) ? href : undefined,
      weight: Math.min(1, (num(p.count) ?? 1) / 50),
    });
  }
  return out;
}

const LOADERS: Record<LayerKey, () => Promise<MapPoint[]>> = {
  quakes: loadQuakes, fires: loadFires, flights: loadFlights, news: loadNews,
};

export interface LayerResult { points: MapPoint[]; error?: string; at?: number }

export async function loadLayer(key: LayerKey): Promise<LayerResult> {
  try {
    return { points: await LOADERS[key](), at: Date.now() };
  } catch (e) {
    const m = (e as Error).name === 'AbortError' ? 'timed out' : (e as Error).message || 'unavailable';
    return { points: [], error: m };
  }
}

// Map x/y in the 360x180 world path space.
export const project = (lon: number, lat: number): [number, number] => [lon + 180, 90 - lat];
