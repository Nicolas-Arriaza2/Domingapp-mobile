// app/(main)/settings.tsx
import { Alert, SafeAreaView, Text, TouchableOpacity, View } from "react-native";
import { useAuth } from "../../context/AuthContext";

export default function Settings() {
  const { logout } = useAuth();

  const confirm = () =>
    Alert.alert("Cerrar sesión", "¿Seguro que quieres salir?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Sí, salir", style: "destructive", onPress: logout },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <View style={{ padding: 24, gap: 16 }}>
        <Text style={{ fontSize: 20, fontWeight: "800" }}>Ajustes</Text>
        <TouchableOpacity
          onPress={confirm}
          style={{ backgroundColor: "#EF4444", padding: 12, borderRadius: 12, alignItems: "center" }}
        >
          <Text style={{ color: "#fff", fontWeight: "700" }}>Cerrar sesión</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}
