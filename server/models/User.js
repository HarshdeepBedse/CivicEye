// backend/models/User.js

import mongoose from 'mongoose';

const authorityDetailsSchema = new mongoose.Schema(
  {
    position: { type: String },
    region: { type: String },
    tenureStartDate: { type: Date },  // Added missing tenureStartDate
    tenureEndDate: { type: Date },
    documentType: { type: String },   // To store type/kind of document
    proofDocuments: [{ type: String }], // Array of filenames or document identifiers
    approved: { type: Boolean, default: false }, // Admin approval status
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      unique: true,
      required: [true, 'Email is required'],
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
    },
    role: {
      type: String,
      enum: ['civilian', 'authority', 'admin'],
      default: 'civilian',
    },
    authorityDetails: {
      type: authorityDetailsSchema,
      default: null,
    },
  },
  {
    timestamps: true, // createdAt and updatedAt auto fields
  }
);

const User = mongoose.model('User', userSchema);
export default User;
