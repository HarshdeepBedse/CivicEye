// === backend/routes/civilian.js ===
import express from 'express';
import multer from 'multer';
import path from 'path';
import exifr from 'exifr';
import fs from 'fs';
import protect from '../middleware/authMiddleware.js';
import Complaint from '../models/Complaint.js';
import CommunityPost from '../models/CommunityPost.js'; // Import CommunityPost model
import User from '../models/User.js';

const router = express.Router();

const allowedMimeTypes = ['image/jpeg', 'image/png'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads'); // ensure this folder exists and is writable
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'Only JPEG and PNG images are allowed'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // max 5MB
}).single('image');

router.get('/authorities/approved', protect, async (req, res) => {
  try {
    const authorities = await User.find({
      role: 'authority',
      'authorityDetails.approved': true,
    }).select('_id authorityDetails.position authorityDetails.region');
    res.json(authorities);
  } catch (err) {
    console.error('Failed to fetch authorities:', err);
    res.status(500).json({ message: 'Failed to fetch authorities' });
  }
});

router.post('/complaints/submit', protect, (req, res) => {
  upload(req, res, async (err) => {
    if (err instanceof multer.MulterError) {
      console.error('Multer error:', err);
      return res.status(400).json({ message: err.message });
    } else if (err) {
      console.error('Unknown upload error:', err);
      return res.status(500).json({ message: 'File upload failed.' });
    }

    console.log('Request body:', req.body);
    console.log('Uploaded file:', req.file);

    try {
      const {
        title,
        description,
        location: locationInput,
        authority,
        latitude: latBody,
        longitude: lonBody,
      } = req.body;

      const userId = req.user.id;

      // Validate required fields
      if (!title || !description || !locationInput || !authority) {
        if (req.file) {
          fs.unlink(path.join('uploads', req.file.filename), (e) => {
            if (e) console.error('Failed to delete file because of missing fields:', e);
          });
        }
        return res.status(400).json({ message: 'Missing required complaint fields.' });
      }

      if (!req.file) {
        return res.status(400).json({ message: 'Image file is required.' });
      }

      const { filename } = req.file;
      const imagePath = path.join('uploads', filename);

      // Extract EXIF GPS metadata if any
      let exifGps = null;
      try {
        exifGps = await exifr.gps(imagePath);
      } catch (exifError) {
        console.warn('Failed to extract EXIF GPS data:', exifError);
      }

      let gpsLocation = null;

      if (exifGps && exifGps.latitude && exifGps.longitude) {
        gpsLocation = { latitude: exifGps.latitude, longitude: exifGps.longitude };
      } else if (latBody && lonBody && latBody !== '' && lonBody !== '') {
        gpsLocation = {
          latitude: parseFloat(latBody),
          longitude: parseFloat(lonBody),
        };
      } else {
        // No GPS info - delete image and reject
        fs.unlink(imagePath, (unlinkErr) => {
          if (unlinkErr) console.error('Failed to delete image without geotag:', unlinkErr);
        });
        return res.status(400).json({
          message: 'Image lacks GPS geotag, and no location was provided.',
        });
      }

      // Compose location string (latitude,longitude)
      const locationString = `${gpsLocation.latitude},${gpsLocation.longitude}`;

      // Create and save complaint
      const complaint = new Complaint({
        user: userId,
        title,
        description,
        location: locationString,
        authority,
        image: filename,
        status: 'pending',
        createdAt: new Date(),
      });

      await complaint.save();
      console.log('✔ Complaint saved with _id:', complaint._id);

      // Create matching CommunityPost document
      try {
        const communityPost = await CommunityPost.create({
          complaint: complaint._id,
          title: complaint.title,
          description: complaint.description,
          image: complaint.image, // filename only
          user: complaint.user,
          authority: complaint.authority,
          location: complaint.location,
          upvotes: [],
          downvotes: [],
          comments: [],
          // createdAt defaults automatically
        });
        console.log('✔ CommunityPost created with _id:', communityPost._id);
      } catch (communityPostErr) {
        console.error('❌ Failed to create CommunityPost:', communityPostErr);
      }

      return res.status(201).json({ message: 'Complaint submitted successfully' });
    } catch (error) {
      console.error('Submit complaint error:', error);
      return res.status(500).json({ message: 'Failed to submit complaint', error: error.message });
    }
  });
});

// Fetch complaints of logged in user
router.get('/complaints/history', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const complaints = await Complaint.find({ user: userId })
      .sort({ createdAt: -1 })
      .select('title description status createdAt authority image');
    res.json(complaints);
  } catch (err) {
    console.error('Failed to get complaint history:', err);
    res.status(500).json({ message: 'Failed to get complaint history' });
  }
});

// Delete complaint and corresponding community post
router.delete('/complaints/:id', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const complaintId = req.params.id;

    const complaint = await Complaint.findById(complaintId);
    if (!complaint) {
      return res.status(404).json({ message: 'Complaint not found' });
    }
    if (complaint.user.toString() !== userId) {
      return res.status(403).json({ message: 'Not authorized to delete this complaint' });
    }

    // Delete image file from uploads folder if exists
    if (complaint.image) {
      const imagePath = path.join('uploads', complaint.image);
      fs.unlink(imagePath, (err) => {
        if (err) {
          console.error('Failed to delete complaint image file:', err);
        }
      });
    }

    await Complaint.findByIdAndDelete(complaintId);

    // Delete corresponding community post linked to this complaint
    const deleteResult = await CommunityPost.deleteOne({ complaint: complaintId });
    if (deleteResult.deletedCount === 1) {
      console.log(`✔ CommunityPost deleted for complaint ${complaintId}`);
    } else {
      console.warn(`CommunityPost for complaint ${complaintId} not found or already deleted`);
    }

    res.json({ message: 'Complaint and related community post deleted successfully' });
  } catch (error) {
    console.error('Failed to delete complaint:', error);
    res.status(500).json({ message: 'Failed to delete complaint', error: error.message });
  }
});

export default router;
