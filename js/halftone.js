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
      dotShape: "circle",
      dotSize: 4,
      spacing: 8,
      contrast: 100,
      angle: 45,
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
    this.options = {
      ...this.options,
      ...options
    };
  }

  clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  // Realza ligeramente la saturación para compensar el espacio vacío entre puntos
  enhanceColor(r, g, b, boost = 1.18) {
    const avg = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const nr = this.clamp(avg + (r - avg) * boost, 0, 255);
    const ng = this.clamp(avg + (g - avg) * boost, 0, 255);
    const nb = this.clamp(avg + (b - avg) * boost, 0, 255);
    return { r: nr, g: ng, b: nb };
  }

  sampleCell(centerX, centerY, cos, sin, spacing) {
    const data = this.imageData.data;
    const sampleSteps = Math.max(3, Math.min(5, Math.ceil(spacing / 3)));
    const half = spacing * 0.4;
    const step = (half * 2) / (sampleSteps - 1);

    let red = 0;
    let green = 0;
    let blue = 0;
    let alpha = 0;
    let totalWeight = 0;

    for (let row = 0; row < sampleSteps; row++) {
      for (let col = 0; col < sampleSteps; col++) {
        const localX = -half + col * step;
        const localY = -half + row * step;

        const sourceX = Math.round(centerX + localX * cos - localY * sin);
        const sourceY = Math.round(centerY + localX * sin + localY * cos);

        if (
          sourceX < 0 ||
          sourceX >= this.width ||
          sourceY < 0 ||
          sourceY >= this.height
        ) {
          continue;
        }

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

    if (totalWeight <= 0) {
      return null;
    }

    return {
      r: red / totalWeight,
      g: green / totalWeight,
      b: blue / totalWeight,
      a: this.clamp(alpha / (sampleSteps * sampleSteps), 0, 1)
    };
  }

  getCoverage(color) {
    // Luminosidad normalizada (0 = negro, 1 = blanco)
    const maxC = Math.max(color.r, color.g, color.b) / 255;
    const minC = Math.min(color.r, color.g, color.b) / 255;
    const luminance = (0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b) / 255;

    // Usamos un balance entre brillo y presencia de color (valor HSV)
    // Así los colores vivos como el rojo puro conservan puntos grandes y definidos
    let value = (maxC * 0.65) + (luminance * 0.35);

    const contrast = Number(this.options.contrast) / 100;
    value = ((value - 0.5) * contrast) + 0.5;
    value = this.clamp(value, 0, 1);

    // Si el usuario activa "Invertir", se comporta como serigrafía en papel blanco (oscuro = punto grande)
    if (this.options.invert) {
      return 1 - value;
    }

    // Por defecto (ideal DTF/fondo oscuro): lo vivo y luminoso tiene punto grande
    return value;
  }

  drawDot(ctx, x, y, coverage, spacing, dotSize) {
    if (coverage <= 0.03) return;

    // Permite un ligero solapamiento en zonas 100% sólidas para que no se pierda color
    const scaleFactor = dotSize / 4; 
    const maxDiameter = spacing * 1.12 * scaleFactor;
    const diameter = Math.min(spacing * 1.35, maxDiameter * Math.sqrt(coverage));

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
        // Diamante ligeramente más compacto en puntas para evitar el efecto "cuadros"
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

  render(outputCanvas) {
    if (!this.imageData) return;

    const spacing = Math.max(2, Number(this.options.spacing) || 8);
    const dotSize = Math.max(0.5, Number(this.options.dotSize) || 4);
    const angle = (Number(this.options.angle) || 0) * Math.PI / 180;

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const centerX = this.width / 2;
    const centerY = this.height / 2;

    const diagonal = Math.ceil(
      Math.sqrt(this.width * this.width + this.height * this.height)
    );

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

        if (
          sourceX < -spacing ||
          sourceX >= this.width + spacing ||
          sourceY < -spacing ||
          sourceY >= this.height + spacing
        ) {
          continue;
        }

        const color = this.sampleCell(sourceX, sourceY, cos, sin, spacing);
        if (!color || color.a <= 0.02) continue;

        const coverage = this.getCoverage(color);
        if (coverage <= 0.03) continue;

        // Realza el color para que no se vea opaco al rodearse de transparencia
        const vivid = this.enhanceColor(color.r, color.g, color.b, 1.22);

        ctx.globalAlpha = color.a;
        ctx.fillStyle = `rgb(${Math.round(vivid.r)}, ${Math.round(vivid.g)}, ${Math.round(vivid.b)})`;

        this.drawDot(ctx, x, y, coverage, spacing, dotSize);
      }
    }

    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  getImageDataURL(canvas) {
    return canvas.toDataURL("image/png");
  }
}

window.HalftoneEngine = HalftoneEngine;

