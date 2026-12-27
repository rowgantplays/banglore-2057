import { useEffect, useMemo } from 'react'
import { AdditiveBlending, Color, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import { Sky } from '@react-three/drei'
import { building } from './models'
import { ZONES, zoneData } from './zones'
import { lamps } from './city'

const night = { value: 0 }
function glow(test: string, light: string) {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: .85 })
  m.onBeforeCompile = s => {
    s.uniforms.night = night
    s.fragmentShader = 'uniform float night;\n' + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; float lit = ${test}; if (lit > .5) roughnessFactor = .15;`)
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += lit * night * ${light};`)
  }
  m.customProgramCacheKey = () => test
  return m
}
export const cityMat = glow('step(vColor.r*1.5, vColor.b)*step(vColor.b,.3)', 'vec3(.9,.6,.25)')
export const carMat = glow('max(step(.9,vColor.r)*step(.7,vColor.g)*step(vColor.b,.5), step(.9,vColor.r)*step(vColor.g,.02))', 'vColor.rgb*2.')

export const TIMES = {
  Morning: { sky: '#f6d5b8', sun: '#ffd0a0', power: 1.6, amb: 1, pos: [120, 35, 40], night: 0 },
  Day: { sky: '#bcdcf0', sun: '#ffe3b8', power: 2.2, amb: 1.5, pos: [60, 120, 40], night: 0 },
  Evening: { sky: '#e99a74', sun: '#ff8a4c', power: 1.4, amb: .8, pos: [-120, 25, 30], night: .5 },
  Night: { sky: '#0b1530', sun: '#8aa6ff', power: .5, amb: .65, pos: [-40, 90, -60], night: 1 },
}
export type Time = keyof typeof TIMES
const o = new Object3D()
type At = [number, number, number, number, number, number] // x y z sx sy sz
function place(list: At[], tint = false) {
  return (m: InstancedMesh | null) => {
    if (!m) return
    list.forEach(([x, y, z, sx, sy, sz], i) => {
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix(); m.setMatrixAt(i, o.matrix)
      if (tint) m.setColorAt(i, new Color().setScalar(.82 + ((i * 37) % 19) / 100))
    })
    m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere()
  }
}
const clouds: At[] = Array.from({ length: 36 }, (_, i) => [((i % 6) * 70 - 180) + (i * 13) % 30, 95 + (i % 3) * 4, Math.floor(i / 6) * 60 - 160 + (i * 29) % 25, 9 + i % 7, 3, 6 + i % 5])

export function Atmosphere({ time, shadows }: { time: Time; shadows: boolean }) {
  const t = TIMES[time], dark = t.night === 1
  useEffect(() => { night.value = t.night }, [t])
  return <>
    <color attach="background" args={[t.sky]} />
    <fog attach="fog" args={[t.sky, 180, 650]} />
    {!dark && <Sky distance={800} sunPosition={t.pos as [number, number, number]} turbidity={6} />}
    <hemisphereLight args={[t.sky, '#6a5a45', t.amb]} />
    <directionalLight key={String(shadows)} position={t.pos as [number, number, number]} color={t.sun} intensity={t.power} castShadow={shadows}
      shadow-mapSize={[2048, 2048]} shadow-camera-left={-150} shadow-camera-right={150} shadow-camera-top={150} shadow-camera-bottom={-150} shadow-camera-far={450} shadow-bias={-.001} />
    <instancedMesh args={[undefined, undefined, clouds.length]} ref={place(clouds)}><sphereGeometry args={[1, 8, 6]} /><meshBasicMaterial color={dark ? '#1c2747' : '#ffffff'} transparent opacity={dark ? 0 : .55} fog={false} depthWrite={false} /></instancedMesh>
    {t.night > 0 && <instancedMesh args={[undefined, undefined, lamps.length]} ref={place(lamps.map(([x, , z]) => [x, .27, z, 1, 1, 1]))}>
      <cylinderGeometry args={[2.4, 2.4, .02, 12]} /><meshBasicMaterial color="#ffb347" transparent opacity={.22 * t.night} blending={AdditiveBlending} depthWrite={false} />
    </instancedMesh>}
  </>
}

function Zone({ id, cleared, pick }: { id: string; cleared: string[]; pick?: (id: string) => void }) {
  const d = useMemo(() => zoneData(id), [id])
  const geos = useMemo(() => [building('home', 3, '#e7b0a1'), building('House', 2, '#f1e3c6'), building('Shop', 2, '#3d85c6'), building('glass', 6, '#9fc3d9')], [])
  return <>
    <instancedMesh args={[undefined, undefined, d.roads.length]} ref={place(d.roads)} receiveShadow><boxGeometry /><meshStandardMaterial color="#3b3d43" /></instancedMesh>
    <instancedMesh args={[undefined, undefined, d.walks.length]} ref={place(d.walks)} receiveShadow><boxGeometry /><meshStandardMaterial color="#c9c2b4" /></instancedMesh>
    <instancedMesh args={[undefined, undefined, d.walks.length]} ref={place(d.walks.map(w => [w[0] - 7.5, 1.7, w[2] - 7.5, .12, 3, .12]))}><boxGeometry /><meshStandardMaterial color="#2f3338" /></instancedMesh>
    <instancedMesh args={[undefined, undefined, d.walks.length]} ref={place(d.walks.map(w => [w[0] - 7.5, 3.3, w[2] - 7.5, .5, .25, .5]))}><boxGeometry /><meshBasicMaterial color="#ffd27a" /></instancedMesh>
    {geos.map((g, k) => { const list = d.homes.filter(h => h.k === k && !cleared.includes(`${h.x},${h.z}`)); return <instancedMesh key={k + ':' + list.length} onClick={e => { if (pick && e.delta < 5) { e.stopPropagation(); const h = list[e.instanceId!]; pick(`${h.x},${h.z}`) } }} args={[g, cityMat, list.length]} ref={place(list.map(h => [h.x, .2, h.z, 1, 1, 1]), true)} castShadow receiveShadow /> })}
  </>
}
export function Expansion({ owned, preview, cleared, pick }: { cleared: string[]; pick?: (id: string) => void; owned: string[]; preview: boolean }) {
  return <>{ZONES.map(z => owned.includes(z.id) ? <Zone key={z.id} id={z.id} cleared={cleared} pick={pick} /> : preview && <mesh key={z.id} position={[z.x, .5, z.z]}>
    <boxGeometry args={[z.w, .6, z.d]} /><meshBasicMaterial color="#ffd60a" transparent opacity={.3} depthWrite={false} />
  </mesh>)}</>
}
