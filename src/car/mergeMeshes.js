import * as THREE from 'three';

// Draw calls are the CPU cost of a frame: every mesh is one. A car built from 70 small meshes costs 70 calls
// (and again in the shadow pass). This merges the plain meshes that are direct children of `group` into one
// mesh per material, keeping their positions. Moving parts stay as their own groups, so animation is untouched.
export function mergeByMaterial(group) {
  const byMaterial = new Map();
  for (const child of [...group.children]) {
    if (!child.isMesh || child.isInstancedMesh || child.isSkinnedMesh || Array.isArray(child.material)) continue;
    child.updateMatrix();
    const list = byMaterial.get(child.material) ?? [];
    list.push(child);
    byMaterial.set(child.material, list);
  }
  for (const [material, meshes] of byMaterial) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((m) => {
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      return g;
    });
    const count = parts.reduce((n, g) => n + g.attributes.position.count, 0);
    const merged = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
      const size = parts[0].attributes[name]?.itemSize;
      if (!size) continue;
      const array = new Float32Array(count * size);
      let at = 0;
      for (const g of parts) {
        array.set(g.attributes[name].array, at);
        at += g.attributes[name].array.length;
      }
      merged.setAttribute(name, new THREE.BufferAttribute(array, size));
    }
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = meshes[0].castShadow;
    mesh.receiveShadow = meshes[0].receiveShadow;
    mesh.renderOrder = meshes[0].renderOrder;
    for (const m of meshes) {
      group.remove(m);
      m.geometry.dispose();
    }
    group.add(mesh);
  }
}

// Merges every level of a model: the group itself and all groups below it.
export function mergeModel(root) {
  root.traverse((o) => {
    if (o.isGroup || o.type === 'Object3D') mergeByMaterial(o);
  });
}
