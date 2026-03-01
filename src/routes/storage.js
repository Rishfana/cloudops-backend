import express from "express"
import { exec } from "child_process";
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url";
import CleanupStats from "../model/cleanUp.js";
import ActivityLog from "../model/Log.js";
import { getPolicy } from "../config/policy.js";

const router = express.Router()

// Default fallback values (if policy not set)
const DEFAULT_LIMIT_MB = 100;
const DEFAULT_MAX_DELETE = 10;

const BASE_STORAGE_PATH =
  process.platform === "win32"
    ? "C:/cloud1"
    : "/home/ubuntu/cloud1";

const XAMPP_PATH = BASE_STORAGE_PATH;
const CLEANUP_ROOT = BASE_STORAGE_PATH;

let cleanupRunning = false;

// Dynamic Policy Accessors
const getMaxSizeBytes = () => (getPolicy().storage.limit || DEFAULT_LIMIT_MB) * 1024 * 1024;
const getMaxDeleteFiles = () => getPolicy().storage.maxDeleteFiles || DEFAULT_MAX_DELETE;
const getBlockedExtensions = () => getPolicy().storage.blockedExtensions || [];


console.log(getPolicy(), "getPolicy");

const MIN_FILE_AGE_HOURS =24;

// Never delete these


function scanDir(dir, files = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      scanDir(fullPath, files);
    } else {
      const stat = fs.statSync(fullPath);
      files.push({
        path: fullPath,
        size: stat.size,
        mtime: stat.mtime
      });
    }
  }

  return files;
}





router.post("/cleanup", async (req, res) => {
  const today = new Date().toISOString().split("T")[0];

  try {
    if (cleanupRunning) {
      return res.status(429).json({ message: "Cleanup already running" });
    }

    cleanupRunning = true;

    const files = scanDir(CLEANUP_ROOT);
    let totalSize = files.reduce((sum, f) => sum + f.size, 0);

    const cleanupStats = await CleanupStats.findOne({ date: today });
    const currentMaxSize = getMaxSizeBytes();

    // Nothing to clean
    if (totalSize <= currentMaxSize) {
      return res.json({
        deletedCount: cleanupStats?.deletedCount || 0,
        totalSize,
        message: "No cleanup needed"
      });
    }

    // Oldest first
    const sortedFiles = files.sort(
      (a, b) => new Date(a.mtime) - new Date(b.mtime)
    );

    const deleted = [];
    let deletedBytes = 0;
    let deletedCount = 0;
    const currentMaxDelete = getMaxDeleteFiles();
    const currentBlocked = getBlockedExtensions();
    // const currentMaxSize = getMaxSizeBytes();

    for (const file of sortedFiles) {
      if (totalSize <= currentMaxSize) break;
      if (deletedCount >= currentMaxDelete) break;

      const ext = path.extname(file.path).toLowerCase();

      if (currentBlocked.includes(ext)) continue;

      const ageHours =
        (Date.now() - new Date(file.mtime).getTime()) / (1000 * 60 * 60);

      if (ageHours < MIN_FILE_AGE_HOURS) continue;

      try {
        fs.unlinkSync(file.path);

        totalSize -= file.size;
        deletedBytes += file.size;
        deletedCount++;

        console.log("Deleted:", deletedBytes);

        deleted.push({
          path: file.path,
          size: file.size
        });
        console.log("Deleted file:", deleted);

      } catch (err) {
        console.warn("Failed to delete:", file.path, err.message);
      }
    }

    await CleanupStats.findOneAndUpdate(
      { date: today },
      {
        $inc: {
          deletedCount,
          deletedBytes
        },
        $push: {
          files: { $each: deleted }
        }
      },
      { upsert: true, new: true }
    );

    if (deletedCount > 0) {
      await ActivityLog.create({
        source: "storage",
        level: "info",
        message: `Cleanup finished. Deleted ${deletedCount} files`
      });
    }

    res.json({
      message: "Cleanup completed",
      remainingSize: totalSize,
      deletedCount,
      deletedBytes
    });

  } catch (err) {
    console.error("Cleanup failed:", err);

    await ActivityLog.create({
      source: "storage",
      level: "error",
      message: "Cleanup failed: " + err.message
    });

    res.status(500).json({ message: "Cleanup failed" });
  } finally {
    cleanupRunning = false;
  }
});




router.get("/status", (req, res) => {
  try {
    const files = scanDir(XAMPP_PATH);

    const grouped = {};
    let totalSize = 0;

    for (const file of files) {
      const relativePath = path.relative(XAMPP_PATH, file.path);
      const rootFolder = relativePath.split(path.sep)[0] || "root";

      if (!grouped[rootFolder]) {
        grouped[rootFolder] = {
          totalSize: 0,
          files: [],
        };
      }

      grouped[rootFolder].files.push(file);
      grouped[rootFolder].totalSize += file.size;
      totalSize += file.size;
    }

    // console.log(totalSize);

    res.json({
      totalSize,
      grouped,
    });

  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to read storage" });
  }
});



router.delete("/delete", (req, res) => {
  try {
    const { filePath } = req.body
    if (!filePath) {
      return res.status(400).json({ message: "filePath required" })
    }

    const resolvedPath = path.resolve(filePath)

    // SECURITY CHECK
    if (!resolvedPath.startsWith(path.resolve(XAMPP_PATH))) {
      return res.status(403).json({ message: "Unauthorized file access" })
    }

    if (!fs.existsSync(resolvedPath)) {
      return res.status(404).json({ message: "File not found" })
    }

    fs.unlinkSync(resolvedPath)

    return res.status(200).json({ message: "File deleted successfully" })
  } catch (err) {
    console.error(err)
    return res.status(500).json({ message: "Failed to delete file" })
  }
})

export default router
