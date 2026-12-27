import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Group, MeshStandardMaterial, Vector3 } from 'three'
import { PEOPLE } from './models'
import { route as gps, type P } from './gps'
import type { Tuning } from './vehicles'
import { blocked, type Built } from './build'
import { useKit, AUTO } from './kit'
import { clock, green, world } from './signals'

export type Job = 'Taxi' | 'Free'
// stops sit mid-block on a road
const stop = (i: number, j: number): P => [-80 + (i % 9) * 20, -70 + (j % 8) * 20]
function mission(n: number): { at: P; text: string }[] {
  const who = ['Asha', 'Ravi', 'Meena', 'Imran', 'Joseph', 'Lakshmi'][n % 6]
  return [{ at: stop(n * 4 + 1, n * 3 + 2), text: `Pick up ${who}` }, { at: stop(n * 7 + 5, n * 5 + 6), text: `Drop ${who}` }]
}
function horn() {
  const a = new AudioContext(), o = a.createOscillator(), g = a.createGain()
  o.type = 'square'; o.frequency.value = 390; g.gain.value = .08; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + .35); o.onended = () => a.close()
}
export type Hud = { speed: number; fuel: number; damage: number; text: string; dist: number; turn: string; time: number; signal: string; message: string; me: P; target: P; path: P[]; fpp: boolean; lights: boolean; blink: string }
type Props = { job: Job; keys: { current: Set<string> }; tuning: Tuning; built: Built; owned: string[]; onHud: (h: Hud) => void; onMoney: (n: number) => void }

