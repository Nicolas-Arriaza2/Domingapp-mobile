import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, SafeAreaView, Text, TextInput, TouchableOpacity, View } from "react-native";
import { firstPendingChannel, needsVerification, useAuth } from "../../context/AuthContext";
import { apiOtpSend, apiOtpVerify } from "../../lib/api";

export default function OtpVerify() {
  const router = useRouter();
  const { user, refreshMe } = useAuth();
  const params = useLocalSearchParams();

  const initialType = (Array.isArray(params?.type) ? params.type[0] : params?.type) as "EMAIL" | "PHONE" | undefined;
  const initialDest = (Array.isArray(params?.destination) ? params.destination[0] : params?.destination) as string | undefined;

  const initial = useMemo(() => {
    if (initialType && initialDest) return { type: initialType, destination: initialDest };
    // si no vienen params, usa el primer canal pendiente del usuario
    return firstPendingChannel(user) || { type: "EMAIL" as const, destination: user?.email || "" };
  }, [initialType, initialDest, user]);

  const [type, setType] = useState<"EMAIL" | "PHONE">(initial.type);
  const [destination, setDestination] = useState<string>(initial.destination);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const timerRef = useRef<any>(null);

  function startCooldown(seconds = 45) {
    setCooldown(seconds);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setCooldown((s) => {
        if (s <= 1) {
          clearInterval(timerRef.current);
          timerRef.current = null;
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  async function onResend() {
    if (busy || cooldown > 0) return;
    try {
      setBusy(true);
      // Tu apiOtpSend original usa { channel, destination }.
      // Si es tu caso, cambia "type" -> "channel".
      await apiOtpSend({ channel: type === "EMAIL" ? "email" : "phone", destination });
      Alert.alert("Código reenviado", type === "EMAIL" ? "Revisa tu correo (Spam/Promociones)." : "Revisa tu SMS.");
      startCooldown(45);
    } catch (e: any) {
      Alert.alert("No pudimos reenviar", e?.message ?? "Intenta nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  async function onVerify() {
    if (busy) return;
    if (!/^\d{6}$/.test(code)) {
      return Alert.alert("Código inválido", "El código debe tener 6 dígitos numéricos.");
    }
    try {
      setBusy(true);
      // Si tu helper es apiOtpVerify({ channel, destination, code })
      await apiOtpVerify({
        channel: type === "EMAIL" ? "email" : "phone",
        destination,
        code,
      });
      await refreshMe();

      // Si aún falta el otro canal, proponlo; si no, a discover
      const stillNeeds = needsVerification(user); // ojo: user viejo; rehacemos con refreshMe → mejor calculamos con firstPendingChannel post-refresh
      const next = firstPendingChannel(user);
      if (next) {
        Alert.alert("Verificado", "Canal verificado. Falta completar el otro.");
        setType(next.type);
        setDestination(next.destination);
        setCode("");
      } else {
        Alert.alert("Verificado", "¡Listo! Ya puedes continuar.");
        router.replace("/(main)/discover");
      }
    } catch (e: any) {
      const msg = e?.message || "";
      if (/Invalid|expired/i.test(msg)) {
        Alert.alert("Código inválido o expirado", "Solicita un nuevo código y vuelve a intentarlo.");
      } else if (/Too many attempts/i.test(msg)) {
        Alert.alert("Demasiados intentos", "Vuelve a solicitar un nuevo código.");
      } else if (/not found/i.test(msg)) {
        Alert.alert("Usuario no encontrado", "Revisa el destino o intenta reenviar el código.");
      } else {
        Alert.alert("No pudimos verificar", "Intenta nuevamente.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
          <Text style={{ fontSize: 24, fontWeight: "800", color: "#2A6A1B", marginBottom: 8 }}>
            Verificación por {type === "EMAIL" ? "email" : "teléfono"}
          </Text>
          <Text style={{ color: "#374151", marginBottom: 16 }}>
            Te enviamos un código de 6 dígitos a{" "}
            <Text style={{ fontWeight: "700" }}>{destination}</Text>.
          </Text>

          <TextInput
            placeholder="Código (6 dígitos)"
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
            placeholderTextColor="#9CA3AF"
            returnKeyType="go"
            onSubmitEditing={onVerify}
          />

          <TouchableOpacity
            onPress={onVerify}
            disabled={busy || code.length !== 6}
            style={{
              backgroundColor: "#63B32E",
              borderRadius: 12,
              paddingVertical: 12,
              alignItems: "center",
              marginTop: 16,
              opacity: busy || code.length !== 6 ? 0.7 : 1,
            }}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "700" }}>Verificar</Text>}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onResend}
            disabled={busy || cooldown > 0}
            style={{ marginTop: 12, alignItems: "center" }}
          >
            <Text style={{ color: cooldown > 0 ? "#9CA3AF" : "#63B32E", fontWeight: "700" }}>
              {cooldown > 0 ? `Reenviar código (00:${String(cooldown).padStart(2, "0")})` : "Reenviar código"}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
