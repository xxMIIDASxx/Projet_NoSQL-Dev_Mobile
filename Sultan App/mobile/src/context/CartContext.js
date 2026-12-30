import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { KEYS, getJSON, setJSON } from '../lib/storage';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [ready, setReady] = useState(false);
  const loadedForRef = useRef(null);
  const userId = user?.id ?? null;

  // Charge le panier propre à l'utilisateur connecté.
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    if (!userId) {
      loadedForRef.current = null;
      setItems([]);
      setReady(true);
      return undefined;
    }
    loadedForRef.current = null;
    setItems([]);
    (async () => {
      const saved = await getJSON(KEYS.cart(userId), []);
      if (cancelled) return;
      const list = Array.isArray(saved) ? saved.filter((i) => i && i.articleId && i.quantite > 0) : [];
      setItems(list);
      loadedForRef.current = userId;
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Persiste à chaque modification.
  useEffect(() => {
    if (!userId || loadedForRef.current !== userId) return;
    setJSON(KEYS.cart(userId), items);
  }, [items, userId]);

  const add = useCallback(
    (product, qty = 1) => {
      if (!product) return false;
      const stock = Number(product.stockEntrepot ?? product.stock ?? 0);
      if (product.disponible === false || stock <= 0) {
        toast.info('Ce thé est momentanément indisponible.');
        return false;
      }
      let accepted = true;
      setItems((prev) => {
        const existing = prev.find((i) => i.articleId === product.id);
        const wanted = (existing?.quantite || 0) + qty;
        const capped = Math.min(wanted, stock, 99);
        if (capped < wanted) {
          accepted = false;
        }
        if (existing) {
          return prev.map((i) =>
            i.articleId === product.id
              ? {
                  ...i,
                  quantite: capped,
                  prixUnitaire: product.prixUnitaire,
                  stock,
                  tva: product.tva,
                  imageUrl: product.imageUrl ?? i.imageUrl ?? null,
                }
              : i,
          );
        }
        return [
          ...prev,
          {
            articleId: product.id,
            refThe: product.refThe,
            libelle: product.libelle,
            famille: product.famille,
            imageUrl: product.imageUrl ?? null,
            prixUnitaire: product.prixUnitaire,
            tva: product.tva,
            stock,
            quantite: capped,
          },
        ];
      });
      if (!accepted) toast.info(`Stock disponible limité à ${Math.min(stock, 99)} unité(s).`);
      return accepted;
    },
    [toast],
  );

  const setQty = useCallback((articleId, qty) => {
    setItems((prev) => {
      if (qty <= 0) return prev.filter((i) => i.articleId !== articleId);
      return prev.map((i) =>
        i.articleId === articleId ? { ...i, quantite: Math.min(Math.max(1, Math.round(qty)), Math.min(i.stock || 99, 99)) } : i,
      );
    });
  }, []);

  const remove = useCallback((articleId) => {
    setItems((prev) => prev.filter((i) => i.articleId !== articleId));
  }, []);

  const clear = useCallback(() => {
    setItems([]);
  }, []);

  const count = useMemo(() => items.reduce((sum, i) => sum + i.quantite, 0), [items]);
  const total = useMemo(
    () => Math.round(items.reduce((sum, i) => sum + i.prixUnitaire * i.quantite, 0) * 100) / 100,
    [items],
  );
  const lines = useMemo(() => items.length, [items]);

  const value = useMemo(
    () => ({ items, count, lines, total, ready, add, setQty, remove, clear }),
    [items, count, lines, total, ready, add, setQty, remove, clear],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart doit être utilisé dans CartProvider');
  return ctx;
}
