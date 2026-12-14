import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { STLLoader } from "three/addons/loaders/STLLoader.js";
import { OBJLoader } from "three/addons/loaders/OBJLoader.js";
import { ThreeMFLoader } from "three/addons/loaders/3MFLoader.js";

const viewer = document.getElementById("modelViewer");
const fileInput = document.getElementById("modelFile");
const fileName = document.getElementById("fileName");
const placeholder = document.getElementById("viewerPlaceholder");
const displayUnit = document.getElementById("displayUnit");
const resetButton = document.getElementById("resetView");
const quoteForm = document.getElementById("quoteForm");
const quoteStatus = document.getElementById("quoteStatus");
const submitButton = document.getElementById("quoteSubmit");
const analysisField = document.getElementById("modelAnalysis");

const output = {
  width: document.getElementById("model-width"),
  depth: document.getElementById("model-depth"),
  height: document.getElementById("model-height"),
  area: document.getElementById("model-area"),
  volume: document.getElementById("model-volume"),
  maxVolume: document.getElementById("max-volume-fit")
};

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_BUILD_DIMENSION_MM = 256;

let scene;
let camera;
let renderer;
let controls;
let currentModel = null;
let currentAnalysis = null;
let animationFrame = null;

function setStatus(message) {
  if (quoteStatus) {
    quoteStatus.textContent = message;
  }
}

function clearMeasurements() {
  Object.values(output).forEach((element) => {
    if (element) {
      element.textContent = "—";
      delete element.dataset.fit;
    }
  });

  currentAnalysis = null;

  if (analysisField) {
    analysisField.value = "";
  }
}

function clearCurrentModel() {
  if (!scene || !currentModel) return;

  scene.remove(currentModel);

  currentModel.traverse((object) => {
    if (object.geometry) {
      object.geometry.dispose();
    }

    if (object.material) {
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];

      materials.forEach((material) => {
        material.dispose();
      });
    }
  });

  currentModel = null;
}

function initializeViewer() {
  if (!viewer || renderer) return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color("#E3E2DE");

  camera = new THREE.PerspectiveCamera(
    42,
    viewer.clientWidth / viewer.clientHeight,
    0.1,
    100000
  );

  camera.position.set(180, 150, 180);

  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false
  });

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(viewer.clientWidth, viewer.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  viewer.appendChild(renderer.domElement);

  const ambientLight = new THREE.HemisphereLight(
    0xffffff,
    0x77736d,
    2.1
  );

  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
  keyLight.position.set(150, 250, 200);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xffffff, 1.2);
  fillLight.position.set(-180, 80, -100);
  scene.add(fillLight);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 10;
  controls.maxDistance = 10000;
  controls.target.set(0, 0, 0);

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
  if (!renderer || !camera || !viewer) return;

  const width = viewer.clientWidth;
  const height = viewer.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();

  renderer.setSize(width, height);
}

function resetCamera() {
  if (!currentModel || !camera || !controls) return;

  const box = new THREE.Box3().setFromObject(currentModel);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  const maxDimension = Math.max(size.x, size.y, size.z) || 1;
  const distance = maxDimension * 2.4;

  controls.target.copy(center);

  camera.position.set(
    center.x + distance,
    center.y + distance * 0.75,
    center.z + distance
  );

  camera.near = Math.max(maxDimension / 1000, 0.01);
  camera.far = Math.max(maxDimension * 100, 1000);
  camera.updateProjectionMatrix();

  controls.update();
}

function createModelMaterial() {
  return new THREE.MeshStandardMaterial({
    color: "#7C8288",
    metalness: 0.48,
    roughness: 0.36,
    side: THREE.DoubleSide
  });
}

function prepareModel(object) {
  const material = createModelMaterial();

  object.traverse((child) => {
    if (!child.isMesh) return;

    child.material = material.clone();

    if (child.geometry) {
      child.geometry.computeVertexNormals();
    }

    child.castShadow = true;
    child.receiveShadow = true;
  });

  object.updateMatrixWorld(true);

  const originalBox = new THREE.Box3().setFromObject(object);

  if (originalBox.isEmpty()) {
    throw new Error("This file does not contain usable 3D geometry.");
  }

  const center = originalBox.getCenter(new THREE.Vector3());

  object.position.sub(center);
  object.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(object);
  const size = finalBox.getSize(new THREE.Vector3());

  if (
    !Number.isFinite(size.x) ||
    !Number.isFinite(size.y) ||
    !Number.isFinite(size.z) ||
    size.x <= 0 ||
    size.y <= 0 ||
    size.z <= 0
  ) {
    throw new Error("The model dimensions could not be calculated.");
  }

  return {
    width: size.x,
    depth: size.z,
    height: size.y
  };
}

