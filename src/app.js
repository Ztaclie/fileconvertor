const express = require('express');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const path = require('path');
const fs = require('fs-extra');

// Import route handlers
const csvRoutes = require('./routes/csv');
const excelRoutes = require('./routes/excel');
const imageRoutes = require('./routes/image');
const pdfRoutes = require('./routes/pdf');

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "blob:"],
    },
  },
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// CORS
app.use(cors({
  origin: process.env.NODE_ENV === 'production' ? false : true,
  credentials: true
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static files
app.use(express.static(path.join(__dirname, '../public')));

// Ensure upload directory exists
const uploadDir = process.env.UPLOAD_DIR || path.join(__dirname, '../data/tmp');
fs.ensureDirSync(uploadDir);

// Routes
app.use('/api/csv', csvRoutes);
app.use('/api/excel', excelRoutes);
app.use('/api/image', imageRoutes);
app.use('/api/pdf', pdfRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    uploadDir: uploadDir
  });
});

// API info endpoint
app.get('/api', (req, res) => {
  res.json({
    name: 'File Converter API',
    version: '1.0.0',
    endpoints: {
      csv: {
        'POST /api/csv/to-json': 'Convert CSV to JSON',
        'POST /api/csv/from-json': 'Convert JSON to CSV'
      },
      excel: {
        'POST /api/excel/to-csv': 'Convert Excel to CSV',
        'POST /api/excel/from-csv': 'Convert CSV to Excel'
      },
      image: {
        'POST /api/image/resize': 'Resize image',
        'POST /api/image/compress': 'Compress image',
        'POST /api/image/convert': 'Convert image format'
      },
      pdf: {
        'POST /api/pdf/merge': 'Merge multiple PDFs'
      }
    },
    limits: {
      maxFileSize: process.env.MAX_FILE_SIZE || '10MB',
      supportedFormats: {
        csv: ['csv', 'json'],
        excel: ['xlsx', 'xls', 'csv'],
        image: ['png', 'jpg', 'jpeg', 'webp'],
        pdf: ['pdf']
      }
    }
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      error: 'File too large',
      message: 'The uploaded file exceeds the maximum allowed size'
    });
  }
  
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return res.status(400).json({
      error: 'Unexpected file field',
      message: 'Please use the correct file field name'
    });
  }
  
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'production' ? 'Something went wrong' : err.message
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    message: 'The requested endpoint does not exist'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`File Converter API running on port ${PORT}`);
  console.log(`Upload directory: ${uploadDir}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
