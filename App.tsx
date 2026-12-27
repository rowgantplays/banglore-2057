import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { MapControls } from '@react-three/drei'
import Scene, { Many } from './Scene'
import Walker from './Walker'
import { TYPES, problem, type Built } from './build'
import { MapView } from './gps'
import { DEFAULT_TUNING, type Tuning } from './vehicles'
import { Drive, type Job, type Hud } from './drive'
import { world } from './signals'
import { zoneData as zd } from './zones'
import Rain from './rain'
import { Environment } from '@react-three/drei'
import { building } from './models'
import { Expansion, TIMES, type Time } from './world'
import { ZONES, ZONE_COST, zoneData } from './zones'
import { DISTRICTS, buildings, parks, plots, type Item, type Plot } from './city'

const QUALITY = { Low: { dpr: .75, cars: 21, people: 24 }, Medium: { dpr: 1, cars: 42, people: 60 }, High: { dpr: 1.5, cars: 63, people: 100 }, Ultra: { dpr: 2, cars: 90, people: 150 } }
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? 'null') ?? d } catch { return d } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* no storage */ } }
const HOMES = ['House', 'Apartment'], JOBS = ['Shop', 'Office', 'IT park', 'Factory', 'School', 'Hospital', 'Police station', 'Water works', 'Power station', 'Metro station', 'Mall']

function Btn({ on, off, onClick, children }: { on?: boolean; off?: boolean; onClick: () => void; children: ReactNode }) {
  return <button disabled={off} onClick={e => { e.currentTarget.blur(); onClick() }} className={`shrink-0 rounded px-3 py-2 text-sm font-medium disabled:opacity-40 ${on ? 'bg-amber-400 text-black' : 'bg-emerald-950 text-white hover:bg-emerald-800 active:bg-emerald-600'}`}>{children}</button>
}
function Aerial({ focus }: { focus: { x: number; z: number; d: number } }) {
  const c = useRef<ComponentRef<typeof MapControls>>(null)
  useEffect(() => { const m = c.current!; m.target.set(focus.x, 0, focus.z); m.object.position.set(focus.x + focus.d * .6, focus.d * .7, focus.z + focus.d); m.update() }, [focus])
  return <MapControls ref={c} maxPolarAngle={1.3} minDistance={20} maxDistance={350} />
}

