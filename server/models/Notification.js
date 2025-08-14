import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // who receives this notification
  post: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost' }, // related post
  comment: { type: mongoose.Schema.Types.ObjectId }, // related comment (optional)
  type: { type: String, enum: ['reply', 'upvote', 'downvote'], required: true },
  fromUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // who triggered it
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('Notification', notificationSchema);
