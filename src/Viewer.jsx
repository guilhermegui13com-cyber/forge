import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, invalidate, useLoader, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { Minus, Plus, RotateCcw } from 'lucide-react';

const initialCamera = [3.2, 2.4, 4.8];

function Model({ model }) {
  const asset = useLoader(STLLoader, model.geometry);
  const geometry = useMemo(() => {
    const clone = asset.clone();
    clone.computeBoundingBox();
    const { min, max } = clone.boundingBox;
    const size = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    if (!Number.isFinite(size) || size <= 0) {
      clone.dispose();
      throw new Error('Modelo STL vazio ou inválido.');
    }
    clone.center();
    const scale = 2.25 / size;
    clone.scale(scale, scale, scale);
    return clone;
  }, [asset]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry}><meshStandardMaterial color="#ffd119" roughness={0.43} metalness={0.08} /></mesh>;
}

function Controls({ controlsRef }) {
  const { camera, gl, invalidate: render } = useThree();
  useEffect(() => {
    const controls = new OrbitControls(camera, gl.domElement);
    controls.enablePan = false;
    controls.minDistance = 2.4;
    controls.maxDistance = 10;
    controls.addEventListener('change', render);
    controlsRef.current = controls;
    return () => {
      controlsRef.current = null;
      controls.dispose();
    };
  }, [camera, gl, render, controlsRef]);
  return null;
}

export default function Viewer({ model }) {
  const controls = useRef(null);
  const [ready, setReady] = useState(false);

  function zoom(factor) {
    const orbit = controls.current;
    if (!orbit) return;
    const offset = orbit.object.position.clone().sub(orbit.target);
    const distance = Math.max(orbit.minDistance, Math.min(orbit.maxDistance, offset.length() * factor));
    orbit.object.position.copy(orbit.target).add(offset.setLength(distance));
    orbit.update();
    invalidate();
  }

  return <>
    <Suspense fallback={<p className="viewer-status" role="status">Carregando arquivo STL…</p>}>
      <Canvas frameloop="demand" dpr={[1, 1.7]} camera={{ position: initialCamera, fov: 35 }}
        onCreated={() => setReady(true)}>
        <color attach="background" args={['#1a1a1c']} />
        <ambientLight intensity={1.05} />
        <directionalLight position={[3, 4, 4]} intensity={2.2} color="#fff4d1" />
        <directionalLight position={[-3, 1, -2]} intensity={1.5} color="#ffae28" />
        <Model model={model} />
        <Controls controlsRef={controls} />
      </Canvas>
    </Suspense>
    {ready && <div className="viewer-actions" aria-label="Controles de zoom" role="group">
      <button className="button" aria-label="Aproximar" onClick={() => zoom(0.83)}><Plus size={19} /></button>
      <button className="button" aria-label="Afastar" onClick={() => zoom(1.2)}><Minus size={19} /></button>
      <button className="button" aria-label="Restaurar visualização" onClick={() => controls.current?.reset()}><RotateCcw size={17} /></button>
    </div>}
  </>;
}
