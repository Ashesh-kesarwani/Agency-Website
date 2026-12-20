import mongoose from 'mongoose';
import { imageSchema } from './Project.js';

const serviceSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Service title is required'], trim: true, maxlength: 140 },
    line1: { type: String, trim: true, maxlength: 80, default: '' },
    line2: { type: String, trim: true, maxlength: 80, default: '' },
    description: { type: String, trim: true, maxlength: 600, default: '' },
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

serviceSchema.index({ active: 1, order: 1, createdAt: 1 });

export const Service = mongoose.model('Service', serviceSchema);
