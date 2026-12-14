import * as THREE from "three";

import { OrbitControls } from
  "three/addons/controls/OrbitControls.js";

import { STLLoader } from
  "three/addons/loaders/STLLoader.js";

import { OBJLoader } from
  "three/addons/loaders/OBJLoader.js";

import { ThreeMFLoader } from
  "three/addons/loaders/3MFLoader.js";

const viewer = document.getElementById("modelViewer");
const fileInput = document.getElementById("modelFile");

const placeholder = document.getElementById("viewerPlaceholder");
const displayUnit = document.getElementById("displayUnit");

const resetButton = document.getElementById("resetView");

const quoteForm = document.getElementById("quoteForm");
const quoteStatus = document.getElementById("quoteStatus");

const submitButton = document.getElementById("quoteSubmit");
const analysisField = document.getElementById("modelAnalysis");

const fileName = document.getElementById("fileName");
const fileStatus = document.getElementById("fileStatus");

const output = {
  width: document.getElementById("model-width"),
  depth: document.getElementById("model-depth"),
  height: document.getElementById("model-height"),
  area: document.getElementById("model-area"),
  volume: document.getElementById("model-volume"),
  maxVolume: document.getElementById("max-volume-fit")
};

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_BUILD_VOLUME = 256;

let scene;
let camera;
let renderer;
let controls;

let currentModel = null;
let currentAnalysis = null;
let currentFile = null;

let animationFrame;

function setStatus(message) {
  if (quoteStatus) {
    quoteStatus.textContent = message;
  }
}

function initializeViewer() {
  if (renderer) return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#E3E2DE");

  camera = new THREE.PerspectiveCamera(
    45,
    viewer.clientWidth / viewer.clientHeight,
    0.01,
    100000
  );

  camera.position.set(180, 150, 180);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, 2)
  );

  renderer.setSize(
    viewer.clientWidth,
    viewer.clientHeight
  );

  renderer.outputColorSpace = THREE.SRGBColorSpace;

  viewer.appendChild(renderer.domElement);

  const ambient = new THREE.HemisphereLight(
    0xffffff,
    0x77736d,
    2
  );

  scene.add(ambient);

  const mainLight = new THREE.DirectionalLight(
    0xffffff,
    2.5
  );

  mainLight.position.set(150, 200, 150);
  scene.add(mainLight);

  const fillLight = new THREE.DirectionalLight(
    0xffffff,
    1.2
  );

  fillLight.position.set(-150, 80, -100);
  scene.add(fillLight);

  controls = new OrbitControls(
    camera,
    renderer.domElement
  );

  controls.enableDamping = true;
  controls.dampingFactor = 0.07;

  window.addEventListener("resize", resizeViewer);

  animate();
}

function animate() {
  animationFrame = requestAnimationFrame(animate);

  if (controls) {
    controls.update();
  }

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

function resizeViewer() {
  if (!renderer || !camera) return;

  const width = viewer.clientWidth;
  const height = viewer.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
}

function disposeModel() {
  if (!currentModel || !scene) return;

  scene.remove(currentModel);

  currentModel.traverse(object => {
    if (object.geometry) {
      object.geometry.dispose();
    }

    if (object.material) {
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      materials.forEach(material => material.dispose());
    }
  });

  currentModel = null;
}

function clearMeasurements() {
  Object.values(output).forEach(element => {
    if (!element) return;

    element.textContent = "—";
    delete element.dataset.fit;
  });

  currentAnalysis = null;

  if (analysisField) {
    analysisField.value = "";
  }
}

function createMaterial() {
  return new THREE.MeshStandardMaterial({
    color: "#7C8288",
    metalness: 0.45,
    roughness: 0.38,
    side: THREE.DoubleSide
  });
}

async function loadModel(file) {
  const extension = file.name.split(".").pop().toLowerCase();

  const buffer = await file.arrayBuffer();

  if (extension === "stl") {
    const loader = new STLLoader();

    return new THREE.Mesh(
      loader.parse(buffer),
      createMaterial()
    );
  }

  if (extension === "obj") {
    const loader = new OBJLoader();

    const text = new TextDecoder().decode(buffer);

    return loader.parse(text);
  }

  if (extension === "3mf") {
    const loader = new ThreeMFLoader();

    return loader.parse(buffer);
  }

  throw new Error("Unsupported model format.");
}

function prepareModel(object) {
  const material = createMaterial();

  object.traverse(child => {
    if (!child.isMesh) return;

    child.material = material.clone();

    if (child.geometry) {
      child.geometry.computeVertexNormals();
    }
  });

  object.updateMatrixWorld(true);

  const originalBox = new THREE.Box3().setFromObject(object);

  if (originalBox.isEmpty()) {
    throw new Error("The model contains no usable geometry.");
  }

  const center = originalBox.getCenter(new THREE.Vector3());

  object.position.sub(center);
  object.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());

  if (
    !Number.isFinite(size.x) ||
    !Number.isFinite(size.y) ||
    !Number.isFinite(size.z) ||
    size.x <= 0 ||
    size.y <= 0 ||
    size.z <= 0
  ) {
    throw new Error("Could not calculate model dimensions.");
  }

  return {
    width: size.x,
    depth: size.z,
    height: size.y
  };
}

