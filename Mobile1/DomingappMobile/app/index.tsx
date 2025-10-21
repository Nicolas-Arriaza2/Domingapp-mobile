import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { firstPendingChannel, needsVerification, useAuth } from "../context/AuthContext";

export default function Index() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/(auth)/login" />;
  }

  if (needsVerification(user)) {
    const pending = firstPendingChannel(user);
    const qs =
      pending?.type === "EMAIL" && pending.destination
        ? `?type=EMAIL&destination=${encodeURIComponent(pending.destination)}`
        : "";
    return <Redirect href={`/(auth)/otp${qs}`} />;
  }

  return <Redirect href="/(main)/discover" />;
}
