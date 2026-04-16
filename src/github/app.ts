import { App } from '@octokit/app';
import { Octokit } from '@octokit/rest';
import { env } from '../config/env';
import { logger } from '../utils/logger';

let _app: App | null = null;

/**
 * Get or create the GitHub App instance.
 */
export function getGitHubApp(): App {
  if (!_app) {
    if (!env.GITHUB_APP_ID || !env.GITHUB_PRIVATE_KEY) {
      throw new Error('GitHub App credentials not configured. Set GITHUB_APP_ID and GITHUB_PRIVATE_KEY.');
    }

    _app = new App({
      appId: env.GITHUB_APP_ID,
      privateKey: env.GITHUB_PRIVATE_KEY.replace(/\\n/g, '\n'),
      webhooks: {
        secret: env.GITHUB_WEBHOOK_SECRET,
      },
    });

    logger.info({ appId: env.GITHUB_APP_ID }, 'GitHub App initialized');
  }

  return _app;
}

/**
 * Get an authenticated Octokit instance for a specific installation.
 * This is used to make API calls on behalf of the installed GitHub App.
 */
export async function getInstallationOctokit(installationId: number): Promise<Octokit> {
  const app = getGitHubApp();
  const octokit = await app.getInstallationOctokit(installationId);
  return octokit as unknown as Octokit;
}
