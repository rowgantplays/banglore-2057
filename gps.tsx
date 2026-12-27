import { DISTRICTS, ROADS } from './city'
export type P = [number, number]
const near = (v: number) => Math.max(-100, Math.min(100, Math.round(v / 20) * 20))
// targets sit on north-south roads, so: join a road, go to the target's cross road, then drive in
export function route([x, z]: P, [tx, tz]: P): P[] {
  const row = near((z + tz) / 2)
  if (Math.abs(x - tx) < 2) return [[x, z], [tx, tz]]
  const onRow = Math.abs(z - near(z)) < 2.5, col = near(x)
  return onRow ? [[x, z], [near(tx), near(z)], [tx, tz]] : [[x, z], [col, z], [col, row], [tx, row], [tx, tz]]
}
export function MapView({ path, me, target, size }: { path?: P[]; me?: P; target?: P; size: number }) {
  return <svg viewBox="-105 -105 210 210" width={size} height={size} className="max-w-full rounded-lg bg-emerald-950" role="img" aria-label="City map">
    {ROADS.map(r => <path key={r} d={`M${r} -100V100M-100 ${r}H100`} stroke="#64748b" strokeWidth="2" />)}
    {path && <polyline points={path.join(' ')} fill="none" stroke="#22d3ee" strokeWidth="4" />}
    {target && <circle cx={target[0]} cy={target[1]} r="5" fill="#22d3ee" />}
    {me && <circle cx={me[0]} cy={me[1]} r="5" fill="#facc15" />}
    {!path && DISTRICTS.map(d => <text key={d.name} x={d.x} y={d.z} fill="#fff" fontSize="8" textAnchor="middle">{d.name}</text>)}
  </svg>
}
