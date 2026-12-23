
import * as THREE from "three";

import { OrbitControls } from
  "three/addons/controls/OrbitControls.js";

import { STLLoader } from
  "three/addons/loaders/STLLoader.js";

import { OBJLoader } from
  "three/addons/loaders/OBJLoader.js";

import { ThreeMFLoader } from
  "three/addons/loaders/3MFLoader.js";

// =========================================================
// VCM — VELLERO CUSTOM MANUFACTURING
// 3D MODEL VIEWER + MODEL ANALYSIS + QUOTE SUBMISSION
// =========================================================

// DOM ELEMENTS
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

const accuracyConsent = document.getElementById("accuracyConsent");

const output = {
  width: document.getElementById("model-width"),
  depth: document.getElementById("model-depth"),
  height: document.getElementById("model-height"),
  area: document.getElementById("model-area"),
  volume: document.getElementById("model-volume"),
  maxVolume: document.getElementById("max-volume-fit")
};

// SETTINGS
const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_BUILD_VOLUME = 256;

const FORMSPREE_ENDPOINT = "https://formspree.io/f/xwlbolyq";

// VIEWER STATE
let scene = null;
let camera = null;
let renderer = null;
let controls = null;

let currentModel = null;
let currentAnalysis = null;
let currentFile = null;

let animationFrame = null;
let isSubmitting = false;

// =========================================================
// STATUS
// =========================================================

function setStatus(message) {
  if (quoteStatus) {
    quoteStatus.textContent = message;
  }
}

function setFileStatus(message) {
  if (fileStatus) {
    fileStatus.textContent = message;
  }
}

// =========================================================
// VIEWER INITIALIZATION
// =========================================================

function initializeViewer() {
  if (renderer || !viewer) return;

  const width = viewer.clientWidth || 600;
  const height = viewer.clientHeight || 400;

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#E3E2DE");

  camera = new THREE.PerspectiveCamera(
    45,
    width / height,
    0.01,
    100000
  );

  camera.position.set(180, 150, 180);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false
  });

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio || 1, 2)
  );

  renderer.setSize(width, height);

  renderer.outputColorSpace = THREE.SRGBColorSpace;

  viewer.appendChild(renderer.domElement);

  // Lighting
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

  // Camera controls
  controls = new OrbitControls(
    camera,
    renderer.domElement
  );

  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enableZoom = true;
  controls.enablePan = true;

  window.addEventListener("resize", resizeViewer);

  animate();
}

// =========================================================
// RENDER LOOP
// =========================================================

function animate() {
  animationFrame = requestAnimationFrame(animate);

  if (controls) {
    controls.update();
  }

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

// =========================================================
// RESIZE VIEWER
// =========================================================

function resizeViewer() {
  if (!renderer || !camera || !viewer) return;

  const width = viewer.clientWidth;
  const height = viewer.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
}

// =========================================================
// DISPOSE MODEL
// =========================================================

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

      materials.forEach(material => {
        material.dispose();
      });
    }
  });

  currentModel = null;
}

// =========================================================
// CLEAR MEASUREMENTS
// =========================================================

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

// =========================================================
// MODEL MATERIAL
// =========================================================

function createMaterial() {
  return new THREE.MeshStandardMaterial({
    color: "#7C8288",
    metalness: 0.45,
    roughness: 0.38,
    side: THREE.DoubleSide
  });
}

// =========================================================
// LOAD MODEL
// =========================================================

async function loadModel(file) {
  const extension = file.name
    .split(".")
    .pop()
    .toLowerCase();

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

  throw new Error(
    "Unsupported model format. Please use STL, OBJ, or 3MF."
  );
}

// =========================================================
// PREPARE MODEL
// =========================================================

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
    throw new Error(
      "The model contains no usable geometry."
    );
  }

  // Center model
  const center = originalBox.getCenter(
    new THREE.Vector3()
  );

  object.position.sub(center);
  object.updateMatrixWorld(true);

  // Calculate dimensions
  const box = new THREE.Box3().setFromObject(object);

  const size = box.getSize(
    new THREE.Vector3()
  );

  if (
    !Number.isFinite(size.x) ||
    !Number.isFinite(size.y) ||
    !Number.isFinite(size.z) ||
    size.x <= 0 ||
    size.y <= 0 ||
    size.z <= 0
  ) {
    throw new Error(
      "Could not calculate model dimensions."
    );
  }

  return {
    width: size.x,
    depth: size.z,
    height: size.y
  };
}

