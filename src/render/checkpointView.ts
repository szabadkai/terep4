/**
 * Checkpoint markers: a pole with a spinning pennant and a tall translucent
 * light beam visible over hills. The next checkpoint glows and pulses;
 * passed ones disappear. Reads RaceState only.
 */

import * as THREE from 'three';
import { COLORS, RACE } from '../config';
import type { Checkpoint, RaceState } from '../sim/race';
import type { Terrain } from '../terrain/terrain';

const BEAM_HEIGHT = 72;
const FAR_BEAM_SCALE_Y = 0.34;
const BEACON_HEIGHT = 26;
const RISE_RING_MAX_HEIGHT = 46;
const POLE_HEIGHT = 5;
const PASS_BURST_TIME = 0.85;

interface Gate {
  group: THREE.Group;
  burstGroup: THREE.Group;
  beam: THREE.ShaderMaterial;
  beamMesh: THREE.Mesh;
  beaconGroup: THREE.Group;
  beaconDiamond: THREE.Mesh;
  beaconRing: THREE.Mesh;
  riseRing: THREE.Mesh;
  riseRingMat: THREE.MeshBasicMaterial;
  flag: THREE.MeshBasicMaterial;
  banner: THREE.MeshBasicMaterial;
  ring: THREE.MeshBasicMaterial;
  halo: THREE.MeshBasicMaterial;
  flagMesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
  burstRing: THREE.MeshBasicMaterial;
  burstPoints: THREE.PointsMaterial;
  burstTime: number;
}

export class CheckpointView {
  private readonly gates: Gate[] = [];
  private readonly next = new THREE.Color(COLORS.checkpointNext);
  private readonly nextCore = new THREE.Color(COLORS.checkpointNextCore);
  private readonly nextRim = new THREE.Color(COLORS.checkpointNextRim);
  private readonly far = new THREE.Color(COLORS.checkpointFar);
  private previousCurrent = 0;
  private previousPhase: RaceState['phase'] = 'ready';
  private lastTimeSec = 0;

