# File Converter API

A simple, secure, and efficient file conversion service built with Node.js and Express.

## Features

### File Conversions
- **CSV ↔ JSON**: Bidirectional conversion with proper data handling
- **Excel ↔ CSV**: Convert between Excel (.xlsx, .xls) and CSV formats
- **Image Processing**: Resize, compress, and convert between formats (PNG, JPG, WebP)
- **PDF Operations**: Merge multiple PDFs, extract pages, get file info

### Security & Performance
- Rate limiting (100 requests per 15 minutes per IP)
- File size limits (configurable, default 10MB)
- Automatic temporary file cleanup
- Helmet security headers
- CORS protection
- Input validation and sanitization

## Tech Stack

- **Backend**: Node.js + Express
- **File Upload**: Multer
- **File Processing**:
  - CSV: `csv-parse`, `csv-stringify`
  - Excel: `xlsx`
  - Images: `sharp`
  - PDF: `pdf-lib`
- **Security**: `helmet`, `express-rate-limit`
- **Storage**: Local filesystem with auto-cleanup
- **Containerization**: Docker + Docker Compose

## Quick Start

### Prerequisites
- Node.js 18+ or Docker
- Git

### Option 1: Local Development

1. **Clone and install dependencies**
   ```bash
   git clone <your-repo>
   cd fileconvertor
   npm install
   ```

2. **Create data directories**
   ```bash
   mkdir -p data/tmp logs
   ```

3. **Start the server**
   ```bash
   npm run dev
   ```

4. **Test the API**
   ```bash
   curl http://localhost:3000/health
   ```

### Option 2: Docker Deployment

1. **Build and run with Docker Compose**
   ```bash
   docker-compose up -d
   ```

2. **Check status**
   ```bash
   docker-compose ps
   docker-compose logs file-converter
   ```

3. **Test the API**
   ```bash
   curl http://localhost:3000/health
   ```

## API Endpoints

### Health Check
```
GET /health
```

### API Information
```
GET /api
```

### CSV Operations
```
POST /api/csv/to-json     # Convert CSV to JSON
POST /api/csv/from-json   # Convert JSON to CSV
```

### Excel Operations
```
POST /api/excel/to-csv    # Convert Excel to CSV
POST /api/excel/from-csv  # Convert CSV to Excel
POST /api/excel/info      # Get file information
```

### Image Operations
```
POST /api/image/resize     # Resize image
POST /api/image/compress   # Compress image
POST /api/image/convert    # Convert image format
POST /api/image/info       # Get image metadata
```

### PDF Operations
```
POST /api/pdf/merge        # Merge multiple PDFs
POST /api/pdf/info         # Get PDF information
POST /api/pdf/extract      # Extract specific pages
```

## Usage Examples

### Convert CSV to JSON
```bash
curl -X POST -F "file=@data.csv" http://localhost:3000/api/csv/to-json
```

### Resize Image
```bash
curl -X POST \
  -F "file=@image.jpg" \
  -F "width=800" \
  -F "height=600" \
  -F "quality=85" \
  http://localhost:3000/api/image/resize
```

### Merge PDFs
```bash
curl -X POST \
  -F "files=@doc1.pdf" \
  -F "files=@doc2.pdf" \
  http://localhost:3000/api/pdf/merge
```

## Configuration

### Environment Variables
```bash
NODE_ENV=production          # Environment (development/production)
PORT=3000                    # Server port
MAX_FILE_SIZE=10485760       # Max file size in bytes (default: 10MB)
UPLOAD_DIR=/data/tmp        # Upload directory path
CLEANUP_INTERVAL=3600000    # Cleanup interval in ms (default: 1 hour)
```

### Docker Environment
The Docker setup includes:
- Volume mounts for persistent data
- Health checks
- Non-root user for security
- Automatic dependency installation

## File Cleanup

The service automatically cleans up temporary files:
- Files older than 30 minutes are removed
- Cleanup runs every hour (configurable)
- Manual cleanup available via utility functions

## Security Features

- **Rate Limiting**: 100 requests per 15 minutes per IP
- **File Validation**: MIME type and extension checking
- **Size Limits**: Configurable maximum file sizes
- **Security Headers**: Helmet.js for protection
- **Input Sanitization**: File name sanitization and validation

## Monitoring

### Health Check
```bash
curl http://localhost:3000/health
```

### Docker Health
```bash
docker inspect --format='{{.State.Health.Status}}' file-converter-app
```

## Troubleshooting

### Common Issues

1. **Port already in use**
   ```bash
   # Change port in .env or docker-compose.yml
   PORT=3001
   ```

2. **Permission denied**
   ```bash
   # Ensure data directories exist and are writable
   mkdir -p data/tmp logs
   chmod 755 data logs
   ```

3. **Docker build fails**
   ```bash
   # Clean and rebuild
   docker-compose down
   docker system prune -f
   docker-compose up --build
   ```

### Logs
```bash
# Application logs
docker-compose logs file-converter

# Follow logs in real-time
docker-compose logs -f file-converter
```

## Development

### Running Tests
```bash
npm test
```

### Code Quality
```bash
npm run lint
```

### Adding New Converters
1. Create route file in `src/routes/`
2. Add to main app in `src/app.js`
3. Update API documentation

## License

MIT License - see LICENSE file for details.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## Support

For issues and questions:
- Check the troubleshooting section
- Review the logs
- Open an issue on GitHub
