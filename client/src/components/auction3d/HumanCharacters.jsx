import { useGLTF } from '@react-three/drei';
import { createPortal, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assetUrl } from '../../utils/assetUrl.js';

export const HUMAN_MODEL_PATHS = {
  femaleBiz1: assetUrl('/models/humans/Business_Female_01.low.glb'),
  femaleBiz2: assetUrl('/models/humans/Business_Female_02.low.glb'),
  femaleBiz3: assetUrl('/models/humans/Business_Female_03.low.glb'),
  femaleBiz4: assetUrl('/models/humans/Business_Female_04.low.glb'),
  maleBiz1: assetUrl('/models/humans/Business_Male_01.low.glb'),
  maleBiz2: assetUrl('/models/humans/Business_Male_02.low.glb'),
  maleBiz3: assetUrl('/models/humans/Business_Male_03.low.glb'),
  maleBiz4: assetUrl('/models/humans/Business_Male_04.low.glb'),
  maleBiz5: assetUrl('/models/humans/Business_Male_05.low.glb'),
  maleBiz6: assetUrl('/models/humans/Business_Male_06.low.glb'),
};

export const ANIM_PACK_PATHS = {
  male: assetUrl('/models/humans/rocketbox-anims-male.glb'),
  female: assetUrl('/models/humans/rocketbox-anims-female.glb'),
};

function configureMeshopt(loader) {
  loader.setMeshoptDecoder(MeshoptDecoder);
}

export function preloadHumanAssets() {
  [...Object.values(HUMAN_MODEL_PATHS), ...Object.values(ANIM_PACK_PATHS)].forEach((path) => {
    try {
      useGLTF.preload(path, false, true, configureMeshopt);
    } catch {
      // Ignore preload errors in headless tests
    }
  });
}

function getGenderFromPath(modelPath) {
  return modelPath.toLowerCase().includes('female') ? 'female' : 'male';
}

/**
 * Renders a rigged Rocketbox 3D human character with:
 * - Team-colored blazer/sash lanyard attached to torso (`Bip01 Spine2`)
 * - Looping skeletal animation clip (`sit_table_idle`, `idle`, `talk`, `listen`)
 * - True world-space right-arm elevation lifting a physical team-logo bidding paddle
 *   mounted directly onto `Bip01 R Hand` when `raisingPaddle` is active.
 */