  constructor(
    scene: THREE.Scene,
    terrain: Terrain,
    checkpoints: readonly Checkpoint[],
    captureRadius = RACE.captureRadius,
  ) {
    const gateWidth = captureRadius * 1.12;
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.09, POLE_HEIGHT, 6);
    const sidePoleGeo = new THREE.CylinderGeometry(0.08, 0.08, POLE_HEIGHT * 0.92, 6);
    const crossbarGeo = new THREE.CylinderGeometry(0.06, 0.06, gateWidth, 6);
    const beamGeo = new THREE.CylinderGeometry(
      captureRadius * 0.24,
      captureRadius * 0.44,
      BEAM_HEIGHT,
      14,
      1,
      true,
    );
    beamGeo.translate(0, BEAM_HEIGHT / 2, 0);
    const flagGeo = new THREE.BufferGeometry();
    flagGeo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.55, 0, 1.25, -0.27, 0], 3),
    );
    const bannerGeo = new THREE.PlaneGeometry(gateWidth * 0.86, 0.8);
    const ringGeo = new THREE.TorusGeometry(captureRadius, 0.22, 6, 36);
    const haloGeo = new THREE.RingGeometry(captureRadius * 0.62, captureRadius * 1.02, 36);
    const beaconRingGeo = new THREE.TorusGeometry(captureRadius * 0.5, 0.36, 8, 28);
    const beaconDiamondGeo = new THREE.OctahedronGeometry(2.0, 0);
    beaconDiamondGeo.scale(0.85, 1.65, 0.85);
    const riseRingGeo = new THREE.TorusGeometry(captureRadius * 0.42, 0.22, 6, 28);
    const burstRingGeo = new THREE.TorusGeometry(captureRadius * 0.5, 0.2, 6, 28);
    const burstPointsGeo = makeBurstPoints(captureRadius);
    const poleMat = new THREE.MeshLambertMaterial({ color: COLORS.trim });
    const beaconRingMat = new THREE.MeshBasicMaterial({
      color: this.nextRim,
      fog: false,
      toneMapped: false,
    });
    const beaconDiamondMat = new THREE.MeshBasicMaterial({
      color: this.nextCore,
      fog: false,
      toneMapped: false,
    });

    for (const cp of checkpoints) {
      const group = new THREE.Group();
      group.position.set(cp.x, terrain.height(cp.x, cp.z), cp.z);

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = POLE_HEIGHT / 2;
      group.add(pole);

      for (const x of [-gateWidth / 2, gateWidth / 2]) {
        const sidePole = new THREE.Mesh(sidePoleGeo, poleMat);
        sidePole.position.set(x, (POLE_HEIGHT * 0.92) / 2, 0);
        group.add(sidePole);
      }

      const crossbar = new THREE.Mesh(crossbarGeo, poleMat);
      crossbar.position.y = POLE_HEIGHT * 0.9;
      crossbar.rotation.z = Math.PI / 2;
      group.add(crossbar);

      const flagMat = new THREE.MeshBasicMaterial({
        color: this.far,
        side: THREE.DoubleSide,
        fog: false,
        toneMapped: false,
      });
      const flagMesh = new THREE.Mesh(flagGeo, flagMat);
      flagMesh.position.y = POLE_HEIGHT - 0.05;
      group.add(flagMesh);

      const bannerMat = new THREE.MeshBasicMaterial({
        color: this.far,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.y = POLE_HEIGHT * 0.72;
      banner.position.z = 0.04;
      group.add(banner);

      const ringMat = new THREE.MeshBasicMaterial({
        color: this.far,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.24;
      ring.rotation.x = Math.PI / 2;
      group.add(ring);

      const haloMat = new THREE.MeshBasicMaterial({
        color: this.far,
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 0.08;
      halo.rotation.x = -Math.PI / 2;
      group.add(halo);

      const beamMat = createBeamMaterial(this.far, this.far);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      group.add(beam);

      // Aerial ring + spinning diamond visible over hills for the active checkpoint.
      const beaconGroup = new THREE.Group();
      beaconGroup.position.y = BEACON_HEIGHT;
      beaconGroup.visible = false;

      const beaconRing = new THREE.Mesh(beaconRingGeo, beaconRingMat);
      beaconRing.rotation.x = Math.PI / 2;
      beaconGroup.add(beaconRing);

      const beaconDiamond = new THREE.Mesh(beaconDiamondGeo, beaconDiamondMat);
      beaconGroup.add(beaconDiamond);
      group.add(beaconGroup);

      const riseRingMat = new THREE.MeshBasicMaterial({
        color: this.next,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const riseRing = new THREE.Mesh(riseRingGeo, riseRingMat);
      riseRing.rotation.x = Math.PI / 2;
      riseRing.visible = false;
      group.add(riseRing);

      const burstGroup = new THREE.Group();
      burstGroup.position.copy(group.position);
      burstGroup.visible = false;

      const burstRingMat = new THREE.MeshBasicMaterial({
        color: this.next,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const burstRing = new THREE.Mesh(burstRingGeo, burstRingMat);
      burstRing.position.y = 1.1;
      burstRing.rotation.x = Math.PI / 2;
      burstGroup.add(burstRing);

      const burstPointsMat = new THREE.PointsMaterial({
        color: this.nextCore,
        transparent: true,
        opacity: 0,
        size: 0.9,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      });
      const burstPoints = new THREE.Points(burstPointsGeo, burstPointsMat);
      burstPoints.position.y = 1.1;
      burstGroup.add(burstPoints);

      scene.add(group);
      scene.add(burstGroup);
      this.gates.push({
        group,
        burstGroup,
        beam: beamMat,
        beamMesh: beam,
        beaconGroup,
        beaconDiamond,
        beaconRing,
        riseRing,
        riseRingMat,
        flag: flagMat,
        banner: bannerMat,
        ring: ringMat,
        halo: haloMat,
        flagMesh,
        ringMesh: ring,
        burstRing: burstRingMat,
        burstPoints: burstPointsMat,
        burstTime: 0,
      });
    }
  }

  update(state: RaceState, timeSec: number): void {
    const dt = Math.min(0.1, Math.max(0, timeSec - this.lastTimeSec));
    this.lastTimeSec = timeSec;
    this.updatePassBursts(state);

    for (let i = 0; i < this.gates.length; i++) {
      const gate = this.gates[i];
      const passed = state.phase === 'finished' || i < state.current;
      gate.group.visible = !passed;
      this.updateBurst(gate, timeSec, dt);
      if (passed) continue;

      const isNext = i === state.current;
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.5);
      const slowPulse = 0.5 + 0.5 * Math.sin(timeSec * 2.2);

      gate.beam.uniforms.colorOuter.value.copy(isNext ? this.nextRim : this.far);
      gate.beam.uniforms.colorInner.value.copy(isNext ? this.nextCore : this.far);
      gate.beam.uniforms.opacity.value = isNext ? 0.66 + 0.14 * pulse : 0.16;
      gate.beam.uniforms.time.value = timeSec;
      gate.beam.uniforms.isActive.value = isNext ? 1 : 0;
      gate.beamMesh.scale.y = isNext ? 1 : FAR_BEAM_SCALE_Y;

      gate.beaconGroup.visible = isNext;
      gate.riseRing.visible = isNext;
      if (isNext) {
        gate.beaconGroup.position.y = BEACON_HEIGHT + Math.sin(timeSec * 2.6) * 1.4;
        gate.beaconRing.scale.setScalar(1 + 0.08 * pulse);
        gate.beaconDiamond.rotation.y = timeSec * 1.9;

        const cycle = (timeSec * 0.52) % 1;
        gate.riseRing.position.y = 1.2 + cycle * RISE_RING_MAX_HEIGHT;
        gate.riseRing.scale.setScalar(1.02 - cycle * 0.38);
        gate.riseRingMat.opacity = Math.sin(cycle * Math.PI) * 0.82;
      }

      gate.flag.color.copy(isNext ? this.nextRim : this.far);
      gate.banner.color.copy(isNext ? this.next : this.far);
      gate.banner.opacity = isNext ? 0.78 + 0.16 * pulse : 0.2;
      gate.ring.color.copy(isNext ? this.nextRim : this.far);
      gate.ring.opacity = isNext ? 0.76 + 0.16 * pulse : 0.14;
      gate.halo.color.copy(isNext ? this.next : this.far);
      gate.halo.opacity = isNext ? 0.24 + 0.1 * slowPulse : 0.04;
      gate.flagMesh.rotation.y = timeSec * (isNext ? 2.5 : 1.1);
      gate.ringMesh.scale.setScalar(isNext ? 1 + 0.03 * pulse : 1);
    }
  }

  dispose(scene: THREE.Scene): void {
    for (const gate of this.gates) {
      scene.remove(gate.group);
      scene.remove(gate.burstGroup);
    }
    this.gates.length = 0;
  }

  private updatePassBursts(state: RaceState): void {
    if (
      state.current < this.previousCurrent ||
      ((state.phase === 'ready' || state.phase === 'countdown') &&
        this.previousPhase === 'finished')
    ) {
      for (const gate of this.gates) {
        gate.burstTime = 0;
        gate.burstGroup.visible = false;
      }
      this.previousCurrent = 0;
      this.lastTimeSec = 0;
    }

    if (state.current > this.previousCurrent) {
      for (let i = this.previousCurrent; i < state.current; i++) {
        this.triggerBurst(i);
      }
    }
    this.previousCurrent = state.current;
    this.previousPhase = state.phase;
  }

  private triggerBurst(index: number): void {
    const gate = this.gates[index];
    if (!gate) return;
    gate.burstTime = PASS_BURST_TIME;
    gate.burstGroup.visible = true;
    gate.burstGroup.scale.setScalar(0.35);
  }

  private updateBurst(gate: Gate, timeSec: number, dt: number): void {
    if (gate.burstTime <= 0) {
      gate.burstGroup.visible = false;
      return;
    }
    gate.burstTime = Math.max(0, gate.burstTime - dt);
    const t = 1 - gate.burstTime / PASS_BURST_TIME;
    const fade = 1 - t;
    gate.burstGroup.visible = true;
    gate.burstGroup.scale.setScalar(0.4 + t * 1.8);
    gate.burstGroup.rotation.y = timeSec * 1.8;
    gate.burstRing.opacity = fade * 0.7;
    gate.burstPoints.opacity = fade * 0.9;
  }
}

function createBeamMaterial(
  colorOuter: THREE.Color,
  colorInner: THREE.Color,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    side: THREE.FrontSide,
    uniforms: {
      colorOuter: { value: colorOuter.clone() },
      colorInner: { value: colorInner.clone() },
      opacity: { value: 0.16 },
      time: { value: 0 },
      isActive: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 colorOuter;
      uniform vec3 colorInner;
      uniform float opacity;
      uniform float time;
      uniform float isActive;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float facing = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
        float edge = pow(facing, 0.72);
        float topFade = pow(1.0 - clamp(vUv.y, 0.0, 1.0), 1.35);
        float baseBoost = 1.0 + 0.35 * (1.0 - smoothstep(0.0, 0.16, vUv.y));
        float shimmer = mix(1.0, 0.9 + 0.1 * sin(vUv.y * 16.0 - time * 4.5), isActive);
        vec3 col = mix(colorOuter, colorInner, pow(edge, 1.45));
        float alpha = clamp(opacity * edge * topFade * baseBoost * shimmer, 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}

function makeBurstPoints(captureRadius: number): THREE.BufferGeometry {
  const positions: number[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const r = captureRadius * (0.5 + (i % 3) * 0.15);
    positions.push(Math.sin(a) * r, 0.5 + (i % 4) * 0.4, Math.cos(a) * r);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}
