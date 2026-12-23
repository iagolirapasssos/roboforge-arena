// A resizable Three.js view with lights, shadows and orbit camera.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export class Viewport {
  constructor(container, opts = {}) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!opts.capture });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(opts.background || '#141821');
    this.scene.fog = new THREE.Fog(this.scene.background, 6, 18);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.005, 60);
    this.camera.position.set(0.9, 0.9, 1.3);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.target.set(0, 0.05, 0);
    this.controls.maxPolarAngle = Math.PI * 0.495;
    const hemi = new THREE.HemisphereLight('#dfe9ff', '#30343d', 1.1);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#ffffff', 2.2);
    sun.position.set(2, 4, 1.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const s = 2.5;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 12 });
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);
    this.sun = sun;
    this.onFrame = [];
    this._resize = () => this.resize();
    this.ro = new ResizeObserver(this._resize);
    this.ro.observe(container);
    this.resize();
    this.active = true;
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      if (!this.active) return;
      const now = performance.now();
      const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
      this.last = now;
      for (const f of this.onFrame) f(dt);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }
  resize() {
    const w = this.container.clientWidth || 1, h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  setShadowArea(size) {
    const s = Math.max(1, size * 0.65);
    Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
    this.sun.shadow.camera.updateProjectionMatrix();
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
