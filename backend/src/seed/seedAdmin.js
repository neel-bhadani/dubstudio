import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { User } from '../models/User.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/fullstackdb';

async function seedAdmin() {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB');

    const email = process.env.ADMIN_EMAIL || 'admin@dubstudio.com';
    const password = process.env.ADMIN_PASSWORD || 'admin123';

    const existing = await User.findOne({ email });
    if (existing) {
        console.log(`Admin user already exists: ${email}`);
        if (existing.role !== 'admin') {
            existing.role = 'admin';
            await existing.save();
            console.log('Promoted existing user to admin.');
        }
        await mongoose.disconnect();
        return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await User.create({
        first_name: 'Admin',
        last_name: 'User',
        username: 'admin',
        email,
        password: hashedPassword,
        role: 'admin',
    });

    console.log(`Admin user created: ${email}`);
    await mongoose.disconnect();
}

seedAdmin().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
});
