// app/(main)/activities/index.tsx
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    FlatList,
    Image,
    RefreshControl,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Activity, apiActivitiesList } from "../../../lib/api";
import { API_BASE_URL } from "../../../lib/config";
import Button from "../../../ui/Button";
import Header from "../../../ui/Header";
import { colors, radii, shadow, spacing } from "../../../ui/theme";

type FilterType = "ALL" | "WORKSHOP" | "PARTY";
const TAKE = 12;
const NUM_COLS = 2;

const { width } = Dimensions.get("window");
const H_GAP = spacing(3);
const H_PADDING = spacing(4);
const CARD_W = (width - H_PADDING * 2 - H_GAP) / NUM_COLS;

/* ================= helpers ================= */
function formatRange(a: string, b?: string | null) {
  try {
    const st = new Date(a);
    const en = b ? new Date(b) : null;
    const start = st.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    const end = en ? en.toLocaleTimeString(undefined, { timeStyle: "short" }) : null;
    return end ? `${start} · ${end}` : start;
  } catch {
    return a;
  }
}
function typeLabel(type?: string) {
  if (!type) return "Actividad";
  return type === "WORKSHOP" ? "Workshop" : type === "PARTY" ? "Party" : type;
}
function typeFallback(type?: string) {
  const base = {
    width: "100%",
    height: 130,
    alignItems: "center",
    justifyContent: "center",
  } as const;
  if (type === "WORKSHOP") {
    return (
      <View style={[base, { backgroundColor: "#E7F6DC" }]}>
        <Ionicons name="hammer" size={36} color={colors.brand} />
      </View>
    );
  }
  if (type === "PARTY") {
    return (
      <View style={[base, { backgroundColor: "#FCE7F3" }]}>
        <Ionicons name="musical-notes" size={36} color="#BE185D" />
      </View>
    );
  }
  return (
    <View style={[base, { backgroundColor: colors.surfaceAlt }]}>
      <Ionicons name="calendar" size={36} color={colors.textMuted} />
    </View>
  );
}

