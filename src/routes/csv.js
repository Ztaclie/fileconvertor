const express = require('express');
const multer = require('multer');
const { parse } = require('csv-parse');
const { stringify } = require('csv-stringify');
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
    if (file.mimetype === 'text/csv' || file.originalname.endsWith('.csv')) {
      cb(null, true);
    } else {
      cb(new Error('Only CSV files are allowed'));
    }
  }
});

// Convert CSV to JSON
router.post('/to-json', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload a CSV file'
      });
    }

    const filePath = req.file.path;
    const results = [];

    // Parse CSV file
    const parser = parse({
      columns: true,
      skip_empty_lines: true,
      trim: true
    });

    const stream = fs.createReadStream(filePath);
    
    stream.pipe(parser)
      .on('data', (data) => {
        results.push(data);
      })
      .on('end', async () => {
        try {
          // Clean up uploaded file
          await fs.remove(filePath);
          
          res.json({
            success: true,
            message: 'CSV converted to JSON successfully',
            data: results,
            rowCount: results.length,
            columns: results.length > 0 ? Object.keys(results[0]) : []
          });
        } catch (cleanupError) {
          console.error('Error cleaning up file:', cleanupError);
          res.json({
            success: true,
            message: 'CSV converted to JSON successfully',
            data: results,
            rowCount: results.length,
            columns: results.length > 0 ? Object.keys(results[0]) : [],
            warning: 'File cleanup failed'
          });
        }
      })
      .on('error', (error) => {
        // Clean up uploaded file on error
        fs.remove(filePath).catch(console.error);
        
        res.status(500).json({
          error: 'CSV parsing error',
          message: error.message
        });
      });

  } catch (error) {
    console.error('CSV to JSON conversion error:', error);
    res.status(500).json({
      error: 'Conversion failed',
      message: error.message
    });
  }
});

// Convert JSON to CSV
router.post('/from-json', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload a JSON file'
      });
    }

    const filePath = req.file.path;
    let jsonData;

    try {
      const fileContent = await fs.readFile(filePath, 'utf8');
      jsonData = JSON.parse(fileContent);
    } catch (parseError) {
      await fs.remove(filePath);
      return res.status(400).json({
        error: 'Invalid JSON',
        message: 'The uploaded file is not valid JSON'
      });
    }

    if (!Array.isArray(jsonData)) {
      await fs.remove(filePath);
      return res.status(400).json({
        error: 'Invalid JSON structure',
        message: 'JSON must be an array of objects'
      });
    }

    if (jsonData.length === 0) {
      await fs.remove(filePath);
      return res.status(400).json({
        error: 'Empty JSON array',
        message: 'JSON array cannot be empty'
      });
    }

    // Convert to CSV
    stringify(jsonData, { header: true }, async (err, csvString) => {
      try {
        // Clean up uploaded file
        await fs.remove(filePath);
        
        if (err) {
          throw err;
        }

        // Set response headers for CSV download
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="converted.csv"');
        
        res.send(csvString);
      } catch (cleanupError) {
        console.error('Error cleaning up file:', cleanupError);
        // Still send the CSV even if cleanup fails
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="converted.csv"');
        res.send(csvString);
      }
    });

  } catch (error) {
    console.error('JSON to CSV conversion error:', error);
    res.status(500).json({
      error: 'Conversion failed',
      message: error.message
    });
  }
});

module.exports = router;
