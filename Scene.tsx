import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { Color, InstancedMesh, Object3D } from 'three'
import { DISTRICTS, ROADS, buildings, trees, parks, walks, lamps, type Item } from './city'
import { VEHICLES, PEOPLE, LEG, building } from './models'
import { useKit, BUILDINGS, TRAFFIC, LENGTHS, RUIN, HUMAN } from './kit'
import { clock, green, world, segment } from './signals'
import { Atmosphere, cityMat, carMat, type Time } from './world'

const o = new Object3D(), col = new Color()
export function Many({ items, children, onClick }: { items: Item[]; children: ReactNode; onClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = ref.current!
    items.forEach((it, i) => {
      o.position.set(...it.p); o.scale.set(...it.s); o.rotation.set(0, 0, 0); o.updateMatrix()
      m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.set(it.c))
    })
    m.instanceMatrix.needsUpdate = true
    m.instanceColor!.needsUpdate = true
    m.computeBoundingSphere()
  }, [items])
  return <instancedMesh ref={ref} args={[undefined, undefined, items.length]} onClick={onClick}>{children}</instancedMesh>
}

function Life({ cars, people, paused }: { cars: number; people: number; paused: boolean }) {
  const v = useRef<(InstancedMesh | null)[]>([]), p = useRef<(InstancedMesh | null)[]>([]), legs = useRef<InstancedMesh>(null), lights = useRef<InstancedMesh>(null)
  const t = useRef(0), kit = useKit(TRAFFIC, 1, 'z')
  const fleetList = useMemo(() => [...kit.map((m, k) => ({ geo: m.geo.clone().scale(LENGTHS[k], LENGTHS[k], LENGTHS[k]), mat: m.mat })), ...[VEHICLES[4], VEHICLES[5], VEHICLES[8]].map(geo => ({ geo, mat: carMat }))], [kit])
  const agents = useMemo(() => Array.from({ length: cars + people }, (_, i) => {
    const car = i < cars, dir = i % 2 ? 1 : -1, ew = i % 4 < 2
    // traffic keeps left
    const side = car ? (ew ? -dir : dir) : (i % 8 < 4 ? 1 : -1)
    return { car, dir, ew, lane: ROADS[(i * 7) % 9 + 1] + side * (car ? 1 : 2.7), a: ((i * 37.3) % 200) - 100, speed: car ? 4 + (i % 5) : 1 + (i % 3) * .2, idle: !car && i % 6 === 0, moving: false }
  }), [cars, people])
  useFrame((_, raw) => {
    const dt = paused ? 0 : Math.min(raw, .05); t.current += dt; clock.t = t.current
    let leg = 0
    agents.forEach((g, i) => {
      const along = g.a * g.dir, ahead = 20 - (((along % 20) + 20) % 20)
      const stopAt = g.car ? 3.8 : 2.6
      const red = !green(t.current, g.ew) && ahead > stopAt - .5 && ahead < stopAt + .4
      const queued = g.car && agents.some(o => o !== g && o.car && o.lane === g.lane && o.ew === g.ew && o.dir === g.dir && (o.a - g.a) * g.dir > 0 && (o.a - g.a) * g.dir < 5)
      const inWay = (px: number, pz: number) => { const f = ((g.ew ? px : pz) - g.a) * g.dir; return f > 0 && f < 4.5 && Math.abs((g.ew ? pz : px) - g.lane) < 1.2 }
      const yields = g.car && (inWay(...world.player) || agents.some(w => !w.car && inWay(w.ew ? w.a : w.lane, w.ew ? w.lane : w.a)))
      g.moving = !!dt && !g.idle && !red && !queued && !yields
      const before = g.a
      if (g.moving && world.closed.has(segment(g.ew, ...((g.ew ? [g.a + g.dir * 3, g.lane] : [g.lane, g.a + g.dir * 3]) as [number, number])))) { const mid = Math.round(g.lane / 20) * 20; g.lane = 2 * mid - g.lane; g.dir = -g.dir }
      if (g.moving) { g.a += g.dir * g.speed * dt; if (Math.abs(g.a) > 100) g.a = -100 * g.dir
        // some vehicles turn when they reach the middle of a junction
        const at = Math.round(g.a / 20) * 20, road = Math.round(g.lane / 20) * 20
        if (g.car && (before - at) * (g.a - at) < 0 && Math.abs(at) < 90 && Math.abs(road) < 90 && (i + Math.floor(t.current)) % 3 === 0) {
          const dir = i % 5 < 2 ? -1 : 1, ew = !g.ew
          g.ew = ew; g.dir = dir; g.lane = at + (ew ? -dir : dir); g.a = road + dir * 1.2
        } }
      const x = g.ew ? g.a : g.lane, z = g.ew ? g.lane : g.a, yaw = g.ew ? g.dir * Math.PI / 2 : (g.dir > 0 ? 0 : Math.PI)
      o.position.set(x, .05, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(1); o.updateMatrix()
      const mesh = g.car ? v.current[i % fleetList.length] : p.current[(i - cars) % PEOPLE.length]
      const n = g.car ? Math.floor(i / fleetList.length) : Math.floor((i - cars) / PEOPLE.length)
      mesh!.setMatrixAt(n, o.matrix)
      if (!g.car) for (const s of [-1, 1]) {
        o.position.set(x + Math.cos(yaw) * s * .11, .8, z - Math.sin(yaw) * s * .11)
        o.rotation.set(g.moving ? Math.sin(t.current * 6 + i) * .5 * s : 0, yaw, 0, 'YXZ'); o.updateMatrix()
        legs.current!.setMatrixAt(leg++, o.matrix)
      }
    })
    ;[...v.current, ...p.current, legs.current].forEach(m => { if (m) m.instanceMatrix.needsUpdate = true })
    bulbsAt.forEach(([x, z, ew], i) => {
      o.position.set(x, 3, z); o.rotation.set(0, 0, 0); o.scale.setScalar(.35); o.updateMatrix()
      lights.current!.setMatrixAt(i, o.matrix); lights.current!.setColorAt(i, col.set(green(t.current, ew) ? '#22ff55' : '#ff2222'))
    })
    lights.current!.instanceMatrix.needsUpdate = true; lights.current!.instanceColor!.needsUpdate = true
  })
  const fleet = (geo: typeof VEHICLES, total: number, ref: typeof v) => geo.map((g, k) =>
    <instancedMesh key={k + '-' + total} ref={m => { ref.current[k] = m }} args={[g, undefined, Math.ceil((total - k) / geo.length)]} frustumCulled={false}><meshLambertMaterial vertexColors /></instancedMesh>)
  return <>{fleetList.map((m, k) => <instancedMesh key={k + '-' + cars} ref={x => { v.current[k] = x }} args={[m.geo, m.mat, Math.ceil((cars - k) / fleetList.length)]} frustumCulled={false} />)}{fleet(PEOPLE, people, p)}
    <instancedMesh key={'l' + people} ref={legs} args={[LEG, undefined, people * 2]} frustumCulled={false}><meshLambertMaterial vertexColors /></instancedMesh>
    <instancedMesh ref={lights} args={[undefined, undefined, bulbsAt.length]} frustumCulled={false}><sphereGeometry args={[.6, 6, 5]} /><meshBasicMaterial /></instancedMesh>
  </>
}
const bulbsAt = ROADS.slice(1, -1).flatMap(x => ROADS.slice(1, -1).flatMap(z => [[x - 2.3, z - 2.3, true], [x + 2.3, z + 2.3, false]] as [number, number, boolean][]))
const signalPosts: Item[] = bulbsAt.map(([x, z]) => ({ p: [x, 1.5, z], s: [.12, 3, .12], c: '#222222' }))
const marks: Item[] = ROADS.flatMap(v => Array.from({ length: 50 }, (_, i) => -98 + i * 4).filter(a => Math.abs(a - Math.round(a / 20) * 20) > 4).flatMap((a): Item[] => [
  { p: [a, .06, v], s: [1.6, .02, .12], c: '#ffffff' }, { p: [v, .06, a], s: [.12, .02, 1.6], c: '#ffffff' }]))

const zebra: Item[] = ROADS.slice(1, -1).flatMap(x => ROADS.slice(1, -1).flatMap(z => [-1.4, -.7, 0, .7, 1.4].flatMap((k): Item[] => [{ p: [x + k, .065, z - 2.9], s: [.35, .02, 1.3], c: '#eeeeee' }, { p: [x - 2.9, .065, z + k], s: [1.3, .02, .35], c: '#eeeeee' }])))

type Pick = (id: string) => void
function Standing() {
  const h = useKit(HUMAN, 1.7, 'y')
  const m = h[0]
  return <instancedMesh args={[m.geo, m.mat, 14]} frustumCulled={false} ref={mesh => {
    if (!mesh) return
    for (let i = 0; i < 14; i++) { o.position.set(-60 + (i % 7) * 20 + 7.4, .2, -30 + Math.floor(i / 7) * 40 + (i % 3) * 3); o.rotation.set(0, i * 1.9, 0); o.scale.setScalar(1); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) }
    mesh.instanceMatrix.needsUpdate = true
  }} />
}
function City({ cleared, pick }: { cleared: string[]; pick?: Pick }) {
  const kit = useKit(BUILDINGS, 1, 'x'), ruin = useKit(RUIN, 1, 'x')[0]
  const old = buildings.filter((b, i) => i % 29 === 5 && !cleared.includes(`${b.p[0]},${b.p[2]}`))
  return <><instancedMesh key={'r' + old.length} args={[ruin.geo, ruin.mat, old.length]} castShadow receiveShadow
    onClick={e => { if (pick && e.delta < 5) { e.stopPropagation(); const b = old[e.instanceId!]; pick(`${b.p[0]},${b.p[2]}`) } }}
    ref={mesh => { if (!mesh) return; old.forEach((b, i) => { o.position.set(b.p[0], .2, b.p[2]); o.rotation.set(0, 0, 0); o.scale.setScalar(6); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) }); mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere() }} />
  {kit.map((m, k) => {
    const list = buildings.filter((b, i) => i % kit.length === k && i % 29 !== 5 && !cleared.includes(`${b.p[0]},${b.p[2]}`))
    return <instancedMesh key={k + ':' + list.length} args={[m.geo, m.mat, list.length]} castShadow receiveShadow
      onClick={e => { if (pick && e.delta < 5) { e.stopPropagation(); const b = list[e.instanceId!]; pick(`${b.p[0]},${b.p[2]}`) } }}
      ref={mesh => {
        if (!mesh) return
        list.forEach((b, i) => { const tall = b.p[0] > 25 ? 1.5 : 1; o.position.set(b.p[0], .2, b.p[2]); o.rotation.set(0, 0, 0); o.scale.set(b.s[0], b.s[0] * tall, b.s[2]); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) })
        mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere()
      }} />
  })}</>
}
const junctions: Item[] = ROADS.flatMap(x => ROADS.map((z): Item => ({ p: [x, .03, z], s: [4, .04, 4], c: '#45474d' })))
const segs = ROADS.flatMap(line => Array.from({ length: 10 }, (_, k) => k).flatMap(k => {
  const a = -90 + k * 20
  return [{ id: `h:${line}:${k}`, p: [a, .03, line] as [number, number, number], s: [16, .05, 4] as [number, number, number], c: '#45474d' }, { id: `v:${line}:${k}`, p: [line, .03, a] as [number, number, number], s: [4, .05, 16] as [number, number, number], c: '#45474d' }]
}))
const keep = (t: Item, cleared: string[]) => !cleared.some(id => { const [x, z] = id.split(',').map(Number); return Math.abs(t.p[0] - x) < 7 && Math.abs(t.p[2] - z) < 7 && parks.some(p => p.p[0] === x && p.p[2] === z) })
const part = (y: number, s: [number, number, number], c: string, from = trees): Item[] =>
  from.map(([x, , z]) => ({ p: [x, y, z], s, c }))
