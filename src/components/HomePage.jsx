import { useState, useEffect, useRef } from 'react';
import { useTheme } from '../ThemeContext';
import { authAPI } from '../api';
import './HomePage.css';

function generateCaptcha() {
  const a = Math.floor(Math.random() * 10) + 1;
  const b = Math.floor(Math.random() * 10) + 1;
  const ops = ['+', '-', '×'];
  const op = ops[Math.floor(Math.random() * ops.length)];
  let answer;
  if (op === '+') answer = a + b;
  else if (op === '-') answer = a - b;
  else answer = a * b;
  return { question: `${a} ${op} ${b} = ?`, answer };
}

function HomePage({ onLogin }) {
  const { theme, toggleTheme } = useTheme();
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('login'); // login | register | forgot
  const [formData, setFormData] = useState({
    email: '', password: '', firstName: '', middleName: '',
    lastName: '', confirmPassword: '', role: 'student'
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const [captcha, setCaptcha] = useState(generateCaptcha());
  const [captchaInput, setCaptchaInput] = useState('');
  const [captchaError, setCaptchaError] = useState('');

  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpTimer, setOtpTimer] = useState(0);
  const [otpLoading, setOtpLoading] = useState(false);
  const timerRef = useRef(null);

  // Forgot password state
  const [forgotStep, setForgotStep] = useState(1); // 1=email, 2=otp+newpass
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  useEffect(() => {
    if (otpTimer > 0) {
      timerRef.current = setTimeout(() => setOtpTimer(t => t - 1), 1000);
    }
    return () => clearTimeout(timerRef.current);
  }, [otpTimer]);

  const refreshCaptcha = () => {
    setCaptcha(generateCaptcha());
    setCaptchaInput('');
    setCaptchaError('');
  };

  const handleSendOTP = async () => {
    if (!formData.email.trim() || !/\S+@\S+\.\S+/.test(formData.email)) {
      setError('Enter a valid email to receive OTP.');
      return;
    }
    setOtpLoading(true);
    try {
      await authAPI.sendOtp(formData.email);
      setOtpSent(true);
      setOtpTimer(60);
      setOtpError('');
      setError('');
      setSuccess('OTP sent to ' + formData.email);
    } catch (err) {
      const msg = err.response?.data?.error || '';
      if (msg.includes('already registered')) {
        setError('This email is already registered. Please login.');
      } else {
        setError(msg || 'Failed to send OTP. Please try again.');
      }
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOTP = async () => {
    if (!otpInput.trim()) { setOtpError('Enter the OTP.'); return; }
    setOtpLoading(true);
    try {
      await authAPI.verifyOtp(formData.email, otpInput.trim());
      setOtpVerified(true);
      setOtpError('');
      setSuccess('✅ Email verified successfully!');
    } catch (err) {
      setOtpError(err.response?.data?.error || 'Invalid or expired OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOTP = async () => {
    setOtpLoading(true);
    try {
      await authAPI.sendOtp(formData.email);
      setOtpTimer(60);
      setOtpInput('');
      setOtpError('');
      setSuccess('OTP resent to ' + formData.email);
    } catch (err) {
      setOtpError(err.response?.data?.error || 'Failed to resend OTP.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleForgotSendOtp = async (e) => {
    e.preventDefault();
    if (!formData.email.trim()) { setError('Enter your registered email.'); return; }
    setLoading(true);
    try {
      await authAPI.forgotPassword(formData.email);
      setForgotStep(2);
      setOtpTimer(60);
      setSuccess('OTP sent to ' + formData.email);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Email not found.');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotReset = async (e) => {
    e.preventDefault();
    if (!forgotOtp.trim()) { setError('Enter the OTP.'); return; }
    if (newPassword.length < 6) { setError('Password must be at least 6 characters.'); return; }
    if (newPassword !== confirmNewPassword) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      await authAPI.resetPassword(formData.email, forgotOtp, newPassword);
      setSuccess('✅ Password reset successfully! Please login.');
      setAuthMode('login');
      setForgotStep(1);
      setForgotOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      if (authMode === 'login') {
        if (!formData.email.trim()) { setError('Email is required!'); setLoading(false); return; }
        if (!formData.password.trim()) { setError('Password is required!'); setLoading(false); return; }
        if (captchaInput.trim() === '') { setCaptchaError('Please solve the CAPTCHA.'); setLoading(false); return; }
        if (parseInt(captchaInput) !== captcha.answer) {
          setCaptchaError('❌ Wrong CAPTCHA answer. Try again.');
          refreshCaptcha();
          setLoading(false);
          return;
        }

        const res = await authAPI.login({ email: formData.email, password: formData.password });
        const { token, role, userId, name, email } = res.data;
        sessionStorage.setItem('token', token);
        sessionStorage.setItem(`token_${role}`, token);
        sessionStorage.setItem('userId', userId);
        sessionStorage.setItem('role', role);
        onLogin({ token, role, userId, name, email });

      } else {
        if (!formData.firstName.trim()) { setError('First name is required!'); setLoading(false); return; }
        if (!formData.lastName.trim()) { setError('Last name is required!'); setLoading(false); return; }
        if (!formData.email.trim()) { setError('Email is required!'); setLoading(false); return; }
        if (!/\S+@\S+\.\S+/.test(formData.email)) { setError('Enter a valid email!'); setLoading(false); return; }
        if (!formData.password.trim()) { setError('Password is required!'); setLoading(false); return; }
        if (formData.password.length < 6) { setError('Password must be at least 6 characters!'); setLoading(false); return; }
        if (formData.password !== formData.confirmPassword) { setError('Passwords do not match!'); setLoading(false); return; }
        if (!otpSent) { setError('Please send OTP to verify your email first.'); setLoading(false); return; }
        if (!otpVerified) { setError('Please verify your email OTP before registering.'); setLoading(false); return; }

        const res = await authAPI.register({
          firstName: formData.firstName,
          middleName: formData.middleName,
          lastName: formData.lastName,
          email: formData.email,
          password: formData.password,
          role: formData.role
        });
        const { token, role, userId, name, email } = res.data;
        sessionStorage.setItem('token', token);
        sessionStorage.setItem(`token_${role}`, token);
        sessionStorage.setItem('userId', userId);
        sessionStorage.setItem('role', role);
        onLogin({ token, role, userId, name, email });
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Please try again.');
      refreshCaptcha();
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError('');
    setSuccess('');
  };

  const handleOpenAuth = (mode) => {
    setShowAuth(true);
    setAuthMode(mode);
    setError('');
    setSuccess('');
    setOtpSent(false);
    setOtpVerified(false);
    setOtpInput('');
    setCaptchaInput('');
    setCaptchaError('');
    setForgotStep(1);
    setForgotOtp('');
    setNewPassword('');
    setConfirmNewPassword('');
    refreshCaptcha();
    setFormData({ email: '', password: '', firstName: '', middleName: '', lastName: '', confirmPassword: '', role: 'student' });
  };

  return (
    <div className="home-page">
      <nav className="navbar">
        <div className="logo">🎓 MyDigitalAura</div>
        <div className="nav-buttons">
          <button className="theme-toggle" onClick={toggleTheme}>
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          <button onClick={() => handleOpenAuth('login')}>Login</button>
          <button onClick={() => handleOpenAuth('register')}>Register</button>
        </div>
      </nav>

      <div className="hero">
        <h1>Build Your Academic Portfolio</h1>
        <p>Showcase your projects, track progress, and get feedback from educators</p>
      </div>

      <div className="features">
        <div className="feature-card">
          <div className="feature-icon">👨🎓</div>
          <h3>Student Dashboard</h3>
          <p>Upload projects, track milestones, and view feedback</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">👩🏫</div>
          <h3>Admin Dashboard</h3>
          <p>Review submissions, provide feedback, and approve projects</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon">📊</div>
          <h3>Progress Tracking</h3>
          <p>Monitor your academic journey with detailed analytics</p>
        </div>
      </div>

      {showAuth && (
        <div className="auth-modal" onClick={() => setShowAuth(false)}>
          <div className="auth-container" onClick={(e) => e.stopPropagation()}>
            <button className="close-btn" onClick={() => setShowAuth(false)}>×</button>
            <div style={{ flex: 1 }}>
              {authMode !== 'forgot' && (
                <div className="auth-tabs">
                  <button
                    className={`auth-tab ${authMode === 'login' ? 'active' : ''}`}
                    onClick={() => { setAuthMode('login'); setError(''); setSuccess(''); refreshCaptcha(); }}
                  >🔐 Login</button>
                  <button
                    className={`auth-tab ${authMode === 'register' ? 'active' : ''}`}
                    onClick={() => { setAuthMode('register'); setError(''); setSuccess(''); setOtpSent(false); setOtpVerified(false); setOtpInput(''); }}
                  >📝 Register</button>
                </div>
              )}

              {authMode === 'forgot' && (
                <div>
                  <h3 style={{ marginBottom: '1.5rem', color: 'var(--text-primary)' }}>🔑 Reset Password</h3>
                  {error && <div style={{ color: '#dc3545', marginBottom: '1rem', padding: '0.7rem 1rem', background: 'rgba(220,53,69,0.1)', borderRadius: '8px', border: '1px solid rgba(220,53,69,0.3)', fontSize: '0.9rem' }}>{error}</div>}
                  {success && <div style={{ color: '#28a745', marginBottom: '1rem', padding: '0.7rem 1rem', background: 'rgba(40,167,69,0.1)', borderRadius: '8px', border: '1px solid rgba(40,167,69,0.3)', fontSize: '0.9rem' }}>{success}</div>}

                  {forgotStep === 1 ? (
                    <form onSubmit={handleForgotSendOtp}>
                      <div className="form-group">
                        <label>Registered Email</label>
                        <input type="email" name="email" placeholder="Enter your email" value={formData.email} onChange={handleChange} required />
                      </div>
                      <button type="submit" className="submit-btn" disabled={loading}>{loading ? '⏳ Sending...' : 'Send OTP'}</button>
                    </form>
                  ) : (
                    <form onSubmit={handleForgotReset}>
                      <div className="form-group">
                        <label>OTP</label>
                        <input type="text" placeholder="Enter 6-digit OTP" value={forgotOtp} onChange={e => { setForgotOtp(e.target.value); setError(''); }} maxLength={6} />
                      </div>
                      <div className="form-group">
                        <label>New Password</label>
                        <input type="password" placeholder="Min 6 characters" value={newPassword} onChange={e => { setNewPassword(e.target.value); setError(''); }} />
                      </div>
                      <div className="form-group">
                        <label>Confirm New Password</label>
                        <input type="password" placeholder="Re-enter new password" value={confirmNewPassword} onChange={e => { setConfirmNewPassword(e.target.value); setError(''); }} />
                      </div>
                      <button type="submit" className="submit-btn" disabled={loading}>{loading ? '⏳ Resetting...' : 'Reset Password'}</button>
                    </form>
                  )}
                  <div style={{ textAlign: 'center', marginTop: '1rem' }}>
                    <span onClick={() => { setAuthMode('login'); setError(''); setSuccess(''); setForgotStep(1); }} style={{ color: '#667eea', cursor: 'pointer', fontWeight: '600' }}>← Back to Login</span>
                  </div>
                </div>
              )}

              {authMode !== 'forgot' && (
                <form className="auth-form" onSubmit={handleSubmit}>
                  {error && (
                    <div style={{ color: '#dc3545', marginBottom: '1rem', padding: '0.7rem 1rem', background: 'rgba(220,53,69,0.1)', borderRadius: '8px', border: '1px solid rgba(220,53,69,0.3)', fontSize: '0.9rem' }}>
                      {error}
                    </div>
                  )}
                  {success && (
                    <div style={{ color: '#28a745', marginBottom: '1rem', padding: '0.7rem 1rem', background: 'rgba(40,167,69,0.1)', borderRadius: '8px', border: '1px solid rgba(40,167,69,0.3)', fontSize: '0.9rem' }}>
                      {success}
                    </div>
                  )}

                  {authMode === 'register' && (
                    <>
                      <div className="form-group">
                        <label>First Name</label>
                        <input type="text" name="firstName" placeholder="Enter your first name" value={formData.firstName} onChange={handleChange} required />
                      </div>
                      <div className="form-group">
                        <label>Middle Name</label>
                        <input type="text" name="middleName" placeholder="Optional" value={formData.middleName} onChange={handleChange} />
                      </div>
                      <div className="form-group">
                        <label>Last Name</label>
                        <input type="text" name="lastName" placeholder="Enter your last name" value={formData.lastName} onChange={handleChange} required />
                      </div>
                    </>
                  )}

                  <div className="form-group">
                    <label>Email Address</label>
                    <input type="email" name="email" placeholder="Enter your email" value={formData.email} onChange={handleChange} required />
                  </div>

                  {authMode === 'register' && (
                    <div className="otp-section">
                      <div className="otp-header">
                        <span>📧 Email Verification</span>
                        {otpVerified && <span className="otp-verified-badge">✅ Verified</span>}
                      </div>
                      {!otpVerified && (
                        <>
                          {!otpSent ? (
                            <button type="button" className="otp-send-btn" onClick={handleSendOTP} disabled={otpLoading}>
                              {otpLoading ? 'Sending...' : 'Send OTP to Email'}
                            </button>
                          ) : (
                            <div className="otp-input-row">
                              <input type="text" placeholder="Enter 6-digit OTP" value={otpInput}
                                onChange={(e) => { setOtpInput(e.target.value); setOtpError(''); }}
                                maxLength={6} className="otp-input" />
                              <button type="button" className="otp-verify-btn" onClick={handleVerifyOTP} disabled={otpLoading}>
                                {otpLoading ? '...' : 'Verify'}
                              </button>
                            </div>
                          )}
                          {otpError && <p className="otp-error">{otpError}</p>}
                          {otpSent && !otpVerified && (
                            <div className="otp-resend-row">
                              {otpTimer > 0
                                ? <span className="otp-timer">Resend OTP in {otpTimer}s</span>
                                : <button type="button" className="otp-resend-btn" onClick={handleResendOTP} disabled={otpLoading}>🔄 Resend OTP</button>
                              }
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  <div className="form-group">
                    <label>Password</label>
                    <input type="password" name="password" placeholder="Enter your password" value={formData.password} onChange={handleChange} required />
                  </div>

                  {authMode === 'register' && (
                    <div className="form-group">
                      <label>Confirm Password</label>
                      <input type="password" name="confirmPassword" placeholder="Re-enter your password" value={formData.confirmPassword} onChange={handleChange} required />
                    </div>
                  )}

                  <div className="form-group">
                    <label>Role</label>
                    <select name="role" value={formData.role} onChange={handleChange}>
                      <option value="student">👨🎓 Student</option>
                      <option value="admin">👩🏫 Admin (Teacher/Institution)</option>
                    </select>
                  </div>

                  {authMode === 'login' && (
                    <div className="captcha-section">
                      <div className="captcha-header">🔒 Security Check</div>
                      <div className="captcha-box">
                        <span className="captcha-question">{captcha.question}</span>
                        <button type="button" className="captcha-refresh" onClick={refreshCaptcha} title="Refresh CAPTCHA">🔄</button>
                      </div>
                      <input type="number" placeholder="Enter your answer" value={captchaInput}
                        onChange={(e) => { setCaptchaInput(e.target.value); setCaptchaError(''); }}
                        className="captcha-input" />
                      {captchaError && <p className="captcha-error">{captchaError}</p>}
                    </div>
                  )}

                  <button type="submit" className="submit-btn" disabled={loading}>
                    {loading ? '⏳ Please wait...' : authMode === 'login' ? '🔐 Login' : '📝 Create Account'}
                  </button>

                  <div style={{ textAlign: 'center', marginTop: '1rem', color: '#6c757d' }}>
                    {authMode === 'login' ? (
                      <p>
                        Don't have an account? <span onClick={() => { setAuthMode('register'); setError(''); setSuccess(''); }} style={{ color: '#667eea', cursor: 'pointer', fontWeight: '600' }}>Register</span>
                        <br />
                        <span onClick={() => { setAuthMode('forgot'); setError(''); setSuccess(''); setForgotStep(1); }} style={{ color: '#667eea', cursor: 'pointer', fontWeight: '600', fontSize: '0.9rem' }}>Forgot Password?</span>
                      </p>
                    ) : (
                      <p>Already have an account? <span onClick={() => { setAuthMode('login'); setError(''); setSuccess(''); refreshCaptcha(); }} style={{ color: '#667eea', cursor: 'pointer', fontWeight: '600' }}>Login</span></p>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <footer className="footer">
        <p>© Copyright {new Date().getFullYear()} Swetha, Poojitha, Mohitha</p>
      </footer>
    </div>
  );
}

export default HomePage;
