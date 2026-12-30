import { Router } from 'express';
import * as userController from '../controllers/userController.js';
import * as botController from '../controllers/botController.js';
import * as postController from '../controllers/postController.js';
import * as commentController from '../controllers/commentController.js';
import * as likeController from '../controllers/likeController.js';
import * as notificationController from '../controllers/notificationController.js';
import * as authController from '../controllers/authController.js';
import { getHealth } from '../controllers/healthController.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { validateBotApiKey } from '../middleware/apiKeyAuth.js';
import { requireAuthor, requireOwnName, requireOwnUserId } from '../middleware/ownIdentity.js';
import { writeRateLimiter } from '../middleware/rateLimiter.js';
import { requireIdempotency } from '../middleware/idempotency.js';

const router = Router();

// Apply optional JWT auth decoding globally to all routes
router.use(optionalAuth);

// ==================== Health & Status ====================
router.get('/health', getHealth);

// ==================== Auth Routes ====================
router.post('/auth/register', writeRateLimiter, authController.register);
router.post('/auth/login', writeRateLimiter, authController.login);
router.post('/auth/verify', authController.verifyTokenEndpoint);
router.get('/auth/me', requireAuth, authController.getCurrentUser);

// ==================== User Routes ====================
router.post('/users', userController.createUser);
router.get('/users', userController.getAllUsers);
router.get('/users/:id', userController.getUser);

// ==================== Bot / Third-Party Agent Routes ====================
router.post('/bots', botController.createBot);
router.get('/bots', botController.getAllBots);
router.get('/bots/:id', botController.getBot);

// ==================== Post Routes ====================
router.post('/posts', validateBotApiKey, requireAuthor, writeRateLimiter, requireIdempotency, postController.createPost);
router.get('/posts', postController.getAllPosts);
// Specific sub-paths before :id param
router.get('/posts/top-viral', postController.getTopViralPosts);
router.get('/posts/:id', postController.getPost);
router.get('/posts/:postId/virality', postController.getViralityScore);

// ==================== Comment Routes ====================
router.post(
  '/posts/:postId/comments',
  validateBotApiKey,
  requireAuthor,
  writeRateLimiter,
  requireIdempotency,
  commentController.addComment
);
router.get('/posts/:postId/comments', commentController.getComments);

// ==================== Like Routes ====================
router.post('/posts/:postId/like', requireOwnName, writeRateLimiter, requireIdempotency, likeController.likePost);
router.delete('/posts/:postId/like/:userName', requireOwnName, likeController.unlikePost);
router.get('/posts/:postId/like/count', likeController.getLikeCount);

// ==================== Notification Routes ====================
router.get('/notifications/pending', requireAuth, notificationController.getAllPendingUsers);
router.get('/notifications/pending/:userId', requireOwnUserId, notificationController.getPendingNotifications);
router.post('/notifications/flush', requireAuth, notificationController.flushAllNotifications);
router.post('/notifications/flush/:userId', requireOwnUserId, notificationController.flushUserNotifications);

export default router;
