import Complaint from '../models/Complaint.js';
import fs from 'fs';

export const createComplaint = async (req, res) => {
  try {
    const {
      title,
      description,
      authorityId,
      latitude,
      longitude,
      address,
    } = req.body;

    if (!title || !description || !authorityId) {
      return res.status(400).json({ success: false, message: "Missing required fields" });
    }

    const image = req.file ? req.file.filename : null;

    const newComplaint = new Complaint({
      title,
      description,
      authority: authorityId,
      latitude,
      longitude,
      address,
      image,
      user: req.userId,
    });

    await newComplaint.save();
    res.status(201).json({ success: true, complaint: newComplaint });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Failed to create complaint' });
  }
};

export const getUserComplaints = async (req, res) => {
  try {
    const complaints = await Complaint.find({ user: req.userId })
      .sort({ createdAt: -1 })
      .populate('authority', 'name'); // optional: return authority name
    res.json(complaints);
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error retrieving complaints' });
  }
};

export const deleteComplaint = async (req, res) => {
  try {
    const complaint = await Complaint.findOneAndDelete({ _id: req.params.id, user: req.userId });
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
    if (complaint.image) {
      fs.unlinkSync(`uploads/${complaint.image}`);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false });
  }
};
