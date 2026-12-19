import { useEffect, useMemo, useRef, useState } from "react";
import { geoMercator, geoPath, type GeoPermissibleObjects } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";

// A small route map for one sailing, drawn from nothing but the place names on the card:
// the names are turned into coordinates by /api/geocode (a built-in port list, then
// OpenStreetMap for the rare unknown stop) and drawn over a coastline file served with the site.
// No AI is involved at any step.

type Stop = { lat: number; lon: number; name: string };

// ---- data loading (shared by every card on the page) ---------------------------------------

let landPromise: Promise<GeoPermissibleObjects> | null = null;
function loadLand(): Promise<GeoPermissibleObjects> {
  landPromise ??= fetch("/geo/land-50m.json")
    .then((res) => {
      if (!res.ok) throw new Error(`land ${res.status}`);
      return res.json() as Promise<Topology>;
    })
    .then((topo) => feature(topo, topo.objects.land as GeometryCollection) as GeoPermissibleObjects)
    .catch((err) => {
      landPromise = null; // try again next time rather than failing for the whole visit
      throw err;
    });
  return landPromise;
}

// Lookups go through one queue, one at a time: the server may have to ask OpenStreetMap,
// whose policy allows one request per second.
const geoCache = new Map<string, Promise<(Stop | null)[]>>();
let geoQueue: Promise<unknown> = Promise.resolve();
function geocode(places: string[]): Promise<(Stop | null)[]> {
  const key = places.join("\n");
  const cached = geoCache.get(key);
  if (cached) return cached;
  const run = geoQueue.then(async () => {
    const res = await fetch("/api/geocode", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ places }),
    });
    if (!res.ok) throw new Error(`geocode ${res.status}`);
    return ((await res.json()) as { points: (Stop | null)[] }).points;
  });
  geoQueue = run.catch(() => undefined);
  geoCache.set(key, run);
  run.catch(() => geoCache.delete(key));
  return run;
}

// ---- geometry -----------------------------------------------------------------------------

const MIN_SPAN_DEG = 7; // a short hop between two nearby ports still shows some surroundings
const DOT_R = 9;

const toRad = (d: number) => (d * Math.PI) / 180;
// Circular mean, so a route across the date line is centred on the Pacific and not on Africa.
function meanLon(lons: number[]): number {
  let x = 0, y = 0;
  for (const l of lons) {
    x += Math.cos(toRad(l));
    y += Math.sin(toRad(l));
  }
  return (Math.atan2(y, x) * 180) / Math.PI;
}
const relLon = (lon: number, centre: number) => ((((lon - centre) % 360) + 540) % 360) - 180;

type Box = { x0: number; y0: number; x1: number; y1: number };
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

type Drawn = {
  height: number;
  land: string;
  route: string;
  dots: { n: number; x: number; y: number }[];
  labels: { text: string; x: number; y: number; anchor: "start" | "middle" | "end" }[];
};

function draw(stops: Stop[], land: GeoPermissibleObjects, width: number): Drawn {
  const height = Math.round(Math.max(170, Math.min(width * 0.55, 300)));
  const centreLon = meanLon(stops.map((s) => s.lon));

  // Frame: the stops, widened to at least MIN_SPAN_DEG each way so one short leg isn't zoomed absurdly far in.
  const rel = stops.map((s) => relLon(s.lon, centreLon));
  const lats = stops.map((s) => s.lat);
  const midLon = (Math.min(...rel) + Math.max(...rel)) / 2;
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const halfLon = Math.max((Math.max(...rel) - Math.min(...rel)) / 2, MIN_SPAN_DEG / 2);
  const halfLat = Math.max((Math.max(...lats) - Math.min(...lats)) / 2, MIN_SPAN_DEG / 2);
  const frame: [number, number][] = [
    ...stops.map((s): [number, number] => [s.lon, s.lat]),
    [centreLon + midLon - halfLon, Math.max(-80, midLat - halfLat)],
    [centreLon + midLon + halfLon, Math.min(80, midLat + halfLat)],
  ];

  const padX = 44, padY = 30;
  const projection = geoMercator()
    .rotate([-centreLon, 0])
    .fitExtent(
      [
        [padX, padY],
        [width - padX, height - padY],
      ],
      { type: "MultiPoint", coordinates: frame },
    );
  projection.clipExtent([
    [0, 0],
    [width, height],
  ]);
  const path = geoPath(projection);

  const dots = stops.map((s, i) => {
    const [x, y] = projection([s.lon, s.lat]) ?? [0, 0];
    return { n: i + 1, x, y };
  });
  // Ports a few miles apart land on top of each other and hide their numbers, so a crowded
  // dot is moved just far enough to be readable. The dashed route still runs to the true spot.
  dots.forEach((d, i) => {
    for (let pass = 0; pass < 3; pass++) {
      const other = dots.slice(0, i).find((o) => Math.hypot(d.x - o.x, d.y - o.y) < DOT_R * 1.9);
      if (!other) break;
      const dx = d.x - other.x || 1, dy = d.y - other.y || 0.01;
      const len = Math.hypot(dx, dy);
      d.x = other.x + (dx / len) * DOT_R * 2;
      d.y = other.y + (dy / len) * DOT_R * 2;
    }
  });

  // Labels: try right, left, above, below of each dot; take the first spot that is on the map
  // and doesn't sit on another label or dot.
  const placed: Box[] = dots.map((d) => ({ x0: d.x - DOT_R, y0: d.y - DOT_R, x1: d.x + DOT_R, y1: d.y + DOT_R }));
  const labels: Drawn["labels"] = [];
  stops.forEach((s, i) => {
    const d = dots[i];
    const w = s.name.length * 6.2 + 4;
    const h = 14;    const g = DOT_R + 3;
    const spots: { anchor: "start" | "middle" | "end"; box: Box; x: number; y: number }[] = [
      { anchor: "start", x: d.x + g + 1, y: d.y + 4, box: { x0: d.x + g, y0: d.y - h / 2, x1: d.x + g + w, y1: d.y + h / 2 } },
      { anchor: "end", x: d.x - g - 1, y: d.y + 4, box: { x0: d.x - g - w, y0: d.y - h / 2, x1: d.x - g, y1: d.y + h / 2 } },
      { anchor: "middle", x: d.x, y: d.y - g - 3, box: { x0: d.x - w / 2, y0: d.y - g - h, x1: d.x + w / 2, y1: d.y - g } },
      { anchor: "middle", x: d.x, y: d.y + g + 11, box: { x0: d.x - w / 2, y0: d.y + g, x1: d.x + w / 2, y1: d.y + g + h } },
      // diagonals, for crowded spots
      { anchor: "start", x: d.x + g - 2, y: d.y - g, box: { x0: d.x + g - 3, y0: d.y - g - h + 3, x1: d.x + g - 3 + w, y1: d.y - g + 3 } },
      { anchor: "end", x: d.x - g + 2, y: d.y - g, box: { x0: d.x - g + 3 - w, y0: d.y - g - h + 3, x1: d.x - g + 3, y1: d.y - g + 3 } },
      { anchor: "start", x: d.x + g - 2, y: d.y + g + 8, box: { x0: d.x + g - 3, y0: d.y + g - 3, x1: d.x + g - 3 + w, y1: d.y + g - 3 + h } },
      { anchor: "end", x: d.x - g + 2, y: d.y + g + 8, box: { x0: d.x - g + 3 - w, y0: d.y + g - 3, x1: d.x - g + 3, y1: d.y + g - 3 + h } },
    ];
    // Fewest collisions wins (ties go to the earlier, more natural position); off the map counts as a collision.
    const cost = (b: Box) =>
      placed.filter((o) => overlaps(b, o)).length + (b.x0 < 2 || b.x1 > width - 2 || b.y0 < 2 || b.y1 > height - 2 ? 2 : 0);
    const spot = spots.reduce((best, p) => (cost(p.box) < cost(best.box) ? p : best));
    placed.push(spot.box);
    labels.push({ text: s.name, x: spot.x, y: spot.y, anchor: spot.anchor });
  });

  return {
    height,
    land: path(land) ?? "",
    route: path({ type: "LineString", coordinates: stops.map((s) => [s.lon, s.lat]) }) ?? "",
    dots,
    labels,
  };
}