function calculateGeometryMetrics(object) {
  let surfaceArea = 0;
  let signedVolume = 0;
  let triangleCount = 0;

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();

  const cross = new THREE.Vector3();

  object.updateMatrixWorld(true);

  object.traverse((child) => {
    if (!child.isMesh || !child.geometry) return;

    const geometry = child.geometry;
    const position = geometry.getAttribute("position");

    if (!position) return;

    const index = geometry.index;
    const triangleTotal = index
      ? index.count / 3
      : position.count / 3;

    for (let i = 0; i < triangleTotal; i++) {
      const indexA = index ? index.getX(i * 3) : i * 3;
      const indexB = index ? index.getX(i * 3 + 1) : i * 3 + 1;
      const indexC = index ? index.getX(i * 3 + 2) : i * 3 + 2;

      a.fromBufferAttribute(position, indexA);
      b.fromBufferAttribute(position, indexB);
      c.fromBufferAttribute(position, indexC);

      a.applyMatrix4(child.matrixWorld);
      b.applyMatrix4(child.matrixWorld);
      c.applyMatrix4(child.matrixWorld);

      const ab = new THREE.Vector3().subVectors(b, a);
      const ac = new THREE.Vector3().subVectors(c, a);

      cross.crossVectors(ab, ac);

      surfaceArea += cross.length() / 2;

      signedVolume += a.dot(
        new THREE.Vector3().crossVectors(b, c)
      ) / 6;

      triangleCount++;
    }
  });

  return {
    surfaceArea,
    estimatedVolume: Math.abs(signedVolume),
    triangleCount
  };
}

function convertLengthFromMM(value, unit) {
  if (unit === "cm") return value / 10;
  if (unit === "in") return value / 25.4;
  return value;
}

function convertAreaFromMM(value, unit) {
  if (unit === "cm") return value / 100;
  if (unit === "in") return value / 645.16;
  return value;
}

function convertVolumeFromMM(value, unit) {
  if (unit === "cm") return value / 1000;
  if (unit === "in") return value / 16387.064;
  return value;
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return "—";

  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 2
  }).format(value);
}

function updateFitResults() {
  if (!currentAnalysis) return;

  const dimensions = [
    currentAnalysis.width,
    currentAnalysis.depth,
    currentAnalysis.height
  ];

  const fits = dimensions.every(
    (dimension) => dimension <= MAX_BUILD_DIMENSION_MM
  );

  if (output.maxVolume) {
    output.maxVolume.textContent = fits
      ? "Within maximum volume"
      : "Exceeds maximum volume";

    output.maxVolume.dataset.fit = String(fits);
  }
}

function updateMeasurements() {
  if (!currentAnalysis) return;

  const unit = displayUnit?.value || "mm";

  const width = convertLengthFromMM(currentAnalysis.width, unit);
  const depth = convertLengthFromMM(currentAnalysis.depth, unit);
  const height = convertLengthFromMM(currentAnalysis.height, unit);

  const area = convertAreaFromMM(currentAnalysis.surfaceArea, unit);
  const volume = convertVolumeFromMM(currentAnalysis.estimatedVolume, unit);

  const areaUnit = unit === "mm" ? "mm²" : `${unit}²`;
  const volumeUnit = unit === "mm" ? "mm³" : `${unit}³`;

  output.width.textContent = `${formatNumber(width)} ${unit}`;
  output.depth.textContent = `${formatNumber(depth)} ${unit}`;
  output.height.textContent = `${formatNumber(height)} ${unit}`;

  output.area.textContent =
    `${formatNumber(area)} ${areaUnit}`;

  output.volume.textContent =
    currentAnalysis.estimatedVolume > 0
      ? `~${formatNumber(volume)} ${volumeUnit}`
      : "Unavailable";

  updateFitResults();
}

function writeAnalysisToForm(file) {
  if (!currentAnalysis || !analysisField) return;

  const fits = [
    currentAnalysis.width,
    currentAnalysis.depth,
    currentAnalysis.height
  ].every((dimension) => dimension <= MAX_BUILD_DIMENSION_MM);

  const analysis = {
    filename: file.name,
    file_type: file.name.split(".").pop().toLowerCase(),
    source_unit_assumption: "mm",
    width_mm: currentAnalysis.width,
    depth_mm: currentAnalysis.depth,
    height_mm: currentAnalysis.height,
    surface_area_mm2: currentAnalysis.surfaceArea,
    estimated_volume_mm3: currentAnalysis.estimatedVolume,
    triangle_count: currentAnalysis.triangleCount,
    max_build_volume_mm: "256 x 256 x 256",
    within_max_build_volume: fits,
    note: "Browser-side geometric estimate. Final manufacturing suitability and price require review."
  };

  analysisField.value = JSON.stringify(analysis);
}

