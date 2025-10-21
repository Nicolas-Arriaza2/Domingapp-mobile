import { Link, useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../../context/AuthContext";

export default function Login() {
  const router = useRouter();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    if (busy) return;
    if (!email || !password) {
      return Alert.alert("Faltan datos", "Email y contraseña son obligatorios");
    }
    try {
      setBusy(true);
      await login(email.trim().toLowerCase(), password);
      // Si falta verificación, tu AuthLayout puede redirigir a /(auth)/otp.
      router.replace("/(main)/discover");
    } catch (e: any) {
      Alert.alert("No pudimos iniciar sesión", e?.message ?? "Intenta nuevamente");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
          <Text style={{ fontSize: 24, fontWeight: "800", color: "#2A6A1B", marginBottom: 16 }}>
            Domingapp
          </Text>

          <View style={{ gap: 12 }}>
            <TextInput
              placeholder="Email"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
              placeholderTextColor="#9CA3AF"
              returnKeyType="next"
            />
            <TextInput
              placeholder="Contraseña"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
              placeholderTextColor="#9CA3AF"
              returnKeyType="go"
              onSubmitEditing={onSubmit}
            />
          </View>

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
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={{ color: "#fff", fontWeight: "700" }}>Entrar</Text>
            )}
          </TouchableOpacity>

          <View style={{ marginTop: 12, flexDirection: "row", justifyContent: "space-between" }}>
            <Link href="/(auth)/forgot" style={{ color: "#63B32E", fontWeight: "600" }}>
              ¿Olvidaste tu contraseña?
            </Link>
            <Link href="/(auth)/register" style={{ color: "#63B32E", fontWeight: "600" }}>
              Crear cuenta
            </Link>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
