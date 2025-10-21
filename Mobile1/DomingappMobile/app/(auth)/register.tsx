import { Link, useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
  SafeAreaView, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { apiOtpSendEmail, apiRegisterEmail } from "../../lib/api";
import { saveTokens } from "../../lib/storage";

export default function Register() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);

  const canSubmit =
    name.trim().length >= 2 &&
    /\S+@\S+\.\S+/.test(email) &&
    password.length >= 6 &&
    password === confirm &&
    accepted;

  async function onSubmit() {
    if (busy) return;
    if (!canSubmit) {
      return Alert.alert("Revisa los campos", "Completa todos los datos y acepta los Términos.");
    }
    try {
      setBusy(true);
      const emailLower = email.trim().toLowerCase();

      // 1) Registrar por email (backend crea VerificationCode tipo EMAIL)
      const reg = await apiRegisterEmail({
        name: name.trim(),
        email: emailLower,
        password,
      });

      // 2) Guardar tokens si vinieron en la respuesta
      const access = reg?.accessToken || reg?.token;
      const refresh = reg?.refreshToken;
      if (access) await saveTokens(access, refresh);

      // 3) Enviar OTP al email (aseguramos el envío del código)
      await apiOtpSendEmail(emailLower);

      // 4) Ir a pantalla OTP
      router.replace({
        pathname: "/(auth)/otp",
        params: { type: "EMAIL", destination: emailLower },
      });
    } catch (e: any) {
      Alert.alert("No pudimos registrar tu cuenta", e?.message ?? "Intenta nuevamente");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
          <Text style={{ fontSize: 24, fontWeight: "800", color: "#2A6A1B", marginBottom: 16 }}>
            Crear cuenta
          </Text>

          <View style={{ gap: 12 }}>
            <TextInput
              placeholder="Nombre"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
              placeholderTextColor="#9CA3AF"
              returnKeyType="next"
            />

            <TextInput
              placeholder="Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
              placeholderTextColor="#9CA3AF"
              returnKeyType="next"
            />

            <TextInput
              placeholder="Contraseña (min 6)"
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
              placeholder="Confirmar contraseña"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
              placeholderTextColor="#9CA3AF"
              returnKeyType="go"
              onSubmitEditing={onSubmit}
            />
          </View>

          {/* Aceptación de T&C */}
          <TouchableOpacity
            onPress={() => setAccepted((v) => !v)}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 }}
          >
            <View
              style={{
                width: 22, height: 22, borderRadius: 6, borderWidth: 2,
                borderColor: accepted ? "#63B32E" : "#D1D5DB",
                backgroundColor: accepted ? "#63B32E" : "#fff",
                alignItems: "center", justifyContent: "center",
              }}
            >
              {accepted ? <Text style={{ color: "#fff", fontWeight: "900" }}>✓</Text> : null}
            </View>
            <Text style={{ color: "#111827" }}>
              Acepto los <Text style={{ color: "#63B32E", fontWeight: "700" }}>Términos y Condiciones</Text> y la{" "}
              <Text style={{ color: "#63B32E", fontWeight: "700" }}>Política de Privacidad</Text>.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onSubmit}
            disabled={busy || !canSubmit}
            style={{
              backgroundColor: "#63B32E", borderRadius: 12, paddingVertical: 12,
              alignItems: "center", marginTop: 16, opacity: busy || !canSubmit ? 0.7 : 1,
            }}
          >
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "700" }}>Crear cuenta</Text>}
          </TouchableOpacity>

          <View style={{ marginTop: 12, flexDirection: "row", justifyContent: "flex-start", gap: 8 }}>
            <Text>¿Ya tienes cuenta?</Text>
            <Link href="/(auth)/login" style={{ color: "#63B32E", fontWeight: "700" }}>
              Inicia sesión
            </Link>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
