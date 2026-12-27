import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Button } from '../components/Button';
import { Card, CardTitle } from '../components/Card';
import { DashboardLayout } from '../components/DashboardLayout';
import { Field } from '../components/Field';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../contexts/AuthContext';
import { useAction } from '../lib/useAction';
import type { Role, Settings as SettingsData } from '../../shared/types';

export function Settings({ role }: { role: Role }) {
  const { emailsOn, logout } = useAuth();
  const { isBusy, error, run } = useAction();
  const [settings, setSettings] = useState<SettingsData>({ emailNotifications: true });
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    run(async () => setSettings(await api.getSettings()));
  }, []);

  const toggleEmails = async () => {
    setMessage('');
    const next = { emailNotifications: !settings.emailNotifications };
    setSettings(next);
    if (!(await run(() => api.saveSettings(next)))) setSettings(settings);
  };

  const updatePassword = async () => {
    setMessage('');
    if (await run(() => api.changePassword(currentPassword, newPassword))) {
      setMessage('Password updated. Every other device was signed out.');
      setCurrentPassword('');
      setNewPassword('');
    }
  };

  const deleteAccount = async () => {
    setMessage('');
    if (!window.confirm('Permanently delete your account and all associated data?')) return;
    if (await run(() => api.deleteAccount(deletePassword))) await logout();
  };

  return (
    <DashboardLayout role={role}>
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="pb-3"><PageHeader title="Settings" text={emailsOn ? 'Your emails, password and account.' : 'Your password and account.'} /></div>

        {(error || message) && <p role="status" className={`rounded-2xl bg-white px-5 py-4 font-medium ${error ? 'text-red-700' : 'text-black'}`}>{error || message}</p>}

        {emailsOn && (
          <Card className="flex items-center justify-between gap-6">
            <div>
              <CardTitle>Emails</CardTitle>
              <p className="mt-1 text-quiet">Get an email when a contract is signed, a payment is locked, work is sent in, or a payment is released.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.emailNotifications}
              aria-label="Emails about your deals"
              onClick={toggleEmails}
              className={`relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black ${settings.emailNotifications ? 'bg-black' : 'bg-gray-400'}`}
            >
              <span className={`absolute top-1 left-1 h-6 w-6 rounded-full bg-white transition-transform ${settings.emailNotifications ? 'translate-x-6' : ''}`} />
            </button>
          </Card>
        )}

        <Card>
          <CardTitle>Password</CardTitle>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Current password" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            <Field label="New password" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" />
          </div>
          <Button variant="outline" className="mt-5" onClick={updatePassword} disabled={!currentPassword || newPassword.length < 8 || isBusy}>Update Password</Button>
        </Card>

        <Card>
          <CardTitle>Delete account</CardTitle>
          <p className="mt-1 text-quiet">This permanently deletes your account. Finish or cancel your open campaigns first.</p>
          <div className="mt-4 grid items-end gap-4 sm:grid-cols-2">
            <Field label="Your password" type="password" autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} />
            <Button variant="outline" onClick={deleteAccount} disabled={!deletePassword || isBusy} className="justify-self-start text-red-700 hover:border-red-700">Delete Account</Button>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
