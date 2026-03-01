import express from "express";
import WorkerCostSchema from "../model/WorkerCostSchema.js";

const router = express.Router();



  // Save cost for a worker
 
router.post("/", async (req, res) => {
  try {
    const { worker, cpuSeconds, ratePerHour } = req.body;
    // console.log(worker,cpuSeconds,ratePerHour);

    if (!worker || cpuSeconds == null || ratePerHour == null) {
      return res.status(400).json({ error: "Invalid payload" });
    }

    // Get last record for this worker
    const last = await WorkerCostSchema.findOne({ worker }).sort({ timestamp: -1 });

    // Calculate delta CPU (only bill new usage)
    const deltaCpuSeconds = last
      ? Math.max(cpuSeconds - last.cpuSeconds, 0)
      : cpuSeconds;

    const cost = (deltaCpuSeconds / 3600) * ratePerHour;

    const record = await WorkerCostSchema.create({
      worker,
      cpuSeconds: deltaCpuSeconds,
      cost,
      timestamp: new Date()
    });

    // console.log(record);


    res.status(201).json(record);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



//  Latest billing slice per worker (most recent delta)
 
router.get("/current", async (req, res) => {
  try {
    const data = await WorkerCost.aggregate([
      { $sort: { timestamp: -1 } },
      {
        $group: {
          _id: "$worker",
          cpuSeconds: { $first: "$cpuSeconds" },
          cost: { $first: "$cost" },
          timestamp: { $first: "$timestamp" }
        }
      }
    ]);
    console.log(data);


    res.status(200).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


//  Total CPU seconds and cost per worker

router.get("/total", async (req, res) => {
  try {
    const data = await WorkerCostSchema.aggregate([
      {
        $group: {
          _id: "$worker",
          totalCpuSeconds: { $sum: "$cpuSeconds" },
          totalCost: { $sum: "$cost" }
        }
      }
    ]);

    res.status(200).json(data);
  } catch (err) {
    console.log(err);

    res.status(500).json({ error: err.message });
  }
});





export default router;
