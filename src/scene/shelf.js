// The prize shelf in 3D: a group photo of everything, or one won prize turning up close. Both modes use it.
import * as THREE from 'three';
import { canvasTexture } from './util.js';

/**
 * Items are { id, won, count, rarity, ... }. The caller builds the models:
 * prize(item) for the group photo, closeUp(item) for the turntable, silhouette(item) for one not won yet.
 */
export function createShelf({ environment, prize, closeUp = prize, silhouette }) {
  const shelfState = {
    active: false,
    mode: 'group',
    renderer: null,
    scene: null,
    camera: null,
    canvas: null,
    groupRoot: null,
    focusGroup: null,
  };

  let woodTex = null;

  function shelfUnit() {
    woodTex ??= canvasTexture(256, 64, (c, w, h) => {
      c.fillStyle = '#dcc19a';
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const y = (i * 37) % h;
        c.strokeStyle = i % 3 ? 'rgba(150,112,70,0.22)' : 'rgba(255,240,214,0.35)';
        c.lineWidth = 1 + (i % 3);
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(w * 0.3, y + ((i % 5) - 2) * 2, w * 0.7, y - ((i % 4) - 1) * 2, w, y);
        c.stroke();
      }
    });
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.6 });
    const shell = new THREE.MeshStandardMaterial({ color: '#efebe3', roughness: 0.4 });
    const wall = new THREE.MeshBasicMaterial({ color: '#ece4d6', toneMapped: false });
    const add = (mat, w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.userData.owned = true;
      group.add(m);
    };
    add(wall, 6, 3, 0.02, 0, 0.2, -0.66);
    for (const [y, z] of [[-0.24, 0.25], [0.15, -0.3]]) {
      add(wood, 2.72, 0.055, 0.58, 0, y, z);
      add(shell, 2.72, 0.02, 0.016, 0, y + 0.02, z + 0.295);
    }
    for (const x of [-1.4, 1.4]) add(shell, 0.09, 1.5, 0.12, x, 0.2, -0.3);
    return group;
  }

  function mount(trophyShelf, hostElement, focusPrizeId = null) {
    if (!Array.isArray(trophyShelf) || !hostElement) return false;
    try {
      if (!shelfState.renderer) {
        const shCanvas = document.createElement('canvas');
        shCanvas.width = 780;
        shCanvas.height = 275;
        shCanvas.className = 'shelf-3d-canvas';

        const shRenderer = new THREE.WebGLRenderer({
          canvas: shCanvas,
          alpha: true,
          antialias: true,
        });
        shRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        shRenderer.setSize(780, 275, false);
        shRenderer.toneMapping = THREE.NeutralToneMapping;
        shRenderer.toneMappingExposure = 1.0;

        const shScene = new THREE.Scene();
        shScene.environment = environment();

        const shCam = new THREE.PerspectiveCamera(26, 780 / 275, 0.1, 20);
        shScene.add(new THREE.HemisphereLight('#fffaf2', '#8a807c', 1.3));
        const key = new THREE.DirectionalLight('#fff6ea', 1.7);
        key.position.set(1.6, 3.0, 2.8);
        shScene.add(key);
        const rim = new THREE.DirectionalLight('#dfe6ee', 0.7);
        rim.position.set(-2.0, 1.4, -1.6);
        shScene.add(rim);

        shelfState.renderer = shRenderer;
        shelfState.scene = shScene;
        shelfState.camera = shCam;
        shelfState.canvas = shCanvas;
      }

      unmount();

      const focusItem = focusPrizeId
        ? trophyShelf.find((item) => item.id === focusPrizeId && (item.won || (item.count ?? 0) > 0))
        : null;

      if (focusItem) {
        // close-up turntable of one won prize
        shelfState.mode = 'single';
        shelfState.camera.fov = 30;
        shelfState.camera.position.set(0, 0.14, 1.34);
        shelfState.camera.lookAt(0, -0.04, 0);
        shelfState.camera.updateProjectionMatrix();

        const focusGroup = new THREE.Group();
        const mesh = closeUp(focusItem);
        const box = new THREE.Box3().setFromObject(mesh);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.25);
        // fit tall and wide prizes without clipping
        const scale = Math.min(0.46 / Math.max(size.y, 0.25), 0.72 / maxDim);
        mesh.position.sub(center);
        const inner = new THREE.Group();
        inner.add(mesh);
        inner.scale.setScalar(scale);
        inner.position.y = 0.04;
        focusGroup.add(inner);

        // pedestal
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.36, 0.045, 32),
          new THREE.MeshStandardMaterial({ color: '#efebe3', roughness: 0.4 })
        );
        disc.position.y = -0.23;
        disc.userData.owned = true;
        focusGroup.add(disc);
        const discRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.33, 0.009, 8, 36),
          new THREE.MeshBasicMaterial({ color: focusItem.rarity === 'Ultra Rare' ? '#d9a441' : '#c9ab82' })
        );
        discRing.rotation.x = Math.PI / 2;
        discRing.position.y = -0.208;
        discRing.userData.owned = true;
        focusGroup.add(discRing);

        shelfState.scene.add(focusGroup);
        shelfState.focusGroup = focusGroup;
      } else {
        // group photo of the whole shelf
        shelfState.mode = 'group';
        shelfState.camera.fov = 26;
        shelfState.camera.position.set(0, 0.55, 2.82);
        shelfState.camera.lookAt(0, 0.17, 0);
        shelfState.camera.updateProjectionMatrix();

        // two tiers
        const groupRoot = shelfUnit();

        // five in front, five behind
        const halfCount = Math.ceil(trophyShelf.length / 2);
        trophyShelf.forEach((item, idx) => {
          const isBack = idx >= halfCount;
          const rowIdx = isBack ? idx - halfCount : idx;
          const rowTotal = isBack ? trophyShelf.length - halfCount : halfCount;
          const spanX = 2.02;
          const x = rowTotal > 1 ? -spanX / 2 + (rowIdx / (rowTotal - 1)) * spanX : 0;
          const baseY = isBack ? 0.18 : -0.21;
          const z = isBack ? -0.28 : 0.25;

          const won = Boolean(item.won || (item.count ?? 0) > 0);
          const mesh = won ? prize(item) : silhouette(item);
          const box = new THREE.Box3().setFromObject(mesh);
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z, 0.25);
          const scale = 0.58 / maxDim;
          mesh.scale.setScalar(scale);

          // rest each prize on its plank
          const scaledBox = new THREE.Box3().setFromObject(mesh);
          const center = scaledBox.getCenter(new THREE.Vector3());
          mesh.position.set(x - center.x, baseY - scaledBox.min.y, z - center.z);
          mesh.rotation.y = (idx % 2 === 0 ? 0.16 : -0.16);
          groupRoot.add(mesh);
        });

        shelfState.scene.add(groupRoot);
        shelfState.groupRoot = groupRoot;
      }

      hostElement.replaceChildren(shelfState.canvas);
      shelfState.active = true;
      shelfState.renderer.render(shelfState.scene, shelfState.camera);
      return true;
    } catch {
      return false;
    }
  }

  function disposeOwned(group) {
    group.traverse((o) => {
      if (o.userData.owned) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
  }

  function unmount() {
    shelfState.active = false;
    for (const k of ['groupRoot', 'focusGroup']) {
      if (!shelfState.scene || !shelfState[k]) continue;
      shelfState.scene.remove(shelfState[k]);
      disposeOwned(shelfState[k]);
      shelfState[k] = null;
    }
  }

  function update(dt, elapsed) {
    if (!shelfState.active || !shelfState.renderer) return;
    if (shelfState.mode === 'single' && shelfState.focusGroup) {
      shelfState.focusGroup.rotation.y += dt * 1.15;
      shelfState.focusGroup.position.y = Math.sin(elapsed * 2.8) * 0.028;
    } else if (shelfState.mode === 'group' && shelfState.groupRoot) {
      shelfState.groupRoot.rotation.y = Math.sin(elapsed * 0.65) * 0.07;
    }
    shelfState.renderer.render(shelfState.scene, shelfState.camera);
  }

  function refreshEnvironment() { if (shelfState.scene) shelfState.scene.environment = environment(); }

  return { mount, unmount, update, refreshEnvironment };
}
