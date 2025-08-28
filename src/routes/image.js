const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const fs = require('fs-extra');
const path = require('path');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '../../data/tmp');
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024, // 10MB default
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
      'image/bmp',
      'image/tiff'
    ];
    
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp', '.tiff'];
    const fileExtension = path.extname(file.originalname).toLowerCase();
    
    if (allowedMimes.includes(file.mimetype) || allowedExtensions.includes(fileExtension)) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (JPG, PNG, WebP, GIF, BMP, TIFF) are allowed'));
    }
  }
});

// Resize image
router.post('/resize', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload an image file'
      });
    }

    const { width, height, fit = 'cover', quality = 80 } = req.body;
    
    if (!width && !height) {
      await fs.remove(req.file.path);
      return res.status(400).json({
        error: 'Missing dimensions',
        message: 'Please provide either width or height (or both)'
      });
    }

    const filePath = req.file.path;
    const outputFormat = req.body.format || path.extname(req.file.originalname).substring(1);
    
    let sharpInstance = sharp(filePath);

    // Resize the image
    if (width && height) {
      sharpInstance = sharpInstance.resize(parseInt(width), parseInt(height), {
        fit: fit, // 'cover', 'contain', 'fill', 'inside', 'outside'
        position: 'center'
      });
    } else if (width) {
      sharpInstance = sharpInstance.resize(parseInt(width), null, {
        withoutEnlargement: true
      });
    } else if (height) {
      sharpInstance = sharpInstance.resize(null, parseInt(height), {
        withoutEnlargement: true
      });
    }

    // Set quality and format
    let outputBuffer;
    const mimeTypes = {
      'jpeg': 'image/jpeg',
      'jpg': 'image/jpeg',
      'png': 'image/png',
      'webp': 'image/webp'
    };

    switch (outputFormat.toLowerCase()) {
      case 'jpeg':
      case 'jpg':
        outputBuffer = await sharpInstance
          .jpeg({ quality: parseInt(quality) })
          .toBuffer();
        break;
      case 'png':
        outputBuffer = await sharpInstance
          .png({ quality: parseInt(quality) })
          .toBuffer();
        break;
      case 'webp':
        outputBuffer = await sharpInstance
          .webp({ quality: parseInt(quality) })
          .toBuffer();
        break;
      default:
        outputBuffer = await sharpInstance
          .jpeg({ quality: parseInt(quality) })
          .toBuffer();
        outputFormat = 'jpeg';
    }

    // Clean up uploaded file
    await fs.remove(filePath);

    // Set response headers
    res.setHeader('Content-Type', mimeTypes[outputFormat] || 'image/jpeg');
    res.setHeader('Content-Disposition', `attachment; filename="resized.${outputFormat}"`);
    res.setHeader('Content-Length', outputBuffer.length);
    
    res.send(outputBuffer);

  } catch (error) {
    console.error('Image resize error:', error);
    
    // Clean up uploaded file on error
    if (req.file) {
      await fs.remove(req.file.path).catch(console.error);
    }
    
    res.status(500).json({
      error: 'Image processing failed',
      message: error.message
    });
  }
});

