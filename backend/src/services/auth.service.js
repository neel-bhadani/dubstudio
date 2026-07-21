import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { ApiError } from '../errors/ApiError.js';

const SALT_ROUNDS = 10;
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = '7d';

function signToken(user) {
    return jwt.sign(
        { sub: user._id.toString(), email: user.email },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRES_IN }
    );
}

function safeUser(user) {
    return {
        id: user._id,
        firstName: user.first_name,
        lastName: user.last_name,
        username: user.username,
        email: user.email,
        role: user.role || 'user',
    };
}

export const authService = {
    async registerUser({ firstName, lastName, username, email, password }) {
        const existing = await User.findOne({ $or: [{ email }, { username }] });
        if (existing) {
            throw new ApiError('Email or username already in use.', 409);
        }

        const password_hash = await bcrypt.hash(password, SALT_ROUNDS);

        const user = await User.create({
            first_name: firstName,
            last_name: lastName,
            username,
            email,
            password: password_hash,
        });

        return {
            message: 'Account created successfully.',
            token: signToken(user),
            user: safeUser(user),
        };
    },

    async authenticateUser(identifier, password) {
        const user = await User.findOne({
            $or: [{ email: identifier }, { username: identifier }]
        });
        if (!user) {
            throw new ApiError('Invalid credentials.', 401);
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            throw new ApiError('Invalid email or password.', 401);
        }

        return {
            message: 'Login successful.',
            token: signToken(user),
            user: safeUser(user),
        };
    },

    async updateProfile(userId, { firstName, lastName, username, email }) {
        if (username || email) {
            const orFilters = [];
            if (username) orFilters.push({ username });
            if (email) orFilters.push({ email });
            const existing = await User.findOne({
                $or: orFilters,
                _id: { $ne: userId },
            });
            if (existing) {
                throw new ApiError('Username or email already in use.', 409);
            }
        }

        const updates = {};
        if (firstName !== undefined) updates.first_name = firstName;
        if (lastName !== undefined) updates.last_name = lastName;
        if (username !== undefined) updates.username = username;
        if (email !== undefined) updates.email = email;

        const user = await User.findByIdAndUpdate(userId, updates, { new: true });
        if (!user) throw new ApiError('User not found.', 404);

        return { message: 'Profile updated successfully.', user: safeUser(user) };
    },

    async changePassword(userId, { currentPassword, newPassword }) {
        const user = await User.findById(userId);
        if (!user) throw new ApiError('User not found.', 404);

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) throw new ApiError('Current password is incorrect.', 401);

        user.password = await bcrypt.hash(newPassword, SALT_ROUNDS);
        await user.save();

        return { message: 'Password updated successfully.' };
    },

    async deleteUser(userId) {
        const deleted = await User.findByIdAndDelete(userId);
        if (!deleted) {
            throw new ApiError('User not found.', 404);
        }
        return { message: 'Account deleted successfully.' };
    },

    async getCurrentUser(userId) {
        const user = await User.findById(userId);
        if (!user) {
            throw new ApiError('User not found.', 404);
        }
        return { user: safeUser(user) };
    },
};
