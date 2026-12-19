import { useState, type FormEvent } from 'react';
import { api, setMemoryToken } from '../lib/api';
import { derivePasswordHash, randomSaltHex } from '../lib/crypto';
import type { OtpProvidersStatus, UserProfile } from '../types/brief';

interface AuthGateProps {
  providers: OtpProvidersStatus | null;
  onAuthenticated: (user: UserProfile, token: string) => void;
  onBackToHero: () => void;
}

type AuthTab = 'in' | 'up' | 'reset';

export function AuthGate({ providers, onAuthenticated, onBackToHero }: AuthGateProps) {
  const [tab, setTab] = useState<AuthTab>('in');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: 'error' | 'ok' } | null>(null);

  // Sign in state
  const [loginId, setLoginId] = useState('');
  const [loginPass, setLoginPass] = useState('');

  // Sign up state
  const [signupUser, setSignupUser] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPhone, setSignupPhone] = useState('');
  const [signupPass, setSignupPass] = useState('');
  const [signupPass2, setSignupPass2] = useState('');

  // Forgot password OTP state
  const [resetChannel, setResetChannel] = useState<'email' | 'sms'>('email');
  const [resetTarget, setResetTarget] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');
  const [resetNewPass2, setResetNewPass2] = useState('');

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setMsg(null);
    if (next !== 'reset') setResetSent(false);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const id = loginId.trim();
    if (!id || !loginPass) return setMsg({ text: 'Enter your username/email/phone and password.', kind: 'error' });

    setBusy(true);
    try {
      const lookup = await api.lookupUser(id);
      if (lookup.status === 404 || !lookup.ok) {
        setMsg({ text: 'No account found for those credentials. Create one first.', kind: 'error' });
        return;
      }
      const hash = await derivePasswordHash(loginPass, lookup.data.salt);
      const res = await api.login(lookup.data.key, hash);
      if (res.status === 429) {
        setMsg({ text: res.data.message || 'Too many attempts. Wait 15 minutes and try again.', kind: 'error' });
        return;
      }
      if (!res.ok) {
        setMsg({ text: res.data.message || 'Incorrect password. Try again.', kind: 'error' });
        return;
      }
      setMemoryToken(res.data.token);
      onAuthenticated(res.data.user, res.data.token);
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : 'Unable to sign in right now.', kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const name = signupUser.trim();
    if (!/^[A-Za-z0-9._-]{3,32}$/.test(name)) {
      return setMsg({ text: 'Use 3 to 32 letters, numbers, dots, underscores or hyphens.', kind: 'error' });
    }
    if (signupPass.length < 6) {
      return setMsg({ text: 'Use at least 6 characters for the password.', kind: 'error' });
    }
    if (signupPass !== signupPass2) {
      return setMsg({ text: 'The passwords do not match.', kind: 'error' });
    }
    if (signupEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(signupEmail.trim())) {
      return setMsg({ text: 'Enter a valid Gmail or email address.', kind: 'error' });
    }
    if (signupPhone.trim() && !/^\+[1-9]\d{7,14}$/.test(signupPhone.trim())) {
      return setMsg({ text: 'Use international phone format (e.g. +919876543210).', kind: 'error' });
    }

    setBusy(true);
    try {
      const salt = randomSaltHex(16);
      const hash = await derivePasswordHash(signupPass, salt);
      const res = await api.signup({
        name,
        salt,
        hash,
        created: Date.now(),
        email: signupEmail.trim() || undefined,
        phone: signupPhone.trim() || undefined,
      });
      if (!res.ok) {
        setMsg({ text: res.data.message || 'Could not create account.', kind: 'error' });
        return;
      }
      setMemoryToken(res.data.token);
      onAuthenticated(res.data.user, res.data.token);
    } catch (err) {
      setMsg({ text: err instanceof Error ? err.message : 'Unable to create account.', kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleResetRequest = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const target = resetTarget.trim();
    if (!target) return setMsg({ text: resetChannel === 'email' ? 'Enter your verified Gmail/email.' : 'Enter your verified phone number.', kind: 'error' });

    setBusy(true);
    try {
      const res = await api.requestPasswordReset(resetChannel, target);
      if (!res.ok) {
        setMsg({ text: res.data.message || 'Could not send recovery OTP.', kind: 'error' });
        return;
      }
      setResetSent(true);
      setMsg({ text: res.data.message || 'If a verified account matches, a 6-digit recovery code has been sent.', kind: 'ok' });
    } catch {
      setMsg({ text: 'Could not reach the server.', kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleResetConfirm = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    if (!/^\d{6}$/.test(resetCode.trim())) {
      return setMsg({ text: 'Enter the 6-digit recovery code.', kind: 'error' });
    }
    if (resetNewPass.length < 6) {
      return setMsg({ text: 'Use at least 6 characters for the new password.', kind: 'error' });
    }
    if (resetNewPass !== resetNewPass2) {
      return setMsg({ text: 'The new passwords do not match.', kind: 'error' });
    }

    setBusy(true);
    try {
      const salt = randomSaltHex(16);
      const hash = await derivePasswordHash(resetNewPass, salt);
      const res = await api.confirmPasswordReset({
        channel: resetChannel,
        target: resetTarget.trim(),
        code: resetCode.trim(),
        salt,
        hash,
      });
      if (!res.ok) {
        setMsg({ text: res.data.message || 'Could not verify recovery code.', kind: 'error' });
        return;
      }
      setResetSent(false);
      setResetCode('');
      setResetNewPass('');
      setResetNewPass2('');
      setTab('in');
      setMsg({ text: 'Password reset successfully. Sign in with your new password.', kind: 'ok' });
    } catch {
      setMsg({ text: 'Could not reach the server.', kind: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const emailReady = providers?.email.configured ?? false;
  const smsReady = providers?.sms.configured ?? false;

  return (
    <div className="br-auth-gate" id="auth-gate">
      <div className="auth-card">
        <div className="brand">
          <span className="mark">◆</span>
          Brief<b>Ready</b>
        </div>
        <h1>
          {tab === 'in' ? 'Welcome back' : tab === 'up' ? 'Create your account' : 'Reset password'}
        </h1>
        <p className="auth-lede">From vague project requests to clear, actionable briefs.</p>

        <div className="tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'in'}
            className={`tab${tab === 'in' ? ' active' : ''}`}
            onClick={() => switchTab('in')}
          >
            Sign in
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'up'}
            className={`tab${tab === 'up' ? ' active' : ''}`}
            onClick={() => switchTab('up')}
          >
            Create account
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'reset'}
            className={`tab${tab === 'reset' ? ' active' : ''}`}
            onClick={() => switchTab('reset')}
          >
            Forgot
          </button>
        </div>

        {tab === 'in' && (
          <form className="form" onSubmit={handleLogin}>
            <label htmlFor="login-user">Username, verified email, or phone</label>
            <input
              id="login-user"
              className="br-input"
              autoComplete="username"
              required
              maxLength={80}
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
            />
            <label htmlFor="login-pass">Password</label>
            <input
              id="login-pass"
              className="br-input"
              type="password"
              autoComplete="current-password"
              required
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
            />
            <button className="br-btn primary block" type="submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        )}

        {tab === 'up' && (
          <form className="form" onSubmit={handleSignup}>
            <label htmlFor="signup-user">Username</label>
            <input
              id="signup-user"
              className="br-input"
              autoComplete="username"
              required
              maxLength={32}
              value={signupUser}
              onChange={(e) => setSignupUser(e.target.value)}
            />
            <label htmlFor="signup-email">Gmail / email (optional, for OTP verification &amp; recovery)</label>
            <input
              id="signup-email"
              className="br-input"
              type="email"
              autoComplete="email"
              placeholder="you@gmail.com"
              value={signupEmail}
              onChange={(e) => setSignupEmail(e.target.value)}
            />
            <label htmlFor="signup-phone">Phone number (optional, E.164 format)</label>
            <input
              id="signup-phone"
              className="br-input"
              type="tel"
              autoComplete="tel"
              placeholder="+919876543210"
              value={signupPhone}
              onChange={(e) => setSignupPhone(e.target.value)}
            />
            <label htmlFor="signup-pass">Password (at least 6 characters)</label>
            <input
              id="signup-pass"
              className="br-input"
              type="password"
              autoComplete="new-password"
              required
              value={signupPass}
              onChange={(e) => setSignupPass(e.target.value)}
            />
            <label htmlFor="signup-pass2">Confirm password</label>
            <input
              id="signup-pass2"
              className="br-input"
              type="password"
              autoComplete="new-password"
              required
              value={signupPass2}
              onChange={(e) => setSignupPass2(e.target.value)}
            />
            <button className="br-btn primary block" type="submit" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </form>
        )}

        {tab === 'reset' && (
          <div className="form">
            <label>Recovery channel</label>
            <div className="tabs" role="radiogroup" aria-label="Recovery channel">
              <button
                type="button"
                className={`tab${resetChannel === 'email' ? ' active' : ''}`}
                onClick={() => {
                  setResetChannel('email');
                  setResetSent(false);
                  setMsg(null);
                }}
              >
                Gmail / Email OTP
              </button>
              <button
                type="button"
                className={`tab${resetChannel === 'sms' ? ' active' : ''}`}
                onClick={() => {
                  setResetChannel('sms');
                  setResetSent(false);
                  setMsg(null);
                }}
              >
                Phone SMS OTP
              </button>
            </div>

            {((resetChannel === 'email' && !emailReady) || (resetChannel === 'sms' && !smsReady)) && (
              <p className="msg error" role="note">
                {resetChannel === 'email'
                  ? 'Real email OTP delivery is not yet configured on this server. Add RESEND_API_KEY + EMAIL_FROM (or Gmail SMTP credentials) in server environment variables. Codes are never simulated.'
                  : 'Real SMS OTP delivery is not yet configured on this server. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER in server environment variables. Codes are never simulated.'}
              </p>
            )}

            {!resetSent ? (
              <form onSubmit={handleResetRequest}>
                <label htmlFor="reset-target">
                  {resetChannel === 'email' ? 'Verified Gmail / email address' : 'Verified phone number (E.164)'}
                </label>
                <input
                  id="reset-target"
                  className="br-input"
                  type={resetChannel === 'email' ? 'email' : 'tel'}
                  placeholder={resetChannel === 'email' ? 'you@gmail.com' : '+919876543210'}
                  required
                  value={resetTarget}
                  onChange={(e) => setResetTarget(e.target.value)}
                />
                <button className="br-btn primary block" type="submit" disabled={busy}>
                  {busy ? 'Sending code…' : 'Send 6-digit OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetConfirm}>
                <label htmlFor="reset-code">6-digit recovery code</label>
                <input
                  id="reset-code"
                  className="br-input"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
                <label htmlFor="reset-new-pass">New password (at least 6 characters)</label>
                <input
                  id="reset-new-pass"
                  className="br-input"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={resetNewPass}
                  onChange={(e) => setResetNewPass(e.target.value)}
                />
                <label htmlFor="reset-new-pass2">Confirm new password</label>
                <input
                  id="reset-new-pass2"
                  className="br-input"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={resetNewPass2}
                  onChange={(e) => setResetNewPass2(e.target.value)}
                />
                <button className="br-btn primary block" type="submit" disabled={busy}>
                  {busy ? 'Resetting…' : 'Verify OTP & reset password'}
                </button>
                <button
                  type="button"
                  className="br-btn ghost block"
                  onClick={() => setResetSent(false)}
                >
                  Change contact / resend
                </button>
              </form>
            )}
          </div>
        )}

        {msg && (
          <p className={`msg ${msg.kind}`} role="alert">
            {msg.text}
          </p>
        )}

        <p className="note">
          Accounts, drafts and history sync securely to the server across browsers and devices.
        </p>
        <div style={{ textAlign: 'center', marginTop: '0.85rem' }}>
          <button type="button" className="link" onClick={onBackToHero}>
            &larr; Back to showcase
          </button>
        </div>
      </div>
    </div>
  );
}
