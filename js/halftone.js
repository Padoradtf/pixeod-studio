class HalftoneEngine {
  constructor() {
    this.sourceCanvas = document.createElement("canvas");
    this.sourceCtx = this.sourceCanvas.getContext("2d", {
      willReadFrequently: true
    });

    this.imageData = null;
    this.width = 0;
    this.height = 0;

    this.options = {
      mode: "dtf_pro",
      threshold: 50,
      lpi: 40,
      dtfShape: "round",
      autoCrop: true,
      dotShape: "diamond",
      dotSize: 4.5,
      spacing: 12,
      contrast: 125,
      vibrance: 100,
      angle: 22.5,
      invert: false
    };
  }

  loadImage(image) {
    this.width = image.naturalWidth || image.width;
    this.height = image.naturalHeight || image.height;

    this.sourceCanvas.width = this.width;
    this.sourceCanvas.height = this.height;

    this.sourceCtx.clearRect(0, 0, this.width, this.height);
    this.sourceCtx.drawImage(image, 0, 0, this.width, this.height);

    this.imageData = this.sourceCtx.getImageData(0, 0, this.width, this.height);
  }

  setOptions(options) {
    this.options = { ...this.options, ...options };
  }

  clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  enhanceColor(r, g, b, boost = 1.0) {
    if (Math.abs(boost - 1) <= 0.01) return { r, g, b };
    const avg = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return {
      r: this.clamp(avg + (r - avg) * boost, 0, 255),
      g: this.clamp(avg + (g - avg) * boost, 0, 255),
      b: this.clamp(avg + (b - avg) * boost, 0, 255)
    };
  }

  /* ================= RECORTE AUTOMÁTICO DE FONDO NEGRO/GRIS OSCURO ================= */
  cropBlack(data, w, h, t = 35) {
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (data[i + 3] > 20 && (data[i] > t || data[i + 1] > t || data[i + 2] > t)) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  /* ================= LEVELS / GAMMA CALIBRADO DTF ================= */
  levels(value, blackPoint, whitePoint, gamma = 1) {
    if (value <= blackPoint) return 0;
    if (value >= whitePoint) return 255;
    let normalized = (value - blackPoint) / Math.max(whitePoint - blackPoint, 1);
    if (gamma !== 1) normalized = Math.pow(normalized, 1 / gamma);
    return Math.round(normalized * 255);
  }

  /* ================= MODO 1: DTF PRECISIÓN PRO (300 DPI BINARIO) ================= */
  renderDtfPro(outputCanvas) {
    const srcData = this.imageData.data;
    let crop = null;

    if (this.options.autoCrop) {
      crop = this.cropBlack(srcData, this.width, this.height, 35);
    }

    const startX = crop ? crop.x : 0;
    const startY = crop ? crop.y : 0;
    const width = crop ? crop.w : this.width;
    const height = crop ? crop.h : this.height;

    outputCanvas.width = width;
    outputCanvas.height = height;

    const ctx = outputCanvas.getContext("2d", { alpha: true });
    const outputData = ctx.createImageData(width, height);
    const out = outputData.data;

    // Valores calibrados para DTF profesional (limpia fondos negro y gris carbón)
    const blackPoint = Math.round(0.13 * 255); // ~33: elimina el marco de puntitos
    const whitePoint = Math.round(0.42 * 255);
    const thresholdPct = Number(this.options.threshold) || 50;
    const thresholdBias = (thresholdPct - 50) / 100;
    const frequency = Number(this.options.lpi) || 40;
    const angle = Number(this.options.angle);
    const angleRad = (isNaN(angle) ? 22.5 : angle) * Math.PI / 180;
    const shape = this.options.dtfShape || "round";
    const vibranceBoost = (Number(this.options.vibrance) || 100) / 100;
    const invert = Boolean(this.options.invert);

    const dpi = 300;
    const pixelsPerCell = dpi / frequency;
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);

    for (let y = 0; y < height; y++) {
      const sy = y + startY;
      for (let x = 0; x < width; x++) {
        const sx = x + startX;
        const si = (sy * this.width + sx) * 4;
        const oi = (y * width + x) * 4;

        let alpha = srcData[si + 3];
        // Eliminar bordes fantasma (antialiasing semitransparente)
        alpha = alpha < 128 ? 0 : 255;

        if (alpha === 0) {
          out[oi + 3] = 0;
          continue;
        }

        let r = srcData[si];
        let g = srcData[si + 1];
        let b = srcData[si + 2];

        // Luminancia RGB -> escala de grises
        let gray = 0.299 * r + 0.587 * g + 0.114 * b;
        gray = this.levels(gray, blackPoint, whitePoint, 1);

        if (invert) gray = 255 - gray;

        // Trama senoidal rotada
        const rotatedX = x * cos + y * sin;
        const rotatedY = -x * sin + y * cos;

        let pattern;
        if (shape === "line") {
          pattern = 0.5 * (1 + Math.sin(2 * Math.PI * rotatedX / pixelsPerCell));
        } else {
          pattern = 0.5 * (1 + Math.sin(2 * Math.PI * rotatedX / pixelsPerCell) * Math.sin(2 * Math.PI * rotatedY / pixelsPerCell));
        }

        const adjustedPattern = this.clamp(pattern + thresholdBias, 0, 1);
        const pixel = (gray / 255) > adjustedPattern ? 255 : 0;

        if (pixel) {
          const vivid = this.enhanceColor(r, g, b, vibranceBoost);
          out[oi] = vivid.r;
          out[oi + 1] = vivid.g;
          out[oi + 2] = vivid.b;
          out[oi + 3] = 255;
        } else {
          out[oi + 3] = 0;
        }
      }
    }

    ctx.putImageData(outputData, 0, 0);
  }

  /* ================= MODOS CLÁSICOS DE PIXEOD (KNOCKOUT Y DOTS) ================= */
  sampleCell(centerX, centerY, cos, sin, spacing) {
    const data = this.imageData.data;
    const sampleSteps = Math.max(3, Math.min(5, Math.ceil(spacing / 3)));
    const half = spacing * 0.4;
    const step = (half * 2) / (sampleSteps - 1);

    let red = 0, green = 0, blue = 0, alpha = 0, totalWeight = 0;

    for (let row = 0; row < sampleSteps; row++) {
      for (let col = 0; col < sampleSteps; col++) {
        const localX = -half + col * step;
        const localY = -half + row * step;
        const sourceX = Math.round(centerX + localX * cos - localY * sin);
        const sourceY = Math.round(centerY + localX * sin + localY * cos);

        if (sourceX < 0 || sourceX >= this.width || sourceY < 0 || sourceY >= this.height) continue;

        const index = (sourceY * this.width + sourceX) * 4;
        const a = data[index + 3] / 255;
        if (a <= 0.01) continue;

        red += data[index] * a;
        green += data[index + 1] * a;
        blue += data[index + 2] * a;
        alpha += a;
        totalWeight += a;
      }
    }

    if (totalWeight <= 0) return null;
    return {
      r: red / totalWeight,
      g: green / totalWeight,
      b: blue / totalWeight,
      a: this.clamp(alpha / (sampleSteps * sampleSteps), 0, 1)
    };
  }

  getCoverage(color) {
    const maxC = Math.max(color.r, color.g, color.b) / 255;
    const luminance = (0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b) / 255;
    let value = (maxC * 0.65) + (luminance * 0.35);
    const contrast = Number(this.options.contrast) / 100;
    value = ((value - 0.5) * contrast) + 0.5;
    value = this.clamp(value, 0, 1);
    return this.options.invert ? 1 - value : value;
  }

  drawDot(ctx, x, y, coverage, spacing, dotSize) {
    if (coverage <= 0.03) return;
    const scaleFactor = dotSize / 4;
    const maxDiameter = spacing * 1.12 * scaleFactor;
    const diameter = Math.min(spacing * 1.38, maxDiameter * Math.sqrt(coverage));
    if (diameter < 0.35) return;

    const half = diameter / 2;
    ctx.beginPath();
    switch (this.options.dotShape) {
      case "ellipse":
        ctx.ellipse(x, y, half, half * 0.68, 0, 0, Math.PI * 2);
        break;
      case "square":
        ctx.rect(x - half * 0.9, y - half * 0.9, diameter * 0.9, diameter * 0.9);
        break;
      case "diamond":
        ctx.moveTo(x, y - half * 1.05);
        ctx.lineTo(x + half * 1.05, y);
        ctx.lineTo(x, y + half * 1.05);
        ctx.lineTo(x - half * 1.05, y);
        ctx.closePath();
        break;
      case "circle":
      default:
        ctx.arc(x, y, half, 0, Math.PI * 2);
        break;
    }
    ctx.fill();
  }

  renderKnockout(outputCanvas) {
    const spacing = Math.max(2, Number(this.options.spacing) || 12);
    const dotSize = Math.max(0.5, Number(this.options.dotSize) || 4.5);
    const angle = (Number(this.options.angle) || 0) * Math.PI / 180;
    const vibranceBoost = (Number(this.options.vibrance) || 100) / 100;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const centerX = this.width / 2, centerY = this.height / 2;
    const diagonal = Math.ceil(Math.sqrt(this.width * this.width + this.height * this.height));

    outputCanvas.width = this.width;
    outputCanvas.height = this.height;
    const ctx = outputCanvas.getContext("2d", { alpha: true });
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.drawImage(this.sourceCanvas, 0, 0);

    if (Math.abs(vibranceBoost - 1) > 0.02) {
      const img = ctx.getImageData(0, 0, this.width, this.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] <= 0) continue;
        const avg = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        d[i] = this.clamp(avg + (d[i] - avg) * vibranceBoost, 0, 255);
        d[i + 1] = this.clamp(avg + (d[i + 1] - avg) * vibranceBoost, 0, 255);
        d[i + 2] = this.clamp(avg + (d[i + 2] - avg) * vibranceBoost, 0, 255);
      }
      ctx.putImageData(img, 0, 0);
    }

    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    ctx.translate(centerX, centerY);
    ctx.rotate(angle);

    for (let y = -diagonal / 2; y <= diagonal / 2; y += spacing) {
      for (let x = -diagonal / 2; x <= diagonal / 2; x += spacing) {
        const sourceX = x * cos - y * sin + centerX;
        const sourceY = x * sin + y * cos + centerY;
        if (sourceX < -spacing || sourceX >= this.width + spacing || sourceY < -spacing || sourceY >= this.height + spacing) continue;
        const color = this.sampleCell(sourceX, sourceY, cos, sin, spacing);
        if (!color || color.a <= 0.02) continue;
        const holeCoverage = 1 - this.getCoverage(color);
        if (holeCoverage <= 0.06) continue;
        this.drawDot(ctx, x, y, holeCoverage, spacing, dotSize);
      }
    }
    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
  }

  renderDots(outputCanvas) {
    const spacing = Math.max(2, Number(this.options.spacing) || 8);
    const dotSize = Math.max(0.5, Number(this.options.dotSize) || 4);
    const angle = (Number(this.options.angle) || 0) * Math.PI / 180;
    const vibranceBoost = (Number(this.options.vibrance) || 100) / 100;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const centerX = this.width / 2, centerY = this.height / 2;
    const diagonal = Math.ceil(Math.sqrt(this.width * this.width + this.height * this.height));

    outputCanvas.width = this.width;
    outputCanvas.height = this.height;
    const ctx = outputCanvas.getContext("2d", { alpha: true });
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(angle);

    for (let y = -diagonal / 2; y <= diagonal / 2; y += spacing) {
      for (let x = -diagonal / 2; x <= diagonal / 2; x += spacing) {
        const sourceX = x * cos - y * sin + centerX;
        const sourceY = x * sin + y * cos + centerY;
        if (sourceX < -spacing || sourceX >= this.width + spacing || sourceY < -spacing || sourceY >= this.height + spacing) continue;
        const color = this.sampleCell(sourceX, sourceY, cos, sin, spacing);
        if (!color || color.a <= 0.02) continue;
        const coverage = this.getCoverage(color);
        if (coverage <= 0.03) continue;
        const vivid = this.enhanceColor(color.r, color.g, color.b, vibranceBoost);
        ctx.globalAlpha = color.a;
        ctx.fillStyle = `rgb(${Math.round(vivid.r)}, ${Math.round(vivid.g)}, ${Math.round(vivid.b)})`;
        this.drawDot(ctx, x, y, coverage, spacing, dotSize);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  render(outputCanvas) {
    if (!this.imageData) return;
    if (this.options.mode === "dtf_pro") {
      this.renderDtfPro(outputCanvas);
    } else if (this.options.mode === "knockout") {
      this.renderKnockout(outputCanvas);
    } else {
      this.renderDots(outputCanvas);
    }
  }
}

/* ================= INYECCIÓN REAL DE METADATOS 300 DPI EN EL PNG ================= */
window.addDpiToPng = async function(blob, dpi = 300) {
  function crc32(bytes) {
    if (!crc32.table) {
      const table = [];
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        table[n] = c >>> 0;
      }
      crc32.table = table;
    }
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) crc = crc32.table[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function writeUint32BE(arr, offset, value) {
    arr[offset] = (value >>> 24) & 0xFF;
    arr[offset + 1] = (value >>> 16) & 0xFF;
    arr[offset + 2] = (value >>> 8) & 0xFF;
    arr[offset + 3] = value & 0xFF;
  }
  function readUint32BE(buf, offset) {
    return ((buf[offset] << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]) >>> 0;
  }
  function parsePngChunks(buf) {
    let offset = 8;
    const chunks = [];
    while (offset < buf.length) {
      const len = readUint32BE(buf, offset);
      const type = String.fromCharCode(buf[offset + 4], buf[offset + 5], buf[offset + 6], buf[offset + 7]);
      const totalLen = 4 + 4 + len + 4;
      chunks.push({ type, start: offset, length: totalLen });
      offset += totalLen;
      if (type === "IEND") break;
    }
    return chunks;
  }
  function buildPhysChunk(targetDpi) {
    const pxPerMeter = Math.round(targetDpi / 0.0254);
    const typeAndData = new Uint8Array(13);
    typeAndData.set([0x70, 0x48, 0x59, 0x73], 0); // "pHYs"
    writeUint32BE(typeAndData, 4, pxPerMeter);
    writeUint32BE(typeAndData, 8, pxPerMeter);
    typeAndData[12] = 1; // metros
    const crc = crc32(typeAndData);
    const chunk = new Uint8Array(21);
    writeUint32BE(chunk, 0, 9);
    chunk.set(typeAndData, 4);
    writeUint32BE(chunk, 17, crc);
    return chunk;
  }

  const buf = new Uint8Array(await blob.arrayBuffer());
  const chunks = parsePngChunks(buf);
  const ihdr = chunks.find(c => c.type === "IHDR");
  const existingPhys = chunks.find(c => c.type === "pHYs");
  const chunk = buildPhysChunk(dpi);

  const insertPos = existingPhys ? existingPhys.start : (ihdr.start + ihdr.length);
  const removeLen = existingPhys ? existingPhys.length : 0;

  const before = buf.subarray(0, insertPos);
  const after = buf.subarray(insertPos + removeLen);
  const out = new Uint8Array(before.length + chunk.length + after.length);
  out.set(before, 0);
  out.set(chunk, before.length);
  out.set(after, before.length + chunk.length);
  return new Blob([out], { type: "image/png" });
};

window.HalftoneEngine = HalftoneEngine;
