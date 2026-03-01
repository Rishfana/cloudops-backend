import axios from "axios";
import { getPolicy } from "../config/policy.js";




const workerCost = getPolicy().workers.worker1Cost;
const workerCpuSecond = getPolicy().workers.worker1CpuSecond;

console.log(`Worker1 started | PID: ${process.pid}`);

let cumulativeCpuSeconds = 0;

// CPU-intensive task
function burnCPU() {
  let x = 0;
  for (let i = 0; i < 5e7; i++) {
    x += Math.sqrt(i);
  }
  cumulativeCpuSeconds += workerCpuSecond; // simulate 7  seconds of CPU usage per burn
  setImmediate(burnCPU);
}

// Report CPU usage to API every 10 seconds
async function reportCPU() {
  try {
    const payload = {
      worker: "worker1",       // unique worker name
      cpuSeconds: cumulativeCpuSeconds,
      ratePerHour: workerCost
    };

    const res = await axios.post("http://localhost:5001/api/cost", payload);
    console.log(`[${new Date().toISOString()}] Reported CPU to API:`, payload);
  } catch (err) {
    console.log(err);

    console.error("Failed to report CPU:", err.message);
  }

  setTimeout(reportCPU, 10000); // repeat every 10 seconds
}

// Start CPU burn and reporting
burnCPU();
reportCPU();
