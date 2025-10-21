import { SafeAreaView, Text, View } from "react-native";
export default function HomeTab() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Text>Home Tabs ✅</Text>
      </View>
    </SafeAreaView>
  );
}
