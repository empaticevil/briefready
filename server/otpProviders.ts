import nodemailer from 'nodemailer';

export type EmailProvider = 'resend' | 'smtp' | null;
export type SmsProvider = 'twilio' | null;

export interface ProviderStatus {
  email: { configured: boolean; provider: EmailProvider };
  sms: { configured: boolean; provider: SmsProvider };
}

export function getProviderStatus(): ProviderStatus {
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim() && process.env.EMAIL_FROM?.trim());
  const hasSmtp = Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim() &&
      (process.env.SMTP_FROM?.trim() || process.env.SMTP_USER?.trim())
  );
  const emailProvider: EmailProvider = hasResend ? 'resend' : hasSmtp ? 'smtp' : null;

  const hasTwilio = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_FROM_NUMBER?.trim()
  );

  return {
    email: { configured: emailProvider !== null, provider: emailProvider },
    sms: { configured: hasTwilio, provider: hasTwilio ? 'twilio' : null },
  };
}

function purposeLabel(purpose: string): string {
  switch (purpose) {
    case 'reset_password':
      return 'password reset';
    case 'verify_email':
    case 'verify_phone':
      return 'account verification';
    default:
      return 'verification';
  }
}

export async function sendEmailOtp(to: string, code: string, purpose: string): Promise<{ ok: true; provider: 'resend' | 'smtp' }> {
  const status = getProviderStatus();
  if (!status.email.configured || !status.email.provider) {
    const err = new Error('Email OTP delivery is not configured on this server. Configure RESEND_API_KEY + EMAIL_FROM, or SMTP_HOST/SMTP_USER/SMTP_PASS.');
    (err as Error & { code?: string }).code = 'provider_not_configured';
    throw err;
  }

  const label = purposeLabel(purpose);
  const subject = `BriefReady ${label} code`;
  const text = `Your BriefReady ${label} code is: ${code}\n\nThis code expires in 10 minutes and can only be used once. If you did not request this, you can safely ignore this message.`;
  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#0a0a0b;color:#e8e8ec;padding:28px;border-radius:12px;max-width:460px;margin:0 auto;border:1px solid #2e2e33">
      <div style="letter-spacing:0.14em;font-size:14px;color:#c0c0c5;margin-bottom:18px">BRIEF<b style="color:#fff">READY</b></div>
      <h2 style="margin:0 0 10px;font-size:20px;color:#fff">Your ${label} code</h2>
      <p style="margin:0 0 18px;color:#a8a8b2;font-size:14px;line-height:1.5">Enter this one-time code to continue. It expires in 10 minutes.</p>
      <div style="font-family:ui-monospace,Menlo,monospace;font-size:28px;letter-spacing:0.24em;font-weight:700;color:#fff;background:#16161a;border:1px solid #4a4a52;border-radius:8px;padding:14px 18px;text-align:center">${code}</div>
      <p style="margin:18px 0 0;color:#8a8a92;font-size:12px">If you did not request this code, ignore this email.</p>
    </div>
  `;

  if (status.email.provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM!.trim(),
        to: [to],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      throw new Error(`Email delivery failed (provider status ${res.status}).`);
    }
    return { ok: true, provider: 'resend' };
  }

  // SMTP / Gmail App Password via nodemailer
  const port = Number(process.env.SMTP_PORT || 465);
  const secureEnv = process.env.SMTP_SECURE;
  const secure = secureEnv ? secureEnv === 'true' || secureEnv === '1' : port === 465;
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST!.trim(),
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER!.trim(),
      pass: process.env.SMTP_PASS!.trim(),
    },
  });

  await transporter.sendMail({
    from: (process.env.SMTP_FROM?.trim() || process.env.SMTP_USER!.trim()),
    to,
    subject,
    text,
    html,
  });

  return { ok: true, provider: 'smtp' };
}

export async function sendSmsOtp(to: string, code: string, purpose: string): Promise<{ ok: true; provider: 'twilio' }> {
  const status = getProviderStatus();
  if (!status.sms.configured) {
    const err = new Error('SMS OTP delivery is not configured on this server. Configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER.');
    (err as Error & { code?: string }).code = 'provider_not_configured';
    throw err;
  }

  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const auth = process.env.TWILIO_AUTH_TOKEN!.trim();
  const from = process.env.TWILIO_FROM_NUMBER!.trim();
  const label = purposeLabel(purpose);

  const body = new URLSearchParams({
    To: to,
    From: from,
    Body: `BriefReady ${label} code: ${code}. Expires in 10 minutes. Do not share this code.`,
  });

  const credentials = Buffer.from(`${sid}:${auth}`).toString('base64');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`SMS delivery failed (provider status ${res.status}).`);
  }

  return { ok: true, provider: 'twilio' };
}
