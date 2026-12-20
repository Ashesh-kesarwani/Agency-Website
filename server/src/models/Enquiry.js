import mongoose from 'mongoose';

export const ENQUIRY_STATUSES = ['new', 'pending', 'contacted', 'completed'];

const enquirySchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      maxlength: 180,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Enter a valid email address'],
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
      maxlength: 30,
      validate: {
        validator: v => /^[+()\-\s\d]{7,30}$/.test(v) && String(v).replace(/\D/g, '').length >= 7,
        message: 'Enter a valid phone number',
      },
    },
    company: { type: String, trim: true, maxlength: 120, default: '' },
    service: { type: String, required: [true, 'Service is required'], trim: true, maxlength: 140 },
    budget: { type: String, trim: true, maxlength: 80, default: '' },
    message: { type: String, required: [true, 'Message is required'], trim: true, minlength: 10, maxlength: 5000 },
    status: { type: String, enum: ENQUIRY_STATUSES, default: 'new', index: true },
    source: { type: String, trim: true, maxlength: 60, default: 'website' },
    adminNotes: { type: String, trim: true, maxlength: 3000, default: '' },
    emailStatus: {
      owner: { type: String, enum: ['sent', 'failed', 'skipped', 'pending'], default: 'pending' },
      visitor: { type: String, enum: ['sent', 'failed', 'skipped', 'pending'], default: 'pending' },
    },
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

enquirySchema.index({ createdAt: -1 });
enquirySchema.index({ name: 'text', email: 'text', company: 'text', service: 'text', message: 'text' });

export const Enquiry = mongoose.model('Enquiry', enquirySchema);