export default function App() {
  const [street, setStreet] = useState(false), [paused, setPaused] = useState(false)
  const [focus, setFocus] = useState({ x: 0, z: 0, d: 170 })
  const [built, setBuilt] = useState<Built>(() => read('blr-built', {}))
  const [funds, setFunds] = useState<number>(() => read('blr-funds', 5000))
  const [quality, setQuality] = useState<keyof typeof QUALITY>(() => read('blr-quality', 'Low'))
  const [plot, setPlot] = useState<Plot | null>(null), [type, setType] = useState(0), [panel, setPanel] = useState('')
  const [time, setTime] = useState<Time>('Day')
  const [owned, setOwned] = useState<string[]>(() => read('blr-zones', []))
  useEffect(() => write('blr-zones', owned), [owned])
  const [cleared, setCleared] = useState<string[]>(() => read('blr-cleared', []))
  const [closed, setClosed] = useState<string[]>(() => read('blr-closed', []))
  const [target, setTarget] = useState('')
  useEffect(() => { write('blr-cleared', cleared); write('blr-closed', closed) }, [cleared, closed])
  world.cleared = new Set(cleared); world.closed = new Set(closed)
  const extra = useMemo(() => owned.flatMap(id => zoneData(id).plots), [owned])
  const freed = useMemo(() => cleared.flatMap(id => {
    const [x, z] = id.split(',').map(Number), park = parks.some(p => p.p[0] === x && p.p[2] === z)
    const at = park ? [[x - 3.5, z - 3.5], [x + 3.5, z - 3.5], [x - 3.5, z + 3.5], [x + 3.5, z + 3.5]] : [[x, z]]
    return at.map(([px, pz]) => ({ id: `${px},${pz}`, x: px, z: pz, district: DISTRICTS.reduce((a, b) => Math.hypot(b.x - px, b.z - pz) < Math.hypot(a.x - px, a.z - pz) ? b : a).name }))
  }), [cleared])
  const all = useMemo(() => [...plots, ...extra, ...freed], [extra, freed])
  const [job, setJob] = useState<Job | null>(null), [hud, setHud] = useState<Hud | null>(null), [rain, setRain] = useState(false)
  const [wallet, setWallet] = useState<number>(() => read('blr-wallet', 500))
  const [tuning, setTuning] = useState<Tuning>(() => read('blr-tuning', DEFAULT_TUNING))
  const [menu, setMenu] = useState('main'), [saved, setSaved] = useState(false), [cycle, setCycle] = useState(false)
  const money = useCallback((n: number) => setWallet(w => Math.max(0, w + n)), [])
  useEffect(() => { write('blr-wallet', wallet); write('blr-tuning', tuning) }, [wallet, tuning])
  useEffect(() => {
    if (!cycle) return
    const order = Object.keys(TIMES) as Time[], id = setInterval(() => setTime(t => order[(order.indexOf(t) + 1) % order.length]), 45000)
    return () => clearInterval(id)
  }, [cycle])
  const keys = useRef(new Set<string>())
  useEffect(() => { write('blr-built', built); write('blr-funds', funds); write('blr-quality', quality) }, [built, funds, quality])
  const tiles = useMemo<Item[]>(() => all.map(p => ({ p: [p.x, .22, p.z], s: [6, .08, 6], c: '#b5835a' })), [all])
  const q = QUALITY[quality]

  const s = { homes: buildings.length * 12, jobs: buildings.length * 6, School: 1500, Hospital: 800, Transport: 1200, Recreation: 900, upkeep: 0, n: buildings.length }
  for (const b of Object.values(built)) {
    const t = TYPES[b.type], cap = t.capacity * b.level
    s.upkeep += t.upkeep * b.level
    if (t.name !== 'Lane') s.n++
    if (HOMES.includes(t.name)) s.homes += cap
    if (JOBS.includes(t.name)) s.jobs += t.name === 'School' || t.name === 'Hospital' ? Math.round(cap / 5) : cap
    if (t.name === 'School' || t.name === 'Hospital') s[t.name] += cap
    if (t.purpose === 'Transport') s.Transport += cap
    if (t.name === 'Park') s.Recreation += cap * 4
  }
  s.homes += owned.length * 400; s.jobs += owned.length * 200; s.n += owned.length * 40
  const razed = cleared.filter(id => !parks.some(p => `${p.p[0]},${p.p[2]}` === id)).length
  s.homes -= razed * 12; s.jobs -= razed * 6; s.n -= razed
  const pop = s.homes, pct = (a: number) => Math.min(100, Math.round(a / pop * 100))
  const needs = { Housing: 100, Employment: pct(s.jobs / .55), Education: pct(s.School / .2), Healthcare: pct(s.Hospital / .1), Transport: pct(s.Transport / .25), Recreation: pct(s.Recreation / .2) }
  const happy = Math.round(Object.values(needs).reduce((a, b) => a + b) / 6)

  const mine = plot ? built[plot.id] : undefined, t = TYPES[mine?.type ?? type]
  const error = plot && !mine ? problem(plot, type, built) ?? (funds < t.cost ? 'Not enough funds.' : null) : null
  const select = (p: Plot, e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (!street && e.delta < 5) { setPlot(p); setPanel('') } }
  const go = (x: number, z: number, d: number) => { setStreet(false); setJob(null); setFocus({ x, z, d }) }
  const raze = panel === 'Bulldoze' && !job && !street ? setTarget : undefined
  const road = target.includes(':'), fee = road ? 10 : 20
  const confirm = () => { setFunds(funds - fee); if (road) setClosed(closed.includes(target) ? closed.filter(i => i !== target) : [...closed, target]); else setCleared([...cleared, target]); setTarget('') }
  const start = (j: Job) => { setStreet(false); setPlot(null); setHud(null); setPanel(''); setMenu(''); setJob(j) }
  const view = (v: boolean) => { setStreet(v); setJob(null); setPlot(null); setPanel('') }
  const geos = useMemo(() => new Map<string, ReturnType<typeof building>>(), [])
  const geo = (ty: number, level: number) => {
    const k = ty + '-' + level
    if (!geos.has(k)) geos.set(k, building(TYPES[ty].name, Math.max(1, Math.round(TYPES[ty].h / 1.2) + level - 1), TYPES[ty].color))
    return geos.get(k)!
  }
  const hold = (code: string, label: string) => <button aria-label={code} className="h-12 w-12 touch-none select-none rounded bg-white/90 text-xl" onPointerDown={() => keys.current.add(code)} onPointerUp={() => keys.current.delete(code)} onPointerLeave={() => keys.current.delete(code)} onPointerCancel={() => keys.current.delete(code)}>{label}</button>
  const pick = (names: string[]) => <div className="flex flex-wrap gap-1">{TYPES.map((x, i) => names.includes(x.name) && <Btn key={x.name} on={type === i} onClick={() => setType(i)}>{x.name}</Btn>)}<p className="w-full">Then click a brown plot.</p></div>

  return <div className="relative h-full overflow-hidden">
    <Canvas shadows dpr={q.dpr} camera={{ fov: 55, far: 900 }} style={{ touchAction: 'none' }}>
      <Scene paused={paused} cars={q.cars} people={q.people} time={time} shadows={quality === 'High' || quality === 'Ultra'} cleared={cleared} closed={closed} pick={raze} />
      {quality === 'Ultra' && <Environment key={time} resolution={64} environmentIntensity={.35}><color attach="background" args={[TIMES[time].sky]} /></Environment>}
      {rain && <Rain />}
      <Expansion cleared={cleared} pick={raze} owned={owned} preview={panel === 'Expand city'} />
      <Many key={all.length} items={tiles} onClick={e => select(all[e.instanceId!], e)}><boxGeometry /><meshLambertMaterial /></Many>
      {Object.entries(built).map(([id, b]) => { const [x, z] = id.split(',').map(Number); return <mesh key={id} position={[x, .26, z]} geometry={geo(b.type, b.level)} onClick={e => select(all.find(p => p.id === id)!, e)}><meshLambertMaterial vertexColors /></mesh> })}
      {plot && !mine && <mesh position={[plot.x, .3, plot.z]} geometry={geo(type, 1)} raycast={() => null}><meshBasicMaterial color={error ? '#e63946' : '#52ff8f'} transparent opacity={.5} depthWrite={false} /></mesh>}
      {plot && <mesh position={[plot.x, .35, plot.z]} raycast={() => null}><boxGeometry args={[6.6, .1, 6.6]} /><meshBasicMaterial color="#ffd60a" wireframe /></mesh>}
      {job ? <Drive key={job} job={job} tuning={tuning} keys={keys} built={built} owned={owned} onHud={setHud} onMoney={money} /> : street ? <Walker built={built} keys={keys} owned={owned} /> : <Aerial focus={focus} />}
    </Canvas>
    <nav className="absolute left-2 right-2 top-2 z-10 flex gap-1 overflow-x-auto md:right-auto md:w-40 md:flex-col">
      <Btn onClick={() => { view(false); setMenu('main') }}>Main menu</Btn>
      <Btn on={!street && !job} onClick={() => view(false)}>Aerial view</Btn>
      <Btn on={street} onClick={() => view(true)}>Street view</Btn>
      <Btn onClick={() => go(0, 0, 170)}>Whole city</Btn>
      {DISTRICTS.map(d => <Btn key={d.name} onClick={() => go(d.x, d.z, 55)}>{d.name}</Btn>)}
    </nav>
    <div className="absolute left-2 top-14 z-10 rounded bg-white/90 px-3 py-1 text-xs md:left-auto md:right-2 md:top-2">Population {pop} | Buildings {s.n} | Funds ₹{funds} lakh | Auto wallet ₹{wallet} | Jobs {s.jobs} | Happiness {happy}%</div>
    {job && <div className="absolute right-2 top-24 z-10 w-64 max-w-[95%] rounded bg-black/75 p-2 text-center text-xs text-white md:top-12">
      {hud && <><p className="text-sm font-bold">{hud.text}{job === 'Taxi' && `: ${hud.dist} m, next turn ${hud.turn}`}</p><p>{hud.speed} km/h | Fuel {hud.fuel}% | Damage {hud.damage}% | Signal {hud.signal} | {hud.time}s</p><p className="text-amber-300">{hud.message}</p></>}
      <p>W drive, S brake or reverse, A/D steer, Space handbrake</p>
      <div className="mt-1 flex flex-wrap justify-center gap-1">{[['KeyH', 'Horn (H)'], ['KeyL', 'Lights (L)'], ['KeyQ', 'Left (Q)'], ['KeyE', 'Right (E)'], ['KeyC', 'Driver seat / chase (C)'], ['KeyF', 'Refuel (F)'], ['KeyR', 'Repair (R)']].map(([c, l]) => <Btn key={c} onClick={() => dispatchEvent(new CustomEvent('drivekey', { detail: c }))}>{l}</Btn>)}<Btn onClick={() => go(0, 0, 170)}>End job</Btn></div>
    </div>}
    {job && <div className="absolute bottom-16 left-2 z-10 grid grid-cols-3 gap-1 md:hidden"><i />{hold('KeyW', '↑')}<i />{hold('KeyA', '←')}{hold('KeyS', '↓')}{hold('KeyD', '→')}</div>}
    {job && hud && <div className="absolute bottom-16 right-2 z-10 hidden md:block"><MapView size={150} me={hud.me} target={job === 'Taxi' ? hud.target : undefined} path={hud.path} /></div>}
    {job && hud?.fpp && <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-40 items-start justify-center gap-6 rounded-t-[50%] border-t-8 border-yellow-500 bg-neutral-900 pt-6 text-white">
      <span className={hud.blink === 'KeyQ' ? 'animate-pulse text-3xl text-amber-400' : 'text-3xl opacity-20'}>◀</span>
      <div className="text-center"><p className="text-4xl font-bold">{hud.speed}</p><p className="text-xs">km/h | Fuel {hud.fuel}%{hud.lights ? ' | Lights on' : ''}</p></div>
      <span className={hud.blink === 'KeyE' ? 'animate-pulse text-3xl text-amber-400' : 'text-3xl opacity-20'}>▶</span>
    </div>}
    {menu && <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-2 overflow-y-auto bg-emerald-950/90 p-4 text-white">
      <h1 className="mb-2 text-3xl font-black text-amber-400">Bengaluru Auto Simulator</h1>
      {menu === 'main' && <div className="flex w-56 flex-col gap-2">
        <Btn onClick={() => setMenu('')}>Start game</Btn>
        <Btn onClick={() => start('Free')}>Free drive</Btn>
        <Btn onClick={() => start('Taxi')}>Taxi missions</Btn>
        <Btn onClick={() => setMenu('garage')}>Garage</Btn>
        <Btn onClick={() => setMenu('map')}>Map</Btn>
        <Btn onClick={() => { setMenu(''); setPanel('Settings') }}>Settings</Btn>
        <Btn onClick={() => { write('blr-built', built); write('blr-funds', funds); write('blr-wallet', wallet); write('blr-tuning', tuning); setSaved(true) }}>{saved ? 'Game saved' : 'Save game'}</Btn>
      </div>}
      {menu === 'garage' && <div className="w-64">
        {([['top', 'Maximum speed', 8, 25], ['acc', 'Acceleration', 3, 14], ['turn', 'Handling', 1.4, 3.4]] as const).map(([k, label, min, max]) => <label key={k} className="mb-3 block">{label}: {k === 'top' ? `${Math.round(tuning.top * 3.6)} km/h` : tuning[k]}
          <input type="range" className="w-full" min={min} max={max} step={k === 'turn' ? .2 : 1} value={tuning[k]} onChange={e => setTuning({ ...tuning, [k]: Number(e.target.value) })} /></label>)}
        <Btn onClick={() => setTuning(DEFAULT_TUNING)}>Reset tuning</Btn>
      </div>}
      {menu === 'map' && <MapView size={360} />}
      {menu !== 'main' && <Btn onClick={() => setMenu('main')}>Back</Btn>}
    </div>}
    {street && <>
      <p className="absolute left-1/2 top-24 z-10 w-max max-w-[90%] -translate-x-1/2 rounded bg-black/70 px-3 py-1 text-center text-xs text-white md:top-12">Click the city to look with the mouse. W forward, A left, S back, D right. Esc frees the mouse. On touch, drag to look.</p>
      <div className="absolute bottom-16 left-2 z-10 grid grid-cols-3 gap-1 md:hidden"><i />{hold('KeyW', '↑')}<i />{hold('KeyA', '←')}{hold('KeyS', '↓')}{hold('KeyD', '→')}</div>
    </>}
    <nav className="absolute bottom-2 left-2 right-2 z-10 flex justify-center-safe gap-1 overflow-x-auto">
      {['Build', 'Bulldoze', 'Roads', 'Transport', 'Residents', 'Economy', 'Expand city', 'Drive', 'Settings'].map(n => <Btn key={n} on={panel === n} onClick={() => { setPanel(panel === n ? '' : n); setPlot(null); if (n === 'Expand city') go(0, 0, 230) }}>{n}</Btn>)}
    </nav>
    {(panel || plot) && <aside className="absolute bottom-16 right-2 z-20 max-h-[55%] w-72 overflow-y-auto rounded-lg bg-white p-3 text-sm shadow-lg">
      <h2 className="mb-2 font-bold">{plot ? `Plot in ${plot.district}` : panel}</h2>
      {plot ? <>
        {!mine && <select aria-label="Building type" className="mb-2 w-full rounded border p-1" value={type} onChange={e => setType(Number(e.target.value))}>{TYPES.map((x, i) => <option key={x.name} value={i}>{x.name}</option>)}</select>}
        <p>{t.name}{mine && `, level ${mine.level}`}. Cost ₹{t.cost} lakh. Residents {HOMES.includes(t.name) ? t.capacity * (mine?.level ?? 1) : 0}. Jobs {JOBS.includes(t.name) ? Math.round(t.capacity * (mine?.level ?? 1) / (['School', 'Hospital'].includes(t.name) ? 5 : 1)) : 0}. Upkeep ₹{t.upkeep * (mine?.level ?? 1)} lakh a year.</p>
        {error && <p className="text-red-700">{error}</p>}
        <div className="mt-2 flex gap-1">
          {mine ? <>
            <Btn off={mine.level >= 3 || t.h < 1 || funds < t.cost} onClick={() => { setFunds(funds - t.cost); setBuilt({ ...built, [plot.id]: { ...mine, level: mine.level + 1 } }) }}>Upgrade</Btn>
            <Btn onClick={() => { const n = { ...built }; delete n[plot.id]; setBuilt(n); setFunds(funds + Math.round(t.cost * mine.level / 2)) }}>Demolish</Btn>
          </> : <Btn off={!!error} onClick={() => { setFunds(funds - t.cost); setBuilt({ ...built, [plot.id]: { type, level: 1 } }) }}>Build</Btn>}
          <Btn onClick={() => setPlot(null)}>{mine ? 'Close' : 'Cancel'}</Btn>
        </div>
      </> : <>
        {panel === 'Build' && pick(TYPES.map(x => x.name).filter(n => n !== 'Lane'))}
        {panel === 'Roads' && pick(['Lane'])}
        {panel === 'Transport' && <>{pick(['Bus stop', 'Metro station'])}<p>{q.cars} vehicles on the road. Capacity {s.Transport}.</p></>}
        {panel === 'Residents' && Object.entries(needs).map(([k, v]) => <p key={k}>{k}: {v}%</p>)}
        {panel === 'Economy' && <p>Funds ₹{funds} lakh. Upkeep of your buildings ₹{s.upkeep} lakh a year. Demolishing refunds half. Yearly income and upkeep charges are not active yet.</p>}
        {panel === 'Expand city' && ZONES.map(z => <div key={z.id} className="mb-1 flex items-center gap-2"><Btn off={owned.includes(z.id) || funds < ZONE_COST} onClick={() => { setFunds(funds - ZONE_COST); setOwned([...owned, z.id]) }}>{owned.includes(z.id) ? `${z.id} unlocked` : `Unlock ${z.id}, ₹${ZONE_COST} lakh`}</Btn></div>)}
        {panel === 'Drive' && <div className="flex flex-wrap gap-1"><Btn onClick={() => start('Free')}>Free drive</Btn><Btn onClick={() => start('Taxi')}>Taxi missions</Btn></div>}
        {panel === 'Settings' && <div className="flex flex-wrap gap-1">
          {(Object.keys(QUALITY) as (keyof typeof QUALITY)[]).map(k => <Btn key={k} on={quality === k} onClick={() => setQuality(k)}>{k}</Btn>)}
          {(Object.keys(TIMES) as Time[]).map(k => <Btn key={k} on={time === k} onClick={() => setTime(k)}>{k}</Btn>)}
          <Btn on={cycle} onClick={() => setCycle(!cycle)}>Day cycle</Btn>
          <Btn on={rain} onClick={() => setRain(!rain)}>Rain</Btn>
          <Btn on={paused} onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</Btn>
          <Btn onClick={() => go(0, 0, 170)}>Reset camera</Btn>
        </div>}
        <div className="mt-2"><Btn onClick={() => setPanel('')}>Close panel</Btn></div>
      </>}
    </aside>}
  </div>
}
