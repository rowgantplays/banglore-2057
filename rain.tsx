import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { InstancedMesh, Object3D } from 'three'
const o = new Object3D()
export default function Rain() {
  const ref = useRef<InstancedMesh>(null)
  useFrame(({ camera, clock }) => {
    for (let i = 0; i < 1500; i++) {
      o.position.set(camera.position.x + (i * 37.7 % 60) - 30, 30 - ((clock.elapsedTime * 35 + i * 7.3) % 30), camera.position.z + (i * 91.3 % 60) - 30)
      o.updateMatrix(); ref.current!.setMatrixAt(i, o.matrix)
    }
    ref.current!.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[undefined, undefined, 1500]} frustumCulled={false}><boxGeometry args={[.03, .8, .03]} /><meshBasicMaterial color="#b8d4ee" transparent opacity={.6} /></instancedMesh>
}
