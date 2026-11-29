import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from '../vendor/RoomEnvironment.js';
import { t } from '../core/i18n.js';

/**
 * Гачапон-рулетка: Three.js-сцена с автоматом, шариками и трубой.
 * Модуль ничего не знает о достижениях: получает готовые элементы
 * { title, game, icon, gameIcon, color, key, kind } и возвращает выбранный.
 * kind: 'game' рисует одну крупную обложку без маленького бейджа игры.
 */

const MAX_BALLS = 16;
const BR = 0.42;
const DOME_R = 2;
const FLOOR = 2.8;
const TUBE_R = 0.56;
const ICON_BIG = 3;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOutCubic = (x) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const easeOutBack = (x) => {
  const t = clamp01(x);
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
const damp = (k, dt) => 1 - Math.exp(-k * dt);

const hashString = (value) => {
  let hash = 2166136261;
  const text = String(value || 'gacha');
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
};

function roundedShape(size, radius) {
  const h = size / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-h + radius, -h);
  shape.lineTo(h - radius, -h);
  shape.quadraticCurveTo(h, -h, h, -h + radius);
  shape.lineTo(h, h - radius);
  shape.quadraticCurveTo(h, h, h - radius, h);
  shape.lineTo(-h + radius, h);
  shape.quadraticCurveTo(-h, h, -h, h - radius);
  shape.lineTo(-h, -h + radius);
  shape.quadraticCurveTo(-h, -h, -h + radius, -h);
  return shape;
}

const BEVEL = 0.012;
const tileGeo = (size, radius, depth) =>
  new THREE.ExtrudeGeometry(roundedShape(size, radius), {
    depth,
    bevelEnabled: true,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 2,
    curveSegments: 8,
  }).center();
const faceGeo = (size, radius) => {
  const geometry = new THREE.ShapeGeometry(roundedShape(size, radius), 8);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) / size + 0.5, uv.getY(i) / size + 0.5);
  return geometry;
};

const A = { tile: tileGeo(0.44, 0.09, 0.07), face: faceGeo(0.4, 0.07), z: 0.07 / 2 + BEVEL + 0.002 };
const G = { tile: tileGeo(0.18, 0.045, 0.12), face: faceGeo(0.17, 0.04), z: 0.12 / 2 + BEVEL + 0.002 };

