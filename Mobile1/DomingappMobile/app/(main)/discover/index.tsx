// app/(main)/discover/index.tsx
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../../context/AuthContext";
import { apiDislikeUser, apiLikeUser, apiPeopleFeed } from "../../../lib/api";

// 👇 UI
import Button from "../../../ui/Button";
import Header from "../../../ui/Header";
import { colors, radii, shadow, spacing } from "../../../ui/theme";

type CardUser = {
  id: string; // ← siempre será el userId/toUserId para el swipe
  name?: string;
  age?: number;
  bio?: string;
  photos?: { id: string; url: string; sortOrder?: number }[];
};

function normalizeCardUser(raw: any): CardUser | null {
  if (!raw) return null;

  const profile = raw.profile ?? raw;
  const userId =
    raw.toUserId ??
    raw.userId ??
    raw.to_user_id ??
    raw.user_id ??
    profile?.userId ??
    profile?.user_id ??
    profile?.id ??
    raw.id;

  if (!userId) return null;

  return {
    id: String(userId),
    name: profile?.name ?? profile?.fullName ?? undefined,
    bio: profile?.bio ?? profile?.about ?? undefined,
    photos: profile?.photos ?? raw.photos ?? [],
    age: calcAge(profile?.birthdate ?? profile?.birthday ?? null) ?? undefined,
  };
}

const { width: SCREEN_W } = Dimensions.get("window");

/** Calcula edad desde "YYYY-MM-DD". Devuelve null si no es válida. */
function calcAge(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const today = new Date();
  let age = today.getFullYear() - y;
  const tmo = today.getMonth() + 1;
  const td = today.getDate();
  if (tmo < mo || (tmo === mo && td < d)) age--;
  return age >= 0 ? age : null;
}

/* =============== SwipeCard (1 sola card con gesto y labels) =============== */

export type SwipeCardRef = { swipe: (dir: -1 | 1) => void };

const SwipeCard = forwardRef<
  SwipeCardRef,
  {
    user: CardUser;
    onDecision: (dir: -1 | 1, user: CardUser) => void;
    disabled?: boolean;
  }
>(function SwipeCard({ user, onDecision, disabled }, ref) {
  const translateX = useSharedValue(0);
  const rotateZ = useSharedValue(0);
  const deciding = useSharedValue(0);

  const reset = () => {
    translateX.value = withSpring(0);
    rotateZ.value = withSpring(0);
    deciding.value = 0;
  };

  const flingOutJS = useCallback(
    (dir: -1 | 1) => {
      if (disabled || deciding.value === 1) return;
      deciding.value = 1;
      translateX.value = withTiming(dir * SCREEN_W * 1.1, { duration: 220 });
      rotateZ.value = withTiming(dir * 10, { duration: 220 });
      setTimeout(() => {
        onDecision(dir, user);
        translateX.value = 0;
        rotateZ.value = 0;
        deciding.value = 0;
      }, 220);
    },
    [disabled, onDecision, translateX, rotateZ, deciding, user]
  );

  useImperativeHandle(ref, () => ({ swipe: (dir) => flingOutJS(dir) }), [flingOutJS]);

  const pan = Gesture.Pan()
    .enabled(!disabled)
    .onUpdate((e) => {
      translateX.value = e.translationX;
      rotateZ.value = interpolate(e.translationX, [-SCREEN_W, 0, SCREEN_W], [-10, 0, 10], Extrapolation.CLAMP);
    })
    .onEnd((e) => {
      if (deciding.value === 1) return;
      const x = translateX.value;
      const v = e.velocityX;
      const threshold = 120;
      const fast = Math.abs(v) > 900;
      if (Math.abs(x) > threshold || fast) {
        deciding.value = 1;
        const dir: -1 | 1 = x > 0 || v > 0 ? 1 : -1;
        translateX.value = withTiming(dir * SCREEN_W * 1.1, { duration: 220 });
        rotateZ.value = withTiming(dir * 10, { duration: 220 });
        runOnJS(onDecision)(dir, user);
      } else {
        reset();
      }
    });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { rotateZ: `${rotateZ.value}deg` }],
  }));

  const likeOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [20, 140], [0, 1], Extrapolation.CLAMP),
  }));
  const nopeOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [-140, -20], [1, 0], Extrapolation.CLAMP),
  }));

  const photo = user.photos?.[0]?.url;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          {
            width: "100%",
            borderRadius: radii.lg,
            overflow: "hidden",
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            ...shadow.card,
          },
          cardStyle,
        ]}
      >
        {photo ? (
          <Image source={{ uri: photo }} style={{ width: "100%", height: 460 }} />
        ) : (
          <View
            style={{
              width: "100%",
              height: 460,
              backgroundColor: "#e5e7eb",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text>Sin foto</Text>
          </View>
        )}

        {/* Etiquetas */}
        <Animated.View
          style={[
            {
              position: "absolute",
              top: spacing(4),
              left: spacing(4),
              paddingHorizontal: spacing(3),
              paddingVertical: spacing(1.5),
              borderRadius: radii.pill,
              backgroundColor: colors.success,
            },
            likeOpacity,
          ]}
        >
          <Text style={{ color: "#fff", fontWeight: "800" }}>LIKE</Text>
        </Animated.View>
        <Animated.View
          style={[
            {
              position: "absolute",
              top: spacing(4),
              right: spacing(4),
              paddingHorizontal: spacing(3),
              paddingVertical: spacing(1.5),
              borderRadius: radii.pill,
              backgroundColor: colors.danger,
            },
            nopeOpacity,
          ]}
        >
          <Text style={{ color: "#fff", fontWeight: "800" }}>NOPE</Text>
        </Animated.View>

        <View style={{ padding: spacing(3) }}>
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.text }}>
            {user.name || "Usuario"}
            {typeof user.age === "number" ? `, ${user.age}` : ""}
          </Text>
          {user.bio ? (
            <Text style={{ color: colors.textMuted, marginTop: spacing(1.5) }}>{user.bio}</Text>
          ) : null}
        </View>
      </Animated.View>
    </GestureDetector>
  );
});

