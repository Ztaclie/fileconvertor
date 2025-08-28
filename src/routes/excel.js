const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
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
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
      'application/vnd.ms-excel', // .xls
      'text/csv', // .csv
      'application/csv'
    ];
    
    const allowedExtensions = ['.xlsx', '.xls', '.csv'];
    const fileExtension = path.extname(file.originalname).toLowerCase();
    
    if (allowedMimes.includes(file.mimetype) || allowedExtensions.includes(fileExtension)) {
      cb(null, true);
    } else {
      cb(new Error('Only Excel (.xlsx, .xls) and CSV files are allowed'));
    }
  }
});

// Convert Excel to CSV
router.post('/to-csv', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload an Excel or CSV file'
      });
    }

    const filePath = req.file.path;
    const fileExtension = path.extname(req.file.originalname).toLowerCase();
    
    let workbook;
    let csvData;

    try {
      if (fileExtension === '.csv') {
        // If it's already a CSV, just read and return it
        const fileContent = await fs.readFile(filePath, 'utf8');
        csvData = fileContent;
      } else {
        // Read Excel file
        workbook = XLSX.readFile(filePath);
        
        // Get the first sheet
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        
        // Convert to CSV
        csvData = XLSX.utils.sheet_to_csv(worksheet, {
          FS: ',',
          RS: '\n',
          forceQuotes: true
        });
      }

      // Clean up uploaded file
      await fs.remove(filePath);

      // Set response headers for CSV download
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="converted.csv"');
      
      res.send(csvData);

    } catch (parseError) {
      // Clean up uploaded file on error
      await fs.remove(filePath);
      
      res.status(400).json({
        error: 'File parsing error',
        message: 'Unable to parse the uploaded file. Please ensure it is a valid Excel or CSV file.'
      });
    }

  } catch (error) {
    console.error('Excel to CSV conversion error:', error);
    res.status(500).json({
      error: 'Conversion failed',
      message: error.message
    });
  }
});

// Convert CSV to Excel
router.post('/from-csv', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload a CSV file'
      });
    }

    const filePath = req.file.path;
    let csvContent;

    try {
      // Read CSV file
      csvContent = await fs.readFile(filePath, 'utf8');
    } catch (readError) {
      await fs.remove(filePath);
      return res.status(400).json({
        error: 'File read error',
        message: 'Unable to read the uploaded CSV file'
      });
    }

    try {
      // Parse CSV and convert to Excel
      const worksheet = XLSX.utils.csv_to_sheet(csvContent, {
        FS: ',',
        RS: '\n'
      });

      // Create workbook with the worksheet
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');

      // Generate Excel file buffer
      const excelBuffer = XLSX.write(workbook, {
        type: 'buffer',
        bookType: 'xlsx',
        compression: true
      });

      // Clean up uploaded file
      await fs.remove(filePath);

      // Set response headers for Excel download
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="converted.xlsx"');
      res.setHeader('Content-Length', excelBuffer.length);
      
      res.send(excelBuffer);

    } catch (conversionError) {
      // Clean up uploaded file on error
      await fs.remove(filePath);
      
      res.status(400).json({
        error: 'CSV parsing error',
        message: 'Unable to parse the CSV file. Please ensure it is properly formatted.'
      });
    }

  } catch (error) {
    console.error('CSV to Excel conversion error:', error);
    res.status(500).json({
      error: 'Conversion failed',
      message: error.message
    });
  }
});

// Get Excel file info (sheets, columns, etc.)
router.post('/info', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload an Excel file'
      });
    }

    const filePath = req.file.path;
    const fileExtension = path.extname(req.file.originalname).toLowerCase();
    
    if (fileExtension === '.csv') {
      // For CSV files, read and analyze
      const csvContent = await fs.readFile(filePath, 'utf8');
      const lines = csvContent.split('\n').filter(line => line.trim());
      
      if (lines.length === 0) {
        await fs.remove(filePath);
        return res.status(400).json({
          error: 'Empty CSV file',
          message: 'The CSV file is empty'
        });
      }

      const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
      const rowCount = lines.length - 1;

      await fs.remove(filePath);

      res.json({
        success: true,
        fileType: 'CSV',
        sheets: [{
          name: 'Sheet1',
          rowCount: rowCount,
          columnCount: headers.length,
          columns: headers
        }]
      });

    } else {
      // For Excel files
      const workbook = XLSX.readFile(filePath);
      const sheets = workbook.SheetNames.map(sheetName => {
        const worksheet = workbook.Sheets[sheetName];
        const range = XLSX.utils.decode_range(worksheet['!ref'] || 'A1');
        
        return {
          name: sheetName,
          rowCount: range.e.r + 1,
          columnCount: range.e.c + 1,
          columns: XLSX.utils.sheet_to_json(worksheet, { header: 1 })[0] || []
        };
      });

      await fs.remove(filePath);

      res.json({
        success: true,
        fileType: 'Excel',
        sheets: sheets
      });
    }

  } catch (error) {
    console.error('File info error:', error);
    res.status(500).json({
      error: 'File analysis failed',
      message: error.message
    });
  }
});

module.exports = router;
