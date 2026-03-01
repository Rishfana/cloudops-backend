
import net from "net";
import { exec } from "child_process";
import ApacheService from "../model/Apachedata.js";
import ActivityLog from "../model/Log.js";



const APACHE_START_CMD =
  process.platform === "win32"
    ? `"C:\\xampp\\apache\\bin\\httpd.exe"`
    : "sudo systemctl start apache2";

let apacheStarting = false;
let lastRestartTime = 0;
let consecutiveFailures = 0;

const FAILURE_THRESHOLD = 3;        // require 3 failures
const MIN_RESTART_INTERVAL = 60_000; // 1 minute cooldown
const START_TIMEOUT = 15_000;       // 15 seconds

// Reliable TCP health check
function isApacheRunning() {
  return new Promise(resolve => {
    const socket = new net.Socket();

    socket.setTimeout(800);

    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });

    socket.once("error", () => resolve(false));
    socket.once("timeout", () => resolve(false));

    socket.connect(80, "127.0.0.1");
  });
}

async function recordApacheRestart() {
  await ApacheService.updateOne(
    { service: "apache" },
    {
      $inc: { restartCount: 1 },
      $set: { lastRestartAt: new Date() },
    },
    { upsert: true }
  );
}

async function startApacheSafe() {
  if (apacheStarting) return;

  apacheStarting = true;
  lastRestartTime = Date.now();

  console.log("Starting Apache...");

  exec(APACHE_START_CMD, (error, stdout, stderr) => {
  if (error) {
    console.error("Error starting Apache:", error.message);
  }
});

  const startTime = Date.now();

  const interval = setInterval(async () => {
    const running = await isApacheRunning();

    if (running) {
      clearInterval(interval);
      apacheStarting = false;
      consecutiveFailures = 0;

      await recordApacheRestart();

      await ActivityLog.create({
        source: "apache",
        level: "info",
        message: "Apache restarted successfully",
      });

      console.log("Apache confirmed running");
      return;
    }

    if (Date.now() - startTime > START_TIMEOUT) {
      clearInterval(interval);
      apacheStarting = false;

      await ActivityLog.create({
        source: "apache",
        level: "error",
        message: "Apache failed to start (timeout)",
      });

      console.error("Apache start timeout");
    }

  }, 1000);
}

// Background watchdog
function startApacheMonitor() {
  setInterval(async () => {
    const running = await isApacheRunning();

    if (running) {
      consecutiveFailures = 0;
      return;
    }

    consecutiveFailures++;

    console.warn(`Apache check failed (${consecutiveFailures})`);

    if (
      consecutiveFailures >= FAILURE_THRESHOLD &&
      !apacheStarting &&
      Date.now() - lastRestartTime > MIN_RESTART_INTERVAL
    ) {
      startApacheSafe();
    }

  }, 10_000);
}

export { startApacheMonitor, isApacheRunning };