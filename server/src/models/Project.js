import mongoose from 'mongoose';

export const imageSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, maxlength: 1000, default: '' },
    publicId: { type: String, trim: true, maxlength: 300, default: '' },
    alt: { type: String, trim: true, maxlength: 240, default: '' },
  },
  { _id: false }
);

const resultSchema = new mongoose.Schema(
  {
    value: { type: String, trim: true, maxlength: 40, default: '' },
    label: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { _id: false }
);

const projectSchema = new mongoose.Schema(
  {
    num: { type: String, trim: true, maxlength: 8, default: '' },
    title: { type: String, required: [true, 'Project title is required'], trim: true, maxlength: 120 },
    shortTitle: { type: String, trim: true, maxlength: 60, default: '' },
    slug: {
      type: String,
      required: [true, 'Slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 140,
      match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug may only contain lowercase letters, numbers and hyphens'],
      index: true,
    },
    tag: { type: String, trim: true, maxlength: 120, default: '' },
    summary: { type: String, trim: true, maxlength: 400, default: '' },
    description: { type: String, trim: true, maxlength: 6000, default: '' },
    image: { type: imageSchema, default: () => ({}) },
    services: { type: [{ type: String, trim: true, maxlength: 120 }], default: [] },
    results: { type: [resultSchema], default: [] },
    websiteUrl: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
      validate: {
        validator: v => !v || /^https?:\/\/[^\s]+$/i.test(v),
        message: 'Website URL must start with http:// or https://',
      },
    },
    featured: { type: Boolean, default: false },
    published: { type: Boolean, default: true, index: true },
    order: { type: Number, default: 0, index: true },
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

projectSchema.index({ published: 1, order: 1, createdAt: 1 });

export const Project = mongoose.model('Project', projectSchema);
