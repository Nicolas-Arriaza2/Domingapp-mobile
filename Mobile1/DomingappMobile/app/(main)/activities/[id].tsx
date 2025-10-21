// app/(main)/activities/[id].tsx
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ActivityDetail,
  apiActivityDetail,
  // 👇 nuevos imports para stats por actividad
  apiActivityLikeStats,
  apiMyTickets,
  apiTicketsCheckout,
} from "../../../lib/api";
import Button from "../../../ui/Button";
import * as WebBrowser from "expo-web-browser";

const brand = "#2A6A1B";

function fmtRange(a?: string | null, b?: string | null) {
  if (!a) return "";
  try {
    const st = new Date(a);
    const en = b ? new Date(b) : null;
    const start = st.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    const end = en ? en.toLocaleTimeString(undefined, { timeStyle: "short" }) : null;
    return end ? `${start} · ${end}` : start;
  } catch {
    return a ?? "";
  }
}

/* ===================== NUEVA tarjeta: LikeStats ===================== */
function LikeStatsCard({
  stats,
}: {
  stats: {
    subscribedCount: number;
    likedMeCount: number;
    likedByMeCount: number;
    mutualCount: number;
    samples?: {
      likedMe?: Array<{ id: string; name?: string; photoUrl?: string }>;
      likedByMe?: Array<{ id: string; name?: string; photoUrl?: string }>;
      mutual?: Array<{ id: string; name?: string; photoUrl?: string }>;
    };
  } | null;
}) {
  if (!stats) return null;

  const Row = ({ icon, label, value }: { icon: any; label: string; value: number }) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 }}>
      <Ionicons name={icon} size={16} color={brand} />
      <Text style={{ fontWeight: "600", color: "#111827" }}>
        {label}: <Text style={{ fontWeight: "800" }}>{value}</Text>
      </Text>
    </View>
  );

  const Avatars = ({ list }: { list?: Array<{ id: string; name?: string; photoUrl?: string }> }) => {
    if (!list?.length) return null;
    return (
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        {list.slice(0, 6).map((p) => (
          <View key={p.id} style={{ alignItems: "center", width: 48 }}>
            {p.photoUrl ? (
              <Image
                source={{ uri: p.photoUrl }}
                style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: "#E5E7EB" }}
              />
            ) : (
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: "#E5E7EB",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="person" size={18} color="#6B7280" />
              </View>
            )}
            <Text numberOfLines={1} style={{ fontSize: 10, marginTop: 4, color: "#374151" }}>
              {p.name || "Usuario"}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  return (
    <View style={{ marginTop: 16, padding: 14, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12 }}>
      <Text style={{ fontWeight: "800", marginBottom: 4 }}>Compatibilidad social (suscritos)</Text>
      <Row icon="people" label="Suscritos a esta actividad" value={stats.subscribedCount} />
      <Row icon="heart" label="Quienes te dieron like" value={stats.likedMeCount} />
      <Row icon="heart-outline" label="A quienes diste like" value={stats.likedByMeCount} />
      <Row icon="sparkles" label="Matches entre suscritos" value={stats.mutualCount} />

      {/* Muestras opcionales */}
      {stats.samples?.likedMe?.length ? (
        <View style={{ marginTop: 10 }}>
          <Text style={{ fontWeight: "700" }}>Quienes te dieron like</Text>
          <Avatars list={stats.samples.likedMe} />
        </View>
      ) : null}
      {stats.samples?.likedByMe?.length ? (
        <View style={{ marginTop: 10 }}>
          <Text style={{ fontWeight: "700" }}>A quienes diste like</Text>
          <Avatars list={stats.samples.likedByMe} />
        </View>
      ) : null}
      {stats.samples?.mutual?.length ? (
        <View style={{ marginTop: 10 }}>
          <Text style={{ fontWeight: "700" }}>Matches</Text>
          <Avatars list={stats.samples.mutual} />
        </View>
      ) : null}
    </View>
  );
}

/* ===================== Pantalla ===================== */
function formatPrice(type?: string | null, amount?: number | null) {
  if (!type) return null;
  if (type === "FREE" || amount === 0) return "Gratis";
  if (amount && amount > 0) {
    try {
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: "CLP",
        maximumFractionDigits: 0,
      }).format(amount);
    } catch {
      return `$${amount}`;
    }
  }
  if (type === "SUBSCRIPTION") return "Incluida en tu suscripción";
  return null;
}

