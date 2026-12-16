const API_URL = import.meta.env.VITE_API_URL;

export async function checkBackend() {
  try {
    const response = await fetch(`${API_URL}/api/health`);

    if (!response.ok) {
      throw new Error('Backend connection failed');
    }

    return await response.json();
  } catch (error) {
    console.error('API connection error:', error);
    throw error;
  }
}