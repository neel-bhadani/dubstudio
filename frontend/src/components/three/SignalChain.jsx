import { useMemo, useRef, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * The pipeline as a signal, not as a diagram.
 *
 * A single stream of particles flows left to right. Around the centre it
 * separates into two lanes — the vocal lifting away in accent, the music and
 * effects settling below in the "ok" green — passes the three stages that act
 * on speech, then recombines into one stream on the way out.
 *
 * That is literally what the worker does to a file, so the hero says what the
 * product is rather than decorating around it. Colour carries the meaning:
 * accent is the part being replaced, green the part preserved, and the two are
 * only separated where the streams genuinely are.
 *
 * Every particle's path is computed in the vertex shader from three static
 * attributes, so 26k points cost one draw call and no per-frame CPU work —
 * which is what makes this viable on the integrated graphics the project
 * targets.
 */

// Straight from styles/tokens.css. Kept as literals rather than read from CSS
// so the scene has no dependency on stylesheet load order.
const ACCENT = '#E39B4C';
const OK = '#6BB39B';
const INK = '#E9E6E1';

const COUNT = 26000;
// Roughly a third of the energy in a mix is voice; the rest is the bed.
const VOICE_SHARE = 0.38;

const VERT = /* glsl */ `
  attribute float aT;
  attribute float aLane;
  attribute float aSeed;

  uniform float uTime;
  uniform float uScale;
  uniform vec3 uAccent;
  uniform vec3 uOk;
  uniform vec3 uInk;

  varying vec3 vColor;
  varying float vFade;

  const float X0 = -8.5;
  const float X1 =  8.5;

  void main() {
    // fract() recycles a particle to the start once it leaves the far end,
    // so the stream is continuous without ever reallocating the buffer.
    float t = fract(aT + uTime * 0.035);
    float x = mix(X0, X1, t);

    // The separation envelope: one stream in, two through the middle, one out.
    float open  = smoothstep(-5.2, -1.6, x);
    float close = 1.0 - smoothstep(2.2, 5.6, x);
    float sep = open * close;

    // A real sum of sines rather than noise, so the band reads as audio.
    float ph = aSeed * 6.2831853;
    float w = sin(x * 1.55 + ph + uTime * 1.15) * 0.30
            + sin(x * 3.10 - uTime * 0.80 + ph * 0.5) * 0.15
            + sin(x * 6.20 + uTime * 1.90) * 0.05;

    // Speech bunches and thins; a music bed stays broad and even. Gating only
    // the voice lane is what keeps the two from reading as the same material.
    float voiceGate = 0.55 + 0.45 * sin(x * 0.9 - uTime * 1.4 + ph);
    float amp = mix(0.85, 0.55 + voiceGate, (aLane + 1.0) * 0.5);

    float y = w * amp + aLane * sep * 1.42;
    float z = (aSeed - 0.5) * (1.15 - sep * 0.35);

    vec4 mv = modelViewMatrix * vec4(vec3(x, y, z), 1.0);

    // Neutral where the streams are one, hue-separated only where they part.
    vec3 lane = aLane > 0.0 ? uAccent : uOk;
    vColor = mix(uInk * 0.72, lane, sep * 0.94);

    // Fade at both ends so particles enter and leave instead of popping.
    vFade = smoothstep(0.0, 0.10, t) * (1.0 - smoothstep(0.88, 1.0, t));

    gl_PointSize = (aLane > 0.0 ? 2.15 : 1.55) * uScale * (10.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

// No precision qualifier here on purpose: three prepends one to both stages,
// and redeclaring it mediump would leave these varyings mediump in the
// fragment shader while the vertex shader declares them highp. A varying whose
// precision differs between stages is a link error on some drivers — a black
// canvas with nothing in the console but a shader log.
const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vFade;

  void main() {
    // Round the point sprite and soften its edge; a square particle at this
    // density reads as compression artefacts.
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = dot(d, d);
    if (r > 0.25) discard;
    float soft = 1.0 - smoothstep(0.06, 0.25, r);
    gl_FragColor = vec4(vColor, soft * vFade * 0.92);
  }
`;

function Stream() {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScale: { value: 1 },
      uAccent: { value: new THREE.Color(ACCENT) },
      uOk: { value: new THREE.Color(OK) },
      uInk: { value: new THREE.Color(INK) },
    }),
    [],
  );

  const attrs = useMemo(() => {
    const t = new Float32Array(COUNT);
    const lane = new Float32Array(COUNT);
    const seed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      t[i] = Math.random();
      lane[i] = Math.random() < VOICE_SHARE ? 1 : -1;
      seed[i] = Math.random();
    }
    // position is required by three but every coordinate is derived in the
    // shader, so it only ever needs to be the right length.
    return { t, lane, seed, position: new Float32Array(COUNT * 3) };
  }, []);

  useFrame(({ size }, delta) => {
    uniforms.uTime.value += delta;
    // Shrink points and let the caller pull the camera back on narrow
    // viewports, so the whole chain stays in frame on a phone.
    uniforms.uScale.value = Math.min(1, Math.max(0.55, size.width / 1200));
  });

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={COUNT}
          array={attrs.position}
          itemSize={3}
        />
        <bufferAttribute attach="attributes-aT" count={COUNT} array={attrs.t} itemSize={1} />
        <bufferAttribute attach="attributes-aLane" count={COUNT} array={attrs.lane} itemSize={1} />
        <bufferAttribute attach="attributes-aSeed" count={COUNT} array={attrs.seed} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={VERT}
        fragmentShader={FRAG}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** Rings sit only where the pipeline actually touches speech — transcribe,
 *  translate, synthesize. Putting one on the music lane would be a lie. */