function ActivityInfoCard({ detail }: { detail: ActivityDetail }) {
  const priceLabel = formatPrice(detail.priceType, detail.priceAmount ?? null);

  const Row = ({ icon, label, value }: { icon: any; label: string; value: string }) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
      <Ionicons name={icon} size={18} color={brand} />
      <Text style={{ color: "#111827" }}>
        <Text style={{ fontWeight: "700" }}>{label}: </Text>
        {value}
      </Text>
    </View>
  );

  return (
    <View style={{ marginTop: 16, padding: 14, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12 }}>
      <Text style={{ fontWeight: "800", marginBottom: 4 }}>Detalles de la actividad</Text>
      {detail.type ? <Row icon="bookmark" label="Tipo" value={detail.type} /> : null}
      {priceLabel ? <Row icon="cash" label="Precio" value={priceLabel} /> : null}
      {detail.location ? <Row icon="location" label="Lugar" value={detail.location} /> : null}
      {fmtRange(detail.startsAt, detail.endsAt) ? (
        <Row icon="time" label="Horario" value={fmtRange(detail.startsAt, detail.endsAt) ?? ""} />
      ) : null}
      {typeof detail.capacity === "number" ? (
        <Row icon="people-circle" label="Cupos" value={`${detail.capacity}`} />
      ) : null}
    </View>
  );
}

