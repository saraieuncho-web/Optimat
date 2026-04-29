"use client";

import { useEffect } from "react";

/**
 * Sets <body data-theme="light"> while an admin route is mounted.
 * Removes it on unmount so /browse and /compare retain the dark industrial theme.
 *
 * Lives on body so the global @theme override + concrete-noise overlay disable
 * both apply (see globals.css).
 */
export function AdminThemeMount() {
  useEffect(() => {
    const body = document.body;
    body.dataset.theme = "light";
    return () => {
      delete body.dataset.theme;
    };
  }, []);
  return null;
}