function calculateMetrics(object) {
  let surfaceArea = 0;
  let signedVolume = 0;
  let triangles = 0;

  object.updateMatrixWorld(true);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();

  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  object.traverse(child => {
    if (!child.isMesh || !child.geometry) return;

    const geometry = child.geometry;
    const position = geometry.getAttribute("position");

    if (!position) return;

    const index = geometry.index;

    const total = index
      ? Math.floor(index.count / 3)
      : Math.floor(position.count / 3);

    for (let i = 0; i < total; i++) {
      const ia = index ? index.getX(i * 3) : i * 3;
      const ib = index ? index.getX(i * 3 + 1) : i * 3 + 1;
      const ic = index ? index.getX(i * 3 + 2) : i * 3 + 2;

      a.fromBufferAttribute(position, ia);
      b.fromBufferAttribute(position, ib);
      c.fromBufferAttribute(position, ic);

      a.applyMatrix4(child.matrixWorld);
      b.applyMatrix4(child.matrixWorld);
      c.applyMatrix4(child.matrixWorld);

      ab.subVectors(b, a);
      ac.subVectors(c, a);

      cross.crossVectors(ab, ac);

      surfaceArea += cross.length() / 2;

      signedVolume += a.dot(
        new THREE.Vector3().crossVectors(b, c)
      ) / 6;

      triangles++;
    }
  });

  return {
    surfaceArea,
    estimatedVolume: Math.abs(signedVolume),
    triangles
  };
}

function convertLength(value, unit) {
  if (unit === "cm") return value / 10;
  if (unit === "in") return value / 25.4;

  return value;
}

function convertArea(value, unit) {
  if (unit === "cm") return value / 100;
  if (unit === "in") return value / 645.16;

  return value;
}

function convertVolume(value, unit) {
  if (unit === "cm") return value / 1000;
  if (unit === "in") return value / 16387.064;

  return value;
}

function format(value) {
  if (!Number.isFinite(value)) return "—";

  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2
  }).format(value);
}

function updateCamera() {
  if (!currentModel) return;

  const box = new THREE.Box3().setFromObject(currentModel);

  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const maximum = Math.max(size.x, size.y, size.z, 1);
  const distance = maximum * 2.5;

  controls.target.copy(center);

  camera.position.set(
    center.x + distance,
    center.y + distance * 0.75,
    center.z + distance
  );

  camera.near = Math.max(maximum / 1000, 0.01);
  camera.far = Math.max(maximum * 100, 1000);

  camera.updateProjectionMatrix();
  controls.update();
}

function updateFitResults() {
  if (!currentAnalysis) return;

  const dimensions = [
    currentAnalysis.width,
    currentAnalysis.depth,
    currentAnalysis.height
  ];

  const fits = dimensions.every(
    dimension => dimension <= MAX_BUILD_VOLUME
  );

  output.maxVolume.textContent = fits
    ? "Within maximum volume"
    : "Exceeds maximum volume";

  output.maxVolume.dataset.fit = String(fits);
}

function updateMeasurements() {
  if (!currentAnalysis) return;

  const unit = displayUnit.value;

  const areaUnit = unit === "mm" ? "mm²" : `${unit}²`;
  const volumeUnit = unit === "mm" ? "mm³" : `${unit}³`;

  output.width.textContent =
    `${format(convertLength(currentAnalysis.width, unit))} ${unit}`;

  output.depth.textContent =
    `${format(convertLength(currentAnalysis.depth, unit))} ${unit}`;

  output.height.textContent =
    `${format(convertLength(currentAnalysis.height, unit))} ${unit}`;

  output.area.textContent =
    `${format(convertArea(currentAnalysis.surfaceArea, unit))} ${areaUnit}`;

  output.volume.textContent =
    currentAnalysis.estimatedVolume > 0
      ? `~${format(convertVolume(currentAnalysis.estimatedVolume, unit))} ${volumeUnit}`
      : "Unavailable";

  updateFitResults();
}

