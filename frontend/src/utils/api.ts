import AsyncStorage from '@react-native-async-storage/async-storage';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export const getApiUrl = (path: string) => `${BACKEND_URL}${path}`;

let authToken: string | null = null;

export const setToken = async (token: string) => {
  authToken = token;
  await AsyncStorage.setItem('auth_token', token);
};

export const getToken = async () => {
  if (!authToken) {
    authToken = await AsyncStorage.getItem('auth_token');
  }
  return authToken;
};

export const clearToken = async () => {
  authToken = null;
  await AsyncStorage.removeItem('auth_token');
  await AsyncStorage.removeItem('user_data');
};

export const setUserData = async (user: any) => {
  await AsyncStorage.setItem('user_data', JSON.stringify(user));
};

export const getUserData = async () => {
  const data = await AsyncStorage.getItem('user_data');
  return data ? JSON.parse(data) : null;
};

export const apiFetch = async (path: string, options: RequestInit = {}) => {
  const token = await getToken();
  const headers: any = {
    ...options.headers,
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(getApiUrl(path), {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.status === 401) {
    await clearToken();
    throw new Error('Unauthorized');
  }

  return response;
};