// =========================================================
// CALCULATE MODEL METRICS
// =========================================================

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

  const crossForVolume = new THREE.Vector3();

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

      // Triangle surface area
      cross.crossVectors(ab, ac);

      surfaceArea += cross.length() / 2;

      // Signed volume estimate
      crossForVolume.crossVectors(b, c);

      signedVolume += a.dot(crossForVolume) / 6;

      triangles++;
    }
  });

  return {
    surfaceArea,
    estimatedVolume: Math.abs(signedVolume),
    triangles
  };
}

// =========================================================
// UNIT CONVERSION
// =========================================================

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

// =========================================================
// CAMERA POSITION
// =========================================================

function updateCamera() {
  if (!currentModel || !controls || !camera) return;

  const box = new THREE.Box3().setFromObject(currentModel);

  const size = box.getSize(
    new THREE.Vector3()
  );

  const center = box.getCenter(
    new THREE.Vector3()
  );

  const maximum = Math.max(
    size.x,
    size.y,
    size.z,
    1
  );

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

// =========================================================
// BUILD VOLUME CHECK
// =========================================================

function updateFitResults() {
  if (!currentAnalysis || !output.maxVolume) return;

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

// =========================================================
// UPDATE MEASUREMENTS
// =========================================================

function updateMeasurements() {
  if (!currentAnalysis) return;

  const unit = displayUnit?.value || "mm";

  const areaUnit = unit === "mm" ? "mm²" : `${unit}²`;
  const volumeUnit = unit === "mm" ? "mm³" : `${unit}³`;

  if (output.width) {
    output.width.textContent =
      `${format(convertLength(currentAnalysis.width, unit))} ${unit}`;
  }

  if (output.depth) {
    output.depth.textContent =
      `${format(convertLength(currentAnalysis.depth, unit))} ${unit}`;
  }

  if (output.height) {
    output.height.textContent =
      `${format(convertLength(currentAnalysis.height, unit))} ${unit}`;
  }

  if (output.area) {
    output.area.textContent =
      `${format(convertArea(currentAnalysis.surfaceArea, unit))} ${areaUnit}`;
  }

  if (output.volume) {
    output.volume.textContent =
      currentAnalysis.estimatedVolume > 0
        ? `~${format(convertVolume(currentAnalysis.estimatedVolume, unit))} ${volumeUnit}`
        : "Unavailable";
  }

  updateFitResults();
}

// =========================================================
// WRITE MODEL ANALYSIS TO FORM
// =========================================================

function writeAnalysis(file) {
  if (!analysisField || !currentAnalysis) return;

  const fits = [
    currentAnalysis.width,
    currentAnalysis.depth,
    currentAnalysis.height
  ].every(
    dimension => dimension <= MAX_BUILD_VOLUME
  );

  analysisField.value = JSON.stringify({
    filename: file.name,

    file_type: file.name
      .split(".")
      .pop()
      .toLowerCase(),

    source_unit_assumption: "mm",

    width_mm: currentAnalysis.width,
    depth_mm: currentAnalysis.depth,
    height_mm: currentAnalysis.height,

    surface_area_mm2: currentAnalysis.surfaceArea,
    estimated_volume_mm3: currentAnalysis.estimatedVolume,

    triangle_count: currentAnalysis.triangles,

    max_build_volume_mm: "256 x 256 x 256",

    within_max_build_volume: fits,

    note:
      "Browser-side geometric estimate. Final manufacturing suitability and price require review."
  });
}

// =========================================================
// HANDLE FILE
// =========================================================

async function handleFile(file) {
  clearMeasurements();
  disposeModel();

  currentFile = null;

  if (placeholder) {
    placeholder.style.display = "flex";

    const placeholderText = placeholder.querySelector("p");

    if (placeholderText) {
      placeholderText.textContent = "LOADING MODEL";
    }
  }

  if (!file) return;

  const extension = file.name
    .split(".")
    .pop()
    .toLowerCase();

  if (!["stl", "obj", "3mf"].includes(extension)) {
    throw new Error(
      "Please select an STL, OBJ, or 3MF file."
    );
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(
      "Your file exceeds the 25 MB limit."
    );
  }

  initializeViewer();

  if (!renderer) {
    throw new Error(
      "The 3D viewer could not be initialized."
    );
  }

  const object = await loadModel(file);

  try {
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

    if (placeholder) {
      placeholder.style.display = "none";
    }

    updateCamera();
    updateMeasurements();
    writeAnalysis(file);

    setStatus(
      "Your model has been loaded successfully."
    );

  } catch (error) {
    // Dispose of a model that failed analysis.
    object.traverse(child => {
      if (child.geometry) {
        child.geometry.dispose();
      }

      if (child.material) {
        const materials = Array.isArray(child.material)
          ? child.material
          : [child.material];

        materials.forEach(material => material.dispose());
      }
    });

    throw error;
  }
}

// =========================================================
// FILE SELECTION
// =========================================================

if (fileInput) {
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];

    if (!file) return;

    if (fileName) {
      fileName.textContent = file.name;
    }

    setFileStatus("Analyzing model...");

    setStatus("");

    try {
      await handleFile(file);

      setFileStatus(
        "Model loaded successfully."
      );

    } catch (error) {
      console.error("VCM Model Loading Error:", error);

      clearMeasurements();
      disposeModel();

      currentFile = null;

      if (placeholder) {
        placeholder.style.display = "flex";

        const placeholderText = placeholder.querySelector("p");

        if (placeholderText) {
          placeholderText.textContent =
            "MODEL COULD NOT BE LOADED";
        }
      }

      setFileStatus(error.message);
      setStatus(error.message);
    }
  });
}