function writeAnalysis(file) {
  const fits = [
    currentAnalysis.width,
    currentAnalysis.depth,
    currentAnalysis.height
  ].every(dimension => dimension <= MAX_BUILD_VOLUME);

  analysisField.value = JSON.stringify({
    filename: file.name,
    file_type: file.name.split(".").pop().toLowerCase(),
    source_unit_assumption: "mm",
    width_mm: currentAnalysis.width,
    depth_mm: currentAnalysis.depth,
    height_mm: currentAnalysis.height,
    surface_area_mm2: currentAnalysis.surfaceArea,
    estimated_volume_mm3: currentAnalysis.estimatedVolume,
    triangle_count: currentAnalysis.triangles,
    max_build_volume_mm: "256 x 256 x 256",
    within_max_build_volume: fits,
    note: "Browser-side geometric estimate. Final manufacturing suitability and price require review."
  });
}

async function handleFile(file) {
  clearMeasurements();
  disposeModel();

  currentFile = null;

  if (placeholder) {
    placeholder.style.display = "flex";
    placeholder.querySelector("p").textContent = "LOADING MODEL";
  }

  if (!file) return;

  const extension = file.name.split(".").pop().toLowerCase();

  if (!["stl", "obj", "3mf"].includes(extension)) {
    throw new Error("Please select an STL, OBJ, or 3MF file.");
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("Your file exceeds the 25 MB limit.");
  }

  initializeViewer();

  const object = await loadModel(file);

  const dimensions = prepareModel(object);
  const metrics = calculateMetrics(object);

  currentAnalysis = {
    ...dimensions,
    surfaceArea: metrics.surfaceArea,
    estimatedVolume: metrics.estimatedVolume,
    triangles: metrics.triangles
  };

  currentModel = object;
  currentFile = file;

  scene.add(currentModel);

  placeholder.style.display = "none";

  updateCamera();
  updateMeasurements();
  writeAnalysis(file);

  setStatus("Your model has been loaded successfully.");
}

// File selection
if (fileInput) {
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];

    if (!file) return;

    fileName.textContent = file.name;
    fileStatus.textContent = "Analyzing model...";

    try {
      await handleFile(file);

      fileStatus.textContent = "Model loaded successfully.";

    } catch (error) {
      clearMeasurements();
      disposeModel();

      placeholder.style.display = "flex";
      placeholder.querySelector("p").textContent =
        "MODEL COULD NOT BE LOADED";

      fileStatus.textContent = error.message;
      setStatus(error.message);
    }
  });
}

// Measurement unit selection
if (displayUnit) {
  displayUnit.addEventListener("change", updateMeasurements);
}

// Reset camera
if (resetButton) {
  resetButton.addEventListener("click", updateCamera);
}

// Quote submission
if (quoteForm) {
  quoteForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentFile || !currentAnalysis) {
      setStatus("Please upload and analyze your model first.");
      return;
    }

    if (!analysisField.value) {
      setStatus("Model analysis is missing. Please upload your model again.");
      return;
    }

    if (!document.getElementById("accuracyConsent").checked) {
      setStatus("Please confirm the measurement notice.");
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    setStatus("Submitting your project request...");

    try {
      const formData = new FormData(quoteForm);

      // Explicitly attach the selected 3D model.
      formData.set("model_file", currentFile);

      const response = await fetch(
        "https://formspree.io/f/xwlbolyq",
        {
          method: "POST",
          body: formData,
          headers: {
            Accept: "application/json"
          }
        }
      );

      if (!response.ok) {
        throw new Error("The request could not be submitted.");
      }

      quoteForm.reset();

      fileName.textContent = "No file selected";
      fileStatus.textContent = "";

      clearMeasurements();
      disposeModel();

      placeholder.style.display = "flex";
      placeholder.querySelector("p").textContent =
        "YOUR MODEL WILL APPEAR HERE";

      currentFile = null;

      setStatus(
        "Your quote request has been submitted successfully."
      );

    } catch (error) {
      setStatus(
        "Submission failed. Please try again or contact vellero.co@gmail.com."
      );

    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Submit Quote Request ↗";
    }
  });
}

// Cleanup
window.addEventListener("beforeunload", () => {
  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
  }

  if (controls) {
    controls.dispose();
  }

  if (renderer) {
    renderer.dispose();
  }

  disposeModel();
});
