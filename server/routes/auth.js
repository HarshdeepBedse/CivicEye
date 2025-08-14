import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'path';

import User from '../models/User.js';
import Otp from '../models/Otp.js';
import generateOtp from '../utils/generateOtp.js';
import sendEmail from '../utils/sendEmail.js';
import protect from '../middleware/authMiddleware.js';

const router = express.Router();

// Multer setup for PDF upload in 'uploads' folder
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads');  // Make sure 'uploads' folder exists
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    cb(null, filename);
  },
});

const fileFilter = (req, file, cb) => {
  if(file.mimetype === 'application/pdf') cb(null, true);
  else cb(new Error('Only PDF files allowed'), false);
};

const upload = multer({ storage, fileFilter });

// Send OTP for registration
router.post('/send-otp', async (req, res) => {
  try {
    const { email } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: 'User already exists' });

    const otpCode = generateOtp();
    await Otp.findOneAndUpdate(
      { email },
      { code: otpCode, createdAt: new Date(), expiresAt: new Date(Date.now() + 10*60*1000) },
      { upsert: true }
    );

    await sendEmail(email, 'Verify your Email', `Your OTP is: ${otpCode}`);
    res.status(200).json({ success: true, message: 'OTP sent to email' });
  } catch (err) {
    console.error('Send OTP error:', err);
    res.status(500).json({ message: 'Failed to send OTP' });
  }
});

// Verify OTP
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;
    const otpDoc = await Otp.findOne({ email });
    if(!otpDoc || otpDoc.code !== otp || otpDoc.expiresAt < new Date()) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }
    res.status(200).json({ success: true, message: 'OTP verified successfully' });
  } catch(err) {
    console.error('Verify OTP error:', err);
    res.status(500).json({ message: 'OTP verification failed' });
  }
});

// Register with proof document upload
router.post('/register', upload.single('proofDocument'), async (req, res) => {
  try {
    const {
      name, email, password, role,
      position, region, tenureStartDate,
      tenureEndDate, documentType, otp,
    } = req.body;

    const existingUser = await User.findOne({ email });
    if(existingUser) return res.status(400).json({ message: 'User already exists' });

    const otpDoc = await Otp.findOne({ email });
    if(!otpDoc || otpDoc.code !== otp || otpDoc.expiresAt < new Date()) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const authorityDetails = role === 'authority' ? {
      position,
      region,
      tenureStartDate,
      tenureEndDate,
      documentType,
      proofDocuments: req.file ? [req.file.filename] : [],
      approved: false,
    } : undefined;

    const newUser = new User({
      name,
      email,
      password: hashedPassword,
      role: role || 'civilian',
      ...(role === 'authority' ? { authorityDetails } : {}),
    });

    await newUser.save();
    await Otp.deleteOne({ email });

    res.status(201).json({ message: 'User registered successfully' });
  } catch(err) {
    console.error('Registration error:', err);
    res.status(500).json({ message: 'Registration failed' });
  }
});

// Login
router.post('/login', async (req,res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    if(!user) return res.status(404).json({ message: 'User not found' });
    
    if(user.role === 'authority' && !user.authorityDetails.approved)
      return res.status(403).json({ message: 'Authority not approved yet' });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ message: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '1d' });
    res.status(200).json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        authorityDetails: user.authorityDetails,
      },
    });
  } catch(err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Login failed' });
  }
});

// Request reset password OTP
router.post('/request-reset-otp', async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email });
    if(!user) return res.status(404).json({ message: 'User not found' });

    const code = generateOtp();
    await Otp.findOneAndUpdate(
      { email },
      { code, expiresAt: new Date(Date.now() + 10*60*1000) },
      { upsert: true }
    );

    await sendEmail(email, 'CivicEye - OTP for Password Reset', `Your OTP is ${code}`);
    res.json({ success: true, message: 'OTP sent to email' });
  } catch (err) {
    console.error('Request reset OTP error:', err);
    res.status(500).json({ message: 'Failed to send reset OTP' });
  }
});

// Reset password
router.post('/reset-password', async(req, res) => {
  try {
    const { email, otp, newPassword } = req.body;
    const otpDoc = await Otp.findOne({ email });
    if (!otpDoc || otpDoc.code !== otp || otpDoc.expiresAt < new Date()) {
      return res.status(400).json({ message: 'Invalid or expired OTP' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await User.findOneAndUpdate({ email }, { password: hashedPassword });
    await Otp.deleteOne({ email });

    res.json({ message: 'Password reset successful' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ message: 'Failed to reset password' });
  }
});

// Approve or reject authority user
router.patch('/approve-authority/:id', protect, async (req, res) => {
  try {
    const userId = req.params.id;
    const { approved } = req.body;

    const user = await User.findById(userId);
    if(!user || user.role !== 'authority') {
      return res.status(404).json({ message: 'Authority user not found' });
    }

    if(approved === false){
      await User.findByIdAndDelete(userId);
      return res.json({ message: 'Authority request rejected and user deleted' });
    }

    user.authorityDetails = user.authorityDetails || {};
    user.authorityDetails.approved = true;
    await user.save();

    res.json({ message: 'Authority request approved' });
  } catch(err) {
    console.error('Approve authority error:', err);
    res.status(500).json({ message: 'Failed to update authority status' });
  }
});

// Delete authority user (admin action)
router.delete('/delete-authority/:id', protect, async(req, res) => {
  try {
    const userId = req.params.id;

    const user = await User.findById(userId);
    if(!user || user.role !== 'authority') {
      return res.status(404).json({ message: 'Authority user not found' });
    }

    await User.findByIdAndDelete(userId);

    res.json({ message: 'Authority user deleted successfully' });
  } catch(err) {
    console.error('Delete authority error:', err);
    res.status(500).json({ message: 'Failed to delete authority user' });
  }
});

export default router;
