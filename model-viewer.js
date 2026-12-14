import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
import { OrbitControls } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/controls/OrbitControls.js";
import { STLLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/STLLoader.js";
import { OBJLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/OBJLoader.js";
import { ThreeMFLoader } from "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/loaders/3MFLoader.js";

const fileInput = document.getElementById("model-file");
const viewer = document.getElementById("model-viewer");
const placeholder = document.getElementById("viewer-placeholder");
const errorBox = document.getElementById("viewer-error");
const stateLabel = document.getElementById("analysis-state");

if (fileInput && viewer) {
  const sourceUnit = document.getElementById("model-source-unit");
  const displayUnit = document.getElementById("model-display-unit");
  const analysisField = document.getElementById("model-analysis-data");
  const dimensionsInput = document.getElementById("dimensions-input");

  const output = {
    width: document.getElementById("model-width"),
    depth: document.getElementById("model-depth"),
    height: document.getElementById("model-height"),
    area: document.getElementById("model-area"),
    volume: document.getElementById("model-volume"),
    a1: document.getElementById("a1-fit"),
    p1s: document.getElementById("p1s-fit")
  };

  const unitFactors = {
    mm: 1,
    cm: 10,
    in: 25.4
  };

  const displayFactors = {
    mm: 1,
    cm: 0.1,
    in: 1 / 25.4
  };

  let scene;
  let camera;
  let renderer;
  let controls;
  let currentModel = null;
  let currentAnalysis = null;
  let resizeObserver = null;

  function setStatus(message) {
    if (stateLabel) stateLabel.textContent = message;
  }

  function setError(message) {
    if (errorBox) errorBox.textContent = message || "";
  }

  function clearOutputs() {
    Object.values(output).forEach(element => {
      if (element) element.textContent = "—";
    });

    if (analysisField) analysisField.value = "";
    if (dimensionsInput) dimensionsInput.value = "";
    currentAnalysis = null;
  }

  function initializeViewer() {
    if (renderer) return;

    scene = new THREE.Scene();
    scene.background = new THREE.Color("#e8e5dc");

    camera = new THREE.PerspectiveCamera(40, 1, 0.1, 10000);
    camera.position.set(180, 150, 180);

    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(viewer.clientWidth || 600, viewer.clientHeight || 360);
    viewer.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 5;
    controls.maxDistance = 5000;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x777767, 2));

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(150, 220, 160);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffffff, 1.1);
    fillLight.position.set(-150, 80, -100);
    scene.add(fillLight);

    const grid = new THREE.GridHelper(200, 20, 0x99998b, 0xc8c5ba);
    grid.position.y = -0.02;
    scene.add(grid);

    const animate = () => {
      if (!renderer) return;
      requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    resizeObserver = new ResizeObserver(() => {
      if (!renderer || !camera) return;

      const width = viewer.clientWidth;
      const height = viewer.clientHeight;

      if (!width || !height) return;

      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });

    resizeObserver.observe(viewer);
  }

  function disposeModel() {
    if (!currentModel || !scene) return;

    scene.remove(currentModel);

    currentModel.traverse(object => {
      if (!object.isMesh) return;

      if (object.geometry) object.geometry.dispose();

      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      materials.forEach(material => {
        if (!material) return;
        material.dispose();
      });
    });

    currentModel = null;
  }

  function resetModel() {
    disposeModel();
    clearOutputs();
    setError("");
    setStatus("Waiting for model");

    if (placeholder) placeholder.style.display = "grid";

    if (sourceUnit) sourceUnit.disabled = false;
  }

  function getUnitLabel() {
    return displayUnit?.value || "mm";
  }

  function formatLength(valueInMm) {
    const unit = getUnitLabel();
    const converted = valueInMm * displayFactors[unit];

    return `${converted.toFixed(2)} ${unit}`;
  }

  function formatArea(areaInMm2) {
    const unit = getUnitLabel();
    const factor = displayFactors[unit];

    return `${(areaInMm2 * factor * factor).toFixed(2)} ${unit}²`;
  }

  function formatVolume(volumeInMm3) {
    const unit = getUnitLabel();
    const factor = displayFactors[unit];

    return `${(volumeInMm3 * factor * factor * factor).toFixed(2)} ${unit}³`;
  }

  function getMeshes(root) {
    const meshes = [];

    root.updateMatrixWorld(true);

    root.traverse(object => {
      if (object.isMesh && object.geometry) {
        meshes.push(object);
      }
    });

    return meshes;
  }

  function analyzeModel(root) {
    const meshes = getMeshes(root);

    if (!meshes.length) {
      throw new Error("No printable mesh geometry was found in this file.");
    }

    const bounds = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    bounds.getSize(size);

    if (
      !Number.isFinite(size.x) ||
      !Number.isFinite(size.y) ||
      !Number.isFinite(size.z) ||
      size.x <= 0 ||
      size.y <= 0 ||
      size.z <= 0
    ) {
      throw new Error("The model has invalid or empty dimensions.");
    }

    const box = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    box.getCenter(center);

    let surfaceArea = 0;
    let signedVolume = 0;
    let triangleCount = 0;
    let edgeCounts = new Map();

    for (const mesh of meshes) {
      const geometry = mesh.geometry.index
        ? mesh.geometry.toNonIndexed()
        : mesh.geometry.clone();

      geometry.applyMatrix4(mesh.matrixWorld);

      const positions = geometry.getAttribute("position");

      if (!positions || positions.count < 3) {
        geometry.dispose();
        continue;
      }

      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const c = new THREE.Vector3();
      const ab = new THREE.Vector3();
      const ac = new THREE.Vector3();
      const cross = new THREE.Vector3();

      for (let i = 0; i + 2 < positions.count; i += 3) {
        a.fromBufferAttribute(positions, i);
        b.fromBufferAttribute(positions, i + 1);
        c.fromBufferAttribute(positions, i + 2);

        ab.subVectors(b, a);
        ac.subVectors(c, a);
        cross.crossVectors(ab, ac);

        surfaceArea += cross.length() * 0.5;

        signedVolume += a.dot(new THREE.Vector3().crossVectors(b, c)) / 6;

        triangleCount++;

        const ids = [
          `${positions.getX(i)},${positions.getY(i)},${positions.getZ(i)}`,
          `${positions.getX(i + 1)},${positions.getY(i + 1)},${positions.getZ(i + 1)}`,
          `${positions.getX(i + 2)},${positions.getY(i + 2)},${positions.getZ(i + 2)}`
        ];

        for (const [start, end] of [
          [ids[0], ids[1]],
          [ids[1], ids[2]],
          [ids[2], ids[0]]
        ]) {
          const edge = [start, end].sort().join("|");
          edgeCounts.set(edge, (edgeCounts.get(edge) || 0) + 1);
        }
      }

      geometry.dispose();
    }

    const closedMesh =
      edgeCounts.size > 0 &&
      [...edgeCounts.values()].every(count => count === 2);

    const volume = closedMesh ? Math.abs(signedVolume) : null;

    return {
      width: size.x,
      depth: size.z,
      height: size.y,
      surfaceArea,
      volume,
      closedMesh,
      triangleCount,
      center: center.toArray()
    };
  }

  function fitCheck(dimensions, printerSize) {
    const sortedModel = [...dimensions].sort((a, b) => a - b);
    const sortedPrinter = [...printerSize].sort((a, b) => a - b);

    return sortedModel.every((dimension, index) => {
      return dimension <= sortedPrinter[index];
    });
  }

  function updateFitResults() {
    if (!currentAnalysis) return;

    const dimensions = [
      currentAnalysis.width,
      currentAnalysis.depth,
      currentAnalysis.height
    ];

    const a1Fits = fitCheck(dimensions, [180, 180, 180]);
    const p1sFits = fitCheck(dimensions, [256, 256, 256]);

    if (output.a1) {
      output.a1.textContent = a1Fits
        ? "Fits by bounding box"
        : "Exceeds build volume";
      output.a1.dataset.fit = String(a1Fits);
    }

    if (output.p1s) {
      output.p1s.textContent = p1sFits
        ? "Fits by bounding box"
        : "Exceeds build volume";
      output.p1s.dataset.fit = String(p1sFits);
    }
  }

  function updateMeasurements() {
    if (!currentAnalysis) return;

    if (output.width) {
      output.width.textContent = formatLength(currentAnalysis.width);
    }

    if (output.depth) {
      output.depth.textContent = formatLength(currentAnalysis.depth);
    }

    if (output.height) {
      output.height.textContent = formatLength(currentAnalysis.height);
    }

    if (output.area) {
      output.area.textContent = formatArea(currentAnalysis.surfaceArea);
    }

    if (output.volume) {
      output.volume.textContent = currentAnalysis.volume === null
        ? "Unavailable — mesh may be open"
        : formatVolume(currentAnalysis.volume);
    }

    updateFitResults();

    if (dimensionsInput) {
      dimensionsInput.value =
        `${formatLength(currentAnalysis.width)} × ` +
        `${formatLength(currentAnalysis.depth)} × ` +
        `${formatLength(currentAnalysis.height)}`;
    }

    if (analysisField) {
      analysisField.value = JSON.stringify({
        width_mm: Number(currentAnalysis.width.toFixed(3)),
        depth_mm: Number(currentAnalysis.depth.toFixed(3)),
        height_mm: Number(currentAnalysis.height.toFixed(3)),
        surface_area_mm2: Number(currentAnalysis.surfaceArea.toFixed(3)),
        volume_mm3: currentAnalysis.volume === null
          ? null
          : Number(currentAnalysis.volume.toFixed(3)),
        volume_validity: currentAnalysis.closedMesh
          ? "Mesh passed basic edge-closure check"
          : "Volume not reported: mesh may be open or non-manifold",
        triangle_count: currentAnalysis.triangleCount,
        source_units: sourceUnit?.value || "mm",
        display_units: getUnitLabel(),
        a1_mini_basic_fit: fitCheck(
          [currentAnalysis.width, currentAnalysis.depth, currentAnalysis.height],
          [180, 180, 180]
        ),
        p1s_basic_fit: fitCheck(
          [currentAnalysis.width, currentAnalysis.depth, currentAnalysis.height],
          [256, 256, 256]
        )
      }, null, 2);
    }
  }

  function centerAndScaleModel(root) {
    const bounds = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();

    bounds.getCenter(center);
    bounds.getSize(size);

    root.position.sub(center);

    const maxDimension = Math.max(size.x, size.y, size.z);
    if (maxDimension > 0) {
      const scale = 150 / maxDimension;
      root.scale.multiplyScalar(scale);
    }

    root.updateMatrixWorld(true);

    const centeredBounds = new THREE.Box3().setFromObject(root);
    const centeredSize = new THREE.Vector3();
    centeredBounds.getSize(centeredSize);

    const maxCentered = Math.max(
      centeredSize.x,
      centeredSize.y,
      centeredSize.z
    );

    camera.position.set(
      maxCentered * 1.6,
      maxCentered * 1.3,
      maxCentered * 1.6
    );

    controls.target.set(0, 0, 0);
    controls.update();
  }

  function prepareModel(root) {
    root.traverse(object => {
      if (!object.isMesh) return;

      object.material = new THREE.MeshStandardMaterial({
        color: "#858879",
        metalness: 0.18,
        roughness: 0.48,
        side: THREE.DoubleSide
      });

      if (object.geometry) {
        object.geometry.computeVertexNormals();
      }
    });

    return root;
  }

  async function loadModel(file) {
    resetModel();

    if (!file) return;

    const extension = file.name.split(".").pop().toLowerCase();

    if (!["stl", "obj", "3mf"].includes(extension)) {
      setError("Unsupported file. Please use STL, OBJ, or 3MF.");
      setStatus("Unsupported file");
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setError("The selected file is larger than 25 MB.");
      setStatus("File too large");
      return;
    }

    setStatus("Analyzing model...");
    setError("");

    try {
      initializeViewer();

      let model;

      if (extension === "stl") {
        const loader = new STLLoader();
        const buffer = await file.arrayBuffer();
        const geometry = loader.parse(buffer);

        model = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({
            color: "#858879",
            metalness: 0.18,
            roughness: 0.48
          })
        );
      } else if (extension === "obj") {
        const loader = new OBJLoader();
        const text = await file.text();
        model = loader.parse(text);
      } else {
        const loader = new ThreeMFLoader();
        const buffer = await file.arrayBuffer();
        model = loader.parse(buffer);
      }

      prepareModel(model);

      // STL and OBJ coordinates have no dependable unit metadata.
      // The customer-selected source unit is interpreted as millimeters,
      // then converted to the internal millimeter measurement scale.
      const sourceFactor = unitFactors[sourceUnit?.value || "mm"];
      model.scale.multiplyScalar(sourceFactor);
      model.updateMatrixWorld(true);

      const analysis = analyzeModel(model);

      currentAnalysis = analysis;
      currentModel = model;

      scene.add(model);
      centerAndScaleModel(model);

      if (placeholder) placeholder.style.display = "none";

      updateMeasurements();
      setStatus("Analysis complete");
    } catch (error) {
      console.error("VCM model analysis error:", error);
      disposeModel();
      clearOutputs();

      setStatus("Could not analyze model");
      setError(
        "The file could not be previewed. Check that it is a valid STL, OBJ, or 3MF file and try again."
      );

      if (placeholder) placeholder.style.display = "grid";
    }
  }

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    loadModel(file);
  });

  displayUnit?.addEventListener("change", updateMeasurements);

  sourceUnit?.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file) loadModel(file);
  });

  window.addEventListener("vcm-reset-model", () => {
    fileInput.value = "";
    resetModel();
  });

  window.addEventListener("beforeunload", () => {
    if (resizeObserver) resizeObserver.disconnect();
    disposeModel();
    if (renderer) renderer.dispose();
  });
}
