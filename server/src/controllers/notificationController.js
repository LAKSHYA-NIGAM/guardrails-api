import notificationService from '../services/notificationService.js';

export async function getPendingNotifications(req, res, next) {
  try {
    const userId = Number(req.params.userId);
    const notifications = await notificationService.peekNotifications(userId);
    const count = await notificationService.getPendingCount(userId);
    return res.status(200).json({
      userId,
      count,
      notifications
    });
  } catch (err) {
    next(err);
  }
}

/** Lists the caller only. The scheduled sweeper is what handles everyone. */
export async function getAllPendingUsers(req, res, next) {
  try {
    const count = await notificationService.getPendingCount(req.user.id);
    const userIds = count > 0 ? [req.user.id] : [];
    return res.status(200).json({ pendingUserCount: userIds.length, userIds });
  } catch (err) {
    next(err);
  }
}

export async function flushUserNotifications(req, res, next) {
  try {
    const userId = Number(req.params.userId);
    const flushed = await notificationService.flushUserNotifications(userId);
    return res.status(200).json({
      userId,
      flushedCount: flushed.length,
      notifications: flushed
    });
  } catch (err) {
    next(err);
  }
}

/** Flushes the caller's own notifications. */
export async function flushAllNotifications(req, res, next) {
  try {
    const flushed = await notificationService.flushUserNotifications(req.user.id);
    return res.status(200).json({
      message: `Flushed ${flushed.length} notifications`,
      userIds: flushed.length > 0 ? [req.user.id] : []
    });
  } catch (err) {
    next(err);
  }
}
