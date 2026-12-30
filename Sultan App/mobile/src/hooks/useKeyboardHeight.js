import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Hauteur (dp) du clavier virtuel, 0 lorsqu'il est fermé.
 *
 * - Android (edge-to-edge) : `keyboardDidShow` fournit la hauteur de l'IME au-dessus
 *   de la barre système ; il faut ajouter `insets.bottom` pour obtenir la zone
 *   réellement masquée en bas de l'écran (voir `useKeyboardLift`).
 * - iOS : la hauteur du clavier inclut déjà l'indicateur d'accueil.
 */
export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = (event) => {
      const next = Math.round(Number(event?.endCoordinates?.height) || 0);
      setHeight(Math.max(0, next));
    };
    const onHide = () => setHeight(0);
    const showSub = Keyboard.addListener(showEvent, onShow);
    const hideSub = Keyboard.addListener(hideEvent, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return height;
}

export default useKeyboardHeight;