export function Drive({ job, keys, tuning, built, owned, onHud, onMoney }: Props) {
  const camera = useThree(s => s.camera), free = job === 'Free'
  const auto = useKit(AUTO, 2.3, 'z')[0], steer = useRef(0)
  const car = useRef<Group>(null), arrow = useRef<Group>(null)
  const [step, setStep] = useState(0), [n, setN] = useState(0)
  const [lights, setLights] = useState(false), [blink, setBlink] = useState('')
  const legs = useMemo(() => mission(n), [n])
  const s = useRef({ x: 0, z: 10, yaw: 0, v: 0, fuel: 100, damage: 0, time: 0, tick: 0, message: '', cockpit: false, start: 0 })
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault()
      keys.current.add(e.code)
      if (!e.repeat) press(e.code)
    }
    const press = (c: string) => {
      const g = s.current
      if (c === 'KeyH') horn()
      if (c === 'KeyL') setLights(v => !v)
      if (c === 'KeyC') g.cockpit = !g.cockpit
      if (c === 'KeyQ' || c === 'KeyE') setBlink(b => b === c ? '' : c)
      if (c === 'KeyF' && Math.abs(g.v) < 1) { onMoney(-Math.ceil(100 - g.fuel)); g.fuel = 100; g.message = 'Refuelled' }
      if (c === 'KeyR' && Math.abs(g.v) < 1) { onMoney(-Math.ceil(g.damage * 2)); g.damage = 0; g.message = 'Repaired' }
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.code)
    const tap = (e: Event) => press((e as CustomEvent<string>).detail)
    const held = keys.current
    addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('drivekey', tap)
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('drivekey', tap); held.clear() }
  }, [keys, onMoney])
  useFrame(({ clock: c }, raw) => {
    const g = s.current, k = keys.current, dt = Math.min(raw, .05)
    const gas = g.fuel > 0 ? Number(k.has('KeyW')) - Number(k.has('KeyS')) : 0
    g.v += gas * tuning.acc * (gas * g.v < 0 ? 2.5 : 1) * dt
    g.v *= 1 - (k.has('Space') ? 3 : .35) * dt
    g.v = Math.max(-5, Math.min(tuning.top * (1 - g.damage / 200), g.v))
    steer.current += (Number(k.has('KeyA')) - Number(k.has('KeyD')) - steer.current) * Math.min(1, 7 * dt)
    g.yaw += steer.current * tuning.turn * Math.max(-1, Math.min(1, g.v / 5)) * dt
    const fx = Math.sin(g.yaw), fz = Math.cos(g.yaw), x = g.x + fx * g.v * dt, z = g.z + fz * g.v * dt
    const nose = Math.sign(g.v) * 1.6
    if (blocked(x + fx * nose, z + fz * nose, built, owned)) { g.damage = Math.min(100, g.damage + Math.abs(g.v)); g.v *= -.3; g.message = 'Crash! Stop and press R to repair' }
    else {
      // red light: fine when entering a junction against the signal
      const ew = Math.abs(fx) > Math.abs(fz), a = ew ? g.x : g.z, b = ew ? x : z, line = Math.round(b / 20) * 20 - Math.sign(b - a) * 3
      if ((a - line) * (b - line) < 0 && !green(clock.t, ew)) { onMoney(-50); g.message = 'Jumped a red light: fined ₹50' }
      g.x = x; g.z = z
    }
    g.fuel = Math.max(0, g.fuel - Math.abs(g.v) * dt * .08); g.time += dt
    const [tx, tz] = legs[step].at, dist = Math.hypot(tx - g.x, tz - g.z)
    if (!free && dist < 5 && Math.abs(g.v) < 1.5) {
      if (step === 0) { g.start = g.time; g.message = 'Passenger aboard. Follow the blue route'; setStep(1) }
      else {
        const length = Math.hypot(legs[1].at[0] - legs[0].at[0], legs[1].at[1] - legs[0].at[1])
        const bonus = g.time - g.start < length / 4 + 15 ? 30 : 0
        const pay = Math.max(20, Math.round(30 + length * 1.5 + bonus - g.damage))
        onMoney(pay); g.message = `Trip complete. +₹${pay}${bonus ? ' with a quick-trip reward' : ''}`
        g.time = 0; setStep(0); setN(n + 1)
      }
    }
    const path: P[] = free ? [] : gps([g.x, g.z], [tx, tz])
    const next = path.find(p => Math.hypot(p[0] - g.x, p[1] - g.z) > 5) ?? [tx, tz]
    world.player = [g.x, g.z]
    car.current!.position.set(g.x, .05 + Math.sin(g.time * 22) * .012 * Math.min(1, Math.abs(g.v) / 4), g.z); car.current!.rotation.set(0, g.yaw, steer.current * g.v * .006, 'YXZ'); car.current!.visible = !g.cockpit
    const angle = Math.atan2(next[0] - g.x, next[1] - g.z)
    arrow.current!.position.set(g.x + fx * 2, 4, g.z + fz * 2); arrow.current!.rotation.y = angle
    const back = g.cockpit ? -.5 : 7, high = g.cockpit ? 1.5 : 3.6
    camera.position.lerp(new Vector3(g.x - fx * back, high, g.z - fz * back), g.cockpit ? 1 : 1 - Math.exp(-6 * dt))
    camera.lookAt(g.x + fx * 8, 1.5, g.z + fz * 8)
    car.current!.children.forEach((m, i) => { if (i > 0 && i < 3) m.visible = blink === (i === 1 ? 'KeyQ' : 'KeyE') && c.elapsedTime % .8 < .4 })
    if ((g.tick += dt) > .2) {
      g.tick = 0
      const rel = Math.atan2(Math.sin(angle - g.yaw), Math.cos(angle - g.yaw))
      onHud({ speed: Math.round(Math.abs(g.v) * 3.6), fuel: Math.round(g.fuel), damage: Math.round(g.damage), text: free ? 'Free drive' : legs[step].text, me: [g.x, g.z], target: [tx, tz], path, fpp: g.cockpit, lights, blink, dist: Math.round(dist), turn: Math.abs(rel) < .5 ? 'ahead' : Math.abs(rel) > 2.4 ? 'behind you' : rel > 0 ? 'to the left' : 'to the right', time: Math.round(g.time), signal: green(clock.t, Math.abs(fx) > Math.abs(fz)) ? 'Green' : 'Red', message: g.message })
    }
  })
  const [tx, tz] = legs[step].at
  return <>
    <group ref={car}>
      <mesh geometry={auto.geo} material={auto.mat} castShadow />
      {[.9, -.9].map(x => <mesh key={x} position={[x, 1, 0]} visible={false}><boxGeometry args={[.2, .2, .5]} /><meshBasicMaterial color="#ff9900" /></mesh>)}
      {lights && <pointLight position={[0, 1.2, 3]} intensity={40} distance={18} color="#fff3c0" />}
    </group>
    <group ref={arrow} visible={!free}><mesh rotation-x={Math.PI / 2}><coneGeometry args={[.5, 1.4, 8]} /><meshBasicMaterial color="#22d3ee" /></mesh></group>
    <mesh position={[tx, 6, tz]} visible={!free}><cylinderGeometry args={[1.5, 1.5, 12, 16, 1, true]} /><meshBasicMaterial color="#22d3ee" transparent opacity={.35} depthWrite={false} side={2} /></mesh>
    {!free && step === 0 && <mesh geometry={PEOPLE[n % PEOPLE.length]} position={[tx + 2.7, .2, tz]}><meshLambertMaterial vertexColors /></mesh>}
  </>
}
