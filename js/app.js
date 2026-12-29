document.addEventListener("DOMContentLoaded", () => {
  const imageInput = document.getElementById("imageInput");
  const canvas = document.getElementById("previewCanvas");
  const previewContainer = document.getElementById("previewContainer");
  const emptyState = document.getElementById("emptyState");
  const loading = document.getElementById("loading");
  const downloadBtn = document.getElementById("downloadBtn");
  const resetBtn = document.getElementById("resetBtn");
  const imageInfo = document.getElementById("imageInfo");
  const zoomHint = document.getElementById("zoomHint");

  const bgButtons = document.querySelectorAll(".bg-btn");
  const presetButtons = document.querySelectorAll(".preset-btn");

  const lightbox = document.getElementById("lightbox");
  const lightboxStage = document.getElementById("lightboxStage");
  const lightboxImg = document.getElementById("lightboxImg");
  const lightboxZoomBtn = document.getElementById("lightboxZoomBtn");
  const lightboxCloseBtn = document.getElementById("lightboxCloseBtn");

  const controls = {
    mode: document.getElementById("mode"),
    dotShape: document.getElementById("dotShape"),
    dotSize: document.getElementById("dotSize"),
    spacing: document.getElementById("spacing"),
    contrast: document.getElementById("contrast"),
    vibrance: document.getElementById("vibrance"),
    angle: document.getElementById("angle"),
    invert: document.getElementById("invert")
  };

  const outputs = {
    dotSize: document.getElementById("dotSizeValue"),
    spacing: document.getElementById("spacingValue"),
    contrast: document.getElementById("contrastValue"),
    vibrance: document.getElementById("vibranceValue"),
    angle: document.getElementById("angleValue")
  };

  const PRESETS = {
    dtfKnockout: { mode: "knockout", dotShape: "diamond", dotSize: 4.5, spacing: 12, contrast: 125, vibrance: 118, angle: 45, invert: false, bg: "black" },
    dtfDark:     { mode: "dots",     dotShape: "diamond", dotSize: 4.5, spacing: 12, contrast: 125, vibrance: 125, angle: 45, invert: false, bg: "black" },
    dtfLight:    { mode: "dots",     dotShape: "circle",  dotSize: 4,   spacing: 12, contrast: 115, vibrance: 118, angle: 45, invert: false, bg: "white" },
    comic:       { mode: "dots",     dotShape: "circle",  dotSize: 5.5, spacing: 16, contrast: 155, vibrance: 145, angle: 45, invert: false }
  };

  const engine = new HalftoneEngine();
  let currentImage = null;
  let currentBg = "transparent";
  let renderPending = false;
  let isZoomed = false;

  function updateLabels() {
    if (outputs.dotSize) outputs.dotSize.textContent = controls.dotSize.value;
    if (outputs.spacing) outputs.spacing.textContent = controls.spacing.value;
    if (outputs.contrast) outputs.contrast.textContent = controls.contrast.value;
    if (outputs.vibrance) outputs.vibrance.textContent = controls.vibrance.value + "%";
    if (outputs.angle) outputs.angle.textContent = controls.angle.value + "°";
  }

  function getOptions() {
    return {
      mode: controls.mode ? controls.mode.value : "knockout",
      dotShape: controls.dotShape.value,
      dotSize: Number(controls.dotSize.value),
      spacing: Number(controls.spacing.value),
      contrast: Number(controls.contrast.value),
      vibrance: Number(controls.vibrance.value),
      angle: Number(controls.angle.value),
      invert: controls.invert.checked
    };
  }

  function applyBackground(bg) {
    currentBg = bg;
    bgButtons.forEach((b) => {
      b.classList.toggle("active", b.dataset.bg === bg);
    });

    previewContainer.classList.remove("bg-black", "bg-white", "bg-gray");
    lightboxStage.classList.remove("bg-black", "bg-white", "bg-gray");
    if (bg !== "transparent") {
      previewContainer.classList.add("bg-" + bg);
      lightboxStage.classList.add("bg-" + bg);
    }
  }

  function renderPreview() {
    if (!currentImage) return;
    engine.setOptions(getOptions());
    engine.render(canvas);
  }

  function scheduleRender() {
    updateLabels();
    if (!currentImage || renderPending) return;

    renderPending = true;
    requestAnimationFrame(() => {
      renderPending = false;
      renderPreview();
    });
  }

  function showImage(image) {
    currentImage = image;
    engine.loadImage(image);

    canvas.style.display = "block";
    emptyState.style.display = "none";
    if (zoomHint) zoomHint.classList.add("visible");

    const widthCm = ((image.naturalWidth / 300) * 2.54).toFixed(1);
    const heightCm = ((image.naturalHeight / 300) * 2.54).toFixed(1);
    imageInfo.textContent =
      `${image.naturalWidth} × ${image.naturalHeight} px · ~${widthCm} × ${heightCm} cm (300 DPI)`;

    downloadBtn.disabled = false;
    scheduleRender();
  }

  function handleImageFile(file) {
    if (!file) return;

    if (!file.type.startsWith("image/") &&
        !/\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)) {
      alert("Selecciona un archivo de imagen válido.");
      imageInput.value = "";
      return;
    }

    loading.textContent = "Cargando imagen...";
    loading.classList.add("active");

    const image = new Image();

    image.onload = () => {
      loading.classList.remove("active");
      loading.textContent = "Procesando...";
      showImage(image);
      imageInput.value = "";
    };

    image.onerror = () => {
      loading.classList.remove("active");
      loading.textContent = "Procesando...";
      alert("No se pudo abrir la imagen. Intenta con otro archivo.");
      imageInput.value = "";
    };

    const reader = new FileReader();
    reader.onload = (e) => {
      image.src = e.target.result;
    };
    reader.onerror = () => {
      loading.classList.remove("active");
      loading.textContent = "Procesando...";
      alert("Error al leer la imagen.");
      imageInput.value = "";
    };
    reader.readAsDataURL(file);
  }

  // Selector de fondo
  bgButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyBackground(btn.dataset.bg));
  });

  // Presets rápidos
  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.dataset.preset];
      if (!p) return;

      presetButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      if (controls.mode && p.mode) controls.mode.value = p.mode;
      controls.dotShape.value = p.dotShape;
      controls.dotSize.value = p.dotSize;
      controls.spacing.value = p.spacing;
      controls.contrast.value = p.contrast;
      controls.vibrance.value = p.vibrance;
      controls.angle.value = p.angle;
      controls.invert.checked = p.invert;

      if (p.bg) applyBackground(p.bg);
      scheduleRender();
    });
  });

  // Sliders y controles
  Object.values(controls).forEach((control) => {
    if (!control) return;
    control.addEventListener("input", () => {
      presetButtons.forEach((b) => b.classList.remove("active"));
      scheduleRender();
    });
    control.addEventListener("change", scheduleRender);
  });

  // Visor en grande / Zoom
  function openLightbox() {
    if (!currentImage) return;
    lightboxImg.src = canvas.toDataURL("image/png");
    isZoomed = false;
    lightboxImg.classList.remove("zoomed");
    lightboxZoomBtn.textContent = "🔍 Zoom 2x";
    lightbox.classList.add("open");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
  }

  function closeLightbox() {
    lightbox.classList.remove("open");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function toggleZoom() {
    isZoomed = !isZoomed;
    lightboxImg.classList.toggle("zoomed", isZoomed);
    lightboxZoomBtn.textContent = isZoomed ? "🔎 Ajustar" : "🔍 Zoom 2x";
  }

  canvas.addEventListener("click", openLightbox);
  if (zoomHint) zoomHint.addEventListener("click", openLightbox);
  lightboxImg.addEventListener("click", toggleZoom);
  lightboxZoomBtn.addEventListener("click", toggleZoom);
  lightboxCloseBtn.addEventListener("click", closeLightbox);
  lightbox.addEventListener("click", (e) => {
    if (e.target === lightbox || e.target === lightboxStage) closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && lightbox.classList.contains("open")) closeLightbox();
  });

  // Carga por botón
  imageInput.addEventListener("change", (event) => {
    const file = event.target.files && event.target.files[0];
    handleImageFile(file);
  });

  // Drag & Drop (PC / Tablets)
  ["dragenter", "dragover"].forEach((eventName) => {
    previewContainer.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      previewContainer.classList.add("drag-over");
    });
  });

  ["dragleave", "drop"].forEach((eventName) => {
    previewContainer.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      previewContainer.classList.remove("drag-over");
    });
  });

  previewContainer.addEventListener("drop", (e) => {
    const dt = e.dataTransfer;
    const file = dt && dt.files && dt.files[0];
    handleImageFile(file);
  });

  resetBtn.addEventListener("click", () => {
    presetButtons.forEach((b) => b.classList.remove("active"));
    if (controls.mode) controls.mode.value = "knockout";
    controls.dotShape.value = "diamond";
    controls.dotSize.value = 4.5;
    controls.spacing.value = 12;
    controls.contrast.value = 125;
    controls.vibrance.value = 118;
    controls.angle.value = 45;
    controls.invert.checked = false;
    scheduleRender();
  });

  // Exportación y descarga real en PNG
  function ejecutarDescargaPNG() {
    if (!currentImage) return;

    loading.textContent = "Exportando en HD...";
    loading.classList.add("active");
    downloadBtn.disabled = true;

    setTimeout(() => {
      try {
        const exportCanvas = document.createElement("canvas");
        engine.setOptions(getOptions());
        engine.render(exportCanvas);

        exportCanvas.toBlob((blob) => {
          loading.classList.remove("active");
          loading.textContent = "Procesando...";
          downloadBtn.disabled = false;

          if (!blob) {
            alert("No se pudo generar el PNG.");
            return;
          }

          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = "pixeod-am-halftone.png";

          document.body.appendChild(link);
          link.click();
          link.remove();

          setTimeout(() => URL.revokeObjectURL(url), 1500);
        }, "image/png");
      } catch (error) {
        loading.classList.remove("active");
        loading.textContent = "Procesando...";
        downloadBtn.disabled = false;
        alert("Error al exportar el diseño.");
      }
    }, 30);
  }

  // Comunicación con Blogger (Firebase / VIP / 2 pruebas)
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.type !== "PIXEOD_DOWNLOAD_RESPONSE") return;

    if (data.allowed) {
      ejecutarDescargaPNG();
    } else {
      loading.classList.remove("active");
      loading.textContent = "Procesando...";
      downloadBtn.disabled = false;
      if (data.reason === "no_trials") {
        alert("Ya agotaste tus 2 descargas gratuitas. Activa tu plan VIP para descargar sin límites.");
      } else if (data.reason === "not_logged_in") {
        alert("Inicia sesión en Pixeod para usar tus pruebas gratuitas y descargar tu diseño.");
      }
    }
  });

  downloadBtn.addEventListener("click", () => {
    if (!currentImage) return;

    if (window.parent && window.parent !== window) {
      loading.textContent = "Verificando cuenta...";
      loading.classList.add("active");
      downloadBtn.disabled = true;

      window.parent.postMessage({ type: "PIXEOD_DOWNLOAD_REQUEST" }, "*");

      setTimeout(() => {
        if (loading.textContent === "Verificando cuenta...") {
          loading.classList.remove("active");
          loading.textContent = "Procesando...";
          downloadBtn.disabled = false;
          alert("No se pudo verificar tu cuenta. Recarga la página e intenta de nuevo.");
        }
      }, 5000);
    } else {
      ejecutarDescargaPNG();
    }
  });

  updateLabels();
});
