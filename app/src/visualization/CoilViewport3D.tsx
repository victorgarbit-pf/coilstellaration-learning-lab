/**
 * 3D view of a coilset: coils as tubes, a coloured cut plane (a field heatmap), electrons
 * drifting along chosen coils, static arrows along short paths (field arrows), an optional surface coloured per vertex (the plasma boundary)
 * and optional arrows. Rendering only: positions, colours and the plane's
 * image are computed by the caller. Drag to rotate, scroll or pinch to zoom.
 */

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Vector3 } from "../physics/vector3";
import { pointsAlongPolyline, prefersReducedMotion } from "./motion";
import { useElementSize } from "./useElementSize";

export interface ViewCoil {
  points: Vector3[];
  color: string;
  /** Tube radius [m]. */
  radius: number;
  /** Draw electrons drifting along it, opposite to its current. */
  electrons?: boolean;
  /** Sign of the current relative to the point order. */
  currentSign?: number;
  /** Electron drift speed on screen [m/s] (default 0.05). */
  electronSpeed?: number;
  /** Closed loop (default) or an open polyline, e.g. a distance segment. */
  closed?: boolean;
  /** One CSS colour per point: colours the tube along its length (overrides `color`). */
  colors?: string[];
}

/**
 * A static arrow along a short path (e.g. a piece of field line through a plane): a thin tail
 * following the path, ending in a cone head at its last point. `scale` sets the thickness (1 =
 * default); the length is the path's.
 */
export interface ViewFieldArrow {
  points: Vector3[];
  scale: number;
  /** CSS colour. */
  color: string;
}

/** Camera on a sphere round the origin: polar angle from +z and azimuth from +x [rad]. */
export interface ViewOrbit {
  polar: number;
  azimuth: number;
  distance: number;
}

/** A small sphere, e.g. the end of a distance segment. */
export interface ViewMarker {
  position: Vector3;
  color: string;
  /** Sphere radius [m]. */
  radius: number;
}

export interface HeatPlane {
  /** Corners in order: (u=0,v=0), (u=1,v=0), (u=1,v=1), (u=0,v=1). */
  corners: Vector3[];
  /** Image whose bottom-left pixel maps to corner 0 (row 0 = top = v=1). */
  image: HTMLCanvasElement;
  /**
   * Optional curved shape: n × n vertex positions, index j·n + i, at u = i/(n−1) (corner 0 → 1) and
   * v = j/(n−1) (corner 0 → 3). The image is draped over it with the same (u, v); no frame is drawn.
   */
  grid?: { n: number; positions: Vector3[] };
}

/** A closed (periodic in both directions) surface mesh, coloured per vertex. */
export interface ViewSurface {
  /** nU × nV vertices, index k = v·nU + u; both directions wrap around. */
  positions: Vector3[];
  nU: number;
  nV: number;
  /** RGB in [0, 255], one per vertex. */
  colors: [number, number, number][];
  opacity?: number;
}

/** A flat, see-through quad, e.g. a symmetry plane. Corners in order round the edge. */
export interface ViewPlane {
  corners: [Vector3, Vector3, Vector3, Vector3];
  color: string;
  opacity: number;
  /** Draw its outline (default true); off for the pieces of a curved wall. */
  edge?: boolean;
}
const NO_PLANES: ViewPlane[] = [];

export interface ViewArrow {
  origin: Vector3;
  /** Direction and length [m]. */
  vector: Vector3;
  color: string;
}

export interface CoilViewport3DProps {
  coils: ViewCoil[];
  /** Coloured cut plane, or null. */
  heatPlane: HeatPlane | null;
  surface?: ViewSurface | null;
  /** A second surface drawn after the first (e.g. a see-through winding surface round the boundary). */
  outerSurface?: ViewSurface | null;
  arrows?: ViewArrow[];
  markers?: ViewMarker[];
  /** Flat see-through quads drawn with an edge (e.g. symmetry planes). */
  planes?: ViewPlane[];
  /** Point the camera at this point from outside the torus, `distance` away; null = the default view. */
  focus?: { target: Vector3; distance: number; /** Camera side (default: outward from the z axis, a little above). */ direction?: Vector3 } | null;
  /** Place the camera here (overrides `focus`); changing it moves the camera, e.g. frame by frame. */
  orbit?: ViewOrbit | null;
  /** Draw the grey z axis (default true). */
  showAxis?: boolean;
  /** Draggable handles in the plane z = 0 (white, ringed in green); they slide on that plane, within the heat plane. */
  handles?: readonly Vector3[];
  onHandleMove?: (index: number, x: number, y: number) => void;
  /** The point of the plane z = 0 under the pointer (inside the heat plane), or null. */
  onPlaneHover?: (p: [number, number] | null) => void;
  fieldArrows?: ViewFieldArrow[];
  /** Opacity of the cut plane (default 0.8). */
  planeOpacity?: number;
  height: number;
}

