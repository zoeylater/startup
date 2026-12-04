import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../utils/apiResponse';

export default function Login({ user, onLogin, onLogout }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(event, endpoint) {
    event.preventDefault();
    const form = event.currentTarget instanceof HTMLFormElement
      ? event.currentTarget
      : event.currentTarget.form;
    if (form && !form.reportValidity()) {
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onLogin(email.trim(), password, endpoint);
      setPassword('');
      navigate('/');
    } catch (authError) {
      setError(getApiErrorMessage(authError, 'Authentication failed.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="container py-4">
      <section className="card auth-card shadow-sm border-0 rounded-4">
        <div className="auth-card-inner p-3 p-md-4">
          <h2 className="mb-3">Sign In</h2>
          {user
            ? <p className="mb-0">You are signed in as <strong>{user}</strong>.</p>
            : <p className="mb-0">Sign in or create an account to continue to today’s music challenge.</p>}
        </div>
      </section>

      <section className="card auth-form-card shadow-sm border-0 rounded-4 mt-4">
        <div className="auth-form-card-inner p-3 p-md-4">
          {user ? (
            <button
              type="button"
              className="btn btn-primary px-4"
              onClick={onLogout}
            >
              Sign Out
            </button>
          ) : (
            <form onSubmit={(event) => handleSubmit(event, '/api/auth/login')} className="row g-3">
              <div className="col-12">
                <label htmlFor="email" className="form-label">Email</label>
                <input
                  id="email"
                  type="email"
                  name="email"
                  className="form-control"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
              <div className="col-12">
                <label htmlFor="password" className="form-label">Password</label>
                <div className="password-input-wrapper">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    className="form-control password-input"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    required
                  />
                  <button
                    type="button"
                    className="password-visibility-toggle"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-controls="password"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((isVisible) => !isVisible)}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      {showPassword ? (
                        <>
                          <path d="M3 3l18 18" />
                          <path d="M10.6 10.6a2 2 0 002.8 2.8" />
                          <path d="M9.9 5.2A10.9 10.9 0 0112 5c6.4 0 10 7 10 7a13.2 13.2 0 01-3.1 3.8" />
                          <path d="M6.6 6.6A13.5 13.5 0 002 12s3.6 7 10 7a10.8 10.8 0 005.4-1.4" />
                        </>
                      ) : (
                        <>
                          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                          <circle cx="12" cy="12" r="3" />
                        </>
                      )}
                    </svg>
                  </button>
                </div>
              </div>
              {error && <div className="col-12 auth-error" role="alert">{error}</div>}
              <div className="col-12 auth-actions">
                <button type="submit" className="btn btn-primary px-4" disabled={submitting}>
                  Sign In
                </button>
                <button
                  type="button"
                  className="btn auth-register-button px-4"
                  disabled={submitting}
                  onClick={(event) => handleSubmit(event, '/api/auth/create')}
                >
                  Register
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
