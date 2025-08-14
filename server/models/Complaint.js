// backend/models/Complaint.js

import mongoose from 'mongoose';

const complaintSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: { type: String, required: true },
  description: { type: String, required: true },
  location: { type: String, required: true },
  authority: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  image: { type: String },
  status: {
    type: String,
    enum: ['pending', 'replied', 'passed'],
    default: 'pending',
  },
  reply: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

complaintSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

const Complaint = mongoose.model('Complaint', complaintSchema);

export default Complaint;
