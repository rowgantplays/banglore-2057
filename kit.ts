import { useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { BufferGeometry, Material, Mesh, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import a from './building_A.glb?url'
import b from './building_B.glb?url'
import c from './building_C.glb?url'
import d from './building_D.glb?url'
import e from './building_E.glb?url'
import f from './building_F.glb?url'
import g from './building_G.glb?url'
import h from './building_H.glb?url'
import c1 from './car_hatchback.glb?url'
import c2 from './car_sedan.glb?url'
import c3 from './car_stationwagon.glb?url'
import c4 from './car_police.glb?url'
import coupe from './coupe.glb?url'
import modern from './modern.glb?url'
import ruin from './ruin.glb?url'
import human from './human.glb?url'
import taxi from './car_taxi.glb?url'
export const BUILDINGS = [a, b, c, d, e, f, g, h], CARS = [coupe, modern, c1, c2, c3, c4, taxi], COUPE = [coupe], MODERN = [modern], RUIN = [ruin], HUMAN = [human]
// merge each model, stand it on the ground and scale it so the chosen side equals size
export function useKit(urls: string[], size: number, side: 'x' | 'y' | 'z') {
  const models = useGLTF(urls, false)
  return useMemo(() => models.map(m => {
    const parts: BufferGeometry[] = []; let mat!: Material
    m.scene.updateMatrixWorld(true)
    m.scene.traverse(o => { if (o instanceof Mesh) { parts.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); mat = o.material } })
    const geo = mergeGeometries(parts); geo.computeBoundingBox()
    const box = geo.boundingBox!, mid = box.getCenter(new Vector3()), s = size / (box.max[side] - box.min[side])
    geo.translate(-mid.x, -box.min.y, -mid.z).scale(s, s, s)
    return { geo, mat }
  }), [models, size, side])
}
