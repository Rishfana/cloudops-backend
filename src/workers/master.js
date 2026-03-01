import { spawn } from "child_process";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Current folder (where master.js and workers live)
const WORKERS_DIR = __dirname;
const STATUS_FILE = path.join(WORKERS_DIR, "worker-status.json");
const workerFiles = ["worker1.js", "worker2.js", "worker3.js"];

export const workers = new Map();

// Initialize/Clear status file on startup
saveStatus();

workerFiles.forEach((file) => {
  startWorker(file);
});

function startWorker(file) {
  const filePath = path.join(WORKERS_DIR, file);
  const proc = spawn("node", [filePath], { stdio: "inherit" });

  workers.set(file, proc);

  console.log(`Started ${file} | PID ${proc.pid}`);
  saveStatus();

  proc.on("exit", () => {
    console.log(`${file} crashed. Restarting...`);
    workers.delete(file); // Remove temporarily so status shows down if needed, though we restart immediately
    startWorker(file);
  });
}

function getWorkersStatus() {
  const result = [];

  for (const [name, proc] of workers.entries()) {
    result.push({
      name,
      pid: proc.pid,
      running: proc.exitCode === null && !proc.killed,
    });
  }

  return result;
}

function saveStatus() {
  const status = getWorkersStatus();
  try {
    fs.writeFileSync(STATUS_FILE, JSON.stringify(status, null, 2));
  } catch (err) {
    console.error("Failed to write worker status:", err);
  }
}

// Handle graceful exit
const exitHandler = () => {
  console.log("Master process exiting. Cleaning up workers...");

  for (const [name, proc] of workers.entries()) {
    proc.kill(); // Ensure child processes are killed
  }
  workers.clear();
  saveStatus(); // Save empty/stopped status
  process.exit();
};

process.on("SIGINT", exitHandler);
process.on("SIGTERM", exitHandler);
