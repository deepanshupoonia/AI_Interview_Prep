// Allow runtime override via localStorage (useful when frontend runs locally
// but backend is deployed remotely). Falls back to VITE_API_BASE_URL or
// empty string (relative paths).
const API_BASE_URL = localStorage.getItem('apiBaseUrl') || import.meta.env.VITE_API_BASE_URL || '';

export const apiUrl = (path) => `${API_BASE_URL}${path}`;

export const readApiResponse = async (response) => {
  const contentType = response.headers.get('content-type') || '';

  if (contentType.includes('application/json')) {
    return response.json();
  }

  const text = await response.text();
  return { message: text || response.statusText || 'Request failed' };
};