export function RocketboxCharacter({
  modelPath,
  clipName = 'idle',
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  phaseOffset = 0,
  raisingPaddle = false,
  reacting = false,
  paddleColor = '#f59e0b',
  paddleTexture = null,
  showPaddleInHand = false,
}) {
  const gender = getGenderFromPath(modelPath);
  const avatarGltf = useGLTF(modelPath, false, true, configureMeshopt);
  const animGltf = useGLTF(ANIM_PACK_PATHS[gender], false, true, configureMeshopt);

  const clonedScene = useMemo(() => {
    const clone = SkeletonUtils.clone(avatarGltf.scene);
    clone.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = false;
        obj.receiveShadow = true;
        if (obj.material) {
          obj.frustumCulled = false;
        }
      }
    });
    return clone;
  }, [avatarGltf.scene]);

  const mixer = useMemo(() => new THREE.AnimationMixer(clonedScene), [clonedScene]);

  const boneRefs = useMemo(() => {
    const findBone = (name) =>
      clonedScene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)) ||
      clonedScene.getObjectByName(name) ||
      null;
    return {
      rUpperArm: findBone('Bip01 R UpperArm'),
      rForearm: findBone('Bip01 R Forearm'),
      rHand: findBone('Bip01 R Hand'),
      head: findBone('Bip01 Head'),
    };
  }, [clonedScene]);

  const groupRef = useRef();
  const raiseBlendRef = useRef(0);
  const accumDeltaRef = useRef(0);
  const poseInitializedRef = useRef(false);

  // Reusable scratch math objects (zero allocations inside useFrame)
  const math = useMemo(
    () => ({
      xAxis: new THREE.Vector3(1, 0, 0),
      worldForward: new THREE.Vector3(),
      desiredUpper: new THREE.Vector3(),
      desiredFore: new THREE.Vector3(),
      parentQuat: new THREE.Quaternion(),
      invParentQuat: new THREE.Quaternion(),
      localDir: new THREE.Vector3(),
      targetQuat: new THREE.Quaternion(),
      charQuat: new THREE.Quaternion(),
    }),
    []
  );

  useEffect(() => {
    const clips = animGltf?.animations || [];
    const targetClip =
      clips.find((c) => c.name === clipName) ||
      clips.find((c) => c.name === 'idle') ||
      clips[0];
    if (!targetClip) return undefined;

    const action = mixer.clipAction(targetClip);
    action.reset();
    action.time = phaseOffset % Math.max(0.5, targetClip.duration);
    action.setEffectiveTimeScale(0.92 + ((phaseOffset * 0.13) % 0.16));
    action.fadeIn(0.25).play();

    return () => {
      action.fadeOut(0.2);
      action.stop();
    };
  }, [animGltf, clipName, mixer, phaseOffset]);

  useEffect(() => () => mixer.stopAllAction(), [mixer]);

  useFrame(({ clock }, delta) => {
    const active = raisingPaddle || raiseBlendRef.current > 0.01 || reacting;
    accumDeltaRef.current += delta;

    if (!poseInitializedRef.current || active || accumDeltaRef.current >= 0.06) {
      mixer.update(accumDeltaRef.current);
      accumDeltaRef.current = 0;
      poseInitializedRef.current = true;
    }

    const targetRaise = raisingPaddle ? 1 : 0;
    raiseBlendRef.current = THREE.MathUtils.damp(raiseBlendRef.current, targetRaise, 10, delta);

    if (raiseBlendRef.current > 0.01 && boneRefs.rUpperArm && groupRef.current) {
      groupRef.current.updateWorldMatrix(true, false);
      groupRef.current.getWorldQuaternion(math.charQuat);
      math.worldForward.set(0, 0, 1).applyQuaternion(math.charQuat).normalize();

      // Aim right upper arm forward & upward (+Y 0.85, +forward 0.52)
      math.desiredUpper
        .set(0, 0.85, 0)
        .addScaledVector(math.worldForward, 0.52)
        .normalize();

      if (boneRefs.rUpperArm.parent) {
        boneRefs.rUpperArm.parent.updateWorldMatrix(true, false);
        boneRefs.rUpperArm.parent.getWorldQuaternion(math.parentQuat);
        math.invParentQuat.copy(math.parentQuat).invert();
        math.localDir.copy(math.desiredUpper).applyQuaternion(math.invParentQuat).normalize();
        math.targetQuat.setFromUnitVectors(math.xAxis, math.localDir);
        boneRefs.rUpperArm.quaternion.slerp(math.targetQuat, raiseBlendRef.current);
        boneRefs.rUpperArm.updateMatrixWorld(true);
      }

      // Aim right forearm nearly straight upward (+Y 0.96, +forward 0.28) so paddle towers clearly above shoulder
      if (boneRefs.rForearm && boneRefs.rForearm.parent) {
        boneRefs.rForearm.parent.updateWorldMatrix(true, false);
        math.desiredFore
          .set(0, 0.96, 0)
          .addScaledVector(math.worldForward, 0.28)
          .normalize();
        boneRefs.rForearm.parent.getWorldQuaternion(math.parentQuat);
        math.invParentQuat.copy(math.parentQuat).invert();
        math.localDir.copy(math.desiredFore).applyQuaternion(math.invParentQuat).normalize();
        math.targetQuat.setFromUnitVectors(math.xAxis, math.localDir);
        boneRefs.rForearm.quaternion.slerp(math.targetQuat, raiseBlendRef.current);
      }
    }

    if (boneRefs.head && reacting) {
      boneRefs.head.rotation.y += Math.sin(clock.elapsedTime * 2.4 + phaseOffset) * 0.16;
    }
  });

  return (
    <group ref={groupRef} position={position} rotation={rotation} scale={scale}>
      <primitive object={clonedScene} />

      {/* Physical Franchise Bidding Paddle attached directly to Right Hand (Bip01_R_Hand) */}
      {showPaddleInHand &&
        boneRefs.rHand &&
        createPortal(
          <group position={[0.08, 0.01, 0]} rotation={[0.15, 0, -Math.PI / 2]}>
            {/* Paddle Stem held in fist */}
            <mesh position={[0, 0.08, 0]}>
              <cylinderGeometry args={[0.015, 0.016, 0.24, 10]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.25} />
            </mesh>
            {/* Team Paddle Frame */}
            <mesh position={[0, 0.3, 0]}>
              <boxGeometry args={[0.34, 0.24, 0.026]} />
              <meshStandardMaterial
                color={paddleColor}
                emissive={paddleColor}
                emissiveIntensity={raisingPaddle ? 0.85 : 0.25}
                roughness={0.28}
              />
            </mesh>
            {/* Real Wikipedia Team Logo + Code Printed on Both Faces of the Hand Paddle */}
            {paddleTexture && (
              <>
                <mesh position={[0, 0.3, 0.015]}>
                  <planeGeometry args={[0.31, 0.21]} />
                  <meshBasicMaterial map={paddleTexture} toneMapped={false} />
                </mesh>
                <mesh position={[0, 0.3, -0.015]} rotation={[0, Math.PI, 0]}>
                  <planeGeometry args={[0.31, 0.21]} />
                  <meshBasicMaterial map={paddleTexture} toneMapped={false} />
                </mesh>
              </>
            )}
          </group>,
          boneRefs.rHand
        )}
    </group>
  );
}
