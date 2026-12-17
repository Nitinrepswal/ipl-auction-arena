import { Clone, useGLTF, useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { MODEL_PATHS, TEXTURE_PATHS } from './assetPreload.js';
import { HUMAN_MODEL_PATHS, RocketboxCharacter } from './HumanCharacters.jsx';

function configureRepeat(textures, rx, ry) {
  Object.values(textures).forEach((tex) => {
    if (!tex) return;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 4;
    tex.needsUpdate = true;
  });
}

function StudioFloodlightSingle({ floodNodes, position, rotationY }) {
  const parts = useMemo(() => {
    return Object.entries(floodNodes || {})
      .filter(([name]) => name.startsWith('flood_lights_standing_double_c_'))
      .map(([name, node]) => ({ name, node }));
  }, [floodNodes]);

  if (parts.length === 0) return null;

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={1.95}>
      {parts.map(({ name, node }) => (
        <Clone key={name} object={node} />
      ))}
    </group>
  );
}

function BroadcastTVCrewRig({ position = [6.4, 0, -3.5], rotationY = -0.65 }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} name="broadcast-camera-crew">
      {/* Studio Tripod Pedestal */}
      {[
        [-0.38, 0, 0.32, 0.25, -0.25],
        [0.38, 0, 0.32, 0.25, 0.25],
        [0, 0, -0.42, -0.32, 0],
      ].map(([lx, _ly, lz, rx, rz], i) => (
        <mesh key={`tripod-leg-${i}`} position={[lx / 2, 0.56, lz / 2]} rotation={[rx, 0, rz]} castShadow>
          <cylinderGeometry args={[0.024, 0.018, 1.25, 10]} />
          <meshStandardMaterial color="#334155" metalness={0.85} roughness={0.25} />
        </mesh>
      ))}
      <mesh position={[0, 1.15, 0]}>
        <cylinderGeometry args={[0.06, 0.08, 0.25, 16]} />
        <meshStandardMaterial color="#1e293b" metalness={0.8} roughness={0.28} />
      </mesh>
      {/* Broadcast Box Camera Body + Telephoto Matte Box + Tally Light */}
      <group position={[0, 1.42, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.32, 0.28, 0.62]} />
          <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.12, 0.26, 20]} />
          <meshStandardMaterial color="#020617" metalness={0.85} roughness={0.2} />
        </mesh>
        <mesh position={[0, 0.17, 0.22]}>
          <boxGeometry args={[0.06, 0.04, 0.06]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={1.8} />
        </mesh>
        {/* Operator Monitor Screen */}
        <mesh position={[0, 0.12, -0.36]} rotation={[-0.25, 0, 0]}>
          <boxGeometry args={[0.24, 0.16, 0.025]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.8} />
        </mesh>
      </group>

      {/* Standing Broadcast Camera Operator */}
      <RocketboxCharacter
        modelPath={HUMAN_MODEL_PATHS.maleBiz6}
        clipName="idle"
        position={[0.18, 0, -0.82]}
        rotation={[0, 0.08, 0]}
        phaseOffset={1.1}
      />
    </group>
  );
}

