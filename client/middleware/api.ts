const API_URL = process.env.EXPO_PUBLIC_API_URL;

export const DEFAULT_HEADERS = {
  "Content-Type": "application/json",
};

export async function SendApiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  try {
    const res = await fetch(`${API_URL}${endpoint}`, options);
    if (!res.ok) {
      const errorText = await res.text();
      throw new Error(`HTTP ${res.status}: ${errorText}`);
    }

    const data = await res.json().catch(() => null);
    return data as T;
  } catch (err) {
    console.error(`[API ERROR] ${endpoint}:`, err);
    throw err;
  }
}

export async function signUp(username: string, password: string) {
  return SendApiRequest("/auth/signUp", {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ username, password }),
  });
}

export async function signIn(username: string, password: string) {
  return SendApiRequest("/auth/signIn", {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ username, password }),
  });
}

export async function uploadImage(image: FormData) {
  return SendApiRequest("/user/uploadAvatar", {
    method: "POST",
    body: image,
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
}

export async function verifyUsername(username: string) {
  return SendApiRequest("/user/verifyUsername", {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ username }),
  });
}

export async function createProfile(profile: Record<string, any>) {
  return SendApiRequest("/auth/createProfile", {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify(profile),
  });
}

export async function searchUser(searchString: string) {
  return SendApiRequest("/user/searchUser", {
    method: "POST",
    headers: DEFAULT_HEADERS,
    body: JSON.stringify({ searchString }),
  });
}
