import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { DoubleSide } from 'three';
import { createVase, layerHeight, layers, segments, vaseRadius } from './vase';

function Block({ position, size, color = '#242327', metalness = 0.48 }) {
  return <mesh position={position}>
    <boxGeometry args={size} />
    <meshStandardMaterial color={color} metalness={metalness} roughness={0.52} />
  </mesh>;
}

function Printing({ onFinish }) {
  const geometry = useMemo(() => createVase(), []);
  const nozzle = useRef(null);
  const rail = useRef(null);
  const started = useRef(null);
  const finished = useRef(false);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    if (finished.current) return;
    const elapsed = clock.getElapsedTime();
    started.current ??= elapsed;
    const progress = Math.min(1, (elapsed - started.current) / 7.45);
    const step = Math.floor(progress * layers * 3 * segments);
    geometry.setDrawRange(0, step * 6);
    const printedLayer = Math.floor(step / segments) / 3;
    const angle = 16 * Math.PI * progress;
    const y = printedLayer * layerHeight;
    const radius = vaseRadius(angle, y);
    nozzle.current.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    rail.current.position.y = y + 0.69;
    if (progress === 1) {
      finished.current = true;
      onFinish();
    }
  });

  return <>
    <ambientLight intensity={0.36} />
    <directionalLight position={[3, 4, 4]} color="#fff0d1" intensity={2.65} />
    <pointLight position={[-2, 2.5, -1]} color="#ff9e18" intensity={25} />
    <pointLight position={[1.8, 0.4, 2]} color="#ffd34c" intensity={4} />
    <Block position={[0, -0.15, 0]} size={[4.9, 0.28, 4.4]} color="#2c2926" />
    <Block position={[0, -0.05, 0]} size={[3.6, 0.10, 3.6]} color="#433930" />
    <Block position={[-2.03, 1.75, -1.28]} size={[0.25, 4.1, 0.27]} />
    <Block position={[2.03, 1.75, -1.28]} size={[0.25, 4.1, 0.27]} />
    <Block position={[0, 3.6, -1.28]} size={[4.3, 0.24, 0.29]} />
    <Block position={[0, 0.24, -1.35]} size={[4.3, 0.16, 0.24]} />
    <group ref={rail}><Block position={[0, 0, -1.28]} size={[4.08, 0.17, 0.23]} color="#5a5756" /></group>
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#ffd119" roughness={0.36} metalness={0.12} side={DoubleSide} />
    </mesh>
    <group ref={nozzle}>
      <Block position={[0, 0.72, -0.08]} size={[1.07, 0.71, 0.8]} color="#252326" />
      <Block position={[0, 0.27, 0]} size={[0.42, 0.22, 0.42]} color="#62605d" />
      <mesh position={[0, 0.10, 0]}>
        <cylinderGeometry args={[0.15, 0.034, 0.20, 6]} />
        <meshStandardMaterial color="#d3a554" metalness={0.6} roughness={0.36} />
      </mesh>
      <mesh position={[0, 0.72, 0.326]}>
        <torusGeometry args={[0.245, 0.035, 8, 32]} />
        <meshStandardMaterial color="#555458" roughness={0.65} />
      </mesh>
      {[0, 1, 2, 3].map((blade) =>
        <group key={blade} position={[0, 0.72, 0.329]} rotation={[0, 0, blade * Math.PI / 2 + 0.45]}>
          <Block position={[0.11, 0, 0]} size={[0.22, 0.075, 0.021]} color="#18171a" />
        </group>)}
    </group>
  </>;
}

export default function Printer({ onDone }) {
  const [ready, setReady] = useState(false);
  const [finished, setFinished] = useState(false);
  const finish = useCallback(() => setFinished(true), []);
  useEffect(() => {
    if (!finished) return;
    const timeout = window.setTimeout(onDone, 450);
    return () => window.clearTimeout(timeout);
  }, [finished, onDone]);
  return <div className={'printer-canvas ' + (ready && !finished ? 'ready' : '')} aria-hidden="true">
    <Canvas dpr={[1, 1.6]} camera={{ position: [4, 3.25, 7.1], fov: 35 }}
      onCreated={({ camera }) => { camera.lookAt(0, 1.65, 0); setReady(true); }}>
      <color attach="background" args={['#161310']} />
      <fog attach="fog" args={['#161310', 8, 15]} />
      <Printing onFinish={finish} />
    </Canvas>
  </div>;
}
