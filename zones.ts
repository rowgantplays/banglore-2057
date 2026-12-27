export const ZONE_COST = 800
export const ZONES = [
  { id: 'East', x: 121, z: 0, w: 38, d: 200 },
  { id: 'West', x: -121, z: 0, w: 38, d: 200 },
  { id: 'North', x: 0, z: -121, w: 200, d: 38 },
]
type At = [number, number, number, number, number, number]
export function zoneData(id: string) {
  const roads: At[] = [], walks: At[] = [], homes: { x: number; z: number; k: number }[] = [], plots: { id: string; x: number; z: number; district: string }[] = []
  const north = id === 'North', sign = id === 'East' ? 1 : -1
  // u runs away from the old city, v runs along its edge
  const at = (u: number, v: number): [number, number] => north ? [v, -u] : [sign * u, v]
  const strip = (u: number, v: number, du: number, dv: number) => { const [x, z] = at(u, v); roads.push([x, .03, z, north ? dv : du, .05, north ? du : dv]) }
  for (const u of [120, 140]) strip(u, 0, 4, 204)
  for (let v = -100; v <= 100; v += 20) strip(120, v, 40, 4)
  for (const u of [110, 130])
    for (let v = -90; v <= 90; v += 20) {
      const [x, z] = at(u, v)
      walks.push([x, .1, z, 16, .2, 16])
      homes.push({ x: x - 3.5, z: z - 3.5, k: Math.abs(u + v) % 4 }, { x: x + 3.5, z: z + 3.5, k: Math.abs(v) % 3 })
      for (const [px, pz] of [[x - 3.5, z + 3.5], [x + 3.5, z - 3.5]]) plots.push({ id: `${px},${pz}`, x: px, z: pz, district: `${id} extension` })
    }
  return { roads, walks, homes, plots }
}
