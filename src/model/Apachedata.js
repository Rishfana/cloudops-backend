import mongoose from "mongoose";

const ApacheServiceSchema = new mongoose.Schema({
  service: {
    type: String,
    required: true,
    unique: true,
    default: "apache",
  },
  restartCount: {
    type: Number,
    default: 0,
  },
  lastRestartAt: {
    type: Date,
    default: null,
  },
}, { timestamps: true });

export default mongoose.model("ApacheService", ApacheServiceSchema);
