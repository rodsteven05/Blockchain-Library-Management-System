const sharp = require('sharp');
const path = require('path');

const inputPath = path.join(__dirname, '../public/logo.png');
const outputPath = path.join(__dirname, '../public/logo-smooth.png');

async function smoothLogo() {
  try {
    // Apply Gaussian blur for smooth edges, then resize with high quality
    await sharp(inputPath)
      // Resize to make edges smoother
      .resize(512, 512, {
        fit: 'inside',
        withoutEnlargement: true,
        kernel: 'lanczos3' // High quality resampling
      })
      // Apply slight blur then sharpen for smooth edges
      .blur(0.5)
      .sharpen({
        sigma: 0.5,
        flat: 1,
        jagged: 2
      })
      // Ensure smooth edges with flatten
      .flatten({ background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({
        quality: 100,
        compressionLevel: 9,
        adaptiveFiltering: false,
        force: true
      })
      .toFile(outputPath);

    console.log('✅ Logo smoothed successfully!');
    console.log('Output:', outputPath);
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

smoothLogo();