const URL_RE = /^(https?:)?\/\/|^data:image|^blob:|^\.{0,2}\/|\.(png|jpe?g|webp|gif|svg|avif)(\?|#|$)/i;

export function createGacha({ container, canvas, onCrank, onReady, onError, onStateChange }) {
  if (!container || !canvas) return null;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    onError?.(error);
    return null;
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = {
    mix: 2.6,
    drop: 0.7,
    tube: reduced ? 3.5 : 7,
    fly: 0.9,
    shake: 0.6,
    open: 1.3,
    hide: 0.35,
  };

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = (() => {
    const size = 512;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const gradient = g.createRadialGradient(256, 300, 20, 256, 256, 400);
    gradient.addColorStop(0, '#3d2178');
    gradient.addColorStop(0.5, '#1b103f');
    gradient.addColorStop(1, '#090618');
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  })();
  scene.fog = new THREE.Fog(0x150f36, 18, 70);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 300);
  let fit = 1;

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  keyLight.position.set(4, 9, 10);
  scene.add(keyLight);
  const rimPink = new THREE.PointLight(0xff4f9a, 40);
  rimPink.position.set(-5, 5, -3);
  scene.add(rimPink);
  const rimCyan = new THREE.PointLight(0x4dd8e6, 40);
  rimCyan.position.set(5, 3, -4);
  scene.add(rimCyan);
  const domeLight = new THREE.PointLight(0xfff1d0, 6, 8);
  domeLight.position.set(0, 5.7, 0);
  scene.add(domeLight);

  const plastic = (color, options = {}) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.52,
      clearcoat: 0.3,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.75,
      ...options,
    });
  const glass = (options = {}) =>
    new THREE.MeshPhysicalMaterial({
      color: 0x20202c,
      roughness: 0.2,
      ior: 1.7,
      clearcoat: 0.5,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1.2,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      ...options,
    });

  const clearMat = glass();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc247, metalness: 1, roughness: 0.42 });
  const badgeMat = plastic(0xffffff);

  const shade = (color, delta) => '#' + color.clone().offsetHSL(0, 0, delta).getHexString();

  let alive = true;

  function iconTexture(src, fallbackText, bg, size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;

    const glyph = (text) => {
      if (!g) return;
      const gradient = g.createLinearGradient(0, 0, size, size);
      gradient.addColorStop(0, bg[0]);
      gradient.addColorStop(1, bg[1]);
      g.fillStyle = gradient;
      g.fillRect(0, 0, size, size);
      g.fillStyle = 'rgba(255,255,255,.13)';
      g.beginPath();
      g.ellipse(size * 0.3, size * 0.08, size * 0.75, size * 0.36, -0.3, 0, Math.PI * 2);
      g.fill();
      g.font = `700 ${Math.round(size * 0.56)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",system-ui,sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#fff';
      g.shadowColor = 'rgba(0,0,0,.35)';
      g.shadowBlur = size * 0.06;
      g.shadowOffsetY = size * 0.03;
      g.fillText(text, size / 2, size * 0.54);
      g.shadowColor = 'transparent';
      texture.needsUpdate = true;
    };

    const first = ([...(fallbackText || '?').trim()][0] || '?').toUpperCase();
    if (src && URL_RE.test(src)) {
      glyph(first);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (!alive || !g) return;
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        g.clearRect(0, 0, size, size);
        g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        texture.needsUpdate = true;
      };
      img.src = src;
    } else {
      glyph(src || first);
    }
    return texture;
  }

  function labelTexture(text) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 96;
    const g = c.getContext('2d');
    g.font = '800 60px system-ui, "Segoe UI", Roboto, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff7d6';
    g.fillText(text, 256, 52);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }

  const dotTexture = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.4, 'rgba(255,255,255,.35)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();

  const raysTexture = (() => {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    g.fillStyle = 'rgba(255,255,255,.3)';
    for (let i = 0; i < 12; i += 1) {
      g.rotate(Math.PI / 6);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-13, -size / 2);
      g.lineTo(13, -size / 2);
      g.closePath();
      g.fill();
    }
    let gradient = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
    gradient.addColorStop(0, 'rgba(0,0,0,1)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = gradient;
    g.fillRect(-size / 2, -size / 2, size, size);
    gradient = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
    gradient.addColorStop(0, 'rgba(255,255,255,.9)');
    gradient.addColorStop(0.35, 'rgba(255,255,255,.25)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = gradient;
    g.fillRect(-size / 2, -size / 2, size, size);
    return new THREE.CanvasTexture(c);
  })();

  /* ---------------- автомат ---------------- */
  const machine = new THREE.Group();
  scene.add(machine);
  const put = (geometry, material, x = 0, y = 0, z = 0, parent = machine) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  put(new THREE.CylinderGeometry(3, 3.25, 0.3, 64), plastic(0x231a55, { roughness: 0.7 }), 0, -0.15, 0);
  put(
    new THREE.TorusGeometry(3.02, 0.05, 8, 96),
    new THREE.MeshBasicMaterial({ color: 0xff6aa8, toneMapped: false }),
    0,
    0.01,
    0,
  ).rotation.x = Math.PI / 2;
  put(new RoundedBoxGeometry(3.3, 2.5, 3.3, 6, 0.35), plastic(0xff4f81), 0, 1.25, 0);
  put(new RoundedBoxGeometry(2.3, 1.35, 0.12, 4, 0.06), plastic(0x2b2166), 0, 1.05, 1.64);
  put(
    new THREE.PlaneGeometry(1.7, 0.32),
    new THREE.MeshBasicMaterial({ map: labelTexture(t('gacha.label')), transparent: true, toneMapped: false }),
    0,
    1.93,
    1.656,
  );
  put(new THREE.CylinderGeometry(1.46, 1.62, 0.3, 56), plastic(0xffd166), 0, 2.65, 0);
  put(
    new THREE.CircleGeometry(0.5, 40),
    new THREE.MeshBasicMaterial({ color: 0x0a0618 }),
    0,
    FLOOR + 0.004,
    0,
  ).rotation.x = -Math.PI / 2;
  put(
    new THREE.SphereGeometry(DOME_R, 64, 40, 0, Math.PI * 2, 0, Math.acos((FLOOR - 4.25) / DOME_R)),
    glass({ color: 0x14141c }),
    0,
    4.25,
    0,
  );
  put(
    new THREE.SphereGeometry(DOME_R + 0.03, 48, 10, 0, Math.PI * 2, 0, 0.42),
    plastic(0xff4f81),
    0,
    4.25,
    0,
  );
  put(new THREE.SphereGeometry(0.2, 24, 16), plastic(0xffd166), 0, 6.33, 0);
  put(new THREE.TorusGeometry(0.64, 0.1, 12, 40), plastic(0xffd166), 1.66, 0.9, 0.4).rotation.y = Math.PI / 2;

  const crank = new THREE.Group();
  crank.position.set(0, 1.05, 1.7);
  machine.add(crank);
  const knob = new THREE.Group();
  crank.add(knob);
  const cylZ = (radius, height) => new THREE.CylinderGeometry(radius, radius, height, 48).rotateX(Math.PI / 2);
  put(cylZ(0.18, 0.14), plastic(0x8f86c9), 0, 0, 0.07, knob);
  const disc = put(cylZ(0.52, 0.16), plastic(0xf4f2ff), 0, 0, 0.2, knob);
  const bar = put(new RoundedBoxGeometry(1.12, 0.26, 0.18, 4, 0.08), plastic(0x4dd8e6), 0, 0, 0.42, knob);
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0xffe45c, side: THREE.BackSide, toneMapped: false, fog: false });
  const outDisc = put(disc.geometry, outlineMat, 0, 0, 0.2, knob);
  const outBar = put(bar.geometry, outlineMat, 0, 0, 0.42, knob);
  outBar.scale.set(1.09, 1.36, 1.3);
  const OUT_A = new THREE.Color(0xd08a12);
  const OUT_B = new THREE.Color(0xfff27a);
  const hit = put(
    new THREE.SphereGeometry(0.85, 12, 8),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    0,
    0,
    0.25,
    crank,
  );

  /* ---------------- труба ---------------- */
  const C = V(0, 4.25, 0);
  const path = new THREE.CatmullRomCurve3(
    [
      [0, 2.7, 0], [0, 2, 0], [0.35, 1.25, 0.25], [0.95, 0.9, 0.4], [1.65, 0.9, 0.4], [2.8, 0.9, 0.4],
      [4.4, 1.5, 1.2], [6.2, 3.3, 1.9], [8.2, 5.3, 1.1], [10.6, 6.1, -0.9], [13, 5, -2.4], [15.4, 2.9, -1.9],
      [17.6, 1.7, 0.2], [20, 2.4, 2], [22.5, 4.5, 2.3], [25, 6.2, 0.8], [27.5, 5.9, -1.4], [30, 4.3, -2],
      [32.5, 3.1, -0.9], [35, 2.8, 0.1], [37.5, 3, 0.5],
    ].map((point) => V(...point)),
  );
  path.arcLengthDivisions = 1000;
  const tube = new THREE.Mesh(new THREE.TubeGeometry(path, 500, TUBE_R, 20, false), glass({ color: 0x14141c }));
  scene.add(tube);

  let uExit = 0;
  for (let u = 0; u <= 1; u += 0.002) {
    if (path.getPointAt(u).x > 1.7) {
      uExit = u;
      break;
    }
  }
  const pathStart = path.getPointAt(0);
  const pathEnd = path.getPointAt(1);
  const endTan = path.getTangentAt(1);
  const showPos = pathEnd.clone().addScaledVector(endTan, 3.2).add(V(0, 0.4, 0));
  const HOLE = V(0, FLOOR + BR, 0);

  const ringCount = Math.max(2, Math.floor((path.getLength() * (1 - uExit)) / 1.5));
  const rings = new THREE.InstancedMesh(
    new THREE.TorusGeometry(TUBE_R + 0.03, 0.03, 8, 40),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    ringCount,
  );
  const RING_DIM = new THREE.Color(0x3b4a9c);
  const RING_HOT = new THREE.Color(0xc8f8ff);
  const ringU = [];
  const ringGlow = new Float32Array(ringCount);
  {
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const one = V(1, 1, 1);
    const u0 = uExit + 0.012;
    for (let i = 0; i < ringCount; i += 1) {
      const u = u0 + ((1 - u0) * i) / (ringCount - 1);
      ringU.push(u);
      quaternion.setFromUnitVectors(V(0, 0, 1), path.getTangentAt(u));
      rings.setMatrixAt(i, matrix.compose(path.getPointAt(u), quaternion, one));
      rings.setColorAt(i, RING_DIM);
    }
    rings.frustumCulled = false;
    scene.add(rings);
  }

  /* ---------------- фон ---------------- */
  {
    const count = 520;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = rand(-14, 54);
      positions[i * 3 + 1] = rand(-5, 15);
      positions[i * 3 + 2] = rand(-24, 9);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    scene.add(
      new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          size: 0.2,
          map: dotTexture,
          color: 0xb9a8ff,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      ),
    );
  }

  /* ---------------- шарики ---------------- */
  const hemiGeo = new THREE.SphereGeometry(BR, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(BR + 0.004, 0.02, 10, 48).rotateX(Math.PI / 2);

  const balls = [];
  function makeBall(index) {
    const group = new THREE.Group();
    const top = new THREE.Group();
    const bottom = new THREE.Group();
    const icon = new THREE.Group();
    const hue = (index * 0.618034 + 0.02) % 1;
    const baseColor = new THREE.Color().setHSL(hue, 0.85, 0.56, THREE.SRGBColorSpace);
    const shellMat = plastic(baseColor, { side: THREE.DoubleSide });
    top.add(new THREE.Mesh(hemiGeo, clearMat));
    const shell = new THREE.Mesh(hemiGeo, shellMat);
    shell.rotation.x = Math.PI;
    bottom.add(shell, new THREE.Mesh(rimGeo, shellMat));
    group.add(icon, bottom, top);
    group.quaternion.setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)));
    scene.add(group);
    return {
      group,
      top,
      bottom,
      icon,
      baseColor,
      color: baseColor.clone(),
      shellMat,
      textures: [],
      mats: [],
      pos: V(),
      vel: V(),
      spin: V(),
      axis: V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(),
      item: null,
      held: false,
      out: false,
    };
  }

  function clearSkin(ball) {
    ball.icon.clear();
    for (const texture of ball.textures) texture.dispose();
    for (const material of ball.mats) material.dispose();
    ball.textures.length = 0;
    ball.mats.length = 0;
  }

  function skinBall(ball, item) {
    clearSkin(ball);
    ball.item = item;
    ball.color.copy(ball.baseColor);
    if (item.color) {
      try {
        ball.color.set(item.color);
      } catch {
        /* некорректный цвет — остаётся базовый оттенок */
      }
    } else if (item.key) {
      ball.color.setHSL((hashString(item.key) % 1000) / 1000, 0.78, 0.58, THREE.SRGBColorSpace);
    }
    ball.shellMat.color.copy(ball.color);

    const mainTexture = iconTexture(
      item.icon,
      item.title,
      [shade(ball.color, 0.1), shade(ball.color, -0.3)],
      256,
    );
    ball.textures.push(mainTexture);

    const picture = (texture) => {
      const material = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.6,
        emissive: 0xffffff,
        emissiveMap: texture,
        emissiveIntensity: 0.4,
      });
      ball.mats.push(material);
      return material;
    };
    const tile = (K, material, frameMat) => {
      const group = new THREE.Group();
      const front = new THREE.Mesh(K.face, material);
      front.position.z = K.z;
      const back = new THREE.Mesh(K.face, material);
      back.position.z = -K.z;
      back.rotation.y = Math.PI;
      group.add(new THREE.Mesh(K.tile, frameMat), front, back);
      return group;
    };
    if (item.kind === 'game') {
      ball.icon.add(tile(A, picture(mainTexture), goldMat));
      return;
    }
    const gameTexture = iconTexture(item.gameIcon, item.game, ['#2c2468', '#120d2e'], 128);
    ball.textures.push(gameTexture);
    const badge = tile(G, picture(gameTexture), badgeMat);
    badge.position.set(0.16, -0.16, 0);
    ball.icon.add(tile(A, picture(mainTexture), goldMat), badge);
  }

  let items = [];

  function populate() {
    for (const ball of balls) {
      clearSkin(ball);
      ball.shellMat.dispose();
      scene.remove(ball.group);
    }
    balls.length = 0;
    const shuffled = items.slice().sort(() => Math.random() - 0.5).slice(0, MAX_BALLS);
    shuffled.forEach((item, index) => {
      const ball = makeBall(index);
      skinBall(ball, item);
      ball.pos.set(C.x + rand(-1, 1), C.y + rand(-0.8, 1), C.z + rand(-1, 1));
      balls.push(ball);
    });
  }

  function respawn(ball) {
    for (const part of [ball.top, ball.bottom, ball.icon]) {
      part.position.set(0, 0, 0);
      part.rotation.set(0, 0, 0);
      part.scale.setScalar(1);
      part.visible = true;
    }
    ball.held = false;
    ball.out = false;
    ball.vel.set(0, 0, 0);
    ball.spin.set(0, 0, 0);
    ball.pos.set(C.x + rand(-0.4, 0.4), C.y + 0.9, C.z + rand(-0.4, 0.4));
    ball.group.quaternion.setFromEuler(new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)));
    const shown = new Set(balls.map((item) => item.item));
    const rest = items.filter((item) => !shown.has(item));
    if (rest.length) skinBall(ball, rest[Math.floor(Math.random() * rest.length)]);
  }

  /* ---------------- эффекты ---------------- */
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: raysTexture,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0,
      fog: false,
    }),
  );
  glow.position.copy(showPos).add(V(0, 0, -1.6));
  scene.add(glow);

  const CONF_N = 140;
  const confetti = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.1, 0.06),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, fog: false }),
    CONF_N,
  );
  confetti.frustumCulled = false;
  confetti.visible = false;
  scene.add(confetti);
  const conf = Array.from({ length: CONF_N }, () => ({ p: V(), v: V(), r: new THREE.Euler(), w: V() }));
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let confLife = 0;

  function burst(origin) {
    if (reduced) return;
    confLife = 2.6;
    confetti.visible = true;
    conf.forEach((piece, index) => {
      piece.p.copy(origin);
      piece.v.set(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 6));
      piece.r.set(rand(0, 6), rand(0, 6), rand(0, 6));
      piece.w.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
      confetti.setColorAt(index, tmpColor.setHSL(Math.random(), 0.9, 0.62, THREE.SRGBColorSpace));
    });
    confetti.instanceColor.needsUpdate = true;
  }

  function updateConfetti(dt) {
    if (confLife <= 0) return;
    confLife -= dt;
    const scale = Math.max(0.0001, Math.min(1, confLife / 0.6));
    conf.forEach((piece, index) => {
      piece.v.y -= 5 * dt;
      piece.v.multiplyScalar(Math.max(0, 1 - 1.4 * dt));
      piece.p.addScaledVector(piece.v, dt);
      piece.r.x += piece.w.x * dt;
      piece.r.y += piece.w.y * dt;
      piece.r.z += piece.w.z * dt;
      dummy.position.copy(piece.p);
      dummy.rotation.copy(piece.r);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      confetti.setMatrixAt(index, dummy.matrix);
    });
    confetti.instanceMatrix.needsUpdate = true;
    if (confLife <= 0) confetti.visible = false;
  }

  /* ---------------- состояние ---------------- */
  let phase = 'idle';
  let tState = 0;
  let time = 0;
  let winner = null;
  let uBall = 0;
  let hover = false;
  let pending = null;
  let burstDone = false;
  let autoHideTimer = 0;
  let spinResolve = null;
  let disposed = false;

  const from = V();
  const tan = V(1, 0, 0);
  const tmpA = V();
  const tmpB = V();
  const qTmp = new THREE.Quaternion();
  const mouse = new THREE.Vector2();

  function setPhase(next) {
    phase = next;
    tState = 0;
    onStateChange?.(next);
  }

  function finishSpin(value = null) {
    const resolve = spinResolve;
    spinResolve = null;
    resolve?.(value);
  }

  function scheduleAutoHide() {
    window.clearTimeout(autoHideTimer);
    autoHideTimer = window.setTimeout(() => {
      if (!disposed && phase === 'reveal') setPhase('hide');
    }, reduced ? 2200 : 3400);
  }

  function dismiss() {
    window.clearTimeout(autoHideTimer);
    if (phase === 'reveal') setPhase('hide');
  }

  function pickItem(candidate) {
    if (candidate && items.includes(candidate)) return candidate;
    if (candidate?.key) {
      const byKey = items.find((item) => item.key === candidate.key);
      if (byKey) return byKey;
    }
    if (!items.length) return null;
    return items[Math.floor(Math.random() * items.length)];
  }

  async function waitForIdle(timeout = 6000) {
    const started = performance.now();
    while (phase !== 'idle' && !disposed) {
      if (performance.now() - started > timeout) return false;
      await new Promise((resolve) => window.setTimeout(resolve, 60));
    }
    return phase === 'idle';
  }

  async function spin(candidate) {
    if (disposed) return null;
    if (phase === 'reveal') setPhase('hide');
    if (phase !== 'idle') {
      // Дождаться возврата камеры, если предыдущий результат ещё убирается.
      if (phase !== 'hide' && phase !== 'return') return null;
      if (!(await waitForIdle(6000))) return null;
    }
    if (!balls.length) return null;
    const item = pickItem(candidate);
    if (!item) return null;
    winner = balls.find((ball) => ball.item === item);
    if (!winner) {
      winner = balls[Math.floor(Math.random() * balls.length)];
      skinBall(winner, item);
    }
    hover = false;
    canvas.style.cursor = '';
    setPhase('mix');
    return new Promise((resolve) => {
      spinResolve = resolve;
    });
  }

  function revealWinner() {
    const item = winner?.item || null;
    setPhase('reveal');
    scheduleAutoHide();
    finishSpin(item);
  }

  /* ---------------- физика ---------------- */
  function physics(dt, mix) {
    const SUB = 3;
    const h = dt / SUB;
    const maxD = DOME_R - BR;
    const minY = FLOOR + BR;
    const pull = phase === 'mix' && tState / T.mix > 0.7;
    for (let s = 0; s < SUB; s += 1) {
      for (let i = 0; i < balls.length; i += 1) {
        const ball = balls[i];
        if (ball.held || ball.out) continue;
        const vel = ball.vel;
        const pos = ball.pos;
        vel.y -= 14 * h;
        if (ball === winner && pull) {
          vel.x += ((HOLE.x - pos.x) * 30 - vel.x * 5) * h;
          vel.z += ((HOLE.z - pos.z) * 30 - vel.z * 5) * h;
          vel.y -= 10 * h;
        } else if (mix > 0) {
          const dx = pos.x - C.x;
          const dz = pos.z - C.z;
          vel.x += (-dz * 9 - dx * 3 + rand(-8, 8)) * mix * h;
          vel.z += (dx * 9 - dz * 3 + rand(-8, 8)) * mix * h;
          vel.y += (pos.y < C.y + 0.2 ? 24 + 12 * Math.sin(time * 7 + i * 1.7) : -3) * mix * h;
        }
        vel.multiplyScalar(Math.max(0, 1 - (mix > 0 ? 0.5 : 1.8) * h));
        const speed = vel.length();
        if (speed > 9) vel.multiplyScalar(9 / speed);
        pos.addScaledVector(vel, h);
        if (pos.y < minY) {
          pos.y = minY;
          if (vel.y < 0) vel.y *= -0.3;
          vel.x *= 1 - 4 * h;
          vel.z *= 1 - 4 * h;
        }
        const direction = tmpA.subVectors(pos, C);
        const length = direction.length();
        if (length > maxD) {
          direction.divideScalar(length);
          pos.copy(C).addScaledVector(direction, maxD);
          const vn = vel.dot(direction);
          if (vn > 0) vel.addScaledVector(direction, -1.3 * vn);
        }
      }
      for (let i = 0; i < balls.length; i += 1) {
        const a = balls[i];
        if (a.out) continue;
        for (let j = i + 1; j < balls.length; j += 1) {
          const b = balls[j];
          if (b.out) continue;
          const normal = tmpA.subVectors(b.pos, a.pos);
          const distance = normal.length();
          if (distance >= BR * 2 || distance < 1e-6) continue;
          const wa = a.held ? 0 : 1;
          const wb = b.held ? 0 : 1;
          const total = wa + wb;
          if (!total) continue;
          normal.divideScalar(distance);
          const overlap = BR * 2 - distance;
          a.pos.addScaledVector(normal, (-overlap * wa) / total);
          b.pos.addScaledVector(normal, (overlap * wb) / total);
          const relative = tmpB.subVectors(b.vel, a.vel).dot(normal);
          if (relative < 0) {
            const impulse = (-(1 + (relative < -1 ? 0.25 : 0)) * relative) / total;
            a.vel.addScaledVector(normal, -impulse * wa);
            b.vel.addScaledVector(normal, impulse * wb);
          }
        }
      }
    }
  }

  /* ---------------- кадр ---------------- */
  const idleCam = V();
  const idleLook = V(0.7, 3.1, 0);
  const camGoal = V();
  const lookGoal = V();
  const look = idleLook.clone();
  const col = new THREE.Color();
  const UP = V(0, 1, 0);
  const IDENT = new THREE.Quaternion();

  function update(dt) {
    const k = tState;
    let mix = 0;

    switch (phase) {
      case 'mix': {
        const p = k / T.mix;
        mix = smooth(p / 0.15) * (1 - smooth((p - 0.8) / 0.2));
        knob.rotation.z = -easeInOutCubic(k / 1.7) * Math.PI * 4;
        if (p >= 1 && winner) {
          winner.held = true;
          from.copy(winner.pos);
          setPhase('drop');
        }
        break;
      }
      case 'drop': {
        if (!winner) {
          setPhase('return');
          break;
        }
        const p = k / T.drop;
        if (p < 0.6) winner.pos.lerpVectors(from, HOLE, easeInOutCubic(p / 0.6));
        else {
          winner.out = true;
          winner.pos.lerpVectors(HOLE, pathStart, clamp01((p - 0.6) / 0.4));
        }
        if (p >= 1) {
          uBall = 0;
          setPhase('tube');
        }
        break;
      }
      case 'tube': {
        if (!winner) {
          setPhase('return');
          break;
        }
        const p = clamp01(k / T.tube);
        const u = p * (0.55 + 0.45 * p);
        path.getPointAt(u, tmpA);
        path.getTangentAt(u, tan);
        const distance = tmpA.distanceTo(winner.pos);
        tmpB.crossVectors(UP, tan);
        if (tmpB.lengthSq() > 1e-6) winner.group.rotateOnWorldAxis(tmpB.normalize(), (distance / BR) * 0.3);
        winner.pos.copy(tmpA);
        for (let i = 0; i < ringCount; i += 1) if (ringU[i] > uBall && ringU[i] <= u) ringGlow[i] = 1;
        uBall = u;
        if (p >= 1) setPhase('fly');
        break;
      }
      case 'fly': {
        if (!winner) {
          setPhase('return');
          break;
        }
        winner.pos.lerpVectors(pathEnd, showPos, easeOutCubic(k / T.fly));
        winner.group.quaternion.slerp(IDENT, damp(5, dt));
        if (k >= T.fly) setPhase('shake');
        break;
      }
      case 'shake': {
        if (!winner) {
          setPhase('return');
          break;
        }
        const p = k / T.shake;
        qTmp.setFromAxisAngle(V(0, 0, 1), Math.sin(k * 40) * 0.16 * p * (reduced ? 0.3 : 1));
        winner.group.quaternion.slerp(qTmp, damp(18, dt));
        if (p >= 1) {
          winner.group.quaternion.identity();
          glow.material.color.copy(winner.color).lerp(col.set(0xffffff), 0.35);
          burstDone = false;
          setPhase('open');
        }
        break;
      }
      case 'open': {
        if (!winner) {
          setPhase('return');
          break;
        }
        const p = clamp01(k / T.open);
        const e = easeOutCubic(p);
        const a = easeOutCubic(p / 0.5);
        const sh = 1 - smooth((p - 0.45) / 0.4);
        const g = clamp01((p - 0.28) / 0.72);
        winner.top.position.set(-0.5 * a, 1.25 * a, -0.6 * a);
        winner.top.rotation.set(-0.9 * a, 0, 0.4 * a);
        winner.bottom.position.set(0.4 * a, -1.5 * a, 0);
        winner.bottom.rotation.z = 0.6 * a;
        winner.top.scale.setScalar(Math.max(0.0001, sh));
        winner.bottom.scale.setScalar(Math.max(0.0001, sh));
        winner.top.visible = winner.bottom.visible = sh > 0.001;
        winner.icon.scale.setScalar(1 + easeOutBack(g) * (ICON_BIG - 1));
        winner.icon.rotation.y = (1 - easeOutCubic(g)) * Math.PI * 2;
        if (!burstDone && p > 0.12) {
          burstDone = true;
          burst(showPos);
        }
        glow.material.opacity = 0.7 * e;
        glow.scale.setScalar(1 + 7 * e);
        if (p >= 1) revealWinner();
        break;
      }
      case 'reveal': {
        if (!winner) {
          setPhase('return');
          break;
        }
        winner.icon.rotation.y = Math.sin(k * 1.1) * 0.35;
        winner.icon.position.y = Math.sin(k * 1.7) * 0.04;
        glow.scale.setScalar(8 + Math.sin(k * 2.2) * 0.5);
        if (!reduced) glow.material.rotation += dt * 0.2;
        break;
      }
      case 'hide': {
        if (!winner) {
          setPhase('return');
          break;
        }
        const p = clamp01(k / T.hide);
        winner.icon.scale.setScalar(Math.max(0.0001, ICON_BIG * (1 - p * p)));
        glow.material.opacity = 0.7 * (1 - p);
        if (p >= 1) {
          if (pending) {
            items = pending;
            pending = null;
            populate();
          } else {
            respawn(winner);
          }
          winner = null;
          setPhase('return');
        }
        break;
      }
      case 'return':
        if (camera.position.distanceTo(idleCam) < 0.8) setPhase('idle');
        break;
      default:
        break;
    }

    if (!reduced) {
      machine.rotation.z = Math.sin(time * 38) * 0.006 * mix;
      machine.position.x = Math.sin(time * 31) * 0.012 * mix;
    }

    physics(dt, mix);
    for (const ball of balls) {
      if (!ball.held && !ball.out) {
        tmpA.crossVectors(UP, ball.vel).multiplyScalar(0.6 / BR).addScaledVector(ball.axis, 5 * mix);
        ball.spin.lerp(tmpA, damp(8, dt));
        const w = ball.spin.length();
        if (w > 0.05) ball.group.rotateOnWorldAxis(tmpB.copy(ball.spin).divideScalar(w), w * dt);
      }
      ball.group.position.copy(ball.pos);
    }

    let dirty = false;
    for (let i = 0; i < ringCount; i += 1) {
      if (ringGlow[i] > 0) {
        ringGlow[i] = Math.max(0, ringGlow[i] - dt * 2.2);
        rings.setColorAt(i, col.lerpColors(RING_DIM, RING_HOT, ringGlow[i]));
        dirty = true;
      }
    }
    if (dirty) rings.instanceColor.needsUpdate = true;

    const idle = phase === 'idle';
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    outDisc.visible = outBar.visible = idle;
    outlineMat.color.lerpColors(OUT_A, OUT_B, hover ? 1 : pulse);
    const os = 1.13 + 0.05 * pulse + (hover ? 0.04 : 0);
    outDisc.scale.set(os, os, 1.25);
    knob.scale.setScalar(THREE.MathUtils.lerp(knob.scale.x, hover ? 1.06 : 1, damp(12, dt)));

    const parallax = reduced ? 0 : 1;
    idleCam.set(0.4 + mouse.x * 0.7 * parallax, 4.3 + mouse.y * 0.35 * parallax, 12.5 * fit - mix * 0.9);
    camGoal.copy(idleCam);
    lookGoal.copy(idleLook);
    let kp = 3;
    let kl = 4;
    if (phase === 'tube' && winner) {
      const weight = smooth((uBall - uExit + 0.03) / 0.1);
      tmpA.set(tan.x, tan.y * 0.3, tan.z * 0.5).normalize().multiplyScalar(-3).add(winner.pos).add(tmpB.set(0, 1, 2.8));
      camGoal.lerp(tmpA, weight);
      lookGoal.lerp(tmpA.copy(winner.pos).addScaledVector(tan, 0.6), weight);
      kp = 4.5;
      kl = 9;
    } else if (winner && ['fly', 'shake', 'open', 'reveal', 'hide'].includes(phase)) {
      camGoal.copy(showPos).add(tmpA.set(0, 0.15, 4.4 * fit));
      lookGoal.copy(winner.pos);
      lookGoal.y -= 0.3;
      kp = 3.2;
      kl = 6;
    } else if (phase === 'return') {
      kp = kl = 2.6;
    }
    camera.position.lerp(camGoal, damp(kp, dt));
    look.lerp(lookGoal, damp(kl, dt));
    camera.lookAt(look);

    updateConfetti(dt);
  }

  /* ---------------- ввод ---------------- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function overCrank(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObject(hit).length > 0;
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouse.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    hover = phase === 'idle' && event.pointerType !== 'touch' && overCrank(event);
    canvas.style.cursor = hover ? 'pointer' : '';
  }

  function onPointerLeave() {
    hover = false;
  }

  function onCanvasClick(event) {
    if (phase === 'idle' && overCrank(event)) onCrank?.();
  }

  function onCanvasKeydown(event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.target !== canvas || phase !== 'idle') return;
    event.preventDefault();
    onCrank?.();
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('click', onCanvasClick);
  canvas.addEventListener('keydown', onCanvasKeydown);

  /* ---------------- размер и цикл ---------------- */
  const clock = new THREE.Clock();
  let running = false;
  let raf = 0;
  let visible = typeof IntersectionObserver !== 'function';

  function resize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    fit = Math.max(1, 0.9 / camera.aspect);
    if (!running) renderer.render(scene, camera);
  }

  function frame() {
    if (!running || disposed) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden || !visible) return;
    const dt = Math.min(clock.getDelta(), 1 / 30);
    time += dt;
    tState += dt;
    update(dt);
    renderer.render(scene, camera);
  }

  function start() {
    if (running || disposed) return;
    running = true;
    clock.start();
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function syncActive() {
    if (visible && !document.hidden) start();
    else stop();
  }

  function onVisibility() {
    syncActive();
  }

  const observer =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          (entries) => {
            visible = Boolean(entries[0]?.isIntersecting);
            syncActive();
          },
          { threshold: 0.01 },
        )
      : null;
  observer?.observe(container);
  document.addEventListener('visibilitychange', onVisibility);

  const resizeObserver =
    typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
  resizeObserver?.observe(container);
  window.addEventListener('resize', resize);

  /* ---------------- API ---------------- */
  const api = {
    setItems(list) {
      const next = Array.isArray(list) ? list.filter(Boolean).slice() : [];
      if (phase === 'idle') {
        items = next;
        populate();
      } else {
        pending = next;
      }
    },
    spin,
    dismiss,
    waitForIdle,
    setActive(value) {
      visible = Boolean(value);
      syncActive();
    },
    resize,
    get state() {
      return phase;
    },
    get element() {
      return canvas;
    },
    destroy() {
      disposed = true;
      alive = false;
      stop();
      window.clearTimeout(autoHideTimer);
      finishSpin(null);
      observer?.disconnect();
      resizeObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('click', onCanvasClick);
      canvas.removeEventListener('keydown', onCanvasKeydown);
      scene.traverse((object) => {
        object.geometry?.dispose?.();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (!material) continue;
          for (const value of Object.values(material)) {
            if (value && value.isTexture) value.dispose();
          }
          material.dispose?.();
        }
      });
      scene.background?.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };

  resize();
  populate();
  camera.position.set(0.4, 5.5, 19 * fit);
  syncActive();
  onStateChange?.('idle');
  onReady?.();

  return api;
}