function StageRings() {
  const refs = [useRef(), useRef(), useRef()];
  const positions = [-0.6, 0.9, 2.4];

  const geometry = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      pts.push(new THREE.Vector3(0, Math.cos(a) * 0.52, Math.sin(a) * 0.52));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    refs.forEach((ref, i) => {
      if (!ref.current) return;
      const beat = 0.5 + 0.5 * Math.sin(t * 1.5 - i * 1.1);
      ref.current.material.opacity = 0.22 + 0.2 * beat;
      ref.current.scale.setScalar(1 + 0.07 * Math.sin(t * 1.5 - i * 1.1));
    });
  });

  return (
    <>
      {positions.map((x, i) => (
        <line key={x} ref={refs[i]} geometry={geometry} position={[x, 1.42, 0]}>
          <lineBasicMaterial color={ACCENT} transparent opacity={0.3} />
        </line>
      ))}
    </>
  );
}

/** A near-invisible centre line, so the lower lane reads as a continuous bed
 *  rather than as scattered debris. */
function Baseline() {
  const geometry = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 120; i++) pts.push(new THREE.Vector3(-8.5 + (i / 120) * 17, 0, 0));
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, []);

  return (
    <line geometry={geometry}>
      <lineBasicMaterial color={INK} transparent opacity={0.07} />
    </line>
  );
}

/** Tilts the assembly toward the pointer — enough to feel responsive, damped
 *  so the motion trails the cursor instead of snapping to it. */
function Parallax({ children, strength = 0.2 }) {
  const ref = useRef();

  useFrame(({ pointer }, delta) => {
    if (!ref.current) return;
    const tx = -pointer.y * strength * 0.65;
    const ty = pointer.x * strength;
    const k = Math.min(1, delta * 3);
    ref.current.rotation.x += (tx - ref.current.rotation.x) * k;
    ref.current.rotation.y += (ty - ref.current.rotation.y) * k;
  });

  return <group ref={ref}>{children}</group>;
}

export default function SignalChain({ className, style, interactive = false }) {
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
        camera={{ position: [0.2, 0.45, 11.4], fov: 42 }}
        // Capping DPR matters: this is a full-bleed canvas of live geometry and
        // an uncapped retina buffer is where the frame budget goes.
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        style={{ pointerEvents: interactive ? 'auto' : 'none', background: 'transparent' }}
        // 'demand' renders a single frame, so a reduced-motion viewer gets the
        // scene standing still rather than an empty canvas.
        frameloop={reduced ? 'demand' : 'always'}
      >
        <Suspense fallback={null}>
          <Parallax>
            <Baseline />
            <Stream />
            <StageRings />
          </Parallax>
        </Suspense>
      </Canvas>
    </div>
  );
}
