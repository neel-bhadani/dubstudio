import { authService } from '../services/auth.service.js';

export const authController = {
    async register(req, res) {
        try {
            const { firstName, lastName, username, email, password } = req.body;

            if (!firstName || !lastName || !username || !email || !password) {
                return res.status(400).json({ message: 'All fields are required.' });
            }

            const result = await authService.registerUser({
                firstName, lastName, username, email, password
            });

            res.status(201).json(result);
        } catch (error) {
            const status = error.statusCode || 500;
            res.status(status).json({ message: error.message || 'Server error. Please try again.' });
        }
    },

    async login(req, res) {
        try {
            const { identifier, password } = req.body;

            if (!identifier || !password) {
                return res.status(400).json({ message: 'All fields are required.' });
            }

            const result = await authService.authenticateUser(identifier, password);

            res.status(200).json(result);
        } catch (error) {
            const status = error.statusCode || 500;
            res.status(status).json({ message: error.message || 'Server error. Please try again.' });
        }
    },

    async logout(req, res) {
        try {
            res.status(200).json({ message: 'Logged out successfully.' });
        } catch (error) {
            res.status(500).json({ message: 'Server error during logout.' });
        }
    },

    async updateProfile(req, res) {
        try {
            const { firstName, lastName, username, email } = req.body;
            const result = await authService.updateProfile(req.userId, { firstName, lastName, username, email });
            res.status(200).json(result);
        } catch (error) {
            const status = error.statusCode || 500;
            res.status(status).json({ message: error.message || 'Server error.' });
        }
    },

    async changePassword(req, res) {
        try {
            const { currentPassword, newPassword } = req.body;

            if (!currentPassword || !newPassword) {
                return res.status(400).json({ message: 'All fields are required.' });
            }

            const result = await authService.changePassword(req.userId, { currentPassword, newPassword });
            res.status(200).json(result);
        } catch (error) {
            const status = error.statusCode || 500;
            res.status(status).json({ message: error.message || 'Server error.' });
        }
    },

    async deleteAccount(req, res) {
        try {
            const result = await authService.deleteUser(req.userId);
            res.status(200).json(result);
        } catch (error) {
            const status = error.statusCode || 500;
            res.status(status).json({ message: error.message || 'Server error.' });
        }
    },

    async me(req, res) {
        try {
            const result = await authService.getCurrentUser(req.userId);
            res.status(200).json(result);
        } catch (error) {
            const status = error.statusCode || 500;
            res.status(status).json({ message: error.message || 'Server error.' });
        }
    },
};
