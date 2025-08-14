import mongoose from 'mongoose';

const authoritySchema = new mongoose.Schema({
  name: { type: String, required: true },
  region: { type: String, required: true },
  position: { type: String },    // e.g. Sarpanch, Officer, Collector
  tenureStartDate: { type: Date },
  tenureEndDate: { type: Date },
  proofDocuments: [{ type: String }],  // filenames or URLs of uploaded documents
  approved: { type: Boolean, default: false },
  userRef: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },  // If you want to link to the User who registered this authority
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('Authority', authoritySchema);
