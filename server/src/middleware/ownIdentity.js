import { requireAuth } from './auth.js';

const refuse = (res, message) =>
  res.status(403).json({ status: 403, error: 'FORBIDDEN', message, timestamp: new Date().toISOString() });

/** Posts and comments: a bot was already checked by its API key, anyone else must be logged in and writes as themselves. */
export function requireAuthor(req, res, next) {
  if (req.bot) return next();
  requireAuth(req, res, () => {
    const { authorId = req.user.id } = req.body;
    if (authorId !== req.user.id) return refuse(res, 'You can only write as yourself');
    req.body.authorId = req.user.id;
    req.body.authorType = 'USER';
    next();
  });
}

/** Likes: the name comes from the token. A different one in the request is refused. */
export function requireOwnName(req, res, next) {
  requireAuth(req, res, () => {
    const { userName = req.user.username } = { ...req.body, ...req.params };
    if (userName !== req.user.username) return refuse(res, 'You can only like as yourself');
    req.body.userName = userName;
    next();
  });
}

/** Notifications belong to one user. */
export function requireOwnUserId(req, res, next) {
  requireAuth(req, res, () => {
    if (Number(req.params.userId) !== req.user.id) return refuse(res, 'These notifications belong to someone else');
    next();
  });
}
