import express from "express";

import ApacheService from "../model/Apachedata.js";
import ActivityLog from "../model/Log.js";
import { isApacheRunning } from "../service/apachemonitor.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawn } from "child_process";

const router = express.Router();


router.get("/apache", async (req, res) => {
  const running = await isApacheRunning();
  const apacheData = await ApacheService.findOne({ service: "apache" });

  res.json({
    status: running ? "running" : "down",
    port: 80,
    restartCount: apacheData?.restartCount || 0,
    lastRestartAt: apacheData?.lastRestartAt || null
  });
});


router.get("/logs", async (req, res) => {
  const logs = await ActivityLog.find()
    .sort({ createdAt: -1 })
    .limit(100);

  res.json(logs.reverse()); // oldest → newest
});



const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKERS_STATUS_FILE = path.join(__dirname, "../workers/worker-status.json");
const MASTER_SCRIPT = path.join(__dirname, "../workers/master.js");

// Keep track of the master process if spawned by this server instance
let masterProcess = null;

// Helper to check if a PID is running
const isPidRunning = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return false;
  }
};

router.get("/workers", async (req, res) => {
  try {
    if (fs.existsSync(WORKERS_STATUS_FILE)) {
      const data = fs.readFileSync(WORKERS_STATUS_FILE, "utf-8");
      let status = JSON.parse(data);

      // Validate if processes are actually running
      status = status.map(worker => {
        if (worker.running) {
          worker.running = isPidRunning(worker.pid);
        }
        return worker;
      });

      res.json(status);
    } else {
      res.json([]);
    }
  } catch (err) {
    console.error("Error reading worker status:", err);
    res.status(500).json({ error: "Failed to read worker status" });
  }
});

router.post("/workers/start", (req, res) => {
 
  if (masterProcess && isPidRunning(masterProcess.pid)) {
    return res.status(400).json({ message: "Master process is already running." });
  }

  console.log("Starting master worker process...");

  try {
    
    // Adjust cwd to project root so inputs work correctly from src/workers/master.js context
    const projectRoot = path.join(__dirname, "../../");

    masterProcess = spawn("node", ["src/workers/master.js"], {
      cwd: projectRoot,
      detached: false, // Keep attached so we can control it easier from this dev server
      stdio: "ignore" // Ignore stdio to prevent messing up the main server log
    });

    masterProcess.on('error', (err) => {
      console.error('Failed to start master process:', err);
    });

    masterProcess.unref(); // Allow the parent to exit without waiting for the child

    res.json({ message: "Worker fleet started successfully", pid: masterProcess.pid });
  } catch (error) {
    console.error("Spawn error:", error);
    res.status(500).json({ error: "Failed to spawn worker process" });
  }
});

router.post("/workers/stop", (req, res) => {
  // We can try to kill via the handle we have
  if (masterProcess && isPidRunning(masterProcess.pid)) {
    try {
      process.kill(masterProcess.pid, 'SIGTERM'); // Send SIGTERM for graceful shutdown (as handled in master.js)
      masterProcess = null;
      return res.json({ message: "Worker shutdown signal sent." });
    } catch (err) {
      console.error("Kill error:", err);
      return res.status(500).json({ error: "Failed to stop worker process" });
    }
  }
  res.status(400).json({ message: "No active master process found to stop." });
});

export default router;
