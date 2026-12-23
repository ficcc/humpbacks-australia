import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Vector3, type IUniform } from 'three';
import type { Part } from '../../../content/schema.ts';
import { mix, rise } from './curve.ts';
import { alongFlipper, finTop, headUp, jawDown, PLACES, skin, whaleSheets, type Sheet, type Vec3 } from './shape.ts';

/** How the whale is held: 0 to 1 for the mouth, the bend of its back and the wave of a flipper; `swim` is how far its tail swings. */
export interface Hold { open: number; arch: number; wave: number; swim: number }

export interface Model {
  group: Group;
  pose(time: number, hold: Hold): void;
  /** Where a part is now. */
  spotOf(part: Part): Vector3;
  /** Dims everything but a ball around a spot. `dim` is 0 to 1. */
  light(spot: Vector3, size: number, dim: number): void;
}

const BEND = `attribute vec3 aOpen; attribute vec3 aOpenNormal; uniform float uOpen, uTime, uSwim, uArch; varying vec3 vRest;
float bend(float x) { float w = 1. - smoothstep(-5., 1.4, x); return uSwim * w * w * sin(uTime + x * .62) - uArch * .052 * (x + .8) * (x + .8); }
`;
const NORMAL = `vec3 held = mix(position, aOpen, uOpen);
float lean = (bend(held.x + .02) - bend(held.x - .02)) / .04;
vec3 objectNormal = normalize(mix(normal, aOpenNormal, uOpen));
objectNormal = normalize(vec3(objectNormal.x - lean * objectNormal.y, objectNormal.y + lean * objectNormal.x, objectNormal.z));`;
const PLACE = `vec3 transformed = held; transformed.y += bend(held.x); vRest = (modelMatrix * vec4(transformed, 1.)).xyz;`;
/** Sunlight rippling on its back, and the light on the chosen part. */
const LIGHT = `#include <color_fragment>
float ripple = sin(vRest.x * 2.3 + sin(vRest.z * 2.9 + uSea * 1.1) * 1.3 + uSea) * sin(vRest.z * 3.1 + sin(vRest.x * 1.9 - uSea * .8) * 1.5);
diffuseColor.rgb *= 1. + .55 * smoothstep(.55, 1., abs(ripple)) * smoothstep(-.2, .7, vRest.y);
diffuseColor.rgb *= mix(1., mix(.42, 1.18, 1. - smoothstep(uSize * .55, uSize, distance(vRest, uSpot))), uDim);`;

function geometryOf(sheet: Sheet): BufferGeometry {
  const g = new BufferGeometry();
  for (const [name, list] of [['position', sheet.position], ['normal', sheet.normal], ['color', sheet.color], ['aOpen', sheet.open], ['aOpenNormal', sheet.openNormal]] as const) g.setAttribute(name, new BufferAttribute(list, 3));
  return g.setIndex(sheet.index);
}

export function makeModel(detail: 1 | 0.6): Model {
  const uniforms = { uOpen: { value: 0 }, uTime: { value: 0 }, uSwim: { value: 0.5 }, uArch: { value: 0 }, uSpot: { value: new Vector3() }, uSize: { value: 2 }, uDim: { value: 0 }, uSea: { value: 0 } };
  const skinMaterial = (roughness: number, own: Record<string, IUniform> = {}) => {
    const material = new MeshStandardMaterial({ vertexColors: true, roughness, metalness: 0, side: DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, own);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${BEND}`).replace('#include <beginnormal_vertex>', NORMAL).replace('#include <begin_vertex>', PLACE);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform vec3 uSpot; uniform float uSize, uDim, uSea;').replace('#include <color_fragment>', LIGHT);
    };
    return material;
  };

  const group = new Group();
  const { baleen, blowholes, eyes, flipper, otherFlipper, ...body } = whaleSheets(detail);
  const add = (to: Group, sheet: Sheet, material: MeshStandardMaterial) => {
    const mesh = new Mesh(geometryOf(sheet), material);
    // Its points move after three has measured it.
    mesh.frustumCulled = false;
    to.add(mesh);
  };
  const plain = skinMaterial(0.5);
  for (const sheet of Object.values(body)) add(group, sheet, plain);
  add(group, baleen, skinMaterial(0.9));
  const wet = skinMaterial(0.12);
  add(group, blowholes, wet);
  add(group, eyes, wet);

  // The flippers are moved as a whole, so the bend of the back must not be added to them twice.
  const still = skinMaterial(0.5, { uSwim: { value: 0 }, uArch: { value: 0 }, uOpen: { value: 0 } });
  const [s, a] = PLACES.flipper;
  const [x, y, z] = skin(s, a);
  const flippers = ([[1, flipper], [-1, otherFlipper]] as const).map(([side, sheet]) => {
    const holder = new Group();
    holder.position.set(x, y + 0.02, side * (z - 0.12));
    add(holder, sheet, still);
    group.add(holder);
    return { side, holder };
  });

  const bend = (at: number) => {
    const w = 1 - rise(-5, 1.4, at);
    return uniforms.uSwim.value * w * w * Math.sin(uniforms.uTime.value + at * 0.62) - uniforms.uArch.value * 0.052 * (at + 0.8) ** 2;
  };
  const moved = ([px, py, pz]: Vec3) => new Vector3(px, py + bend(px), pz);
  const onSkin = (along: number, round: number, jaw?: typeof headUp) => {
    const p = skin(along, round);
    const q = jaw ? jaw(p, along) : p;
    return moved(p.map((v, i) => mix(v, q[i]!, uniforms.uOpen.value)) as Vec3);
  };
  const SPOTS: Record<Part, () => Vector3> = {
    blowholes: () => onSkin(...PLACES.blowholes),
    bumps: () => onSkin(0.045, 1.1),
    mouth: () => onSkin(0.12, -0.5, headUp),
    eye: () => onSkin(...PLACES.eye),
    throat: () => onSkin(0.36, -0.95, jawDown),
    flippers: () => { const { holder } = flippers[0]!; holder.updateMatrix(); return new Vector3(...alongFlipper(1, 0.55)).applyMatrix4(holder.matrix); },
    hump: () => moved(finTop),
    tail: () => moved([-5.3, 0, 0.85]),
  };

  return {
    group,
    pose(time, { open, arch, wave, swim }) {
      uniforms.uSea.value = time;
      uniforms.uTime.value = time * 1.25;
      uniforms.uOpen.value = open;
      uniforms.uArch.value = arch;
      uniforms.uSwim.value = swim;
      for (const { side, holder } of flippers) {
        holder.position.y = y + 0.02 + bend(x);
        holder.rotation.set(side * (0.62 + Math.sin(time * 0.8) * 0.09 - wave * (0.75 + 0.35 * Math.sin(time * 5))), side * (0.32 + Math.sin(time * 0.6) * 0.05), 0);
      }
    },
    spotOf: (part) => SPOTS[part](),
    light(spot, size, dim) {
      uniforms.uSpot.value.copy(spot);
      uniforms.uSize.value = size;
      uniforms.uDim.value = dim;
    },
  };
}