export function VenueArchitecture() {
  const floorTex = useTexture(TEXTURE_PATHS.floorTiles);
  const wallTex = useTexture(TEXTURE_PATHS.concreteWall);

  const diningChair = useGLTF(MODEL_PATHS.diningChair);
  const ceilingLamp = useGLTF(MODEL_PATHS.ceilingLamp);
  const floodLight = useGLTF(MODEL_PATHS.floodLights);

  useEffect(() => {
    configureRepeat(floorTex, 14, 14);
    configureRepeat(wallTex, 8, 3);
  }, [floorTex, wallTex]);

  // Stepped auditorium chairs on Rear gallery + Left & Right VIP balconies
  const audienceSeats = useMemo(() => {
    const seats = [];
    for (let row = 0; row < 3; row += 1) {
      const z = 11.4 + row * 1.45;
      const y = 0.7 + row * 0.55;
      for (let col = -6; col <= 6; col += 1) {
        if (Math.abs(col) <= 1 && row === 0) continue;
        seats.push({
          key: `rear-${row}-${col}`,
          pos: [col * 1.18, y, z],
          rot: [0, Math.PI, 0],
        });
      }
    }
    for (let row = 0; row < 2; row += 1) {
      const x = -14.8 - row * 1.4;
      const y = 3.2 + row * 0.55;
      for (let idx = -4; idx <= 3; idx += 1) {
        seats.push({
          key: `left-${row}-${idx}`,
          pos: [x, y, idx * 1.55 - 1.5],
          rot: [0, Math.PI / 2, 0],
        });
      }
    }
    for (let row = 0; row < 2; row += 1) {
      const x = 14.8 + row * 1.4;
      const y = 3.2 + row * 0.55;
      for (let idx = -4; idx <= 3; idx += 1) {
        seats.push({
          key: `right-${row}-${idx}`,
          pos: [x, y, idx * 1.55 - 1.5],
          rot: [0, -Math.PI / 2, 0],
        });
      }
    }
    return seats;
  }, []);

  // Seated VIP / Media Guests in Rear Gallery Row 1 (strictly business formal attire)
  const seatedGalleryGuests = useMemo(
    () => [
      { pos: [-5.9, 0.7, 11.4], rot: [0, Math.PI, 0], model: HUMAN_MODEL_PATHS.maleBiz4, phase: 0.4 },
      { pos: [-3.54, 0.7, 11.4], rot: [0, Math.PI, 0], model: HUMAN_MODEL_PATHS.femaleBiz3, phase: 1.7 },
      { pos: [3.54, 0.7, 11.4], rot: [0, Math.PI, 0], model: HUMAN_MODEL_PATHS.maleBiz5, phase: 2.9 },
      { pos: [5.9, 0.7, 11.4], rot: [0, Math.PI, 0], model: HUMAN_MODEL_PATHS.femaleBiz4, phase: 0.8 },
    ],
    []
  );

  const stageSpotX = [-12, -9.6, -7.2, -4.8, -2.4, 0, 2.4, 4.8, 7.2, 9.6, 12];
  const chandelierDrops = useMemo(() => {
    const drops = [];
    [-11.2, 11.2].forEach((bx) => {
      for (let gx = -2.4; gx <= 2.4; gx += 1.2) {
        for (let gz = -4.5; gz <= 4.5; gz += 1.5) {
          drops.push({
            key: `drop-${bx}-${gx}-${gz}`,
            pos: [bx + gx, 8.15 + ((Math.abs(gx + gz) * 0.17) % 0.5), gz - 2.0],
            len: 1.05 + ((Math.abs(gx * 2 + gz) * 0.3) % 0.9),
          });
        }
      }
    });
    return drops;
  }, []);

  return (
    <group name="venue-architecture">
      {/* Main Convention Ballroom Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 2]} receiveShadow>
        <planeGeometry args={[52, 48]} />
        <meshStandardMaterial
          map={floorTex.map}
          normalMap={floorTex.normalMap}
          roughnessMap={floorTex.roughnessMap}
          color="#1b2232"
          roughness={0.78}
          metalness={0.1}
        />
      </mesh>

      {/* Glossy Satin Architectural Ballroom Carpet Disc Under All 10 Pods */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 1.5]} receiveShadow>
        <circleGeometry args={[15.5, 64]} />
        <meshPhysicalMaterial
          color="#0e1629"
          roughness={0.58}
          metalness={0.16}
          clearcoat={0.28}
          clearcoatRoughness={0.45}
          envMapIntensity={0.65}
        />
      </mesh>

      {/* Subtle Elevated Crescent Tier-2 Floor Pad under Rear 5 Franchise Pods (SRH..LSG) */}
      <mesh position={[0, 0.11, 5.2]} receiveShadow>
        <boxGeometry args={[24.5, 0.22, 6.2]} />
        <meshStandardMaterial color="#141e35" roughness={0.78} metalness={0.16} />
      </mesh>

      {/* Architectural Ballroom Walls & Acoustic Columns */}
      <mesh position={[0, 7, -16.8]} receiveShadow>
        <boxGeometry args={[48, 14.5, 0.6]} />
        <meshStandardMaterial
          map={wallTex.map}
          normalMap={wallTex.normalMap}
          roughnessMap={wallTex.roughnessMap}
          color="#10182b"
          roughness={0.82}
          metalness={0.12}
        />
      </mesh>
      <mesh position={[0, 7, 19.5]} receiveShadow>
        <boxGeometry args={[48, 14.5, 0.6]} />
        <meshStandardMaterial
          map={wallTex.map}
          normalMap={wallTex.normalMap}
          roughnessMap={wallTex.roughnessMap}
          color="#10182b"
          roughness={0.85}
          metalness={0.12}
        />
      </mesh>
      <mesh position={[-20.5, 7, 1.5]} receiveShadow>
        <boxGeometry args={[0.6, 14.5, 38]} />
        <meshStandardMaterial
          map={wallTex.map}
          normalMap={wallTex.normalMap}
          roughnessMap={wallTex.roughnessMap}
          color="#111a2e"
          roughness={0.85}
          metalness={0.12}
        />
      </mesh>
      <mesh position={[20.5, 7, 1.5]} receiveShadow>
        <boxGeometry args={[0.6, 14.5, 38]} />
        <meshStandardMaterial
          map={wallTex.map}
          normalMap={wallTex.normalMap}
          roughnessMap={wallTex.roughnessMap}
          color="#111a2e"
          roughness={0.85}
          metalness={0.12}
        />
      </mesh>

      {/* Side Wall Accent Wall Sconces (matching Ballroom Photograph) */}
      {[-12, -8, -4, 0, 4, 8].map((sz) => (
        <group key={`sconces-${sz}`}>
          <mesh position={[-19.8, 5.2, sz]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={1.6} toneMapped={false} />
          </mesh>
          <mesh position={[19.8, 5.2, sz]}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshStandardMaterial color="#fef3c7" emissive="#fde68a" emissiveIntensity={1.6} toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Grand Hotel Ballroom Architectural Coffered Ceiling + Royal-Blue Chandelier Bays (In-Frame at y=9.4m) */}
      <mesh position={[0, 12.2, 1.5]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[44, 38]} />
        <meshStandardMaterial color="#0b101d" roughness={0.92} metalness={0.1} />
      </mesh>
      {/* Center Bright Architectural Ceiling Nave Coffers */}
      {[-4.2, 0, 4.2].map((cx) => (
        <mesh key={`coffer-${cx}`} position={[cx, 9.45, -1.0]} rotation={[0.04, 0, cx * -0.02]}>
          <boxGeometry args={[3.4, 0.28, 24]} />
          <meshStandardMaterial color="#cbd5e1" emissive="#1e293b" emissiveIntensity={0.35} roughness={0.65} metalness={0.1} />
        </mesh>
      ))}
      {/* Glowing Royal-Blue Ballroom Crystalline Chandelier Clusters (Left & Right Bays) */}
      {chandelierDrops.map((d) => (
        <mesh key={d.key} position={d.pos}>
          <cylinderGeometry args={[0.045, 0.015, d.len, 6]} />
          <meshStandardMaterial color="#93c5fd" emissive="#3b82f6" emissiveIntensity={2.0} toneMapped={false} />
        </mesh>
      ))}
      <pointLight position={[-11.2, 8.6, -2]} color="#60a5fa" intensity={2.6} distance={16} decay={2} />
      <pointLight position={[11.2, 8.6, -2]} color="#60a5fa" intensity={2.6} distance={16} decay={2} />

      {/* Full-Width Stage Lighting Truss & Spot Fixtures (across Stage Front) */}
      <group position={[0, 7.15, -7.8]}>
        <mesh>
          <boxGeometry args={[28, 0.42, 0.42]} />
          <meshStandardMaterial color="#334155" metalness={0.82} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0.36, 0]}>
          <boxGeometry args={[28, 0.12, 0.5]} />
          <meshStandardMaterial color="#475569" metalness={0.85} roughness={0.25} />
        </mesh>
        {stageSpotX.map((lx) => (
          <group key={`stage-spot-${lx}`} position={[lx, -0.35, 0.15]}>
            <mesh>
              <cylinderGeometry args={[0.09, 0.12, 0.24, 12]} />
              <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.25} />
            </mesh>
            <mesh position={[0, -0.13, 0]}>
              <sphereGeometry args={[0.1, 10, 10]} />
              <meshStandardMaterial color="#fffbeb" emissive="#fde68a" emissiveIntensity={2.6} toneMapped={false} />
            </mesh>
          </group>
        ))}
        {[-6, 6].map((lx) => (
          <group key={`truss-lamp-${lx}`} position={[lx, -0.65, 0]}>
            <Clone object={ceilingLamp.scene} scale={1.25} />
          </group>
        ))}
      </group>

      {/* Stepped Rear VIP Gallery Risers */}
      {[0, 1, 2].map((row) => (
        <mesh
          key={`rear-riser-${row}`}
          position={[0, 0.35 + row * 0.55 - 0.25, 11.4 + row * 1.45]}
          receiveShadow
        >
          <boxGeometry args={[17.5, 0.5 + row * 0.5, 1.4]} />
          <meshStandardMaterial color="#151d30" roughness={0.75} metalness={0.2} />
        </mesh>
      ))}

      {/* Audience Chairs (Rear Gallery) */}
      {audienceSeats
        .filter((seat) => seat.key.startsWith('rear-'))
        .map((seat) => (
          <Clone
            key={seat.key}
            object={diningChair.scene}
            position={seat.pos}
            rotation={seat.rot}
            scale={0.98}
          />
        ))}

      {/* Seated VIP Guests in Rear Gallery */}
      {seatedGalleryGuests.map((guest, idx) => (
        <RocketboxCharacter
          key={`vip-guest-${idx}`}
          modelPath={guest.model}
          clipName="sit_chair_idle"
          position={guest.pos}
          rotation={guest.rot}
          phaseOffset={guest.phase}
        />
      ))}

      {/* Broadcast TV Camera Crew Rigs (Stage Front & Audience Perimeter) */}
      <BroadcastTVCrewRig position={[-6.4, 0, -4.4]} rotationY={0.42} />
      <BroadcastTVCrewRig position={[6.4, 0, -4.4]} rotationY={-0.42} />

      {/* Extracted Single Studio Tripod Floodlights Flanking the Curved Stage */}
      <StudioFloodlightSingle floodNodes={floodLight.nodes} position={[-11.8, 0, -7.8]} rotationY={0.55} />
      <StudioFloodlightSingle floodNodes={floodLight.nodes} position={[11.8, 0, -7.8]} rotationY={-0.55} />
    </group>
  );
}
