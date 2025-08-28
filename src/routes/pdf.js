const express = require('express');
const multer = require('multer');
const { PDFDocument } = require('pdf-lib');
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
    files: 10 // Allow up to 10 PDF files for merging
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  }
});

// Merge multiple PDFs
router.post('/merge', upload.array('files', 10), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        error: 'No files uploaded',
        message: 'Please upload at least one PDF file'
      });
    }

    if (req.files.length < 2) {
      // Clean up uploaded files
      for (const file of req.files) {
        await fs.remove(file.path).catch(console.error);
      }
      
      return res.status(400).json({
        error: 'Insufficient files',
        message: 'Please upload at least 2 PDF files to merge'
      });
    }

    const uploadedFiles = req.files;
    const filePaths = uploadedFiles.map(file => file.path);

    try {
      // Create a new PDF document
      const mergedPdf = await PDFDocument.create();
      
      // Process each PDF file
      for (let i = 0; i < filePaths.length; i++) {
        const filePath = filePaths[i];
        const fileBuffer = await fs.readFile(filePath);
        
        try {
          // Load the PDF document
          const pdf = await PDFDocument.load(fileBuffer);
          
          // Get all pages from the PDF
          const pageIndices = pdf.getPageIndices();
          
          // Copy all pages to the merged document
          const copiedPages = await mergedPdf.copyPages(pdf, pageIndices);
          copiedPages.forEach((page) => mergedPdf.addPage(page));
          
        } catch (pdfError) {
          console.error(`Error processing PDF ${i + 1}:`, pdfError);
          // Continue with other files if one fails
        }
      }

      // Generate the merged PDF
      const mergedPdfBytes = await mergedPdf.save();

      // Clean up uploaded files
      for (const filePath of filePaths) {
        await fs.remove(filePath).catch(console.error);
      }

      // Set response headers for PDF download
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="merged.pdf"');
      res.setHeader('Content-Length', mergedPdfBytes.length);
      
      res.send(Buffer.from(mergedPdfBytes));

    } catch (mergeError) {
      // Clean up uploaded files on error
      for (const filePath of filePaths) {
        await fs.remove(filePath).catch(console.error);
      }
      
      throw mergeError;
    }

  } catch (error) {
    console.error('PDF merge error:', error);
    
    // Clean up uploaded files on error
    if (req.files) {
      for (const file of req.files) {
        await fs.remove(file.path).catch(console.error);
      }
    }
    
    res.status(500).json({
      error: 'PDF merge failed',
      message: error.message
    });
  }
});

// Get PDF info
router.post('/info', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload a PDF file'
      });
    }

    const filePath = req.file.path;
    const fileBuffer = await fs.readFile(filePath);

    try {
      // Load the PDF document
      const pdf = await PDFDocument.load(fileBuffer);
      
      // Get PDF information
      const pageCount = pdf.getPageCount();
      const pages = [];
      
      for (let i = 0; i < pageCount; i++) {
        const page = pdf.getPage(i);
        const { width, height } = page.getSize();
        pages.push({
          pageNumber: i + 1,
          width: Math.round(width),
          height: Math.round(height)
        });
      }

      // Clean up uploaded file
      await fs.remove(filePath);

      res.json({
        success: true,
        originalName: req.file.originalname,
        size: req.file.size,
        pageCount: pageCount,
        pages: pages,
        title: pdf.getTitle() || 'Untitled',
        author: pdf.getAuthor() || 'Unknown',
        subject: pdf.getSubject() || 'No subject',
        creator: pdf.getCreator() || 'Unknown',
        producer: pdf.getProducer() || 'Unknown',
        creationDate: pdf.getCreationDate() || 'Unknown',
        modificationDate: pdf.getModificationDate() || 'Unknown'
      });

    } catch (pdfError) {
      // Clean up uploaded file on error
      await fs.remove(filePath);
      
      res.status(400).json({
        error: 'Invalid PDF',
        message: 'The uploaded file is not a valid PDF'
      });
    }

  } catch (error) {
    console.error('PDF info error:', error);
    
    // Clean up uploaded file on error
    if (req.file) {
      await fs.remove(req.file.path).catch(console.error);
    }
    
    res.status(500).json({
      error: 'PDF analysis failed',
      message: error.message
    });
  }
});

// Extract specific pages from PDF
router.post('/extract', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload a PDF file'
      });
    }

    const { pages } = req.body;
    
    if (!pages) {
      await fs.remove(req.file.path);
      return res.status(400).json({
        error: 'Missing pages parameter',
        message: 'Please specify which pages to extract (e.g., "1,3,5" or "2-4")'
      });
    }

    const filePath = req.file.path;
    const fileBuffer = await fs.readFile(filePath);

    try {
      // Load the PDF document
      const sourcePdf = await PDFDocument.load(fileBuffer);
      const totalPages = sourcePdf.getPageCount();
      
      // Parse pages parameter
      const pageNumbers = parsePageRange(pages, totalPages);
      
      if (pageNumbers.length === 0) {
        await fs.remove(filePath);
        return res.status(400).json({
          error: 'Invalid page range',
          message: 'No valid pages specified'
        });
      }

      // Create a new PDF with selected pages
      const extractedPdf = await PDFDocument.create();
      
      for (const pageNum of pageNumbers) {
        const pageIndex = pageNum - 1;
        const [copiedPage] = await extractedPdf.copyPages(sourcePdf, [pageIndex]);
        extractedPdf.addPage(copiedPage);
      }

      // Generate the extracted PDF
      const extractedPdfBytes = await extractedPdf.save();

      // Clean up uploaded file
      await fs.remove(filePath);

      // Set response headers for PDF download
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="extracted.pdf"');
      res.setHeader('Content-Length', extractedPdfBytes.length);
      
      res.send(Buffer.from(extractedPdfBytes));

    } catch (pdfError) {
      // Clean up uploaded file on error
      await fs.remove(filePath);
      
      res.status(400).json({
        error: 'PDF processing error',
        message: 'Unable to process the PDF file'
      });
    }

  } catch (error) {
    console.error('PDF extract error:', error);
    
    // Clean up uploaded file on error
    if (req.file) {
      await fs.remove(req.file.path).catch(console.error);
    }
    
    res.status(500).json({
      error: 'PDF extraction failed',
      message: error.message
    });
  }
});

// Helper function to parse page range
function parsePageRange(pagesStr, totalPages) {
  const pages = [];
  const parts = pagesStr.split(',');
  
  for (const part of parts) {
    if (part.includes('-')) {
      // Range (e.g., "2-4")
      const [start, end] = part.split('-').map(Number);
      if (!isNaN(start) && !isNaN(end) && start <= end && start > 0 && end <= totalPages) {
        for (let i = start; i <= end; i++) {
          if (!pages.includes(i)) pages.push(i);
        }
      }
    } else {
      // Single page
      const pageNum = Number(part);
      if (!isNaN(pageNum) && pageNum > 0 && pageNum <= totalPages && !pages.includes(pageNum)) {
        pages.push(pageNum);
      }
    }
  }
  
  return pages.sort((a, b) => a - b);
}

module.exports = router;
