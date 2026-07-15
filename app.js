// ============================================
// Color Palette From Any Photo
// Pure JS k-means clustering on canvas pixels
// No dependencies, no backend, just vibes
// ============================================

(() => {
  'use strict';

  // DOM refs - grab everything we need upfront
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const colorCountSlider = document.getElementById('color-count');
  const colorCountDisplay = document.getElementById('color-count-display');
  const results = document.getElementById('results');
  const previewImg = document.getElementById('preview-img');
  const paletteContainer = document.getElementById('palette');
  const canvas = document.getElementById('analysis-canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const exportCssBtn = document.getElementById('export-css');
  const exportTailwindBtn = document.getElementById('export-tailwind');
  const toast = document.getElementById('toast');

  // State
  let currentColors = [];
  let currentImageData = null;

  // ==========================================
  // Drag & Drop + File Input
  // ==========================================

  // Click the zone to open file picker
  dropZone.addEventListener('click', () => fileInput.click());

  // File input change
  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
  });

  // Drag events - the classic quadfecta
  ['dragenter', 'dragover'].forEach(evt => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.add('dragover');
    });
  });

  ['dragleave', 'drop'].forEach(evt => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
    });
  });

  dropZone.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) {
      handleFile(file);
    }
  });

  // Slider updates
  colorCountSlider.addEventListener('input', (e) => {
    colorCountDisplay.textContent = e.target.value;
    // Re-run if we already have image data loaded
    if (currentImageData) {
      runExtraction(currentImageData, parseInt(e.target.value));
    }
  });

  // ==========================================
  // File Handling
  // ==========================================

  function handleFile(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        // Show preview
        previewImg.src = e.target.result;
        results.classList.remove('hidden');

        // Get pixel data (downsampled for perf)
        currentImageData = getPixelData(img);
        const k = parseInt(colorCountSlider.value);
        runExtraction(currentImageData, k);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  // ==========================================
  // Canvas Pixel Extraction
  // Downsample large images so we don't choke
  // on a 4000x3000 photo from someone's DSLR
  // ==========================================

  const MAX_ANALYSIS_PIXELS = 50000; // ~224x224, plenty for color analysis

  function getPixelData(img) {
    let { width, height } = img;

    // Downsample if the image is too large
    const totalPixels = width * height;
    if (totalPixels > MAX_ANALYSIS_PIXELS) {
      const scale = Math.sqrt(MAX_ANALYSIS_PIXELS / totalPixels);
      width = Math.floor(width * scale);
      height = Math.floor(height * scale);
    }

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(img, 0, 0, width, height);

    const imageData = ctx.getImageData(0, 0, width, height);
    const pixels = [];

    // Extract RGB values, skip fully transparent pixels
    for (let i = 0; i < imageData.data.length; i += 4) {
      const a = imageData.data[i + 3];
      if (a < 128) continue; // skip transparent stuff

      pixels.push([
        imageData.data[i],     // R
        imageData.data[i + 1], // G
        imageData.data[i + 2]  // B
      ]);
    }

    return pixels;
  }

  // ==========================================
  // K-Means Clustering
  // The real meat of this thing. Standard Lloyd's
  // algorithm with k-means++ initialization for
  // better starting centroids.
  // ==========================================

  function runExtraction(pixels, k) {
    if (pixels.length === 0) return;

    // Run k-means
    const colors = kMeans(pixels, k, 20); // 20 iterations is usually enough

    // Sort by luminance (dark to light) for a nice presentation
    colors.sort((a, b) => luminance(a) - luminance(b));

    currentColors = colors;
    renderPalette(colors);
  }

  function kMeans(pixels, k, maxIterations) {
    // k-means++ initialization for smarter starting centroids
    let centroids = initCentroidsPlusPlus(pixels, k);

    for (let iter = 0; iter < maxIterations; iter++) {
      // Assignment step: bucket each pixel to nearest centroid
      const clusters = Array.from({ length: k }, () => []);

      for (const pixel of pixels) {
        let minDist = Infinity;
        let closest = 0;

        for (let c = 0; c < k; c++) {
          const d = distSquared(pixel, centroids[c]);
          if (d < minDist) {
            minDist = d;
            closest = c;
          }
        }
        clusters[closest].push(pixel);
      }

      // Update step: move centroids to cluster means
      const newCentroids = [];
      let converged = true;

      for (let c = 0; c < k; c++) {
        if (clusters[c].length === 0) {
          // Empty cluster - reinitialize with a random pixel
          newCentroids.push(pixels[Math.floor(Math.random() * pixels.length)].slice());
          converged = false;
          continue;
        }

        const mean = [0, 0, 0];
        for (const p of clusters[c]) {
          mean[0] += p[0];
          mean[1] += p[1];
          mean[2] += p[2];
        }
        const len = clusters[c].length;
        const newCentroid = [
          Math.round(mean[0] / len),
          Math.round(mean[1] / len),
          Math.round(mean[2] / len)
        ];

        // Check convergence (did this centroid actually move?)
        if (distSquared(newCentroid, centroids[c]) > 1) {
          converged = false;
        }
        newCentroids.push(newCentroid);
      }

      centroids = newCentroids;

      // Early exit if nothing moved
      if (converged) break;
    }

    return centroids;
  }

  // k-means++ init: pick first centroid randomly, then bias
  // subsequent picks toward points far from existing centroids.
  // Way better than random init for avoiding garbage clusters.
  function initCentroidsPlusPlus(pixels, k) {
    const centroids = [];

    // First centroid: random
    centroids.push(pixels[Math.floor(Math.random() * pixels.length)].slice());

    for (let i = 1; i < k; i++) {
      // Compute distance from each pixel to its nearest centroid
      const distances = new Float64Array(pixels.length);
      let totalDist = 0;

      for (let p = 0; p < pixels.length; p++) {
        let minDist = Infinity;
        for (const c of centroids) {
          const d = distSquared(pixels[p], c);
          if (d < minDist) minDist = d;
        }
        distances[p] = minDist;
        totalDist += minDist;
      }

      // Weighted random selection (probability proportional to distance^2)
      let threshold = Math.random() * totalDist;
      for (let p = 0; p < pixels.length; p++) {
        threshold -= distances[p];
        if (threshold <= 0) {
          centroids.push(pixels[p].slice());
          break;
        }
      }

      // Edge case: if we didn't pick one (floating point weirdness), grab the last
      if (centroids.length <= i) {
        centroids.push(pixels[pixels.length - 1].slice());
      }
    }

    return centroids;
  }

  // Squared euclidean distance in RGB space
  // No need for sqrt since we're just comparing relative distances
  function distSquared(a, b) {
    const dr = a[0] - b[0];
    const dg = a[1] - b[1];
    const db = a[2] - b[2];
    return dr * dr + dg * dg + db * db;
  }

  // Perceived luminance for sorting (BT.709 coefficients)
  function luminance(rgb) {
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  // ==========================================
  // Rendering the Palette
  // ==========================================

  function renderPalette(colors) {
    paletteContainer.innerHTML = '';

    for (const color of colors) {
      const hex = rgbToHex(color);

      const swatch = document.createElement('div');
      swatch.className = 'swatch';
      swatch.title = 'Click to copy';
      swatch.innerHTML = `
        <div class="swatch-color" style="background-color: ${hex}"></div>
        <span class="swatch-hex">${hex}</span>
      `;

      // Click to copy hex
      swatch.addEventListener('click', () => {
        copyToClipboard(hex);
        showToast(`Copied ${hex}`);
      });

      paletteContainer.appendChild(swatch);
    }
  }

  function rgbToHex([r, g, b]) {
    return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  }

  // ==========================================
  // Export Functions
  // ==========================================

  exportCssBtn.addEventListener('click', () => {
    if (!currentColors.length) return;

    const vars = currentColors.map((color, i) => {
      const hex = rgbToHex(color);
      return `  --color-${i + 1}: ${hex};`;
    }).join('\n');

    const css = `:root {\n${vars}\n}`;
    copyToClipboard(css);
    showToast('CSS variables copied!');
  });

  exportTailwindBtn.addEventListener('click', () => {
    if (!currentColors.length) return;

    const colorEntries = currentColors.map((color, i) => {
      const hex = rgbToHex(color);
      return `      'palette-${i + 1}': '${hex}',`;
    }).join('\n');

    const config = `// tailwind.config.js
module.exports = {
  theme: {
    extend: {
      colors: {
${colorEntries}
      },
    },
  },
}`;

    copyToClipboard(config);
    showToast('Tailwind config copied!');
  });

  // ==========================================
  // Utility: Clipboard + Toast
  // ==========================================

  async function copyToClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for older browsers or non-HTTPS contexts
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  }

  let toastTimeout;
  function showToast(message) {
    toast.textContent = message;
    toast.classList.add('visible');

    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toast.classList.remove('visible');
    }, 2000);
  }

})();