const FIELD_BLUE = 0x2166ac;
const CURRENT_YELLOW = 0xffcc00;
const ELECTRON_SPACING = 0.07; // m
const ELECTRON_SPEED = 0.05; // m/s on screen, not to scale

const v3 = (p: Vector3) => new THREE.Vector3(p.x, p.y, p.z);

function disposeGroup(g: THREE.Group) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      (x as THREE.MeshBasicMaterial).map?.dispose();
      x.dispose();
    }
  });
  g.clear();
}

/** Colour each ring of a tube like the sample point nearest to the ring's centre. */
function tubeColors(geo: THREE.TubeGeometry, points: readonly Vector3[], colors: readonly string[]): THREE.BufferAttribute {
  const { tubularSegments, radialSegments } = geo.parameters;
  const curve = geo.parameters.path;
  const rgb = colors.map((c) => new THREE.Color(c));
  const out = new Float32Array((tubularSegments + 1) * (radialSegments + 1) * 3);
  const q = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    curve.getPointAt(i / tubularSegments, q);
    let best = Infinity, k = 0;
    points.forEach((p, j) => {
      const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2;
      if (d < best) {
        best = d;
        k = j;
      }
    });
    for (let j = 0; j <= radialSegments; j++) out.set([rgb[k].r, rgb[k].g, rgb[k].b], 3 * (i * (radialSegments + 1) + j));
  }
  return new THREE.BufferAttribute(out, 3);
}

