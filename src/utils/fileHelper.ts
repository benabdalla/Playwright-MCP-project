import fs from 'fs';
import path from 'path';
import logger from './logger';

class FileHelper {
  private dataDir = path.join(process.cwd(), 'src', 'data');

  ensureDataDir(): void {
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
      logger.info(`Created data directory: ${this.dataDir}`);
    }
  }

  writeJSON(fileName: string, data: any): void {
    try {
      this.ensureDataDir();
      const filePath = path.join(this.dataDir, fileName);
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
      logger.info(`Successfully wrote data to: ${filePath}`);
    } catch (error) {
      logger.error(`Error writing JSON file: ${error}`);
      throw error;
    }
  }

  readJSON(fileName: string): any {
    try {
      const filePath = path.join(this.dataDir, fileName);
      if (!fs.existsSync(filePath)) {
        logger.warn(`File not found: ${filePath}`);
        return null;
      }
      const data = fs.readFileSync(filePath, 'utf-8');
      logger.info(`Successfully read data from: ${filePath}`);
      return JSON.parse(data);
    } catch (error) {
      logger.error(`Error reading JSON file: ${error}`);
      throw error;
    }
  }

  appendJSON(fileName: string, newData: any): void {
    try {
      let existingData = this.readJSON(fileName) || [];
      if (!Array.isArray(existingData)) {
        existingData = [existingData];
      }
      existingData.push(newData);
      this.writeJSON(fileName, existingData);
    } catch (error) {
      logger.error(`Error appending to JSON file: ${error}`);
      throw error;
    }
  }
}

export default new FileHelper();