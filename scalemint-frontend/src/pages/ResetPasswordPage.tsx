import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { api } from '../lib/api';

export function ResetPasswordPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(location.hash.slice(1)).get('token') ?? '';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    if (token && password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      if (!token) {
        const response = await api.post('/auth/password-reset/request', { email });
        setMessage(response.data.message);
      } else {
        await api.post('/auth/password-reset/complete', { token, newPassword: password });
        navigate('/login?passwordReset=success', { replace: true });
      }
    } catch (cause) {
      const detail = isAxiosError(cause) ? cause.response?.data?.message : null;
      setError(detail || (token ? 'This reset link may have expired. Request another link and try again.' : 'Could not request a reset link right now. Please try again shortly.'));
    } finally {
      setLoading(false);
    }
  }

  return <main className="flex min-h-svh items-center justify-center bg-gray-50 px-4 py-8">
    <form onSubmit={submit} autoComplete="on" className="w-full max-w-md space-y-4 rounded-xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
      <div>
        <p className="text-sm font-semibold text-teal-700">ScaleMint</p>
        <h1 className="mt-2 text-xl font-semibold text-gray-900">{token ? 'Choose a new password' : 'Reset your password'}</h1>
        <p className="mt-1 text-sm text-gray-600">{token ? 'Use at least 8 characters. This will sign out your other sessions.' : 'Enter your account email and we’ll send a one-time reset link if it matches an active account.'}</p>
      </div>
      {!token ? <label className="block text-sm font-medium text-gray-700">Email
        <input name="email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} onInput={event => setEmail(event.currentTarget.value)} onBlur={event => setEmail(event.currentTarget.value)} className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" />
      </label> : <>
        <label className="block text-sm font-medium text-gray-700">New password
          <input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={event => setPassword(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" />
        </label>
        <label className="block text-sm font-medium text-gray-700">Confirm new password
          <input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3" />
        </label>
      </>}
      {message && <p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{message}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={loading} className="min-h-11 w-full rounded-lg bg-slate-900 px-4 font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
        {loading ? 'Please wait…' : token ? 'Update password' : 'Send reset link'}
      </button>
      <p className="text-center text-sm"><Link to="/login" className="font-medium text-teal-800 underline-offset-2 hover:underline">Back to sign in</Link></p>
    </form>
  </main>;
}
