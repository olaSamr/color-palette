# Color Palette From Any Photo

Drop any image, get its dominant colors extracted via k-means clustering. Pure client-side JS, no backend, no dependencies.

## How to Use

1. Open `index.html` in any modern browser (no server needed)
2. Drag and drop an image onto the drop zone (or click to browse)
3. Adjust the slider to extract 3-10 colors
4. Click any swatch to copy its hex code
5. Use the export buttons to get CSS variables or Tailwind config

## Features

- **Drag-and-drop** with visual feedback
- **K-means clustering** implemented from scratch (with k-means++ initialization)
- **Configurable** color count (3-10)
- **One-click copy** of individual hex codes
- **Export as CSS variables** or **Tailwind config**
- **Responsive** minimal UI
- **Fast** - downsamples large images before analysis

## Technical Notes

### K-Means Implementation

The clustering uses Lloyd's algorithm with k-means++ initialization:

- **k-means++** selects initial centroids by weighting random selection toward pixels that are far from already-chosen centroids. This avoids the classic problem of random init producing garbage clusters.
- **Convergence check** exits early when centroids stop moving (threshold of 1 unit in RGB space).
- **Empty cluster handling** reinitializes orphaned centroids with random pixels.
- Max 20 iterations, though it usually converges in 5-10.

### Image Downsampling

Large images (e.g., 4000x3000 DSLR photos) are downsampled to ~50,000 pixels before analysis. This is more than enough to capture color distribution while keeping things fast. The Canvas API handles the resize.

### Color Sorting

Extracted colors are sorted by perceived luminance using BT.709 coefficients (0.2126R + 0.7152G + 0.0722B), so the palette reads naturally from dark to light.

## Stack

- Vanilla HTML/CSS/JS
- Canvas API for pixel extraction
- No build step, no dependencies, no framework

## Browser Support

Works in any browser that supports:
- Canvas API (all modern browsers)
- Clipboard API (with fallback for older browsers)
- CSS Grid + custom properties
- ES6+ (arrow functions, destructuring, async/await)
