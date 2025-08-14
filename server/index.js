import express from 'express';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import cors from 'cors';
import path from 'path';
import civilianRoutes from './routes/civilian.js';
import communityRoutes from './routes/community.js';
import authorityRoutes from './routes/authorities.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import protect from './middleware/authMiddleware.js';

dotenv.config();

const app = express();
const PORT = 8000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files statically
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

app.use('/api/auth', authRoutes);

app.use('/api/authorities', authorityRoutes);
app.use('/api/admin', protect, adminRoutes);
app.use('/api/civilian', civilianRoutes);
app.use('/api/community', communityRoutes);
mongoose.connect(process.env.MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
}).then(() => {
  console.log('✅ Connected to MongoDB');
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
  });
}).catch(err => {
  console.error('❌ MongoDB connection failed:', err.message);
});