export function CoilViewport3D({ coils, heatPlane, surface = null, outerSurface = null, arrows = [], markers = [], planes = NO_PLANES, focus = null, orbit = null, showAxis = true, handles, onHandleMove, onPlaneHover, fieldArrows, planeOpacity = 0.8, height }: CoilViewport3DProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Latest pointer callbacks and plane bounds, read by the listeners set up once.
  const onMoveRef = useRef(onHandleMove);
  onMoveRef.current = onHandleMove;
  const onHoverRef = useRef(onPlaneHover);
  onHoverRef.current = onPlaneHover;
  const boundsRef = useRef<{ xMin: number; xMax: number; yMin: number; yMax: number } | null>(null);
  boundsRef.current = heatPlane
    ? {
        xMin: Math.min(...heatPlane.corners.map((c) => c.x)),
        xMax: Math.max(...heatPlane.corners.map((c) => c.x)),
        yMin: Math.min(...heatPlane.corners.map((c) => c.y)),
        yMax: Math.max(...heatPlane.corners.map((c) => c.y)),
      }
    : null;
  const tubes = useRef(new Map<readonly Vector3[], THREE.Mesh>());
  const { width } = useElementSize(ref);
  const three = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    axis: THREE.Line;
    coilGroup: THREE.Group;
    electronGroup: THREE.Group;
    flowGroup: THREE.Group;
    handleGroup: THREE.Group;
    planeGroup: THREE.Group;
    surfaceGroup: THREE.Group;
    arrowGroup: THREE.Group;
    markerGroup: THREE.Group;
    quadGroup: THREE.Group;
    /** Draw on the next animation frame; several requests in one frame draw once. */
    render: () => void;
  } | null>(null);

  // One-time setup.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.setClearColor(0xffffff, 1);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(2, -3, 4);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(1.3, -3.6, 2.3);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, 0);
    controls.enableDamping = false;
    controls.minDistance = 1;
    controls.maxDistance = 12;
    // z axis, as a thin grey reference line.
    const axis = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -0.8), new THREE.Vector3(0, 0, 0.8)]),
      new THREE.LineBasicMaterial({ color: 0x9aa0a6 }),
    );
    scene.add(axis);
    const coilGroup = new THREE.Group(), electronGroup = new THREE.Group(), flowGroup = new THREE.Group(), handleGroup = new THREE.Group(), planeGroup = new THREE.Group();
    const surfaceGroup = new THREE.Group(), arrowGroup = new THREE.Group(), markerGroup = new THREE.Group(), quadGroup = new THREE.Group();
    scene.add(coilGroup, electronGroup, flowGroup, handleGroup, planeGroup, surfaceGroup, arrowGroup, markerGroup, quadGroup);
    let pending = 0;
    const render = () => {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        renderer.render(scene, camera);
      });
    };
    controls.addEventListener("change", render);

    // Handles: drag on the plane z = 0. Listening in the capture phase lets a press on a handle
    // switch the orbit controls off before they see it.
    const raycaster = new THREE.Raycaster();
    const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hit = new THREE.Vector3();
    let dragging = -1;
    const ray = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    };
    const onPlane = (): [number, number] | null => {
      const b = boundsRef.current;
      if (!b || !raycaster.ray.intersectPlane(zPlane, hit)) return null;
      return [hit.x, hit.y];
    };
    const handleUnder = () => {
      const h = raycaster.intersectObjects(handleGroup.children.filter((o) => o.userData.handle !== undefined), false)[0];
      return h ? (h.object.userData.handle as number) : -1;
    };
    const down = (e: PointerEvent) => {
      ray(e);
      const i = handleUnder();
      if (i < 0) return;
      dragging = i;
      controls.enabled = false;
      renderer.domElement.setPointerCapture(e.pointerId);
      renderer.domElement.style.cursor = "grabbing";
    };
    const move = (e: PointerEvent) => {
      ray(e);
      const p = onPlane();
      const b = boundsRef.current;
      if (dragging >= 0) {
        if (p && b) {
          const m = 0.02;
          onMoveRef.current?.(dragging, Math.min(b.xMax - m, Math.max(b.xMin + m, p[0])), Math.min(b.yMax - m, Math.max(b.yMin + m, p[1])));
        }
        return;
      }
      renderer.domElement.style.cursor = handleUnder() >= 0 ? "grab" : "";
      const inside = p && b && p[0] >= b.xMin && p[0] <= b.xMax && p[1] >= b.yMin && p[1] <= b.yMax;
      onHoverRef.current?.(inside ? p : null);
    };
    const up = (e: PointerEvent) => {
      if (dragging < 0) return;
      dragging = -1;
      controls.enabled = true;
      if (renderer.domElement.hasPointerCapture(e.pointerId)) renderer.domElement.releasePointerCapture(e.pointerId);
      renderer.domElement.style.cursor = "";
    };
    const leave = () => onHoverRef.current?.(null);
    const el2 = renderer.domElement;
    el2.addEventListener("pointerdown", down, { capture: true });
    el2.addEventListener("pointermove", move);
    el2.addEventListener("pointerup", up);
    el2.addEventListener("pointercancel", up);
    el2.addEventListener("pointerleave", leave);

    three.current = { renderer, scene, camera, controls, axis, coilGroup, electronGroup, flowGroup, handleGroup, planeGroup, surfaceGroup, arrowGroup, markerGroup, quadGroup, render };
    return () => {
      cancelAnimationFrame(pending);
      el2.removeEventListener("pointerdown", down, { capture: true });
      el2.removeEventListener("pointermove", move);
      el2.removeEventListener("pointerup", up);
      el2.removeEventListener("pointercancel", up);
      el2.removeEventListener("pointerleave", leave);
      controls.dispose();
      [coilGroup, electronGroup, flowGroup, handleGroup, planeGroup, surfaceGroup, arrowGroup, markerGroup, quadGroup].forEach(disposeGroup);
      tubes.current.clear();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      three.current = null;
    };
  }, []);

  // Size.
  useEffect(() => {
    const t = three.current;
    if (!t || width <= 0) return;
    t.renderer.setSize(width, height);
    t.camera.aspect = width / height;
    t.camera.updateProjectionMatrix();
    t.render();
  }, [width, height]);

  // Coils. Tubes are kept while their points array and radius are unchanged (only the colour
  // is updated), so adding coils one at a time (Step 2.3's sweep) builds only the new tube.
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    const keep = new Set<THREE.Mesh>();
    for (const c of coils) {
      let mesh = tubes.current.get(c.points);
      if (mesh && (mesh.userData.radius !== c.radius || mesh.userData.closed !== (c.closed ?? true) || !!mesh.userData.colors !== !!c.colors)) {
        t.coilGroup.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh = undefined;
      }
      if (!mesh) {
        const closed = c.closed ?? true;
        const curve = new THREE.CatmullRomCurve3(c.points.map(v3), closed, "centripetal");
        mesh = new THREE.Mesh(
          new THREE.TubeGeometry(curve, closed ? Math.max(64, c.points.length) : Math.max(4, c.points.length), c.radius, 8, closed),
          new THREE.MeshLambertMaterial({ color: c.color, vertexColors: !!c.colors }),
        );
        mesh.userData.radius = c.radius;
        mesh.userData.closed = closed;
        tubes.current.set(c.points, mesh);
        t.coilGroup.add(mesh);
      }
      const mat = mesh.material as THREE.MeshLambertMaterial;
      if (c.colors) {
        mat.color.set("#ffffff");
        if (mesh.userData.colors !== c.colors) {
          mesh.geometry.setAttribute("color", tubeColors(mesh.geometry as THREE.TubeGeometry, c.points, c.colors));
          mesh.userData.colors = c.colors;
        }
      } else {
        mat.color.set(c.color);
        mesh.userData.colors = undefined;
      }
      keep.add(mesh);
    }
    for (const [key, mesh] of tubes.current) {
      if (keep.has(mesh)) continue;
      t.coilGroup.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      tubes.current.delete(key);
    }
    t.render();
  }, [coils]);

  // Electrons: small yellow spheres drifting along the chosen coils, opposite to the current.
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    disposeGroup(t.electronGroup);
    const carriers = coils.filter((c) => c.electrons);
    if (carriers.length === 0) {
      t.render();
      return;
    }
    const paths = carriers.map((c) => ({ pts: c.points.map((p) => [p.x, p.y, p.z] as const), sign: Math.sign(c.currentSign ?? 1), closed: c.closed ?? true, speed: c.electronSpeed ?? ELECTRON_SPEED }));
    const counts = paths.map((p) => pointsAlongPolyline(p.pts, p.closed, 0, ELECTRON_SPACING).length + (p.closed ? 0 : 1));
    const total = counts.reduce((a, b) => a + b, 0);
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 12, 8), new THREE.MeshLambertMaterial({ color: CURRENT_YELLOW }), total);
    t.electronGroup.add(mesh);
    const m = new THREE.Matrix4();
    const place = (time: number) => {
      let k = 0;
      paths.forEach((p) => {
        // Electrons move against the current: toward decreasing s when the current is positive.
        for (const [x, y, z] of pointsAlongPolyline(p.pts, p.closed, -p.sign * p.speed * time, ELECTRON_SPACING)) {
          if (k < total) mesh.setMatrixAt(k++, m.makeTranslation(x, y, z));
        }
      });
      // Open wires: the count can drop by one as electrons leave an end; hide the unused ones.
      for (; k < total; k++) mesh.setMatrixAt(k, m.makeScale(0, 0, 0));
      mesh.instanceMatrix.needsUpdate = true;
      t.render();
    };
    place(0);
    if (prefersReducedMotion()) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      place((now - t0) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [coils]);

  // Field arrows: static, each a thin tail along its path ending in a cone head, coloured per arrow.
  useEffect(() => {
    const t = three.current;
    if (!t || !fieldArrows || fieldArrows.length === 0) return;
    const group = new THREE.Group();
    t.flowGroup.add(group);
    const HEAD = 0.04, HEAD_R = 0.018, TAIL_R = 0.009; // [m] at scale 1
    const arrows = fieldArrows
      .map((a) => {
        const cum = [0];
        for (let k = 1; k < a.points.length; k++) {
          const p = a.points[k - 1], q = a.points[k];
          cum.push(cum[k - 1] + Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z));
        }
        return { a, cum, L: cum[cum.length - 1] };
      })
      .filter((x) => x.a.points.length > 1 && x.L > 0 && x.a.scale > 0);
    let nRods = 0;
    for (const x of arrows) nRods += x.a.points.length - 1;
    // Drawn after the (transparent) cut plane and on top of it, so arrows pointing down through it stay fully visible.
    const material = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthTest: false });
    const heads = new THREE.InstancedMesh(new THREE.ConeGeometry(HEAD_R, HEAD, 12), material, arrows.length);
    // A rod of unit length from y = 0 to 1, stretched along each piece of the tail.
    const rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(TAIL_R, TAIL_R, 1, 8).translate(0, 0.5, 0), material, Math.max(1, nRods));
    rods.count = nRods;
    heads.renderOrder = rods.renderOrder = 10;
    group.add(heads, rods);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
    const pa = new THREE.Vector3(), pb = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    let r = 0;
    arrows.forEach(({ a, cum, L }, i) => {
      const f = a.scale;
      col.set(a.color);
      // The head takes the last HEAD·f of the path (or 40% of it, if the path is short); the tail the rest.
      const head = Math.min(HEAD * f, 0.4 * L);
      const sTail = L - head;
      for (let k = 0; k + 1 < a.points.length; k++) {
        const s0 = cum[k], s1 = Math.min(cum[k + 1], sTail);
        if (s1 <= s0) {
          rods.setMatrixAt(r, m.makeScale(0, 0, 0));
          rods.setColorAt(r++, col);
          continue;
        }
        const p = a.points[k], n = a.points[k + 1], w = (s1 - s0) / (cum[k + 1] - s0);
        pa.set(p.x, p.y, p.z);
        pb.set(p.x + w * (n.x - p.x), p.y + w * (n.y - p.y), p.z + w * (n.z - p.z));
        dir.subVectors(pb, pa);
        const len = dir.length();
        q.setFromUnitVectors(up, dir.divideScalar(len));
        sc.set(f, len * 1.02, f); // a touch longer, so the rods overlap at the joints
        rods.setMatrixAt(r, m.compose(pa, q, sc));
        rods.setColorAt(r++, col);
      }
      // Head: along the chord of the path's last `head` metres, its centre half-way.
      let k = cum.length - 2;
      while (k > 0 && cum[k] > sTail) k--;
      const p = a.points[k], n = a.points[k + 1], w = cum[k + 1] > cum[k] ? (sTail - cum[k]) / (cum[k + 1] - cum[k]) : 0;
      pa.set(p.x + w * (n.x - p.x), p.y + w * (n.y - p.y), p.z + w * (n.z - p.z));
      const tip = a.points[a.points.length - 1];
      pb.set(tip.x, tip.y, tip.z);
      dir.subVectors(pb, pa);
      const len = dir.length();
      if (len > 0) q.setFromUnitVectors(up, dir.divideScalar(len));
      pa.addScaledVector(dir, len / 2);
      sc.set(f, len / HEAD, f);
      heads.setMatrixAt(i, m.compose(pa, q, sc));
      heads.setColorAt(i, col);
    });
    heads.instanceMatrix.needsUpdate = true;
    rods.instanceMatrix.needsUpdate = true;
    t.render();
    return () => {
      t.flowGroup.remove(group);
      disposeGroup(group);
      t.render();
    };
  }, [fieldArrows]);

  // Coloured cut plane.
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    disposeGroup(t.planeGroup);
    if (heatPlane && heatPlane.corners.length === 4) {
      const [a, b, c, d] = heatPlane.corners.map(v3);
      let geo: THREE.BufferGeometry;
      const g = heatPlane.grid;
      if (g) {
        const pos = new Float32Array(g.n * g.n * 3), uv = new Float32Array(g.n * g.n * 2);
        const index: number[] = [];
        g.positions.forEach((p, k) => {
          pos.set([p.x, p.y, p.z], 3 * k);
          uv.set([(k % g.n) / (g.n - 1), Math.floor(k / g.n) / (g.n - 1)], 2 * k);
        });
        for (let j = 0; j < g.n - 1; j++) {
          for (let i = 0; i < g.n - 1; i++) {
            const k = j * g.n + i;
            index.push(k, k + 1, k + g.n + 1, k, k + g.n + 1, k + g.n);
          }
        }
        geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
        geo.setIndex(index);
      } else {
        geo = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]);
        geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
      }
      const texture = new THREE.CanvasTexture(heatPlane.image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.minFilter = THREE.LinearFilter;
      const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: planeOpacity, side: THREE.DoubleSide, depthWrite: false }));
      t.planeGroup.add(fill);
      if (!g) t.planeGroup.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([a, b, c, d]), new THREE.LineBasicMaterial({ color: FIELD_BLUE, transparent: true, opacity: 0.5 })));
    }
    t.render();
  }, [heatPlane, planeOpacity]);

  // Coloured surface (e.g. the plasma boundary).
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    disposeGroup(t.surfaceGroup);
    for (const [sf, order] of [[surface, 0], [outerSurface, 1]] as const) {
      if (!sf) continue;
      const { nU, nV } = sf;
      const pos = new Float32Array(nU * nV * 3), col = new Float32Array(nU * nV * 3);
      sf.positions.forEach((p, k) => {
        pos.set([p.x, p.y, p.z], 3 * k);
        const c = sf.colors[k];
        col.set([c[0] / 255, c[1] / 255, c[2] / 255], 3 * k);
      });
      const index: number[] = [];
      for (let v = 0; v < nV; v++) {
        for (let u = 0; u < nU; u++) {
          const a = v * nU + u, b = v * nU + ((u + 1) % nU), c = ((v + 1) % nV) * nU + u, d = ((v + 1) % nV) * nU + ((u + 1) % nU);
          index.push(a, b, d, a, d, c);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      geo.setIndex(index);
      geo.computeVertexNormals();
      const opacity = sf.opacity ?? 1;
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = order;
      t.surfaceGroup.add(mesh);
    }
    t.render();
  }, [surface, outerSurface]);

  // Arrows.
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    disposeGroup(t.arrowGroup);
    for (const a of arrows) {
      const dir = v3(a.vector);
      const len = dir.length();
      if (len === 0) continue;
      const head = Math.min(0.3 * len, 0.06);
      t.arrowGroup.add(new THREE.ArrowHelper(dir.normalize(), v3(a.origin), len, new THREE.Color(a.color), head, head * 0.6));
    }
    t.render();
  }, [arrows]);

  // Camera focus.
  const fx = focus?.target.x, fy = focus?.target.y, fz = focus?.target.z, fd = focus?.distance;
  const dx = focus?.direction?.x, dy = focus?.direction?.y, dz = focus?.direction?.z;
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    if (fx === undefined || fy === undefined || fz === undefined || fd === undefined) {
      t.controls.target.set(0, 0, 0);
      t.camera.position.set(1.3, -3.6, 2.3);
    } else {
      const r = Math.hypot(fx, fy) || 1;
      const dir = (dx === undefined ? new THREE.Vector3(fx / r, fy / r, 0.7) : new THREE.Vector3(dx, dy, dz)).normalize();
      t.controls.target.set(fx, fy, fz);
      t.camera.position.set(fx + dir.x * fd, fy + dir.y * fd, fz + dir.z * fd);
    }
    t.controls.update();
    t.render();
  }, [fx, fy, fz, fd, dx, dy, dz]);

  // Explicit camera position (overrides focus while set).
  const op = orbit?.polar, oa = orbit?.azimuth, od = orbit?.distance;
  useEffect(() => {
    const t = three.current;
    if (!t || op === undefined || oa === undefined || od === undefined) return;
    t.controls.target.set(0, 0, 0);
    t.camera.position.set(od * Math.sin(op) * Math.cos(oa), od * Math.sin(op) * Math.sin(oa), od * Math.cos(op));
    t.controls.update();
    t.render();
  }, [op, oa, od]);

  useEffect(() => {
    const t = three.current;
    if (!t) return;
    t.axis.visible = showAxis;
    t.render();
  }, [showAxis]);

  // Handles: a white sphere inside a slightly larger green one seen from behind (a ring).
  const handleKey = handles?.map((h) => `${h.x.toFixed(5)},${h.y.toFixed(5)}`).join(";") ?? "";
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    disposeGroup(t.handleGroup);
    (handles ?? []).forEach((h, i) => {
      const fill = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshLambertMaterial({ color: 0xffffff }));
      fill.position.set(h.x, h.y, h.z);
      fill.userData.handle = i;
      const ring = new THREE.Mesh(new THREE.SphereGeometry(0.038, 16, 12), new THREE.MeshBasicMaterial({ color: 0x1a7334, side: THREE.BackSide }));
      ring.position.copy(fill.position);
      t.handleGroup.add(fill, ring);
    });
    t.render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleKey]);

  // Markers.
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    disposeGroup(t.markerGroup);
    for (const m of markers) {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(m.radius, 16, 12), new THREE.MeshLambertMaterial({ color: m.color }));
      mesh.position.copy(v3(m.position));
      t.markerGroup.add(mesh);
    }
    t.render();
  }, [markers]);

  // See-through quads (symmetry planes).
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    disposeGroup(t.quadGroup);
    for (const q of planes) {
      const [a, b, c, d] = q.corners.map(v3);
      const geo = new THREE.BufferGeometry().setFromPoints([a, b, c, a, c, d]);
      const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: q.color, transparent: true, opacity: q.opacity, side: THREE.DoubleSide, depthWrite: false }));
      fill.renderOrder = 2;
      t.quadGroup.add(fill);
      if (q.edge ?? true) {
        const edge = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([a, b, c, d]), new THREE.LineBasicMaterial({ color: q.color, transparent: true, opacity: Math.min(1, 3 * q.opacity) }));
        t.quadGroup.add(edge);
      }
    }
    t.render();
  }, [planes]);

  return <div ref={ref} className="viewport-3d" style={{ height }} />;
}
