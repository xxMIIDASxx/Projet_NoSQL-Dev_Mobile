import AsyncStorage from '@react-native-async-storage/async-storage';

/** Accès AsyncStorage tolérant aux erreurs (stockage mobile plein, web privé…). */
export async function getItem(key) {
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

export async function setItem(key, value) {
  try {
    await AsyncStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export async function removeItem(key) {
  try {
    await AsyncStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export async function getJSON(key, fallback = null) {
  const raw = await getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export async function setJSON(key, value) {
  return setItem(key, JSON.stringify(value));
}

export const KEYS = {
  apiBaseUrl: 'sultan:apiBaseUrl',
  token: 'sultan:token',
  user: 'sultan:user',
  cart: (userId) => `sultan:cart:${userId}`,
  snapshot: (userId) => `sultan:snapshot:${userId}`,
};