async function loadModel(file) {
  const extension = file.name.split(".").pop().toLowerCase();

  let object;

  const buffer = await file.arrayBuffer();

  if (extension === "stl") {
    const loader = new STLLoader();
    const geometry = loader.parse(buffer);

    object = new THREE.Mesh(
      geometry,
      createModelMaterial()
    );
  } else if (extension === "obj") {
    const loader = new OBJLoader();
    const text = new TextDecoder().decode(buffer);

    object = loader.parse(text);
  } else if (extension === "3mf") {
    const loader = new ThreeMFLoader();
    object = loader.parse(buffer);
  } else {
    throw new Error("Please upload an STL, OBJ, or 3MF file.");
  }

  if (!object) {
    throw new Error("The 3D model could not be loaded.");
  }

  return object;
}

async function handleFile(file) {
  clearMeasurements();
  clearCurrentModel();

  if (placeholder) {
    placeholder.style.display = "flex";
    placeholder.querySelector("p").textContent = "LOADING MODEL";
  }

  if (!file) return;

  if (file.size > MAX_FILE_SIZE) {
    fileInput.value = "";
    fileName.textContent = "File exceeds 25 MB.";
    setStatus("Please select a file smaller than 25 MB.");
    return;
  }

  const extension = file.name.split(".").pop().toLowerCase();

  if (!["stl", "obj", "3mf"].includes(extension)) {
    fileInput.value = "";
    fileName.textContent = "Unsupported file type.";
    setStatus("Supported formats are STL, OBJ, and 3MF.");
    return;
  }

  fileName.textContent = file.name;
  setStatus("Analyzing your model...");

  try {
    initializeViewer();

    const object = await loadModel(file);
    const dimensions = prepareModel(object);
    const metrics = calculateGeometryMetrics(object);

    currentAnalysis = {
      ...dimensions,
      surfaceArea: metrics.surfaceArea,
      estimatedVolume: metrics.estimatedVolume,
      triangleCount: metrics.triangleCount
    };

    currentModel = object;
    scene.add(currentModel);

    if (placeholder) {
      placeholder.style.display = "none";
    }

    resetCamera();
    updateMeasurements();
    writeAnalysisToForm(file);

    setStatus(
      "Model loaded. Review the measurements and submit your project details when ready."
    );
  } catch (error) {
    clearMeasurements();
    clearCurrentModel();

    if (placeholder) {
      placeholder.style.display = "flex";
      placeholder.querySelector("p").textContent = "MODEL COULD NOT BE LOADED";
    }

    setStatus(
      error.message || "The model could not be analyzed. Please try another file."
    );
  }
}

if (fileInput) {
  fileInput.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    handleFile(file);
  });
}

if (displayUnit) {
  displayUnit.addEventListener("change", updateMeasurements);
}

if (resetButton) {
  resetButton.addEventListener("click", resetCamera);
}

if (quoteForm) {
  quoteForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const file = fileInput?.files?.[0];

    if (!file || !currentAnalysis || !analysisField?.value) {
      setStatus("Please upload and successfully analyze a 3D model first.");
      return;
    }

    const consent = document.getElementById("accuracyConsent");

    if (!consent?.checked) {
      setStatus("Please confirm that your model dimensions are correct.");
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";
    setStatus("Sending your quote request...");

    try {
      const response = await fetch("https://formspree.io/f/xwlbolyq", {
        method: "POST",
        body: new FormData(quoteForm),
        headers: {
          Accept: "application/json"
        }
      });

      if (!response.ok) {
        throw new Error("Your request could not be submitted.");
      }

      quoteForm.reset();
      fileName.textContent = "No file selected";

      clearMeasurements();
      clearCurrentModel();

      if (placeholder) {
        placeholder.style.display = "flex";
        placeholder.querySelector("p").textContent = "YOUR MODEL WILL APPEAR HERE";
      }

      setStatus(
        "Your request has been submitted. VCM will review your project and follow up."
      );
    } catch (error) {
      setStatus(
        "Submission failed. Please try again or contact vellero.co@gmail.com."
      );
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = "Submit Quote Request <span>↗</span>";
    }
  });
}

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

  clearCurrentModel();
});
    disposeModel();
    if (renderer) renderer.dispose();
  });
}
