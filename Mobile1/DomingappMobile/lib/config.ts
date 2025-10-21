import Constants from "expo-constants";

const fromEnv =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  (Constants?.expoConfig?.extra as any)?.API_BASE_URL;

export const API_BASE_URL =
  (fromEnv as string) || "http://localhost:3000"; // <-- cámbialo si hace falta
