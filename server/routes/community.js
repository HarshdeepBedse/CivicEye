import express from 'express';
import protect from '../middleware/authMiddleware.js';
import CommunityPost from '../models/CommunityPost.js';
import Notification from '../models/Notification.js';

const router = express.Router();

// GET /community/explore?location=...
// List posts sorted by upvotes length desc, optionally filtered by location substring
router.get('/explore', protect, async (req, res) => {
  try {
    const { location, page = 1, limit = 10 } = req.query;
    const filter = {};
    if (location) {
      filter.location = { $regex: location, $options: 'i' };
    }

    const pageInt = parseInt(page);
    const limitInt = parseInt(limit);

    const posts = await CommunityPost.find(filter)
      .populate('user', 'username')
      .populate('authority', 'authorityDetails.position authorityDetails.region')
      .sort({ 'upvotes.length': -1, createdAt: -1 })
      .skip((pageInt - 1) * limitInt)
      .limit(limitInt);

    res.json(posts);
  } catch (error) {
    console.error('Failed to fetch explore community posts:', error);
    res.status(500).json({ message: 'Failed to fetch explore posts' });
  }
});

// POST /community/:postId/upvote
router.post('/:postId/upvote', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const { postId } = req.params;

    const post = await CommunityPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (post.upvotes.some(id => id.toString() === userId)) {
      return res.status(400).json({ message: 'You already upvoted this post' });
    }

    post.downvotes = post.downvotes.filter(id => id.toString() !== userId);
    post.upvotes.push(userId);

    await post.save();

    if (post.user.toString() !== userId) {
      await Notification.create({
        user: post.user,
        post: post._id,
        type: 'upvote',
        fromUser: userId,
      });
    }

    res.json({ message: 'Upvoted post' });
  } catch (error) {
    console.error('Failed to upvote post:', error);
    res.status(500).json({ message: 'Failed to upvote post' });
  }
});

// POST /community/:postId/downvote
router.post('/:postId/downvote', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const { postId } = req.params;

    const post = await CommunityPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (post.downvotes.some(id => id.toString() === userId)) {
      return res.status(400).json({ message: 'You already downvoted this post' });
    }

    post.upvotes = post.upvotes.filter(id => id.toString() !== userId);
    post.downvotes.push(userId);

    await post.save();

    if (post.user.toString() !== userId) {
      await Notification.create({
        user: post.user,
        post: post._id,
        type: 'downvote',
        fromUser: userId,
      });
    }

    res.json({ message: 'Downvoted post' });
  } catch (error) {
    console.error('Failed to downvote post:', error);
    res.status(500).json({ message: 'Failed to downvote post' });
  }
});

// POST /community/:postId/comments
// Add comment to post
router.post('/:postId/comments', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const { postId } = req.params;
    const { text } = req.body;

    if (!text || text.trim() === '') {
      return res.status(400).json({ message: 'Comment text is required' });
    }

    const post = await CommunityPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    const comment = {
      author: userId,
      text,
    };
    post.comments.push(comment);
    await post.save();

    if (post.user.toString() !== userId) {
      await Notification.create({
        user: post.user,
        post: post._id,
        type: 'reply',
        fromUser: userId,
      });
    }

    res.json({ message: 'Comment added' });
  } catch (error) {
    console.error('Failed to add comment:', error);
    res.status(500).json({ message: 'Failed to add comment' });
  }
});

// POST /community/:postId/comments/reply
// Add a reply to a comment (nested reply)
router.post('/:postId/comments/reply', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const { postId } = req.params;
    const { parentCommentId, text } = req.body;

    if (!text || text.trim() === '') {
      return res.status(400).json({ message: 'Reply text is required' });
    }

    if (!parentCommentId) {
      return res.status(400).json({ message: 'Parent comment ID is required' });
    }

    const post = await CommunityPost.findById(postId);
    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Recursive function to find the comment by ID to nest the reply
    const findCommentById = (comments, id) => {
      for (const comment of comments) {
        if (comment._id.toString() === id) {
          return comment;
        }
        if (comment.replies && comment.replies.length) {
          const result = findCommentById(comment.replies, id);
          if (result) return result;
        }
      }
      return null;
    };

    const parentComment = findCommentById(post.comments, parentCommentId);
    if (!parentComment) {
      return res.status(404).json({ message: 'Parent comment not found' });
    }

    parentComment.replies = parentComment.replies || [];
    parentComment.replies.push({ author: userId, text });

    await post.save();

    // Create notification for post owner except if replier is the post owner
    if (post.user.toString() !== userId) {
      // Grab reference to the newly added reply comment object (last in replies)
      const newReply = parentComment.replies[parentComment.replies.length - 1];
      await Notification.create({
        user: post.user,
        post: post._id,
        comment: newReply._id,
        type: 'reply',
        fromUser: userId,
      });
    }

    res.json({ message: 'Reply added successfully' });
  } catch (error) {
    console.error('Failed to add reply:', error);
    res.status(500).json({ message: 'Failed to add reply' });
  }
});

// GET /community/notifications
// Get notifications for logged in user
router.get('/notifications', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const notifications = await Notification.find({ user: userId })
      .populate('fromUser', 'username')
      .populate('post', 'title')
      .populate('comment') // populate comment if any
      .sort({ createdAt: -1 })
      .limit(50);

    res.json(notifications);
  } catch (error) {
    console.error('Failed to fetch notifications:', error);
    res.status(500).json({ message: 'Failed to fetch notifications' });
  }
});

// PUT /community/notifications/:id/read
// Mark notification read
router.put('/notifications/:id/read', protect, async (req, res) => {
  try {
    const userId = req.user.id;
    const notificationId = req.params.id;

    const notification = await Notification.findOne({ _id: notificationId, user: userId });
    if (!notification) {
      return res.status(404).json({ message: 'Notification not found' });
    }

    notification.read = true;
    await notification.save();

    res.json({ message: 'Notification marked as read' });
  } catch (error) {
    console.error('Failed to mark notification read:', error);
    res.status(500).json({ message: 'Failed to update notification' });
  }
});

export default router;
