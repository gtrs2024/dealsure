import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import { accountProblem, emailAccount, emailHandler } from './server/email.ts';

/** Adds the email sender to the local server. The browser only learns whether there is an account, never its password. */
function emails(mode: string): Plugin {
  const account = emailAccount(loadEnv(mode, process.cwd(), 'EMAIL_'));
  const add = ({ middlewares }: { middlewares: Connect.Server }) => {
    if (!account) console.log('  Emails are off. The README explains how to turn them on.');
    else accountProblem(account).then((problem) => console.log(problem ? `  Emails can't be sent. ${problem}` : `  Emails are on, from ${account.user}`));
    middlewares.use('/api/email', emailHandler(account));
  };
  return { name: 'dealsure-emails', config: () => ({ define: { __HAS_EMAIL_ACCOUNT__: account !== null } }), configureServer: add, configurePreviewServer: add };
}

export default defineConfig(({ mode }) => ({ plugins: [react(), tailwindcss(), emails(mode)] }));
