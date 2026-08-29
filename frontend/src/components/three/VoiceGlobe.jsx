import { useMemo, useRef, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * A point-cloud globe with a waveform running round its equator and twelve
 * language nodes on orbital arcs.
 *
 * The shape is meant to say what the product does — one voice, twelve
 * languages — rather than being an abstract blob. The equator band is a real
 * sine-sum waveform, not noise, so it reads as audio.
 */

const LANGUAGES = [
  'ES', 'FR', 'DE', 'IT', 'PT', 'JA',
  'KO', 'ZH', 'HI', 'AR', 'NL', 'TR',
];

const ACCENT = '#E39B4C';
const INK = '#E9E6E1';
const DIM = '#5B6169';

/** Points scattered on a sphere via the golden-angle spiral, which spaces
 *  them evenly instead of clumping at the poles the way naive lat/long does. */
function useSpherePoints(count, radius) {
  return useMemo(() => {
    const positions = new Float32Array(count * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const ring = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      positions[i * 3] = Math.cos(theta) * ring * radius;
      positions[i * 3 + 1] = y * radius;
      positions[i * 3 + 2] = Math.sin(theta) * ring * radius;
    }
    return positions;
  }, [count, radius]);
}

function Shell({ radius }) {
  const ref = useRef();
  const positions = useSpherePoints(1400, radius);

  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.07;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={positions.length / 3}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.018}
        color={DIM}
        transparent
        opacity={0.55}
        sizeAttenuation
      />
    </points>
  );
}

/** The equator band. Vertices are displaced by a sum of sines, then animated,
 *  so it behaves like a waveform wrapped into a ring. */
function WaveformRing({ radius }) {
  const ref = useRef();
  const segments = 240;

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array((segments + 1) * 3), 3),
    );
    return geo;
  }, [segments]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pos = geometry.attributes.position;

    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      // Three incommensurate frequencies — the result never visibly loops.
      const amp =
        Math.sin(a * 6 + t * 1.1) * 0.05 +
        Math.sin(a * 11 - t * 0.7) * 0.03 +
        Math.sin(a * 17 + t * 1.9) * 0.017;
      const r = radius + amp;
      pos.setXYZ(i, Math.cos(a) * r, Math.sin(a * 3 + t) * 0.012, Math.sin(a) * r);
    }
    pos.needsUpdate = true;
    if (ref.current) ref.current.rotation.y = -t * 0.05;
  });

  return (
    <line ref={ref} geometry={geometry}>
      <lineBasicMaterial color={ACCENT} transparent opacity={0.85} />
    </line>
  );
}

/** One language: a small node on an inclined orbit, with a faint trail ring. */
function LanguageNode({ index, total, radius }) {
  const group = useRef();
  const dot = useRef();

  // Spread the orbits across inclinations so they don't overlap into a band.
  const { tilt, speed, phase, orbit } = useMemo(() => {
    const spread = (index / total) * Math.PI - Math.PI / 2;
    return {
      tilt: spread * 0.55,
      speed: 0.16 + (index % 4) * 0.035,
      phase: (index / total) * Math.PI * 2,
      orbit: radius * (1.24 + (index % 3) * 0.1),
    };
  }, [index, total, radius]);

  useFrame(({ clock }) => {
    const a = phase + clock.getElapsedTime() * speed;
    if (dot.current) {
      dot.current.position.set(Math.cos(a) * orbit, 0, Math.sin(a) * orbit);
    }
    if (group.current) group.current.rotation.z = tilt;
  });

  const ringGeometry = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * orbit, 0, Math.sin(a) * orbit));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [orbit]);

  return (
    <group ref={group}>
      <line geometry={ringGeometry}>
        <lineBasicMaterial color={DIM} transparent opacity={0.16} />
      </line>
      <mesh ref={dot}>
        <sphereGeometry args={[0.028, 12, 12]} />
        <meshBasicMaterial color={index % 3 === 0 ? ACCENT : INK} />
      </mesh>
    </group>
  );
}

/** Tilts the whole assembly toward the pointer — enough to feel responsive,
 *  not so much that it becomes a toy. */
function Parallax({ children, strength = 0.16 }) {
  const ref = useRef();

  useFrame(({ pointer }, delta) => {
    if (!ref.current) return;
    const tx = pointer.y * strength;
    const ty = pointer.x * strength;
    // Damped, so the motion trails the cursor instead of snapping to it.
    ref.current.rotation.x += (tx - ref.current.rotation.x) * Math.min(1, delta * 3);
    ref.current.rotation.y += (ty - ref.current.rotation.y) * Math.min(1, delta * 3);
  });

  return <group ref={ref}>{children}</group>;
}

function Scene({ radius }) {
  return (
    <Parallax>
      <Shell radius={radius} />
      <WaveformRing radius={radius} />
      {LANGUAGES.map((code, i) => (
        <LanguageNode key={code} index={i} total={LANGUAGES.length} radius={radius} />
      ))}
    </Parallax>
  );
}

export default function VoiceGlobe({
  radius = 1,
  className,
  style,
  interactive = true,
}) {
  const reduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return (
    <div
      className={className}
      style={{ width: '100%', height: '100%', ...style }}
      aria-hidden="true"
    >
      <Canvas
        camera={{ position: [0, 0.5, 3.6], fov: 42 }}
        // Capping DPR matters: this is a full-screen canvas of live geometry
        // and an uncapped retina buffer is where the frame budget goes.
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        style={{ pointerEvents: interactive ? 'auto' : 'none', background: 'transparent' }}
        frameloop={reduced ? 'demand' : 'always'}
      >
        <Suspense fallback={null}>
          <Scene radius={radius} />
        </Suspense>
      </Canvas>
    </div>
  );
}
