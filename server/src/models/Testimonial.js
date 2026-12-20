import mongoose from 'mongoose';
import { imageSchema } from './Project.js';

const testimonialSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Client name is required'], trim: true, maxlength: 100 },
    role: { type: String, trim: true, maxlength: 100, default: '' },
    company: { type: String, trim: true, maxlength: 120, default: '' },
    location: { type: String, trim: true, maxlength: 100, default: '' },
    tag: { type: String, trim: true, maxlength: 120, default: '' },
    quote: { type: String, required: [true, 'Client feedback is required'], trim: true, minlength: 10, maxlength: 2000 },
    rating: { type: Number, min: 1, max: 5, default: 5 },
    image: { type: imageSchema, default: () => ({}) },
    order: { type: Number, default: 0, index: true },
    active: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

testimonialSchema.index({ active: 1, order: 1, createdAt: 1 });

export const Testimonial = mongoose.model('Testimonial', testimonialSchema);
