/**
 * Helpers for the Firebase CLI (firebase-tools). Commands run with --json print
 * { "status": "success" | "error", "result": ..., "error": "..." }.
 */

/** Google Cloud project IDs: 6 to 30 characters, lowercase letters, digits and dashes, starting with a letter. */
export const PROJECT_ID_REGEX = /^[a-z][\da-z-]{4,28}[\da-z]$/;

/** Android package names: at least two segments of letters, digits and underscores, each starting with a letter. */
export const PACKAGE_NAME_REGEX = /^[A-Za-z]\w*(\.[A-Za-z]\w*)+$/;

export const TOS_URL = 'https://console.firebase.google.com/?forceCheckTos=true';
export const APP_DISTRIBUTION_DOCS = 'https://firebase.google.com/docs/app-distribution/android/distribute-fastlane';

export function appDistributionUrl(projectId: string): string {
  return `https://console.firebase.google.com/project/${projectId}/appdistribution`;
}

export function projectUrl(projectId: string): string {
  return `https://console.firebase.google.com/project/${projectId}/overview`;
}

export interface FirebaseJson<T> {
  error?: string;
  result?: T;
  status?: string;
}

/** Parses --json output, skipping anything a shell startup file printed before it. null when there is none. */
export function parseFirebaseJson<T>(output: string): FirebaseJson<T> | null {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  if (start === -1 || end < start) {
    return null;
  }

  try {
    return JSON.parse(output.slice(start, end + 1)) as FirebaseJson<T>;
  } catch {
    return null;
  }
}

export interface FirebaseAndroidApp {
  appId: string;
  displayName?: string;
  packageName: string;
}

/** The app with this package name in `firebase apps:list ANDROID --json` output. */
export function findAndroidApp(output: string, packageName: string): FirebaseAndroidApp | null {
  const parsed = parseFirebaseJson<FirebaseAndroidApp[]>(output);
  if (parsed?.status !== 'success' || !Array.isArray(parsed.result)) {
    return null;
  }

  return parsed.result.find((app) => app.packageName === packageName) ?? null;
}

/** Whether `firebase projects:list --json` output lists the project. */
export function hasProject(output: string, projectId: string): boolean {
  const parsed = parseFirebaseJson<Array<{ projectId: string }>>(output);
  return parsed?.status === 'success' && Array.isArray(parsed.result) && parsed.result.some((p) => p.projectId === projectId);
}

/** A new Google account must accept the Firebase terms in the console before the CLI can add Firebase to a project. */
export function isTermsOfServiceError(output: string): boolean {
  return /terms of service/i.test(output);
}

/** The project ID belongs to someone else: they are unique across all of Google Cloud. */
export function isProjectIdTaken(output: string): boolean {
  return /already (?:a project|exists)|ALREADY_EXISTS|409/i.test(output);
}

/** A display name for a new project: 4 to 30 characters. */
export function projectDisplayName(projectId: string, name?: string): string {
  const value = (name ?? projectId).slice(0, 30);
  return value.length >= 4 ? value : `${value} app`;
}
