import { useEffect, useState, type FormEvent } from 'react';
import { Icon } from './Icons';
import { api } from '../lib/api';
import { derivePasswordHash, randomSaltHex } from '../lib/crypto';
import type { OtpProvidersStatus, SessionInfo, UserProfile } from '../types/brief';

interface AccountViewProps {
  user: UserProfile;
  historyCount: number;
  providers: OtpProvidersStatus | null;
  onUserUpdated: (user: UserProfile) => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
}

export function AccountView({
  user,
  historyCount,
  providers,
  onUserUpdated,
  onSignOut,
  onNotify,
}: AccountViewProps) {
  // Password change state
  const [pwCur, setPwCur] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwNew2, setPwNew2] = useState('');
  const [pwMsg, setPwMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  // Email OTP state
  const [emailInput, setEmailInput] = useState(user.email || '');
  const [emailCode, setEmailCode] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const [emailMsg, setEmailMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);

  // Phone OTP state
  const [phoneInput, setPhoneInput] = useState(user.phone || '');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneSent, setPhoneSent] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState<{ text: string; kind: 'ok' | 'error' } | null>(null);
  const [phoneBusy, setPhoneBusy] = useState(false);

  // Active sessions state
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [sessBusy, setSessBusy] = useState(false);

  useEffect(() => {
    setEmailInput(user.email || '');
    setPhoneInput(user.phone || '');
  }, [user.email, user.phone]);

  const loadSessions = async () => {
    try {
      const res = await api.sessions();
      if (res.ok) setSessions(res.data.sessions || []);
    } catch {
      // ignore offline
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (pwNew.length < 6) return setPwMsg({ text: 'Use at least 6 characters for the new password.', kind: 'error' });
    if (pwNew !== pwNew2) return setPwMsg({ text: 'The new passwords do not match.', kind: 'error' });
    if (pwNew === pwCur) return setPwMsg({ text: 'Choose a password different from the current one.', kind: 'error' });

    setPwBusy(true);
    try {
      const lookup = await api.lookupUser(user.key);
      if (!lookup.ok) {
        setPwMsg({ text: 'Could not verify current account salt. Sign in again.', kind: 'error' });
        return;
      }
      const oldHash = await derivePasswordHash(pwCur, lookup.data.salt);
      const nextSalt = randomSaltHex(16);
      const nextHash = await derivePasswordHash(pwNew, nextSalt);
      const res = await api.changePassword(oldHash, nextSalt, nextHash);
      if (!res.ok) {
        setPwMsg({ text: res.data.message || 'The current password is incorrect.', kind: 'error' });
        return;
      }
      setPwCur('');
      setPwNew('');
      setPwNew2('');
      setPwMsg({ text: 'Password updated. All other sessions have been signed out.', kind: 'ok' });
      loadSessions();
    } catch (err) {
      setPwMsg({ text: err instanceof Error ? err.message : 'Could not update password.', kind: 'error' });
    } finally {
      setPwBusy(false);
    }
  };

  const handleSendEmailOtp = async (e: FormEvent) => {
    e.preventDefault();
    setEmailMsg(null);
    setEmailBusy(true);
    try {
      const res = await api.requestOtp('email', emailInput.trim());
      if (!res.ok) {
        setEmailMsg({ text: res.data.message || 'Could not send email OTP.', kind: 'error' });
        return;
      }
      setEmailSent(true);
      setEmailMsg({ text: 'A 6-digit verification code has been sent to your email.', kind: 'ok' });
    } catch {
      setEmailMsg({ text: 'Could not reach server.', kind: 'error' });
    } finally {
      setEmailBusy(false);
    }
  };

  const handleVerifyEmailOtp = async (e: FormEvent) => {
    e.preventDefault();
    setEmailMsg(null);
    setEmailBusy(true);
    try {
      const res = await api.verifyOtp('email', emailInput.trim(), emailCode.trim());
      if (!res.ok || !res.data.user) {
        setEmailMsg({ text: res.data.message || 'Incorrect verification code.', kind: 'error' });
        return;
      }
      setEmailSent(false);
      setEmailCode('');
      onUserUpdated(res.data.user);
      setEmailMsg({ text: 'Gmail/email verified successfully.', kind: 'ok' });
    } catch {
      setEmailMsg({ text: 'Could not reach server.', kind: 'error' });
    } finally {
      setEmailBusy(false);
    }
  };

  const handleSendPhoneOtp = async (e: FormEvent) => {
    e.preventDefault();
    setPhoneMsg(null);
    setPhoneBusy(true);
    try {
      const res = await api.requestOtp('sms', phoneInput.trim());
      if (!res.ok) {
        setPhoneMsg({ text: res.data.message || 'Could not send SMS OTP.', kind: 'error' });
        return;
      }
      setPhoneSent(true);
      setPhoneMsg({ text: 'A 6-digit SMS code has been sent to your phone.', kind: 'ok' });
    } catch {
      setPhoneMsg({ text: 'Could not reach server.', kind: 'error' });
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: FormEvent) => {
    e.preventDefault();
    setPhoneMsg(null);
    setPhoneBusy(true);
    try {
      const res = await api.verifyOtp('sms', phoneInput.trim(), phoneCode.trim());
      if (!res.ok || !res.data.user) {
        setPhoneMsg({ text: res.data.message || 'Incorrect verification code.', kind: 'error' });
        return;
      }
      setPhoneSent(false);
      setPhoneCode('');
      onUserUpdated(res.data.user);
      setPhoneMsg({ text: 'Phone number verified successfully.', kind: 'ok' });
    } catch {
      setPhoneMsg({ text: 'Could not reach server.', kind: 'error' });
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleRevokeSession = async (id: string) => {
    setSessBusy(true);
    try {
      const res = await api.revokeSession(id);
      if (res.ok) {
        if (res.data.signedOutCurrent) {
          onSignOut();
          return;
        }
        onNotify('Session revoked.');
        loadSessions();
      }
    } finally {
      setSessBusy(false);
    }
  };

  const handleRevokeOthers = async () => {
    setSessBusy(true);
    try {
      const res = await api.revokeOtherSessions();
      if (res.ok) {
        onNotify(`Signed out ${res.data.removed} other session${res.data.removed === 1 ? '' : 's'}.`);
        loadSessions();
      }
    } finally {
      setSessBusy(false);
    }
  };

  return (
    <section id="v-account">
      <h1>Account &amp; Security</h1>
      <p className="hint">Manage your verified contact methods, password, and active device sessions. Drafts and history are isolated per account.</p>

      <div className="g2">
        {/* Profile Details */}
        <div className="card">
          <div className="ch">
            <Icon id="i-user" />
            <h2>Details</h2>
          </div>
          <dl className="dl">
            <dt>Username</dt>
            <dd>{user.name}</dd>
            <dt>Created</dt>
            <dd>{new Date(user.created).toLocaleDateString(undefined, { dateStyle: 'long' })}</dd>
            <dt>Saved briefs</dt>
            <dd>{historyCount} of 20</dd>
            <dt>Gmail / Email</dt>
            <dd>
              {user.email ? user.email : 'Not added'}{' '}
              {user.email && (
                <span className={`badge-tag ${user.emailVerified ? 'confirmed' : 'unclear'}`}>
                  {user.emailVerified ? 'Verified' : 'Unverified'}
                </span>
              )}
            </dd>
            <dt>Phone</dt>
            <dd>
              {user.phone ? user.phone : 'Not added'}{' '}
              {user.phone && (
                <span className={`badge-tag ${user.phoneVerified ? 'confirmed' : 'unclear'}`}>
                  {user.phoneVerified ? 'Verified' : 'Unverified'}
                </span>
              )}
            </dd>
          </dl>
          <div className="actions">
            <button type="button" className="br-btn ghost sm" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>

        {/* Change Password */}
        <div className="card">
          <div className="ch">
            <Icon id="i-check" />
            <h2>Change password</h2>
          </div>
          <form className="form" style={{ marginTop: 0 }} onSubmit={handlePasswordChange}>
            <label htmlFor="pw-cur" style={{ marginTop: 0 }}>Current password</label>
            <input
              id="pw-cur"
              className="br-input"
              type="password"
              autoComplete="current-password"
              required
              value={pwCur}
              onChange={(e) => setPwCur(e.target.value)}
            />
            <label htmlFor="pw-new">New password (at least 6 characters)</label>
            <input
              id="pw-new"
              className="br-input"
              type="password"
              autoComplete="new-password"
              required
              value={pwNew}
              onChange={(e) => setPwNew(e.target.value)}
            />
            <label htmlFor="pw-new2">Confirm new password</label>
            <input
              id="pw-new2"
              className="br-input"
              type="password"
              autoComplete="new-password"
              required
              value={pwNew2}
              onChange={(e) => setPwNew2(e.target.value)}
            />
            <button className="br-btn primary block" type="submit" disabled={pwBusy}>
              {pwBusy ? 'Updating…' : 'Update password'}
            </button>
          </form>
          {pwMsg && <p className={`msg ${pwMsg.kind}`} role="alert">{pwMsg.text}</p>}
        </div>

        {/* Gmail / Email OTP Verification */}
        <div className="card">
          <div className="ch">
            <Icon id="i-chat" />
            <h2>Gmail / Email OTP verification</h2>
            <span className={`badge-tag ${providers?.email.configured ? 'confirmed' : 'unclear'}`}>
              {providers?.email.configured ? `Ready (${providers.email.provider})` : 'Credentials required'}
            </span>
          </div>
          {!providers?.email.configured && (
            <p className="msg error" style={{ marginTop: 0, marginBottom: '0.8rem' }}>
              Real email OTP delivery requires server credentials: set <code>RESEND_API_KEY</code> + <code>EMAIL_FROM</code>, or Gmail SMTP (<code>SMTP_HOST</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>). OTP codes are never simulated.
            </p>
          )}
          {!emailSent ? (
            <form className="form" style={{ marginTop: 0 }} onSubmit={handleSendEmailOtp}>
              <label htmlFor="email-otp-addr" style={{ marginTop: 0 }}>Gmail / Email address</label>
              <input
                id="email-otp-addr"
                className="br-input"
                type="email"
                placeholder="you@gmail.com"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
              />
              <button className="br-btn primary block" type="submit" disabled={emailBusy}>
                {emailBusy ? 'Sending OTP…' : 'Send email verification OTP'}
              </button>
            </form>
          ) : (
            <form className="form" style={{ marginTop: 0 }} onSubmit={handleVerifyEmailOtp}>
              <label htmlFor="email-otp-code" style={{ marginTop: 0 }}>Enter 6-digit code sent to {emailInput}</label>
              <input
                id="email-otp-code"
                className="br-input"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                required
                value={emailCode}
                onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button className="br-btn primary block" type="submit" disabled={emailBusy}>
                {emailBusy ? 'Verifying…' : 'Verify email OTP'}
              </button>
              <button type="button" className="br-btn ghost block" onClick={() => setEmailSent(false)}>
                Change address / resend
              </button>
            </form>
          )}
          {emailMsg && <p className={`msg ${emailMsg.kind}`} role="alert">{emailMsg.text}</p>}
        </div>

        {/* Phone SMS OTP Verification */}
        <div className="card">
          <div className="ch">
            <Icon id="i-clip" />
            <h2>Phone SMS OTP verification</h2>
            <span className={`badge-tag ${providers?.sms.configured ? 'confirmed' : 'unclear'}`}>
              {providers?.sms.configured ? 'Ready (twilio)' : 'Credentials required'}
            </span>
          </div>
          {!providers?.sms.configured && (
            <p className="msg error" style={{ marginTop: 0, marginBottom: '0.8rem' }}>
              Real SMS OTP delivery requires Twilio server credentials: set <code>TWILIO_ACCOUNT_SID</code>, <code>TWILIO_AUTH_TOKEN</code>, and <code>TWILIO_FROM_NUMBER</code>. OTP codes are never simulated.
            </p>
          )}
          {!phoneSent ? (
            <form className="form" style={{ marginTop: 0 }} onSubmit={handleSendPhoneOtp}>
              <label htmlFor="phone-otp-num" style={{ marginTop: 0 }}>Phone number (E.164 international format)</label>
              <input
                id="phone-otp-num"
                className="br-input"
                type="tel"
                placeholder="+919876543210"
                required
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
              />
              <button className="br-btn primary block" type="submit" disabled={phoneBusy}>
                {phoneBusy ? 'Sending SMS OTP…' : 'Send SMS verification OTP'}
              </button>
            </form>
          ) : (
            <form className="form" style={{ marginTop: 0 }} onSubmit={handleVerifyPhoneOtp}>
              <label htmlFor="phone-otp-code" style={{ marginTop: 0 }}>Enter 6-digit SMS code sent to {phoneInput}</label>
              <input
                id="phone-otp-code"
                className="br-input"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                required
                value={phoneCode}
                onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button className="br-btn primary block" type="submit" disabled={phoneBusy}>
                {phoneBusy ? 'Verifying…' : 'Verify phone OTP'}
              </button>
              <button type="button" className="br-btn ghost block" onClick={() => setPhoneSent(false)}>
                Change number / resend
              </button>
            </form>
          )}
          {phoneMsg && <p className={`msg ${phoneMsg.kind}`} role="alert">{phoneMsg.text}</p>}
        </div>
      </div>

      {/* Active Sessions */}
      <div className="card" style={{ marginTop: '1rem' }}>
        <div className="ch">
          <Icon id="i-clock" />
          <h2>Active sessions</h2>
          {sessions.length > 1 && (
            <button type="button" className="br-btn ghost sm" disabled={sessBusy} onClick={handleRevokeOthers}>
              Sign out other devices
            </button>
          )}
        </div>
        <div className="list">
          {sessions.length === 0 ? (
            <p className="hint" style={{ margin: 0 }}>No active sessions loaded.</p>
          ) : (
            sessions.map((s) => (
              <div className="item" key={s.id}>
                <div className="body">
                  <span className="text">
                    {s.current ? 'This browser session ' : 'Signed-in device '}
                    {s.current && <span className="badge-tag confirmed">Current</span>}
                  </span>
                  <span className="sub">
                    Last active {new Date(s.lastSeen).toLocaleString()} · Expires {new Date(s.exp).toLocaleDateString()}
                  </span>
                  <span className="sub" style={{ opacity: 0.7 }}>{s.userAgent}</span>
                </div>
                {!s.current && (
                  <button
                    type="button"
                    className="br-btn danger sm"
                    disabled={sessBusy}
                    onClick={() => handleRevokeSession(s.id)}
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
