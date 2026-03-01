import mongoose from "mongoose";

const ActivityLogSchema = new mongoose.Schema({
  source: { type: String, required: true }, // apache | worker-1 | storage
  level: { type: String, enum: ["info", "warn", "error"], default: "info" },
  message: { type: String, required: true },
  meta: { type: Object }, // optional extra data
  createdAt: { type: Date, default: Date.now }
});

ActivityLogSchema.index({ createdAt: -1 });

export default mongoose.model("ActivityLog", ActivityLogSchema);