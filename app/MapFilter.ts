"use client";
import { createContext } from "react";

export const MapFilter = createContext<{
  layer: string;
  selectLayer: (layer: string) => void;
  active: string;
  toggle: (state: string) => void;
  matches: Set<string> | null;
  reset: () => void;
  ready: boolean;
} | null>(null);
