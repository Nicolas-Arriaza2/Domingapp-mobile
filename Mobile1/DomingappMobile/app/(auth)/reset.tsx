import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
  SafeAreaView, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { apiResetPassword } from "../../lib/api";

export default function ResetPassword() {
  const router = useRouter();
  const params = useLocalSearchParams();

  const initialEmail = useMemo(() => {
    const e = (params?.email ?? "") as string;
    return Array.isArray(e) ? e[0] : e;
  }, [params]);

  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState(""); // 6 dígitos
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const emailOk = /\S+@\S+\.\S+/.test(email);
  const codeOk = /^\d{6}$/.test(code.trim());
  const passOk = password.length >= 6 && password === confirm;
  const canSubmit = emailOk && codeOk && passOk;

  async function onSubmit() {
    if (busy) return;
    if (!canSubmit) {
      return Alert.alert("Revisa los campos", "Verifica email, código (6 dígitos) y contraseñas.");
    }
    try {
      setBusy(true);

      // LOG de entrada (enmascarado)
      console.log("[RESET] →", {
        email: email.trim().toLowerCase(),
        code: code.trim().replace(/\d/g, "•"),
        newPasswordLen: password.length,
      });

      const resp = await apiResetPassword({
        email: email.trim().toLowerCase(),
        code: code.trim(),
        newPassword: password,
      });

      console.log("[RESET] ← ok", resp);

      Alert.alert("Listo", "Tu contraseña fue actualizada.");
      router.replace("/(auth)/login");
    } catch (e: any) {
      console.log("[RESET] error", e?.message);
      const msg = e?.message ?? "";
      if (/invalid|expired/i.test(msg)) {
        Alert.alert("Código inválido o expirado", "Solicita uno nuevo desde 'Olvidé mi contraseña'.");
      } else if (/too many attempts/i.test(msg)) {
        Alert.alert("Demasiados intentos", "Espera unos minutos y vuelve a intentarlo.");
      } else {
        Alert.alert("No pudimos actualizar la contraseña", "Intenta nuevamente.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
          <Text style={{ fontSize: 24, fontWeight: "800", color: "#2A6A1B", marginBottom: 16 }}>
            Restablecer contraseña
          </Text>

          <TextInput
            placeholder="Tu email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, marginBottom: 12 }}
            placeholderTextColor="#9CA3AF"
          />

          <TextInput
            placeholder="Código (6 dígitos)"
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            maxLength={6}
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, marginBottom: 12 }}
            placeholderTextColor="#9CA3AF"
            returnKeyType="next"
          />

          <TextInput
            placeholder="Nueva contraseña (min 6)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
            placeholderTextColor="#9CA3AF"
            returnKeyType="next"
          />

          <TextInput
            placeholder="Confirmar nueva contraseña"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoComplete="password"
            textContentType="password"
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, marginTop: 12 }}
            placeholderTextColor="#9CA3AF"
            returnKeyType="go"
            onSubmitEditing={onSubmit}
          />

          <TouchableOpacity
            onPress={onSubmit}
            disabled={busy || !canSubmit}
            style={{
              backgroundColor: "#63B32E",
              borderRadius: 12,
              paddingVertical: 12,
              alignItems: "center",
              marginTop: 16,
              opacity: busy || !canSubmit ? 0.7 : 1,
            }}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "700" }}>Guardar</Text>}
          </TouchableOpacity>

          <View style={{ marginTop: 12, flexDirection: "row", gap: 8 }}>
            <Text>¿Recordaste tu contraseña?</Text>
            <Link href="/(auth)/login" style={{ color: "#63B32E", fontWeight: "700" }}>
              Inicia sesión
            </Link>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
