import { geoAlbersUsa, geoPath, geoCentroid } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import atlas from 'us-atlas/states-albers-10m.json';
import raw from 'us-atlas/states-10m.json';
import Link from 'next/link';
const topo: any = atlas, path = geoPath(), states: any = feature(topo, topo.objects.states), borders = path(mesh(topo, topo.objects.states, (a, b) => a !== b))!;
const flat: any = feature(raw as any, (raw as any).objects.states), project = geoAlbersUsa().scale(1300).translate([487.5, 305]);
const centre = new Map<string, [number, number] | null>(flat.features.map((f: any) => [f.properties.name, project(geoCentroid(f))]));
export type Pin = { id: string; href: string; label: string; count: number; lat?: number | null; lng?: number | null; state: string };
/** Self-contained map: no outside map service sees who is looking. Pins sit on a city hub, or the middle of a state. */
export function UsMap({ pins }: { pins: Pin[] }) {
  return <svg viewBox="0 0 975 610" role="group" aria-label="Map of the United States" className="w-full">{states.features.map((f: any) => <path key={f.id} d={path(f)!} fill="#dfe8d3" />)}<path d={borders} fill="none" stroke="#fffdf8" strokeWidth={1.5} />
    {pins.map((p) => { const xy = (p.lat != null && p.lng != null ? project([+p.lng, +p.lat]) : null) ?? centre.get(p.state); if (!xy) return null; return <Link key={p.id} href={p.href} aria-label={p.label}><g transform={`translate(${xy[0]},${xy[1]})`} className="group"><title>{p.label}</title><circle r={18} fill="transparent" /><circle r={p.count ? 13 : 8} fill={p.count ? '#6d3a75' : '#7f9a6a'} stroke="#fffdf8" strokeWidth={2.5} className="group-hover:fill-[#a8475a]" />{p.count > 0 && <text textAnchor="middle" dy=".35em" fontSize={14} fontWeight={700} fill="#fff">{p.count}</text>}</g></Link>; })}</svg>;
}
