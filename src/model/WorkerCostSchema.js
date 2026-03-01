import mongoose from "mongoose";

const WorkerCostSchema = new mongoose.Schema({
  worker: { type: String, required: true },
  cpuSeconds: { type: Number, required: true },
  cost: { type: Number, required: true },
  timestamp: { type: Date, default: Date.now }
});

export default mongoose.model("WorkerCost", WorkerCostSchema);
