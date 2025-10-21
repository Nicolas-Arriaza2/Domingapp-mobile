import { Link, useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
  SafeAreaView,
  Text, TextInput, TouchableOpacity,
  View,
} from "react-native";
import { apiForgotPassword } from "../../lib/api";

export default function Forgot() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    if (busy) return;
    if (!/\S+@\S+\.\S+/.test(email)) {
      return Alert.alert("Email inválido", "Ingresa un email válido.");
    }
    try {
      setBusy(true);
      await apiForgotPassword(email.trim().toLowerCase());
      Alert.alert(
        "Revisa tu correo",
        "Si existe una cuenta asociada, te enviamos un código para recuperar tu contraseña."
      );
      // pasamos el email a la pantalla reset
      router.replace({ pathname: "/(auth)/reset", params: { email } });
    } catch {
      Alert.alert(
        "Revisa tu correo",
        "Si existe una cuenta asociada, te enviamos un código para recuperar tu contraseña."
      );
      router.replace({ pathname: "/(auth)/reset", params: { email } });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
          <Text style={{ fontSize: 24, fontWeight: "800", color: "#2A6A1B", marginBottom: 16 }}>
            Recuperar contraseña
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
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
            placeholderTextColor="#9CA3AF"
            returnKeyType="go"
            onSubmitEditing={onSubmit}
          />

          <TouchableOpacity
            onPress={onSubmit}
            disabled={busy}
            style={{
              backgroundColor: "#63B32E",
              borderRadius: 12,
              paddingVertical: 12,
              alignItems: "center",
              marginTop: 16,
              opacity: busy ? 0.7 : 1,
            }}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "700" }}>Enviar</Text>}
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