const trunks = part(0.7, [0.3, 1.4, 0.3], '#6b4a32'), crowns = part(2.2, [1.2, 2, 1.2], '#3f7d3c')
const poles = part(1.6, [0.12, 3.2, 0.12], '#2f3338', lamps), bulbs = part(3.3, [0.5, 0.25, 0.5], '#ffd27a', lamps)
const box = <><boxGeometry /><meshLambertMaterial /></>

export default function Scene({ paused, cars, people, time, shadows, cleared, closed, pick }: { cleared: string[]; closed: string[]; pick?: Pick; time: Time; shadows: boolean; paused: boolean; cars: number; people: number }) {
  return <>
    <Atmosphere time={time} shadows={shadows} />
    <mesh receiveShadow rotation-x={-Math.PI / 2}><planeGeometry args={[320, 320]} /><meshLambertMaterial color="#9c8a62" /></mesh>
    {[walks, poles, signalPosts, zebra, junctions].map((items, i) => <Many key={i} items={items}>{box}</Many>)}
    {[parks.filter(p => !cleared.includes(`${p.p[0]},${p.p[2]}`)), trunks.filter(t => keep(t, cleared)), marks.filter(m => !closed.includes(segment(m.s[0] > 1, m.p[0], m.p[2])))].map((items, i) => <Many key={i + ':' + items.length} items={items} onClick={e => { if (pick && i === 0 && e.delta < 5) { e.stopPropagation(); const p = items[e.instanceId!].p; pick(`${p[0]},${p[2]}`) } }}>{box}</Many>)}
    {pick || closed.length ? segs.map(g => { const gone = closed.includes(g.id); return <mesh key={g.id} position={g.p} onClick={e => { if (pick && e.delta < 5) { e.stopPropagation(); pick(g.id) } }}><boxGeometry args={g.s} /><meshLambertMaterial color={gone ? '#8a6f4d' : '#45474d'} /></mesh> }) : <Many items={segs}>{box}</Many>}
    <Many key={'c' + cleared.length} items={crowns.filter(t => keep(t, cleared))}><icosahedronGeometry args={[.75, 1]} /><meshStandardMaterial flatShading /></Many>
    <Many items={bulbs}><boxGeometry /><meshBasicMaterial /></Many>
    <Standing />
    <City cleared={cleared} pick={pick} />
    <Life cars={cars} people={people} paused={paused} />
    {DISTRICTS.map(d => <Html key={d.name} position={[d.x, 22, d.z]} center zIndexRange={[5, 0]}>
      <div className="pointer-events-none whitespace-nowrap rounded bg-emerald-950/85 px-2 py-1 text-xs font-semibold text-white">{d.name}</div>
    </Html>)}
  </>
}