export default function ActivityDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<ActivityDetail | null>(null);

  // 👇 estado nuevo para stats por actividad
  const [likeStats, setLikeStats] = useState<{
    subscribedCount: number;
    likedMeCount: number;
    likedByMeCount: number;
    mutualCount: number;
    samples?: {
      likedMe?: Array<{ id: string; name?: string; photoUrl?: string }>;
      likedByMe?: Array<{ id: string; name?: string; photoUrl?: string }>;
      mutual?: Array<{ id: string; name?: string; photoUrl?: string }>;
    };
  } | null>(null);
  const [likeStatsError, setLikeStatsError] = useState<string | null>(null);
  const [ticketInfo, setTicketInfo] = useState<{
    id: string;
    status: string;
  } | null>(null);
  const [ticketLoading, setTicketLoading] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);

  const refreshTicketStatus = useCallback(
    async (activityId: string) => {
      try {
        setTicketLoading(true);
        const res = await apiMyTickets();
        const list: any[] = Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res)
          ? res
          : [];
        const match = list.find((item) => {
          const actId = item?.activity?.id ?? item?.activityId;
          return actId === activityId;
        });
        if (match) {
          const status = String(match.status ?? "").toUpperCase();
          setTicketInfo({ id: match.id, status });
        } else {
          setTicketInfo(null);
        }
      } catch (err: any) {
        console.warn('refreshTicketStatus error', err?.message ?? err);
      } finally {
        setTicketLoading(false);
      }
    },
    []
  );

  const header = useMemo(
    () => (
      <View style={{ paddingHorizontal: 16, paddingVertical: 8, backgroundColor: "#fff" }}>
        <View style={{ height: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <TouchableOpacity onPress={() => router.back()} accessibilityLabel="Volver" style={{ padding: 6 }}>
            <Ionicons name="chevron-back" size={26} color={brand} />
          </TouchableOpacity>
          <Text style={{ fontSize: 20, fontWeight: "800", color: brand }}>Actividad</Text>
          <View style={{ width: 32 }} />
        </View>
      </View>
    ),
    [router]
  );

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        setLikeStatsError(null);

        const actId = String(id);
        const d = await apiActivityDetail(actId);
        setDetail(d);

        // NUEVO: stats por actividad (likes entre suscritos)
        apiActivityLikeStats(actId, { includeSamples: true })
          .then((s) => setLikeStats(s))
          .catch((e) => {
            setLikeStats(null);
            setLikeStatsError(e?.message ?? "No disponible");
          });

        await refreshTicketStatus(actId);
      } catch (e: any) {
        Alert.alert("No pudimos cargar la actividad", e?.message ?? "Intenta nuevamente");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, refreshTicketStatus]);

  if (loading || !detail) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }} edges={["top", "left", "right"]}>
        <StatusBar style="dark" backgroundColor="#fff" />
        {header}
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator />
        </View>
      </SafeAreaView>
    );
  }

  const activityId = String(detail.id);
  const activityType = String(detail.type ?? "").toUpperCase();
  const priceAmount = Number(detail.priceAmount ?? 0);
  const isPaidActivity = activityType === "PARTY" && priceAmount > 0;

  async function handleCheckout() {
    try {
      setCheckoutLoading(true);
      const res = await apiTicketsCheckout({ activityId });
      const url = res?.init_point;
      if (!url) throw new Error("No recibimos el enlace de pago");
      await WebBrowser.openBrowserAsync(url);
      await refreshTicketStatus(activityId);
    } catch (e: any) {
      Alert.alert("No pudimos iniciar el pago", e?.message ?? "Intenta nuevamente");
    } finally {
      setCheckoutLoading(false);
    }
  }

  const showCheckoutButton = isPaidActivity && ticketInfo?.status !== "PAID";

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }} edges={["top", "left", "right", "bottom"]}>
      <StatusBar style="dark" backgroundColor="#fff" />
      {header}

      <View style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{
            padding: 16,
            paddingBottom: showCheckoutButton ? 140 : 28,
          }}
        >
        <Text style={{ fontSize: 22, fontWeight: "800" }}>{detail.title}</Text>
        <Text style={{ color: "#6B7280", marginTop: 6 }}>
          {detail.type}
          {detail.priceType ? ` · ${detail.priceType}` : ""}
        </Text>
        <Text style={{ color: "#111827", marginTop: 10 }}>{fmtRange(detail.startsAt, detail.endsAt)}</Text>
        {detail.location ? <Text style={{ color: "#374151", marginTop: 4 }}>📍 {detail.location}</Text> : null}
        {formatPrice(detail.priceType, detail.priceAmount ?? null) ? (
          <Text style={{ color: "#374151", marginTop: 4 }}>
            💵 {formatPrice(detail.priceType, detail.priceAmount ?? null)}
          </Text>
        ) : null}

        {detail.description ? (
          <Text style={{ color: "#111827", marginTop: 16, lineHeight: 20 }}>{detail.description}</Text>
        ) : null}

        {/* NUEVO: Compatibilidad social (likes entre suscritos a esta actividad) */}
        <LikeStatsCard stats={likeStats} />

        {isPaidActivity ? (
          <View style={{ marginTop: 16, padding: 14, borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12 }}>
            <Text style={{ fontWeight: "800", marginBottom: 6 }}>Entrada</Text>
            {ticketLoading ? (
              <View style={{ alignItems: "center", paddingVertical: 12 }}>
                <ActivityIndicator />
              </View>
            ) : ticketInfo?.status === "PAID" ? (
              <Text style={{ color: "#065F46" }}>
                ✅ Estado: activo. Tu ticket está confirmado y disponible en tu sección de tickets.
              </Text>
            ) : (
              <View>
                <Text style={{ fontWeight: "700", color: "#111827", marginBottom: 4 }}>
                  Estado de tu ticket
                </Text>
                <Text style={{ color: "#374151", marginBottom: 8 }}>
                  {ticketInfo?.status === "PENDING"
                    ? "Pendiente de confirmación. Mercado Pago nos avisará apenas se acredite el pago."
                    : "No estás suscrito a esta actividad todavía."}
                </Text>
                <Text style={{ color: "#6B7280", fontSize: 12 }}>
                  Si ya realizaste el pago, el estado se actualizará automáticamente apenas recibamos la confirmación.
                </Text>
              </View>
            )}
          </View>
        ) : null}

        {/* Información resumida de la actividad */}
        <ActivityInfoCard detail={detail} />

        {/* Errores no bloqueantes */}
        {likeStatsError ? (
          <Text style={{ color: "#EF4444", marginTop: 6 }}>Estadísticas no disponibles: {likeStatsError}</Text>
        ) : null}
        </ScrollView>

        {showCheckoutButton ? (
          <View
            style={{
              paddingHorizontal: 16,
              paddingBottom: 24,
              paddingTop: 12,
              backgroundColor: "#fff",
              borderTopWidth: 1,
              borderTopColor: "#E5E7EB",
            }}
          >
            <Button onPress={handleCheckout} loading={checkoutLoading}>
              {ticketInfo?.status === "PENDING" ? "Reintentar pago" : "Comprar entrada"}
            </Button>
            <Text style={{ color: "#6B7280", fontSize: 12, marginTop: 6 }}>
              Te enviaremos a Mercado Pago para completar la compra. Luego podrás seguir el estado desde esta pantalla.
            </Text>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
