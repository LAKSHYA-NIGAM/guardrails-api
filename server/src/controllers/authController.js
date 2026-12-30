import { generateToken, extractToken } from '../middleware/auth.js';
import User from '../models/User.js';
import { ValidationException } from '../middleware/errorHandler.js';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/jwt.js';

const isText = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * Register a new user account
 * POST /api/auth/register
 */
export async function register(req, res, next) {
  try {
    const { username, password, isPremium } = req.body;

    if (!isText(username)) {
      throw new ValidationException('Username is required');
    }

    if (!isText(password) || password.length < 4) {
      throw new ValidationException('Password must be at least 4 characters long');
    }

    const existing = await User.findOne({ username: username.trim() });
    if (existing) {
      throw new ValidationException(`Username '${username}' is already taken`);
    }

    const user = new User({
      username: username.trim(),
      password,
      isPremium: Boolean(isPremium)
    });

    await user.save();

    const token = generateToken({
      id: user.id,
      username: user.username,
      isPremium: user.isPremium
    });

    return res.status(201).json({
      message: 'Account created successfully',
      token,
      tokenType: 'Bearer',
      user: {
        id: user.id,
        username: user.username,
        isPremium: user.isPremium
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Login with username and password
 * POST /api/auth/login
 */
export async function login(req, res, next) {
  try {
    const { username, password } = req.body;

    if (!isText(username) || !isText(password)) {
      throw new ValidationException('Username and password are required');
    }

    const user = await User.findOne({ username: username.trim() });
    if (!user) {
      return res.status(401).json({
        status: 401,
        error: 'UNAUTHORIZED',
        message: 'Invalid username or password',
        timestamp: new Date().toISOString()
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        status: 401,
        error: 'UNAUTHORIZED',
        message: 'Invalid username or password',
        timestamp: new Date().toISOString()
      });
    }

    const token = generateToken({
      id: user.id,
      username: user.username,
      isPremium: user.isPremium
    });

    return res.status(200).json({
      message: 'Logged in successfully',
      token,
      tokenType: 'Bearer',
      user: {
        id: user.id,
        username: user.username,
        isPremium: user.isPremium
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Get current authenticated user details
 * GET /api/auth/me
 */
export async function getCurrentUser(req, res) {
  if (!req.user) {
    return res.status(401).json({
      status: 401,
      error: 'UNAUTHORIZED',
      message: 'Not authenticated',
      timestamp: new Date().toISOString()
    });
  }

  return res.status(200).json({
    authenticated: true,
    user: req.user
  });
}

/**
 * Verify token endpoint
 * POST /api/auth/verify
 */
export async function verifyTokenEndpoint(req, res) {
  const token = req.body.token || extractToken(req);
  if (!token) {
    return res.status(400).json({ valid: false, message: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    return res.status(200).json({ valid: true, user: decoded });
  } catch (err) {
    return res.status(401).json({ valid: false, message: err.message });
  }
}
