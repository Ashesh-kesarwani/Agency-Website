import { Resend } from 'resend';
import { env, emailConfigured } from '../config/env.js';

let client = null;
function getClient() {
  if (!emailConfigured) return null;
  if (!client) client = new Resend(env.resendApiKey);
  return client;
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function ownerEmailHtml(enquiry) {
  const rows = [
    ['Name', enquiry.name],
    ['Email', enquiry.email],
    ['Phone', enquiry.phone],
    ['Company', enquiry.company || '—'],
    ['Service', enquiry.service],
    ['Budget', enquiry.budget || '—'],
    ['Submitted', new Date(enquiry.createdAt).toUTCString()],
  ];
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;color:#111;line-height:1.55;max-width:640px">
    <div style="background:#7a0c07;color:#fff;padding:20px 24px">
      <h1 style="margin:0;font-size:20px;letter-spacing:.06em">FOLD® — NEW PROJECT ENQUIRY</h1>
    </div>
    <div style="padding:24px">
      <table style="width:100%;border-collapse:collapse;margin-bottom:20px">
        ${rows.map(([k, v]) => `<tr><td style="padding:7px 0;width:130px;color:#666;font-size:12px;text-transform:uppercase;letter-spacing:.06em">${esc(k)}</td><td style="padding:7px 0;font-size:14px">${esc(v)}</td></tr>`).join('')}
      </table>
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:#666;margin-bottom:6px">Project details</div>
      <div style="white-space:pre-wrap;font-size:14px;background:#f6f4f1;padding:16px;border-left:3px solid #7a0c07">${esc(enquiry.message)}</div>
      <p style="margin-top:22px;font-size:13px;color:#666">Reply directly to <a href="mailto:${esc(enquiry.email)}">${esc(enquiry.email)}</a> or manage this enquiry in the admin dashboard.</p>
    </div>
  </div>`;
}

function visitorEmailHtml(enquiry) {
  const firstName = String(enquiry.name || '').trim().split(/\s+/)[0] || 'there';
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;color:#111;line-height:1.6;max-width:600px">
    <div style="background:#111;color:#fff;padding:22px 24px">
      <h1 style="margin:0;font-size:20px;letter-spacing:.05em">FOLD®</h1>
    </div>
    <div style="padding:24px">
      <p style="font-size:15px">Hi ${esc(firstName)},</p>
      <p style="font-size:14px">Thank you for reaching out to FOLD. We have received your enquiry about <strong>${esc(enquiry.service)}</strong> and our team will reply within one business day.</p>
      <p style="font-size:14px">In the meantime, if anything else comes to mind, simply reply to this email.</p>
      <p style="font-size:14px;margin-top:26px">Warm regards,<br><strong>FOLD Studio</strong><br>Web design &amp; development<br>hello@fold.studio</p>
    </div>
  </div>`;
}

/**
 * Sends the owner notification and (optionally) visitor acknowledgement.
 * Never throws — email outages must not lose a saved enquiry.
 */
export async function sendEnquiryEmails(enquiry) {
  const status = { owner: 'skipped', visitor: 'skipped' };
  const resend = getClient();
  if (!resend) {
    console.warn('[email] RESEND_API_KEY not configured — skipping enquiry notification email.');
    return status;
  }

  try {
    const ownerResult = await resend.emails.send({
      from: env.mailFrom,
      to: [env.ownerEmail],
      replyTo: enquiry.email,
      subject: `New enquiry — ${enquiry.name} · ${enquiry.service}`,
      html: ownerEmailHtml(enquiry),
    });
    if (ownerResult?.error) throw new Error(ownerResult.error.message || 'Resend rejected the message');
    status.owner = 'sent';
  } catch (err) {
    console.error('[email] owner notification failed:', err.message);
    status.owner = 'failed';
  }

  if (env.sendVisitorAck) {
    try {
      const visitorResult = await resend.emails.send({
        from: env.mailFrom,
        to: [enquiry.email],
        subject: 'We received your enquiry — FOLD Studio',
        html: visitorEmailHtml(enquiry),
      });
      if (visitorResult?.error) throw new Error(visitorResult.error.message || 'Resend rejected the message');
      status.visitor = 'sent';
    } catch (err) {
      console.error('[email] visitor acknowledgement failed:', err.message);
      status.visitor = 'failed';
    }
  }

  return status;
}
