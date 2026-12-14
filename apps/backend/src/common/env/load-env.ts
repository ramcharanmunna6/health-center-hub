import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

let envLoaded = false;

/**
 * Synchronously loads the repository .env file before any Nest module evaluates process.env.
 * Safe across both ts-node development (`src/`) and compiled Nest output (`dist/backend/src/`).
 * Existing OS-provided environment variables take precedence (dotenv default override=false).
 */
export function loadEnvironmentVariablesOnce(): void {
  if (envLoaded) {
    return;
  }
  envLoaded = true;

  const candidatePaths = [
    path.resolve(process.cwd(), '../../.env'),
    path.resolve(process.cwd(), '.env'),
    path.resolve(__dirname, '../../../../.env'),
    path.resolve(__dirname, '../../../../../.env'),
  ];

  for (const candidate of candidatePaths) {
    if (fs.existsSync(candidate)) {
      dotenv.config({ path: candidate });
      break;
    }
  }
}

loadEnvironmentVariablesOnce();