// Compress image
router.post('/compress', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload an image file'
      });
    }

    const { quality = 60, format } = req.body;
    const filePath = req.file.path;
    const outputFormat = format || path.extname(req.file.originalname).substring(1);
    
    let sharpInstance = sharp(filePath);
    let outputBuffer;

    // Compress based on format
    switch (outputFormat.toLowerCase()) {
      case 'jpeg':
      case 'jpg':
        outputBuffer = await sharpInstance
          .jpeg({ 
            quality: parseInt(quality),
            progressive: true,
            mozjpeg: true
          })
          .toBuffer();
        break;
      case 'png':
        outputBuffer = await sharpInstance
          .png({ 
            quality: parseInt(quality),
            compressionLevel: 9,
            adaptiveFiltering: true
          })
          .toBuffer();
        break;
      case 'webp':
        outputBuffer = await sharpInstance
          .webp({ 
            quality: parseInt(quality),
            effort: 6
          })
          .toBuffer();
        break;
      default:
        outputBuffer = await sharpInstance
          .jpeg({ 
            quality: parseInt(quality),
            progressive: true,
            mozjpeg: true
          })
          .toBuffer();
    }

    // Clean up uploaded file
    await fs.remove(filePath);

    // Calculate compression ratio
    const originalSize = req.file.size;
    const compressedSize = outputBuffer.length;
    const compressionRatio = ((originalSize - compressedSize) / originalSize * 100).toFixed(2);

    // Set response headers
    const mimeTypes = {
      'jpeg': 'image/jpeg',
      'jpg': 'image/jpeg',
      'png': 'image/png',
      'webp': 'image/webp'
    };

    res.setHeader('Content-Type', mimeTypes[outputFormat] || 'image/jpeg');
    res.setHeader('Content-Disposition', `attachment; filename="compressed.${outputFormat}"`);
    res.setHeader('Content-Length', outputBuffer.length);
    
    res.send(outputBuffer);

  } catch (error) {
    console.error('Image compression error:', error);
    
    // Clean up uploaded file on error
    if (req.file) {
      await fs.remove(req.file.path).catch(console.error);
    }
    
    res.status(500).json({
      error: 'Image compression failed',
      message: error.message
    });
  }
});

// Convert image format
router.post('/convert', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload an image file'
      });
    }

    const { format, quality = 80 } = req.body;
    
    if (!format) {
      await fs.remove(req.file.path);
      return res.status(400).json({
        error: 'Missing format',
        message: 'Please specify the target format (jpeg, png, webp)'
      });
    }

    const filePath = req.file.path;
    const outputFormat = format.toLowerCase();
    
    if (!['jpeg', 'jpg', 'png', 'webp'].includes(outputFormat)) {
      await fs.remove(filePath);
      return res.status(400).json({
        error: 'Unsupported format',
        message: 'Supported formats: jpeg, png, webp'
      });
    }

    let sharpInstance = sharp(filePath);
    let outputBuffer;

    // Convert to specified format
    switch (outputFormat) {
      case 'jpeg':
      case 'jpg':
        outputBuffer = await sharpInstance
          .jpeg({ 
            quality: parseInt(quality),
            progressive: true
          })
          .toBuffer();
        break;
      case 'png':
        outputBuffer = await sharpInstance
          .png({ 
            quality: parseInt(quality)
          })
          .toBuffer();
        break;
      case 'webp':
        outputBuffer = await sharpInstance
          .webp({ 
            quality: parseInt(quality)
          })
          .toBuffer();
        break;
    }

    // Clean up uploaded file
    await fs.remove(filePath);

    // Set response headers
    const mimeTypes = {
      'jpeg': 'image/jpeg',
      'jpg': 'image/jpeg',
      'png': 'image/png',
      'webp': 'image/webp'
    };

    res.setHeader('Content-Type', mimeTypes[outputFormat]);
    res.setHeader('Content-Disposition', `attachment; filename="converted.${outputFormat}"`);
    res.setHeader('Content-Length', outputBuffer.length);
    
    res.send(outputBuffer);

  } catch (error) {
    console.error('Image conversion error:', error);
    
    // Clean up uploaded file on error
    if (req.file) {
      await fs.remove(req.file.path).catch(console.error);
    }
    
    res.status(500).json({
      error: 'Image conversion failed',
      message: error.message
    });
  }
});

// Get image info
router.post('/info', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload an image file'
      });
    }

    const filePath = req.file.path;
    const metadata = await sharp(filePath).metadata();

    // Clean up uploaded file
    await fs.remove(filePath);

    res.json({
      success: true,
      originalName: req.file.originalname,
      size: req.file.size,
      format: metadata.format,
      width: metadata.width,
      height: metadata.height,
      channels: metadata.channels,
      hasProfile: metadata.hasProfile,
      hasAlpha: metadata.hasAlpha,
      space: metadata.space,
      depth: metadata.depth,
      density: metadata.density,
      orientation: metadata.orientation,
      isOpaque: metadata.isOpaque
    });

  } catch (error) {
    console.error('Image info error:', error);
    
    // Clean up uploaded file on error
    if (req.file) {
      await fs.remove(req.file.path).catch(console.error);
    }
    
    res.status(500).json({
      error: 'Image analysis failed',
      message: error.message
    });
  }
});

module.exports = router;
