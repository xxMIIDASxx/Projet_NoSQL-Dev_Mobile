import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, initApi, onUnauthorized, setAuthToken } from '../lib/api';
import { getItem, getJSON, KEYS, removeItem, setItem, setJSON } from '../lib/storage';

const AuthContext = createContext(null);

const EMPTY_STATE = {
  ready: false,
  user: null,
  snapshot: null,
  offline: false,
  sessionMessage: null,
};

export function AuthProvider({ children }) {
  const [state, setState] = useState(EMPTY_STATE);
  const userRef = useRef(null);
  const snapshotRef = useRef(null);

  const applyUser = useCallback(async (user) => {
    userRef.current = user;
    await setJSON(KEYS.user, user);
  }, []);

  const refreshSnapshotFor = useCallback(async (userId) => {
    if (!userId) return null;
    try {
      const res = await api.get('/sync/bootstrap');
      const snapshot = res.data;
      await setJSON(KEYS.snapshot(userId), snapshot);
      if (userRef.current?.id === userId) {
        snapshotRef.current = snapshot;
        setState((prev) => (prev.user?.id === userId ? { ...prev, snapshot, offline: false } : prev));
      }
      return snapshot;
    } catch (error) {
      if (error?.isNetwork && userRef.current?.id === userId) {
        setState((prev) => ({ ...prev, offline: true }));
      }
      return null;
    }
  }, []);

  const clearLocalSession = useCallback(async (sessionMessage = null) => {
    setAuthToken(null);
    userRef.current = null;
    snapshotRef.current = null;
    await Promise.all([removeItem(KEYS.token), removeItem(KEYS.user)]);
    setState({ ready: true, user: null, snapshot: null, offline: false, sessionMessage });
  }, []);

  // Fin de session (jeton expiré, révoqué, compte suspendu) → retour à l'écran de connexion.
  useEffect(() => {
    onUnauthorized(() => {
      clearLocalSession('Votre session a expiré ou n’est plus valide. Veuillez vous reconnecter.');
    });
  }, [clearLocalSession]);

  // Restauration de session au démarrage.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await initApi();
      const [token, cachedUser] = await Promise.all([getItem(KEYS.token), getJSON(KEYS.user, null)]);
      if (cancelled) return;
      if (!token || !cachedUser?.id) {
        setState({ ...EMPTY_STATE, ready: true });
        return;
      }
      setAuthToken(token);
      userRef.current = cachedUser;
      const cachedSnapshot = await getJSON(KEYS.snapshot(cachedUser.id), null);
      if (cancelled) return;
      snapshotRef.current = cachedSnapshot;
      // Démarrage immédiat avec le profil en cache, puis vérification serveur en arrière-plan.
      setState({ ready: true, user: cachedUser, snapshot: cachedSnapshot, offline: false, sessionMessage: null });
      try {
        const me = await api.get('/auth/me', { timeout: 9000 });
        if (cancelled) return;
        await applyUser(me.data);
        setState((prev) => ({ ...prev, user: me.data, offline: false }));
        refreshSnapshotFor(cachedUser.id);
      } catch (error) {
        if (cancelled) return;
        if (error?.isNetwork) {
          setState((prev) => ({ ...prev, offline: true }));
        } else if (error?.status === 401 || error?.status === 403) {
          clearLocalSession('Votre session a expiré. Veuillez vous reconnecter.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyUser, clearLocalSession, refreshSnapshotFor]);

  const startSession = useCallback(
    async (session) => {
      const { token, user } = session;
      setAuthToken(token);
      await Promise.all([setItem(KEYS.token, token), applyUser(user)]);
      userRef.current = user;
      const cachedSnapshot = await getJSON(KEYS.snapshot(user.id), null);
      snapshotRef.current = cachedSnapshot;
      setState({ ready: true, user, snapshot: cachedSnapshot, offline: false, sessionMessage: null });
      // Instantané hors-ligne (bootstrap) téléchargé en arrière-plan, journalisé dans MongoDB.
      refreshSnapshotFor(user.id);
      return user;
    },
    [applyUser, refreshSnapshotFor],
  );

  const login = useCallback(
    async (email, password) => {
      const res = await api.post('/auth/login', { email: email.trim(), password }, { auth: false });
      return startSession(res.data);
    },
    [startSession],
  );

  const register = useCallback(
    async (payload) => {
      const res = await api.post('/auth/register', payload, { auth: false });
      return startSession(res.data);
    },
    [startSession],
  );

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // La révocation serveur est best-effort : la session locale est toujours effacée.
    }
    await clearLocalSession(null);
  }, [clearLocalSession]);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await api.get('/auth/me');
      await applyUser(res.data);
      setState((prev) => (prev.user ? { ...prev, user: res.data, offline: false } : prev));
      return res.data;
    } catch (error) {
      if (error?.isNetwork) setState((prev) => (prev.user ? { ...prev, offline: true } : prev));
      return null;
    }
  }, [applyUser]);

  const updateUser = useCallback(
    async (nextUser) => {
      await applyUser(nextUser);
      setState((prev) => (prev.user ? { ...prev, user: nextUser } : prev));
    },
    [applyUser],
  );

  const refreshSnapshot = useCallback(async () => {
    const uid = userRef.current?.id;
    if (!uid) return null;
    const snap = await refreshSnapshotFor(uid);
    return snap;
  }, [refreshSnapshotFor]);

  const clearSessionMessage = useCallback(() => {
    setState((prev) => (prev.sessionMessage ? { ...prev, sessionMessage: null } : prev));
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      login,
      register,
      logout,
      refreshProfile,
      updateUser,
      refreshSnapshot,
      clearSessionMessage,
    }),
    [state, login, register, logout, refreshProfile, updateUser, refreshSnapshot, clearSessionMessage],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider');
  return ctx;
}

export function useRole() {
  return useAuth().user?.role || null;
}
