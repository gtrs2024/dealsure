import { useState, type FormEvent } from 'react';
import { api } from '../api/client';
import { Button } from '../components/Button';
import { DealStory } from '../components/DealStory';
import { Field } from '../components/Field';
import { useAuth } from '../contexts/AuthContext';
import { useAction } from '../lib/useAction';
import type { Role } from '../../shared/types';

const roles: { value: Role; label: string; text: string }[] = [
  { value: 'creator', label: 'Creator', text: 'I make the content' },
  { value: 'brand', label: 'Brand', text: 'I pay for the content' },
];

export function Landing() {
  const { setUser } = useAuth();
  const { isBusy, error, setError, run } = useAction();

  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('creator');
  const [name, setName] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password || (!isLogin && !name)) {
      setError('Please fill in all fields');
      return;
    }
    await run(async () => {
      const { user } = isLogin ? await api.login(email, password) : await api.register({ role, name, email, password });
      setUser(user);
    });
  };

  const switchForm = () => {
    setIsLogin(!isLogin);
    setError('');
  };

  return (
    <div className="flex min-h-screen flex-col bg-white lg:flex-row">
      <div className="flex w-full flex-col items-center justify-center px-6 py-14 sm:p-12 lg:w-1/2">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <h1 className="text-[2.75rem] font-bold leading-none tracking-tight text-black">Welcome to DEALSURE</h1>
            <p className="text-lg text-gray-600">{isLogin ? 'Sign in to your portal to continue' : 'Create your account first. Next, you add the details your deals need.'}</p>
          </div>

          {/* The story next to the form holds still while someone is typing. */}
          <form noValidate onSubmit={handleSubmit} onFocus={() => setIsTyping(true)} onBlur={() => setIsTyping(false)}>
            {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}

            <div className="deal-roles -mx-1" data-open={!isLogin} inert={isLogin}>
              <fieldset className="min-h-0 overflow-hidden">
                <legend className="px-1 font-medium text-gray-700">I am a...</legend>
                <div className="grid grid-cols-2 gap-3 p-1 pb-4">
                  {roles.map(({ value, label, text }) => (
                    <label
                      key={value}
                      className="cursor-pointer rounded-xl border border-gray-300 px-4 py-3 transition-colors hover:border-black has-checked:border-black has-checked:bg-black has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-black has-focus-visible:ring-offset-2"
                    >
                      <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                      <span className="block text-lg font-semibold leading-tight">{label}</span>
                      <span className="block text-sm opacity-75">{text}</span>
                    </label>
                  ))}
                </div>
                <Field
                  className="px-1 pb-4"
                  label={role === 'creator' ? 'Creator name' : 'Brand name'}
                  autoComplete={role === 'creator' ? 'nickname' : 'organization'}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={role === 'creator' ? 'e.g. Alex Creates' : 'e.g. Acme'}
                />
              </fieldset>
            </div>

            <div className="space-y-4">
              <Field
                label={isLogin ? 'Email or username' : 'Email'}
                type={isLogin ? 'text' : 'email'}
                inputMode="email"
                autoComplete={isLogin ? 'username' : 'email'}
                autoCapitalize="none"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
              <Field
                label="Password"
                type="password"
                autoComplete={isLogin ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
              />
            </div>

            <Button type="submit" size="lg" className="mt-8 w-full text-xl" disabled={isBusy}>
              {isLogin ? 'Sign In' : 'Create Account'}
            </Button>
          </form>

          <button type="button" onClick={switchForm} className="cursor-pointer text-gray-600 underline underline-offset-4 hover:text-black">
            {isLogin ? "Don't have an account? Register" : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>

      <DealStory side={isLogin ? undefined : role} isHeld={isTyping} />
    </div>
  );
}
