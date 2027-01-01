/**
 * Three.js scene setup: renderer, camera, lights, fog and a gradient sky
 * dome. Render-layer only — it reads sim snapshots, never touches sim state.
 */

import * as THREE from 'three';
import { CAMERA, COLORS, RENDER } from '../config';

export interface SceneContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sky: THREE.Mesh;
}

export function createScene(container: HTMLElement): SceneContext {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, RENDER.maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.04;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(COLORS.fog, COLORS.fogNear, COLORS.fogFar);

  const camera = new THREE.PerspectiveCamera(
    CAMERA.fov,
    window.innerWidth / window.innerHeight,
    CAMERA.near,
    CAMERA.far,
  );

  // Raking daylight sun + crisp sky hemisphere + subtle cool fill give strong
  // slope separation without crushing shadowed faces.
  const sunDirection = new THREE.Vector3(110, 95, -45).normalize();
  const hemi = new THREE.HemisphereLight(COLORS.hemiSky, COLORS.hemiGround, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(COLORS.sun, 2.65);
  sun.position.copy(sunDirection).multiplyScalar(160);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(COLORS.sunFill, 0.42);
  fill.position.set(-sun.position.x, 55, -sun.position.z);
  scene.add(fill);

  const sky = createSkyDome(sunDirection);
  scene.add(sky);

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  return { renderer, scene, camera, sky };
}

/** Inside-out sphere with a sunlit daylight horizon→zenith gradient. */
function createSkyDome(sunDirection: THREE.Vector3): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      horizon: { value: new THREE.Color(COLORS.skyHorizon) },
      zenith: { value: new THREE.Color(COLORS.skyZenith) },
      sunGlow: { value: new THREE.Color(COLORS.skySunGlow) },
      sunDir: { value: sunDirection.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 horizon;
      uniform vec3 zenith;
      uniform vec3 sunGlow;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float t = pow(max(dir.y, 0.0), 0.45);
        vec3 col = mix(horizon, zenith, t);
        float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
        float halo = pow(sunDot, 12.0) * 0.35;
        float disc = smoothstep(0.9975, 0.9992, sunDot) * 0.85;
        col = mix(col, sunGlow, clamp(halo + disc, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), material);
  mesh.scale.setScalar(CAMERA.far * 0.9);
  mesh.frustumCulled = false;
  return mesh;
}
