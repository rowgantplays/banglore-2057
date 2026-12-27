export const clock = { t: 0 }
export const green = (t: number, ew: boolean) => ew ? t % 16 < 7 : t % 16 >= 8 && t % 16 < 15
export const world = { cleared: new Set<string>(), closed: new Set<string>(), player: [999, 999] as [number, number] }
// road segment between two junctions; junctions themselves are never removed
export function segment(ew: boolean, x: number, z: number) {
  const along = ew ? x : z, line = Math.round((ew ? z : x) / 20) * 20
  if (Math.abs(along) > 100 || Math.abs(along - Math.round(along / 20) * 20) < 2) return ''
  return `${ew ? 'h' : 'v'}:${line}:${Math.floor((along + 100) / 20)}`
}
