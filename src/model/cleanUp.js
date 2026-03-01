// models/CleanupStats.js
import mongoose from "mongoose";

const CleanupStatsSchema = new mongoose.Schema({
  date: {
    type: String, // YYYY-MM-DD
    required: true,
    unique: true,
  },
  deletedCount: {
    type: Number,
    default: 0,
  },
  deletedBytes: {
    type: Number,
    default: 0,
  },
  files: [
    {
      path: String,
      size: Number,
      deletedAt: {
        type: Date,
        default: Date.now,
      },
    },
  ],
}, { timestamps: true });

export default mongoose.model("CleanupStats", CleanupStatsSchema);
