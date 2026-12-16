export interface Connections {
  internal: boolean;
  external: boolean;
  url: string;
  version: number;
}

export const defaultConnections: Connections = { internal: true, external: false, url: '', version: 0 };

// A fixed hospital sign-in page. Never add patient identifiers or credentials.
export function ehrLink(value: string) {
  const address = value.trim();
  if (address.length > 500 || !/^https:\/\/[a-z0-9.-]+(:[0-9]+)?(\/[a-z0-9._~/-]*)?$/i.test(address))
    return null;
  try {
    const url = new URL(address);
    return url.hostname && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function validateConnections(value: Connections): string | null {
  return value.url.trim() && !ehrLink(value.url)
    ? 'Enter a valid HTTPS sign-in address without credentials, query parameters or fragments.'
    : null;
}
