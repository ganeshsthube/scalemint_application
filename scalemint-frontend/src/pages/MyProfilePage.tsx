import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { MyProfile } from '../types/profile';

async function fetchMyProfile(): Promise<MyProfile> {
  const response = await api.get('/profile/me');
  return response.data;
}

async function updateMyProfile(name: string): Promise<MyProfile> {
  const response = await api.patch('/profile/me', { name });
  return response.data;
}

async function changeMyPassword(currentPassword: string, newPassword: string): Promise<void> {
  await api.patch('/profile/me/password', { currentPassword, newPassword });
}

export function MyProfilePage() {
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [nameSaved, setNameSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  const { data: profile, isLoading: profileLoading, isError: profileError, refetch: refetchProfile } = useQuery({
    queryKey: ['my-profile'],
    queryFn: fetchMyProfile,
  });

  useEffect(() => {
    if (profile) setName(profile.name ?? '');
  }, [profile]);

  const nameMutation = useMutation({
    mutationFn: () => updateMyProfile(name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
      setNameSaved(true);
      setTimeout(() => setNameSaved(false), 2500);
    },
  });

  const passwordMutation = useMutation({
    mutationFn: () => changeMyPassword(currentPassword, newPassword),
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError(null);
      setPasswordSaved(true);
      setTimeout(() => setPasswordSaved(false), 2500);
    },
    onError: (error: unknown) => {
      const message = (error as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setPasswordError(message || 'Could not change password.');
    },
  });

  function handleNameSubmit(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) nameMutation.mutate();
  }

  function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    passwordMutation.mutate();
  }

  return (
    <div className="max-w-xl">
      <Link to="/workspaces" className="mb-4 inline-block text-sm text-gray-500 hover:text-gray-900">
        ← Back
      </Link>

      <h1 className="mb-6 text-xl font-semibold text-gray-900">My Profile</h1>

      {profileLoading && <p className="text-sm text-gray-500">Loading your profile...</p>}

      {profileError && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p className="mb-2">Couldn't load your profile. Check your connection and try again.</p>
          <button
            type="button"
            onClick={() => refetchProfile()}
            className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            Retry
          </button>
        </div>
      )}

      {profile && (
        <>
      <div className="mb-8 rounded-lg border border-gray-200 bg-white p-4">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Account</p>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-gray-500">Email</dt>
            <dd className="mt-1 text-sm font-medium text-gray-900">{profile?.email ?? '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Role</dt>
            <dd className="mt-1 text-sm font-medium text-gray-900">{profile?.role.replace('_', ' ') ?? '—'}</dd>
          </div>
        </dl>
      </div>

      <form
        onSubmit={handleNameSubmit}
        className="mb-8 space-y-3 rounded-lg border border-gray-200 bg-white p-4"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Name</p>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          required
          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
        />
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={nameMutation.isPending || !name.trim()}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {nameMutation.isPending ? 'Saving...' : 'Save Name'}
          </button>
          {nameSaved && <span className="text-xs text-green-700">Saved.</span>}
        </div>
      </form>

      <form
        onSubmit={handlePasswordSubmit}
        className="space-y-3 rounded-lg border border-gray-200 bg-white p-4"
      >
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Change Password</p>
        <div>
          <label className="mb-1 block text-xs text-gray-500">Current password</label>
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray-500">New password</label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={8}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-gray-500">Confirm new password</label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={8}
            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-500 focus:outline-none"
          />
        </div>
        {passwordError && <p className="text-xs text-red-600">{passwordError}</p>}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={passwordMutation.isPending || !currentPassword || !newPassword || !confirmPassword}
            className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            {passwordMutation.isPending ? 'Saving...' : 'Change Password'}
          </button>
          {passwordSaved && <span className="text-xs text-green-700">Password updated.</span>}
        </div>
      </form>
        </>
      )}
    </div>
  );
}