// ---- component ----------------------------------------------------------------------------

type State = { status: "loading" } | { status: "none" } | { status: "ready"; stops: Stop[]; land: GeoPermissibleObjects };

export default function RouteMap({ departs, ports }: { departs: string; ports: string[] }) {
  // The ship leaves from `departs`; if the port list already starts there, don't count it twice.
  const places = useMemo(() => {
    const list = [departs, ...ports].map((p) => p.trim()).filter(Boolean);
    return list.filter((p, i) => i === 0 || p.toLowerCase() !== list[i - 1].toLowerCase());
  }, [departs, ports]);
  const placesKey = places.join("|");

  const [state, setState] = useState<State>({ status: "loading" });
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (places.length < 2) {
      setState({ status: "none" });
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    Promise.all([geocode(places), loadLand()])
      .then(([found, land]) => {
        if (cancelled) return;
        const stops: Stop[] = [];
        for (const p of found) {
          // A ship returning to the same port, or two names for one place, is a single dot in a row.
          const last = stops[stops.length - 1];
          if (p && !(last && Math.abs(last.lat - p.lat) < 0.05 && Math.abs(last.lon - p.lon) < 0.05)) stops.push(p);
        }
        setState(stops.length >= 2 ? { status: "ready", stops, land } : { status: "none" });
      })
      .catch(() => !cancelled && setState({ status: "none" }));
    return () => {
      cancelled = true;
    };
    // `places` is derived from `placesKey`, which is what should trigger a reload.
  }, [placesKey]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(Math.round(el.getBoundingClientRect().width));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [state.status]);

  const drawn = useMemo(
    () => (state.status === "ready" && width > 0 ? draw(state.stops, state.land, width) : null),
    [state, width],
  );

  if (state.status === "none") return null;

  const label =
    state.status === "ready" ? `Approximate route: ${state.stops.map((s) => s.name).join(", then ")}` : "Loading route map";

  return (
    <figure className="routemap" ref={box}>
      {drawn ? (
        <svg
          className="routemap__svg"
          viewBox={`0 0 ${width} ${drawn.height}`}
          width={width}
          height={drawn.height}
          role="img"
          aria-label={label}
        >
          <rect className="routemap__sea" width={width} height={drawn.height} />
          <path className="routemap__land" d={drawn.land} />
          <path className="routemap__route" d={drawn.route} />
          {drawn.labels.map((l, i) => (
            <text key={`l${i}`} className="routemap__label" x={l.x} y={l.y} textAnchor={l.anchor}>
              {l.text}
            </text>
          ))}
          {drawn.dots.map((d) => (
            <g key={`d${d.n}`}>
              <circle className="routemap__dot" cx={d.x} cy={d.y} r={DOT_R} />
              <text className="routemap__num" x={d.x} y={d.y + 3.5} textAnchor="middle">
                {d.n}
              </text>
            </g>
          ))}
        </svg>
      ) : (
        <div className="routemap__skeleton" aria-label={label} role="img" />
      )}
      <figcaption className="routemap__credit">
        Approximate route · Coordinates © OpenStreetMap contributors · Coastlines: Natural Earth
      </figcaption>
    </figure>
  );
}
