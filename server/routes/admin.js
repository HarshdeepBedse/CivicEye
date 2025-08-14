// backend/routes/admin.js

import express from 'express';
import User from '../models/User.js';
import Complaint from '../models/Complaint.js';
import protect from '../middleware/authMiddleware.js'; // JWT auth middleware

const router = express.Router();

// Middleware to restrict access to admins only
const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    return res.status(403).json({ message: 'Admin access required' });
  }
};

// Apply middlewares: protect + admin role check
router.use(protect, adminOnly);

// GET total users grouped by role
router.get('/user-counts', async (req, res) => {
  try {
    const counts = await User.aggregate([
      { $group: { _id: "$role", count: { $sum: 1 } } }
    ]);
    res.json(counts);
  } catch (err) {
    console.error("Error getting user counts:", err);
    res.status(500).json({ message: 'Failed to get user counts' });
  }
});

// GET total complaints count + complaints grouped by status
router.get('/complaint-counts', async (req, res) => {
  try {
    const total = await Complaint.countDocuments();
    const byStatus = await Complaint.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } }
    ]);
    res.json({ total, byStatus });
  } catch (err) {
    console.error("Error getting complaint counts:", err);
    res.status(500).json({ message: 'Failed to get complaints count' });
  }
});

// GET complaints count grouped by region
router.get('/complaints-by-region', async (req, res) => {
  try {
    const groupByRegion = await Complaint.aggregate([
      { $group: { _id: "$locationName", count: { $sum: 1 } } }
    ]);
    res.json(groupByRegion);
  } catch (err) {
    console.error("Error getting complaints by region:", err);
    res.status(500).json({ message: 'Failed to get complaints by region' });
  }
});

// GET all authorities (both approved and pending), including tenure & approval info
router.get('/authorities', async (req, res) => {
  try {
    const authorities = await User.find({ role: 'authority' }).select(
      'name email authorityDetails'
    );
    res.json(authorities);
  } catch (err) {
    console.error("Error getting authorities:", err);
    res.status(500).json({ message: 'Failed to get authorities' });
  }
});

// GET only pending authority requests (awaiting approval)
router.get('/pending-authorities', async (req, res) => {
  try {
    const pendingAuthorities = await User.find({
      role: 'authority',
      'authorityDetails.approved': false
    }).select('name email authorityDetails');
    res.json(pendingAuthorities);
  } catch (err) {
    console.error("Error getting pending authorities:", err);
    res.status(500).json({ message: 'Failed to get pending authorities' });
  }
});

export default router;
