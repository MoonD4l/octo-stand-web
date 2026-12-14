import * as THREE from 'three';

/**
 * Rhino-inspired 3D Gumball Gizmo:
 * - X (Red), Y (Green), Z (Blue) translation arrows
 * - RX (Red), RY (Green), RZ (Blue) rotation/bend arcs
 * - Center drag sphere
 */
export class GumballGizmo {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.hitMeshes = [];

    const makeMat = (color, opacity = 0.92) =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthTest: false,
      });

    this.colors = {
      x: '#ff4d6d',
      y: '#2ec4b6',
      z: '#4361ee',
      center: '#ffd166',
    };

    const arrowLen = 11.5;
    const shaftR = 0.36;
    const coneR = 1.15;
    const coneH = 3.0;
    const arcR = 8.4;
    const arcTube = 0.34;

    const addAxis = (axis, dirVec, color) => {
      const mat = makeMat(color);
      const axisGroup = new THREE.Group();

      // Shaft
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(shaftR, shaftR, arrowLen, 12),
        mat
      );
      shaft.position.y = arrowLen * 0.5;
      shaft.renderOrder = 30;
      shaft.userData.gumball = { type: 'translate', axis, baseColor: color };

      // Cone tip
      const cone = new THREE.Mesh(new THREE.ConeGeometry(coneR, coneH, 16), mat);
      cone.position.y = arrowLen + coneH * 0.45;
      cone.renderOrder = 30;
      cone.userData.gumball = { type: 'translate', axis, baseColor: color };

      // Invisible wider hit cylinder for easy grabbing
      const hitCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(1.7, 1.7, arrowLen + coneH, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitCyl.position.y = (arrowLen + coneH) * 0.5;
      hitCyl.userData.gumball = { type: 'translate', axis, baseColor: color };

      axisGroup.add(shaft, cone, hitCyl);
      axisGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirVec);
      this.group.add(axisGroup);
      this.hitMeshes.push(shaft, cone, hitCyl);
    };

    addAxis('x', new THREE.Vector3(1, 0, 0), this.colors.x);
    addAxis('y', new THREE.Vector3(0, 1, 0), this.colors.y);
    addAxis('z', new THREE.Vector3(0, 0, 1), this.colors.z);

    // Rotation arcs:
    // RX (Red, in YZ plane -> rotateY(PI/2))
    // RY (Green, in XZ plane -> rotateX(PI/2))
    // RZ (Blue, in XY plane -> default torus plane)
    const addArc = (axis, rotEuler, color) => {
      const mat = makeMat(color, 0.88);
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(arcR, arcTube, 10, 32, Math.PI * 0.58),
        mat
      );
      arc.rotation.copy(rotEuler);
      arc.renderOrder = 30;
      arc.userData.gumball = { type: 'rotate', axis, baseColor: color };

      const hitArc = new THREE.Mesh(
        new THREE.TorusGeometry(arcR, 1.45, 8, 24, Math.PI * 0.58),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitArc.rotation.copy(rotEuler);
      hitArc.userData.gumball = { type: 'rotate', axis, baseColor: color };

      this.group.add(arc, hitArc);
      this.hitMeshes.push(arc, hitArc);
    };

    addArc('x', new THREE.Euler(0, Math.PI / 2, Math.PI * 0.2), this.colors.x);
    addArc('y', new THREE.Euler(Math.PI / 2, 0, Math.PI * 0.2), this.colors.y);
    addArc('z', new THREE.Euler(0, 0, Math.PI * 0.2), this.colors.z);

    // Center free-drag sphere
    const centerMat = makeMat(this.colors.center, 0.95);
    const centerSphere = new THREE.Mesh(new THREE.SphereGeometry(1.75, 18, 18), centerMat);
    centerSphere.renderOrder = 32;
    centerSphere.userData.gumball = { type: 'free', axis: 'xyz', baseColor: this.colors.center };
    this.group.add(centerSphere);
    this.hitMeshes.push(centerSphere);
  }

  setHighlight(activePart) {
    this.hitMeshes.forEach((m) => {
      if (!m.material || !m.material.visible) return;
      const g = m.userData.gumball;
      if (!g) return;
      const isMatch =
        activePart && g.type === activePart.type && g.axis === activePart.axis;
      m.material.color.set(isMatch ? '#ffffff' : g.baseColor);
      m.material.opacity = isMatch ? 1 : 0.88;
    });
  }
}
