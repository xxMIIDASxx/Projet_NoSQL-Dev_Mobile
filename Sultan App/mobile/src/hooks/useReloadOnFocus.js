import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Recharge silencieusement les données lorsqu'un écran reprend le focus
 * (retour d'un formulaire, changement d'onglet), sans déclencher au premier montage.
 */
export function useReloadOnFocus(reload) {
  const first = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (first.current) {
        first.current = false;
        return undefined;
      }
      if (typeof reload === 'function') reload();
      return undefined;
    }, [reload]),
  );
}

export default useReloadOnFocus;
