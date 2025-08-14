// === File: backend/routes/authorities.js ===
import express from 'express';

const router = express.Router();

// Dummy authority data (replace with DB query if needed)
const authorities = [
  { name: 'Mumbai Police', region: 'Mumbai' },
  { name: 'Delhi Municipal', region: 'Delhi' },
  { name: 'Pune SmartCity Authority', region: 'Pune' },
  { name: 'BMC', region: 'Mumbai' },
  { name: 'UP Police', region: 'Uttar Pradesh' },
];

router.get('/', (req, res) => {
  res.status(200).json(authorities);
});

export default router;