// =========================================================
// UNIT SELECTION
// =========================================================

if (displayUnit) {
  displayUnit.addEventListener(
    "change",
    updateMeasurements
  );
}

// =========================================================
// RESET CAMERA
// =========================================================

if (resetButton) {
  resetButton.addEventListener(
    "click",
    updateCamera
  );
}

// =========================================================
// FORMSPREE ERROR READER
// =========================================================

async function readFormspreeResponse(response) {
  const responseText = await response.text();

  let result = {};

  if (responseText) {
    try {
      result = JSON.parse(responseText);
    } catch {
      result = {};
    }
  }

  if (!response.ok) {
    const errorDetails = Array.isArray(result.errors)
      ? result.errors
          .map(error => error.message)
          .filter(Boolean)
          .join(" ")
      : "";

    throw new Error(
      errorDetails ||
      result.error ||
      `Formspree returned error ${response.status}.`
    );
  }

  if (result.ok === false) {
    throw new Error(
      result.error || "Formspree could not accept the request."
    );
  }

  return result;
}

// =========================================================
// QUOTE SUBMISSION
// =========================================================

if (quoteForm) {
  quoteForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (isSubmitting) return;

    // Model validation
    if (!currentFile || !currentAnalysis) {
      setStatus(
        "Please upload and analyze your model first."
      );

      return;
    }

    // Analysis validation
    if (!analysisField || !analysisField.value) {
      setStatus(
        "Model analysis is missing. Please upload your model again."
      );

      return;
    }

    // Consent validation
    if (!accuracyConsent || !accuracyConsent.checked) {
      setStatus(
        "Please confirm the measurement notice."
      );

      return;
    }

    // Submit button validation
    if (!submitButton) {
      setStatus(
        "The submit button could not be found."
      );

      return;
    }

    isSubmitting = true;

    const originalText = submitButton.textContent;

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";

    setStatus(
      "Submitting your project request..."
    );

    try {
      const formData = new FormData(quoteForm);

      // Attach the actual uploaded model.
      formData.set(
        "model_file",
        currentFile,
        currentFile.name
      );

      const response = await fetch(
        FORMSPREE_ENDPOINT,
        {
          method: "POST",

          body: formData,

          headers: {
            Accept: "application/json"
          }
        }
      );

      await readFormspreeResponse(response);

      // Successful submission
      quoteForm.reset();

      if (fileName) {
        fileName.textContent = "No file selected";
      }

      setFileStatus("");

      clearMeasurements();
      disposeModel();

      currentFile = null;

      if (placeholder) {
        placeholder.style.display = "flex";

        const placeholderText = placeholder.querySelector("p");

        if (placeholderText) {
          placeholderText.textContent =
            "YOUR MODEL WILL APPEAR HERE";
        }
      }

      setStatus(
        "Your quote request has been submitted successfully."
      );

    } catch (error) {
      console.error(
        "VCM Form Submission Error:",
        error
      );

      setStatus(
        `Submission failed: ${error.message}`
      );

    } finally {
      isSubmitting = false;

      submitButton.disabled = false;
      submitButton.textContent = originalText;
    }
  });
}

// =========================================================
// CLEANUP
// =========================================================

window.addEventListener("beforeunload", () => {
  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
  }

  window.removeEventListener("resize", resizeViewer);

  if (controls) {
    controls.dispose();
  }

  if (renderer) {
    renderer.dispose();

    if (renderer.domElement?.parentNode) {
      renderer.domElement.parentNode.removeChild(
        renderer.domElement
      );
    }
  }

  disposeModel();
});
