import { useEffect, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';

/** État de connectivité réseau (tolérant : optimiste tant que NetInfo n'a pas répondu). */
export function useNetwork() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let mounted = true;
    const apply = (state) => {
      if (!mounted) return;
      const reachable = state.isInternetReachable;
      setOnline(state.isConnected !== false && reachable !== false);
    };
    NetInfo.fetch().then(apply).catch(() => {});
    const unsubscribe = NetInfo.addEventListener(apply);
    return () => {
      mounted = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  return online;
}

export default useNetwork;