// Absolutiza rutas relativas (p.ej. "/uploads/a.jpg")
function toAbsoluteUrl(u?: string | null) {
  if (!u) return null;
  const trimmed = u.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const base = (API_BASE_URL || "").replace(/\/+$/, "");
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${base}${path}`;
}

// Limpia query de Unsplash y pone parámetros seguros
function normalizeUnsplash(url: string) {
  try {
    const [base] = url.split("?");
    // parámetros estándar que Unsplash acepta ampliamente
    return `${base}?auto=format&fit=crop&w=1200&q=80`;
  } catch {
    return url;
  }
}

/* ============== Cover con retry (1 sola vez) ============== */
function ActivityCover({
  uri,
  type,
}: {
  uri: string | null;
  type?: string;
}) {
  const [src, setSrc] = useState<string | null>(uri);
  const [retried, setRetried] = useState(false);

  if (!src) {
    return typeFallback(type);
  }

  return (
    <Image
      source={{ uri: src }}
      style={{
        width: "100%",
        height: 130,
        backgroundColor: "#eee",
      }}
      resizeMode="cover"
      onLoad={() => {
        if (__DEV__) console.log("[activities:image] loaded", src);
      }}
      onError={() => {
        if (__DEV__) console.log("[activities:image] error", src);
        // Si es Unsplash y no hemos reintentado, probamos sin query “rara”
        if (!retried && /images\.unsplash\.com/i.test(src)) {
          setRetried(true);
          setSrc(normalizeUnsplash(src));
        } else {
          // última opción: ocultamos la imagen para que se vea el fallback
          setSrc(null);
        }
      }}
    />
  );
}

/* ================================ Pantalla ================================ */
export default function ActivitiesListScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState<Activity[]>([]);
  const [skip, setSkip] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [type, setType] = useState<FilterType>("ALL");

  const header = useMemo(
    () => (
      <Header
        left={
          <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Volver" style={{ padding: spacing(1) }}>
            <Ionicons name="chevron-back" size={26} color={colors.brand} />
          </TouchableOpacity>
        }
        title="Actividades"
        right={<View style={{ width: 32 }} />}
        bottom={
          <View style={{ flexDirection: "row", columnGap: spacing(2), marginTop: spacing(2) }}>
            {(["ALL", "WORKSHOP", "PARTY"] as FilterType[]).map((t) => (
              <Button key={t} size="sm" tone={type === t ? "primary" : "ghost"} onPress={() => onChangeType(t)}>
                {t === "ALL" ? "Todas" : typeLabel(t)}
              </Button>
            ))}
          </View>
        }
      />
    ),
    [router, type]
  );

  function onChangeType(t: FilterType) {
    setType(t);
    setSkip(0);
    setHasMore(true);
    setItems([]);
    load(true, t);
  }

  const load = useCallback(
    async (initial = false, forcedType?: FilterType) => {
      if (!initial && (loading || refreshing || !hasMore)) return;
      if (initial) setLoading(true);
      try {
        const currentType = forcedType ?? type;
        const apiType = currentType === "ALL" ? undefined : currentType;
        const data = await apiActivitiesList({
          take: TAKE,
          skip: initial ? 0 : skip,
          type: apiType as any,
        });

        let nextItems: Activity[];
        let nextHasMore = true;

        if (Array.isArray(data)) {
          nextItems = data as any;
          nextHasMore = data.length === TAKE;
        } else {
          nextItems = (data as any).items ?? [];
          nextHasMore = ((data as any).items?.length || 0) === TAKE;
        }

        setItems((prev) => (initial ? nextItems : [...prev, ...nextItems]));
        setSkip((prev) => (initial ? nextItems.length : prev + nextItems.length));
        setHasMore(nextHasMore);
      } catch (e: any) {
        Alert.alert("No pudimos cargar actividades", e?.message ?? "Intenta nuevamente");
      } finally {
        if (initial) setLoading(false);
      }
    },
    [hasMore, loading, refreshing, skip, type]
  );

  useEffect(() => {
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onRefresh() {
    setRefreshing(true);
    try {
      setSkip(0);
      setHasMore(true);
      const apiType = type === "ALL" ? undefined : (type as any);
      const data = await apiActivitiesList({ take: TAKE, skip: 0, type: apiType });
      const arr = Array.isArray(data) ? data : (data as any).items ?? [];
      setItems(arr);
      setSkip(arr.length);
      setHasMore(arr.length === TAKE);
    } catch (e: any) {
      Alert.alert("No pudimos refrescar", e?.message ?? "Intenta nuevamente");
    } finally {
      setRefreshing(false);
    }
  }

  const renderItem = ({ item, index }: { item: Activity; index: number }) => {
    const rawImg =
      (item as any).coverUrl ??
      (item as any).imageUrl ??
      (item as any).banner ??
      null;

    const uri =
      toAbsoluteUrl(rawImg) ??
      null;

    const starts = (item as any).startsAt || (item as any).startAt;
    const ends = (item as any).endsAt || (item as any).endAt;

    if (__DEV__) {
      console.log("[activities:card] title:", item.title, "rawImg:", rawImg, "uri:", uri);
    }

    return (
      <TouchableOpacity
        onPress={() => router.push(`/(main)/activities/${encodeURIComponent(item.id)}`)}
        style={{
          width: CARD_W,
          backgroundColor: colors.surface,
          borderRadius: radii.lg,
          borderWidth: 1,
          borderColor: colors.border,
          ...shadow.card,
          marginRight: index % NUM_COLS !== NUM_COLS - 1 ? H_GAP : 0,
          marginBottom: spacing(3),
          overflow: "hidden",
        }}
        activeOpacity={0.9}
      >
        <ActivityCover uri={uri} type={item.type as any} />

        <View style={{ padding: spacing(3) }}>
          <Text numberOfLines={2} style={{ fontWeight: "800", fontSize: 15, color: colors.text }}>
            {item.title}
          </Text>

          <View style={{ marginTop: spacing(1) }}>
            <Text style={{ fontSize: 12, color: colors.textMuted }}>{typeLabel(item.type as any)}</Text>
          </View>

          <Text numberOfLines={2} style={{ marginTop: spacing(1), fontSize: 12, color: colors.text }}>
            {formatRange(starts, ends)}
          </Text>

          {(item as any).location ? (
            <View style={{ flexDirection: "row", alignItems: "center", marginTop: spacing(1) }}>
              <Ionicons name="location" size={12} color={colors.textMuted} />
              <Text numberOfLines={1} style={{ marginLeft: 4, fontSize: 12, color: colors.textMuted }}>
                {(item as any).location}
              </Text>
            </View>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} edges={["top", "left", "right", "bottom"]}>
      <StatusBar style="dark" backgroundColor={colors.surface} />
      {header}

      <FlatList
        key={`grid-${NUM_COLS}`}
        data={items}
        keyExtractor={(it) => it.id}
        renderItem={renderItem}
        numColumns={NUM_COLS}
        contentContainerStyle={{ paddingHorizontal: H_PADDING, paddingTop: spacing(3), paddingBottom: spacing(6) }}
        onEndReachedThreshold={0.5}
        onEndReached={() => load()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListFooterComponent={
          hasMore ? (
            <View style={{ paddingVertical: spacing(4) }}>
              <ActivityIndicator />
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={{ padding: spacing(4), alignItems: "center" }}>
            <Text style={{ color: colors.textMuted }}>No hay actividades por ahora.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}