/* ================================ Pantalla Discover ================================ */

export default function DiscoverScreen() {
  const router = useRouter();
  const { logout } = useAuth();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<CardUser[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busySwipe, setBusySwipe] = useState(false);

  const topCardRef = useRef<SwipeCardRef>(null);

  const onLogout = useCallback(() => {
    Alert.alert(
      "Cerrar sesión",
      "¿Seguro que deseas salir?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Cerrar sesión",
          style: "destructive",
          onPress: async () => {
            try {
              await logout();
              router.replace("/(auth)/login");
            } catch (e: any) {
              Alert.alert("No pudimos cerrar sesión", e?.message ?? "Intenta nuevamente");
            }
          },
        },
      ]
    );
  }, [logout, router]);

  async function loadMore(initial = false) {
    if (!initial && (loading || busySwipe)) return;
    setLoading(true);
    try {
      const res = await apiPeopleFeed(cursor ? { cursor, limit: 10 } : { limit: 10 });
      const rawList: any[] = Array.isArray(res) ? res : res?.items || [];
      const list = rawList
        .map((it) => normalizeCardUser(it))
        .filter((it): it is CardUser => !!it);
      const next = Array.isArray(res) ? null : res?.nextCursor || null;
      setItems((prev) => (initial ? list : [...prev, ...list]));
      setCursor(next);
    } catch (e: any) {
      Alert.alert("No pudimos cargar el feed", e?.message ?? "Intenta nuevamente");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMore(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDecision(dir: -1 | 1, u: CardUser) {
    if (busySwipe) return;
    setBusySwipe(true);
    try {
      if (dir === 1) await apiLikeUser(u.id);
      else await apiDislikeUser(u.id);

      setItems((prev) => {
        const next = prev.filter((x) => x.id !== u.id);
        if (next.length < 4 && cursor) loadMore();
        return next;
      });
    } catch (e: any) {
      Alert.alert("No pudimos registrar el swipe", e?.message ?? "Intenta nuevamente");
    } finally {
      setBusySwipe(false);
    }
  }

  const header = useMemo(
    () => (
      <Header
        left={
          <TouchableOpacity
            onPress={() => router.push("/(main)/profile")}
            accessibilityLabel="Ir a mi perfil"
            style={{ padding: spacing(1) }}
          >
            <Ionicons name="person-circle" size={30} color={colors.brand} />
          </TouchableOpacity>
        }
        title="Descubrir"
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            {/* Actividades */}
            <TouchableOpacity
              onPress={() => router.push("/(main)/activities")}
              accessibilityLabel="Ir a actividades"
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                paddingHorizontal: 10,
                paddingVertical: 6,
                backgroundColor: colors.surfaceAlt,
                borderRadius: radii.md,
              }}
            >
              <Ionicons name="calendar" size={18} color={colors.text} />
              <Text style={{ fontWeight: "700", color: colors.text }}>Actividades</Text>
            </TouchableOpacity>

            {/* Logout */}
            <TouchableOpacity
              onPress={onLogout}
              accessibilityLabel="Cerrar sesión"
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                backgroundColor: colors.surfaceAlt,
                borderRadius: radii.md,
              }}
            >
              <Ionicons name="log-out-outline" size={20} color={colors.danger} />
            </TouchableOpacity>
          </View>
        }
      />
    ),
    [router, onLogout]
  );

  if (loading && items.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top", "left", "right"]}>
        <StatusBar style="dark" backgroundColor={colors.surface} />
        {header}
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator />
        </View>
      </SafeAreaView>
    );
  }

  if (items.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top", "left", "right", "bottom"]}>
        <StatusBar style="dark" backgroundColor={colors.surface} />
        {header}
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center", padding: 24 }}>
          <Text style={{ marginTop: 24, textAlign: "center" }}>
            No hay personas para mostrar. Sube fotos y vuelve pronto. 👋
          </Text>
          <View style={{ marginTop: spacing(3) }}>
            <Button tone="ghost" onPress={() => loadMore()}>
              Reintentar
            </Button>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const top = items[0];
  const second = items[1];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top", "left", "right", "bottom"]}>
      <StatusBar style="dark" backgroundColor={colors.surface} />
      {header}

      <View style={{ flex: 1, padding: spacing(4) }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          {/* segunda carta (fondo) */}
          {second ? (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                width: "100%",
                transform: [{ scale: 0.98 }, { translateY: 10 }],
                opacity: 0.9,
              }}
            >
              <SwipeCard user={second} onDecision={() => {}} disabled />
            </View>
          ) : null}

          {/* carta superior */}
          {top ? (
            <View style={{ width: "100%" }}>
              <SwipeCard
                ref={topCardRef}
                user={top}
                onDecision={(dir) => handleDecision(dir, top)}
                disabled={busySwipe}
              />
            </View>
          ) : null}
        </View>

        {/* Botones redondos */}
        <View style={{ alignItems: "center", marginTop: spacing(4) }}>
          <View style={{ flexDirection: "row", columnGap: spacing(6) }}>
            <TouchableOpacity
              disabled={busySwipe}
              onPress={() => topCardRef.current?.swipe(-1)}
              accessibilityLabel="No me interesa"
              style={{
                width: 72,
                height: 72,
                borderRadius: radii.pill,
                backgroundColor: colors.surface,
                borderWidth: 2,
                borderColor: colors.danger,
                alignItems: "center",
                justifyContent: "center",
                ...shadow.card,
                opacity: busySwipe ? 0.6 : 1,
              }}
            >
              <Ionicons name="close" size={32} color={colors.danger} />
            </TouchableOpacity>

            <TouchableOpacity
              disabled={busySwipe}
              onPress={() => topCardRef.current?.swipe(1)}
              accessibilityLabel="Me gusta"
              style={{
                width: 72,
                height: 72,
                borderRadius: radii.pill,
                backgroundColor: colors.success,
                alignItems: "center",
                justifyContent: "center",
                ...shadow.card,
                opacity: busySwipe ? 0.6 : 1,
              }}
            >
              <Ionicons name="checkmark" size={34} />
            </TouchableOpacity>
          </View>
        </View>

        {/* CTA por si te quedas sin cards */}
        {items.length < 2 && (
          <View style={{ marginTop: spacing(3), alignItems: "center" }}>
            <Button tone="ghost" onPress={() => loadMore()}>
              Cargar más
            </Button>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}
