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
    exportSize: document.getElementById("exportSize"),
    mode: document.getElementById("mode"),
    threshold: document.getElementById("threshold"),
    lpi: document.getElementById("lpi"),
    dtfShape: document.getElementById("dtfShape"),
    autoCrop: document.getElementById("autoCrop"),
    dotShape: document.getElementById("dotShape"),
    dotSize: document.getElementById("dotSize"),
    spacing: document.getElementById("spacing"),
    contrast: document.getElementById("contrast"),
    vibrance: document.getElementById("vibrance"),
    angle: document.getElementById("angle"),
    invert: document.getElementById("invert")
  };

  const outputs = {
    exportSize: document.getElementById("exportSizeValue"),
    threshold: document.getElementById("thresholdValue"),
    lpi: document.getElementById("lpiValue"),
    dotSize: document.getElementById("dotSizeValue"),
    spacing: document.getElementById("spacingValue"),
    contrast: document.getElementById("contrastValue"),
    vibrance: document.getElementById("vibranceValue"),
    angle: document.getElementById("angleValue")
  };

  const PRESETS = {
    dtfPrecision: { mode: "dtf_pro", threshold: 50, lpi: 40, dtfShape: "round", autoCrop: true, vibrance: 100, angle: 22.5, invert: false, bg: "black" },
    dtfKnockout:  { mode: "knockout", dotShape: "diamond", dotSize: 4.5, spacing: 12, contrast: 125, vibrance: 118, angle: 45, invert: false, bg: "black" },
    dtfDark:      { mode: "dots", dotShape: "diamond", dotSize: 4.5, spacing: 12, contrast: 125, vibrance: 125, angle: 45, invert: false, bg: "black" },
    comic:        { mode: "dots", dotShape: "circle", dotSize: 5.5, spacing: 16, contrast: 155, vibrance: 145, angle: 45, invert: false }
  };

  const engine = new HalftoneEngine();
  let currentImage = null;
  let renderPending = false;
  let isZoomed = false;

  function toggleModeControls() {
    const isPro = controls.mode.value === "dtf_pro";
    document.querySelectorAll(".dtf-pro-only").forEach(el => {
      el.style.display = isPro ? "" : "none";
    });
    document.querySelectorAll(".classic-only").forEach(el => {
      el.style.display = isPro ? "none" : "";
    });
  }

  function updateInfoText() {
    if (!currentImage || !canvas.width) return;
    const targetCm = Number(controls.exportSize.value);
    if (targetCm > 0) {
      const targetH = Math.round((targetCm / 2.54) * 300);
      const ratio = canvas.width / canvas.height;
      const targetW = Math.round(targetH * ratio);
      const widthCm = ((targetW / 300) * 2.54).toFixed(1);
      imageInfo.textContent = `Salida: ${targetW} × ${targetH} px · ${widthCm} × ${targetCm.toFixed(1)} cm (300 DPI)`;
    } else {
      const widthCm = ((canvas.width / 300) * 2.54).toFixed(1);
      const heightCm = ((canvas.height / 300) * 2.54).toFixed(1);
      imageInfo.textContent = `${canvas.width} × ${canvas.height} px · ~${widthCm} × ${heightCm} cm (300 DPI)`;
    }
  }

  function updateLabels() {
    if (outputs.exportSize) {
      const cm = Number(controls.exportSize.value);
      outputs.exportSize.textContent = cm > 0 ? `${cm} cm` : "Original";
    }
    if (outputs.threshold) outputs.threshold.textContent = controls.threshold.value + "%";
    if (outputs.lpi) outputs.lpi.textContent = controls.lpi.value + " LPI";
    if (outputs.dotSize) outputs.dotSize.textContent = controls.dotSize.value;
    if (outputs.spacing) outputs.spacing.textContent = controls.spacing.value;
    if (outputs.contrast) outputs.contrast.textContent = controls.contrast.value;
    if (outputs.vibrance) outputs.vibrance.textContent = controls.vibrance.value + "%";
    if (outputs.angle) outputs.angle.textContent = controls.angle.value + "°";
    toggleModeControls();
    updateInfoText();
  }

  function getOptions() {
    return {
      mode: controls.mode.value,
      threshold: Number(controls.threshold.value),
      lpi: Number(controls.lpi.value),
      dtfShape: controls.dtfShape.value,
      autoCrop: controls.autoCrop.checked,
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
    bgButtons.forEach((b) => b.classList.toggle("active", b.dataset.bg === bg));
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
    updateInfoText();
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
    downloadBtn.disabled = false;
    scheduleRender();
  }

  function handleImageFile(file) {
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)) {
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
    reader.onload = (e) => { image.src = e.target.result; };
    reader.readAsDataURL(file);
  }

  bgButtons.forEach((btn) => btn.addEventListener("click", () => applyBackground(btn.dataset.bg)));

  presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.dataset.preset];
      if (!p) return;
      presetButtons.forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");

      Object.keys(p).forEach((key) => {
        if (key === "bg") return;
        const el = controls[key];
        if (!el) return;
        if (el.type === "checkbox") el.checked = p[key];
        else el.value = p[key];
      });
      if (p.bg) applyBackground(p.bg);
      scheduleRender();
    });
  });

  Object.values(controls).forEach((control) => {
    if (!control) return;
    control.addEventListener("input", () => {
      if (control !== controls.exportSize) {
        presetButtons.forEach((b) => b.classList.remove("active"));
        scheduleRender();
      } else {
        updateLabels();
      }
    });
    control.addEventListener("change", () => {
      if (control !== controls.exportSize) {
        scheduleRender();
      } else {
        updateLabels();
      }
    });
  });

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

  imageInput.addEventListener("change", (event) => {
    handleImageFile(event.target.files && event.target.files[0]);
  });

  ["dragenter", "dragover"].forEach((eventName) => {
    previewContainer.addEventListener(eventName, (e) => {
      e.preventDefault(); e.stopPropagation();
      previewContainer.classList.add("drag-over");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    previewContainer.addEventListener(eventName, (e) => {
      e.preventDefault(); e.stopPropagation();
      previewContainer.classList.remove("drag-over");
    });
  });
  previewContainer.addEventListener("drop", (e) => {
    handleImageFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]);
  });

  resetBtn.addEventListener("click", () => {
    const p = PRESETS.dtfPrecision;
    presetButtons.forEach((b) => b.classList.toggle("active", b.dataset.preset === "dtfPrecision"));
    controls.exportSize.value = "0";
    controls.mode.value = p.mode;
    controls.threshold.value = p.threshold;
    controls.lpi.value = p.lpi;
    controls.dtfShape.value = p.dtfShape;
    controls.autoCrop.checked = p.autoCrop;
    controls.vibrance.value = p.vibrance;
    controls.angle.value = p.angle;
    controls.invert.checked = p.invert;
    scheduleRender();
  });

  function crearImagenEscalada(img, targetCm) {
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const targetH = Math.round((targetCm / 2.54) * 300);
    const targetW = Math.round(srcW * (targetH / srcH));

    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = targetW;
    tempCanvas.height = targetH;
    const tctx = tempCanvas.getContext("2d");
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = "high";
    tctx.drawImage(img, 0, 0, targetW, targetH);
    return tempCanvas;
  }

  function ejecutarDescargaPNG() {
    if (!currentImage) return;
    const targetCm = Number(controls.exportSize.value);
    loading.textContent = targetCm > 0 ? `Escalando a ${targetCm} cm (300 DPI)...` : "Exportando en 300 DPI...";
    loading.classList.add("active");
    downloadBtn.disabled = true;

    setTimeout(() => {
      try {
        const exportCanvas = document.createElement("canvas");
        const exportEngine = new HalftoneEngine();
        const fuente = targetCm > 0 ? crearImagenEscalada(currentImage, targetCm) : currentImage;

        exportEngine.loadImage(fuente);
        exportEngine.setOptions(getOptions());
        exportEngine.render(exportCanvas);

        exportCanvas.toBlob(async (blob) => {
          if (!blob) {
            loading.classList.remove("active");
            loading.textContent = "Procesando...";
            downloadBtn.disabled = false;
            alert("No se pudo generar el PNG.");
            return;
          }

          const dpiBlob = window.addDpiToPng ? await window.addDpiToPng(blob, 300) : blob;

          loading.classList.remove("active");
          loading.textContent = "Procesando...";
          downloadBtn.disabled = false;

          const url = URL.createObjectURL(dpiBlob);
          const link = document.createElement("a");
          link.href = url;
          link.download = targetCm > 0 ? `pixeod-dtf-${targetCm}cm-300dpi.png` : "pixeod-dtf-300dpi.png";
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
