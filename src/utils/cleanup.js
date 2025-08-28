const fs = require('fs-extra');
const path = require('path');

class FileCleanup {
  constructor(uploadDir, cleanupInterval = 3600000) { // Default: 1 hour
    this.uploadDir = uploadDir;
    this.cleanupInterval = cleanupInterval;
    this.isRunning = false;
  }

  start() {
    if (this.isRunning) {
      console.log('Cleanup service is already running');
      return;
    }

    this.isRunning = true;
    console.log(`Starting file cleanup service for directory: ${this.uploadDir}`);
    
    // Run cleanup immediately
    this.cleanup();
    
    // Schedule periodic cleanup
    this.intervalId = setInterval(() => {
      this.cleanup();
    }, this.cleanupInterval);
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.isRunning = false;
    console.log('File cleanup service stopped');
  }

  async cleanup() {
    try {
      if (!await fs.pathExists(this.uploadDir)) {
        return;
      }

      const files = await fs.readdir(this.uploadDir);
      const now = Date.now();
      const maxAge = 30 * 60 * 1000; // 30 minutes
      let cleanedCount = 0;

      for (const file of files) {
        const filePath = path.join(this.uploadDir, file);
        
        try {
          const stats = await fs.stat(filePath);
          
          // Remove files older than maxAge
          if (now - stats.mtime.getTime() > maxAge) {
            await fs.remove(filePath);
            cleanedCount++;
          }
        } catch (error) {
          console.error(`Error processing file ${file}:`, error);
          // Try to remove the file if we can't stat it
          try {
            await fs.remove(filePath);
            cleanedCount++;
          } catch (removeError) {
            console.error(`Failed to remove file ${file}:`, removeError);
          }
        }
      }

      if (cleanedCount > 0) {
        console.log(`Cleaned up ${cleanedCount} temporary files`);
      }
    } catch (error) {
      console.error('Error during file cleanup:', error);
    }
  }

  async forceCleanup() {
    try {
      if (!await fs.pathExists(this.uploadDir)) {
        return { success: true, message: 'Upload directory does not exist' };
      }

      const files = await fs.readdir(this.uploadDir);
      let cleanedCount = 0;

      for (const file of files) {
        const filePath = path.join(this.uploadDir, file);
        try {
          await fs.remove(filePath);
          cleanedCount++;
        } catch (error) {
          console.error(`Failed to remove file ${file}:`, error);
        }
      }

      return {
        success: true,
        message: `Force cleanup completed. Removed ${cleanedCount} files.`
      };
    } catch (error) {
      return {
        success: false,
        message: `Force cleanup failed: ${error.message}`
      };
    }
  }
}

module.exports = FileCleanup;
