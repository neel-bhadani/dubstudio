import mongoose from 'mongoose';

const languageSchema = new mongoose.Schema({
  name: { type: String, required: true },
  code: { type: String, required: true, unique: true },
  active: { type: Boolean, default: true },
  isDefault: { type: Boolean, default: false },
}, { timestamps: true });

export const Language = mongoose.model('Language', languageSchema);
