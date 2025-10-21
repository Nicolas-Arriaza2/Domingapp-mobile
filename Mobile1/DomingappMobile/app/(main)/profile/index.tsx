// app/(main)/profile/index.tsx
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  apiActivitiesList,
  apiDeletePhoto,
  apiGetActivityPreferences,
  apiMeFull,
  apiReorderPhotos,
  apiSaveMyProfile,
  apiSetActivityPreferences,
  apiUploadPhoto,
} from "../../../lib/api";

type Photo = { id: string; url: string; sortOrder: number };
type ActivityOption = { id: string; title: string; startsAt?: string | null };
type ProfileShape = {
  name?: string | null;
  bio?: string | null;
  birthdate?: string | null;
  gender?: string | null;
  activities?: string[] | null;
  photos?: Photo[] | null;
};

function calcAge(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  const y = Number(m[1]); const mo = Number(m[2]); const d = Number(m[3]);
  const today = new Date();
  let age = today.getFullYear() - y;
  const tmo = today.getMonth() + 1;
  const td = today.getDate();
  if (tmo < mo || (tmo === mo && td < d)) age--;
  return age >= 0 ? age : null;
}

function formatActivityLabel(activity: ActivityOption) {
  const base = activity.title?.trim() || "Actividad";
  if (!activity.startsAt) return base;
  try {
    const date = new Date(activity.startsAt);
    const formatted = date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
    return `${base} · ${formatted}`;
  } catch {
    return base;
  }
}

function normalizeMe(me: any): Required<ProfileShape> {
  const src = me?.profile ? me.profile : me || {};
  const birth = typeof src.birthdate === "string" ? src.birthdate.slice(0, 10) : "";
  const photos: Photo[] = (src.photos || []).slice().map((p: any) => ({
    id: p.id,
    url: p.url,
    sortOrder: p.sortOrder ?? 0,
  }));
  photos.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  return {
    name: src.name ?? "",
    bio: src.bio ?? "",
    birthdate: birth || "",
    gender: src.gender ?? null,
    activities: Array.isArray(src.activities) ? src.activities : [],
    photos,
  };
}

export default function ProfileScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [birthdate, setBirthdate] = useState<string | "">("");
  const [activities, setActivities] = useState<string[]>([]);
  const [availableActivities, setAvailableActivities] = useState<ActivityOption[]>([]);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);

  const [orig, setOrig] = useState<{ name: string; bio: string; birthdate: string | ""; activities: string[]; photos: Photo[]; } | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setActivitiesError(null);

        const me = await apiMeFull();
        if (!mounted) return;

        const profile = normalizeMe(me);
        setName(profile.name || "");
        setBio(profile.bio || "");
        setBirthdate(profile.birthdate || "");
        setPhotos(profile.photos || []);

        let preferenceRes: any = { activityIds: [] };
        try {
          preferenceRes = await apiGetActivityPreferences();
        } catch (err: any) {
          console.warn('getMyActivityPreferences error', err?.message ?? err);
        }
        if (!mounted) return;

        let activitiesRes: any = null;
        try {
          activitiesRes = await apiActivitiesList({
            from: new Date().toISOString(),
            take: 100,
          });
        } catch (err: any) {
          console.warn('apiActivitiesList error', err?.message ?? err);
          if (mounted) {
            setActivitiesError(err?.message ?? 'No pudimos listar las actividades disponibles.');
          }
        }

        const listRaw = Array.isArray(activitiesRes?.items)
          ? activitiesRes.items
          : Array.isArray(activitiesRes)
          ? activitiesRes
          : [];

        const options: ActivityOption[] = listRaw.map((item: any) => ({
          id: String(item.id),
          title: item.title ?? 'Actividad',
          startsAt: item.startsAt ?? item.startAt ?? null,
        }));

        if (mounted) {
          setAvailableActivities(options);
        }

        const upcomingIds = new Set(options.map((opt) => opt.id));
        const prefIds = Array.isArray(preferenceRes?.activityIds)
          ? preferenceRes.activityIds.map((id: any) => String(id))
          : [];

        const filtered = prefIds.filter((id) => upcomingIds.has(id));

        if (mounted) {
          setActivities(filtered);
          setOrig({
            name: profile.name || "",
            bio: profile.bio || "",
            birthdate: profile.birthdate || "",
            activities: filtered,
            photos: profile.photos || [],
          });
        }
      } catch (e: any) {
        if (!mounted) return;
        Alert.alert("No pudimos cargar tu perfil", e?.message ?? "Intenta nuevamente");
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const age = useMemo(() => calcAge(birthdate || ""), [birthdate]);

  function toggleActivity(activityId: string) {
    setActivities((prev) =>
      prev.includes(activityId)
        ? prev.filter((id) => id !== activityId)
        : [...prev, activityId]
    );
  }

  async function pickImage() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== "granted") { Alert.alert("Permiso requerido", "Necesitamos acceso a tus fotos."); return; }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsMultipleSelection: false, quality: 0.9,
      });
      if (res.canceled) return;
      const asset = res.assets?.[0];
      if (!asset?.uri) return;

      const fileSize = (asset as any).fileSize as number | undefined;
      if (fileSize && fileSize > 5 * 1024 * 1024) { Alert.alert("Imagen muy pesada", "Elige una imagen menor a 5MB."); return; }
      if ((asset.width ?? 0) < 400 || (asset.height ?? 0) < 400) { Alert.alert("Baja resolución", "La imagen debe tener al menos 400x400 px."); return; }

      const uploaded = await apiUploadPhoto({ uri: asset.uri, type: (asset as any).mimeType || "image/jpeg" }, "file");
      const newPhoto: Photo = { id: uploaded?.photoId || uploaded?.id, url: uploaded?.url, sortOrder: (photos[photos.length - 1]?.sortOrder || 0) + 1 };
      const next = [...photos, newPhoto].slice(0, 3);
      setPhotos(next);
    } catch (e: any) {
      Alert.alert("No pudimos subir la foto", e?.message ?? "Intenta nuevamente");
    }
  }

  async function removePhoto(p: Photo) {
    try { await apiDeletePhoto(p.id); setPhotos((prev) => prev.filter((x) => x.id !== p.id)); }
    catch (e: any) { Alert.alert("No pudimos eliminar la foto", e?.message ?? "Intenta nuevamente"); }
  }

  async function movePhoto(p: Photo, dir: -1 | 1) {
    const idx = photos.findIndex((x) => x.id === p.id); if (idx < 0) return;
    const j = idx + dir; if (j < 0 || j >= photos.length) return;
    const arr = photos.slice(); const tmp = arr[idx]; arr[idx] = arr[j]; arr[j] = tmp;
    const reordered = arr.map((ph, k) => ({ ...ph, sortOrder: k }));
    setPhotos(reordered);
  }

  function orderChanged(): boolean {
    if (!orig) return photos.length > 0;
    const a = photos.map((p) => p.id); const b = orig.photos.map((p) => p.id);
    if (a.length !== b.length) return true;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true;
    return false;
  }

  async function persistOrderIfChanged() {
    try {
      if (photos.length < 2) return;
      if (!orderChanged()) return;
      const order = photos.map((p) => p.id);
      await apiReorderPhotos(order);
    } catch (e: any) {
      Alert.alert("No pudimos guardar el orden de fotos", e?.message ?? "Intenta nuevamente");
    }
  }

  async function onSave() {
    if (saving) return;
    const patch: Record<string, any> = {};
    if (orig) {
      const nm = name.trim(); const bb = bio.trim(); const bd = birthdate ? birthdate : null;
      if (nm !== orig.name) patch.name = nm;
      if (bb !== orig.bio) patch.bio = bb;
      if ((bd || null) !== (orig.birthdate || null)) patch.birthdate = bd;
    } else {
      patch.name = name.trim(); patch.bio = bio.trim(); patch.birthdate = birthdate ? birthdate : null;
    }

    const nowA = [...activities].sort();
    const origA = [...(orig?.activities || [])].sort();
    const activitiesChanged = JSON.stringify(nowA) !== JSON.stringify(origA);

    const hasDataChanges = Object.keys(patch).length > 0;
    const hasPhotoOrderChanges = orderChanged();
    if (!hasDataChanges && !hasPhotoOrderChanges && !activitiesChanged) { Alert.alert("Sin cambios", "No hiciste cambios para guardar."); return; }

    if (patch.name !== undefined && patch.name.length < 2) { Alert.alert("Nombre muy corto", "Escribe al menos 2 caracteres."); return; }
    if (patch.birthdate !== undefined && patch.birthdate && !/^\d{4}-\d{2}-\d{2}$/.test(patch.birthdate)) { Alert.alert("Fecha inválida", "Usa formato YYYY-MM-DD o déjalo vacío."); return; }

    try {
      setSaving(true);
      if (hasDataChanges) await apiSaveMyProfile(patch);

      let persistedActivities = activities.slice();
      if (activitiesChanged) {
        const res = await apiSetActivityPreferences(activities);
        const stored = Array.isArray(res?.activityIds)
          ? res.activityIds.map((id: any) => String(id))
          : activities.slice();
        persistedActivities = stored;
        setActivities(stored);
      }

      if (hasPhotoOrderChanges) await persistOrderIfChanged();

      setOrig({
        name: name.trim(),
        bio: bio.trim(),
        birthdate: birthdate || "",
        activities: persistedActivities.slice(),
        photos: photos.slice(),
      });
      Alert.alert("Guardado", "Tu perfil fue actualizado.");
    } catch (e: any) {
      Alert.alert("No pudimos guardar", e?.message ?? "Intenta nuevamente");
    } finally {
      setSaving(false);
    }
  }

  const header = useMemo(
    () => (
      <View
        style={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: 8,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: "#fff",
          borderBottomWidth: 1,
          borderBottomColor: "#eef2f7",
        }}
      >
        <TouchableOpacity onPress={() => router.push("/(main)/discover")} style={{ padding: 6 }}>
          <Text style={{ color: "#2A6A1B", fontWeight: "800" }}>← Descubrir</Text>
        </TouchableOpacity>

        <Text style={{ fontSize: 22, fontWeight: "800", color: "#2A6A1B" }}>Mi perfil</Text>

        <TouchableOpacity
          onPress={onSave}
          disabled={saving}
          style={{
            paddingHorizontal: 14,
            paddingVertical: 8,
            backgroundColor: "#63B32E",
            borderRadius: 10,
            opacity: saving ? 0.7 : 1,
          }}
        >
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: "#fff", fontWeight: "800" }}>Guardar</Text>}
        </TouchableOpacity>
      </View>
    ),
    [saving, name, bio, birthdate, activities, photos]
  );

  if (loading) {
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

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fff" }} edges={["top", "left", "right", "bottom"]}>
      <StatusBar style="dark" backgroundColor="#fff" />
      {header}

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 16 }}>
          {/* Nombre */}
          <Text style={{ fontWeight: "700", marginBottom: 6 }}>Nombre</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Tu nombre"
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, marginBottom: 12 }}
            placeholderTextColor="#9CA3AF"
          />

          {/* Bio */}
          <Text style={{ fontWeight: "700", marginBottom: 6 }}>Bio</Text>
          <TextInput
            value={bio}
            onChangeText={setBio}
            placeholder="Cuéntanos algo de ti"
            multiline
            numberOfLines={4}
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12, marginBottom: 12, minHeight: 100, textAlignVertical: "top" }}
            placeholderTextColor="#9CA3AF"
          />

          {/* Fecha de nacimiento */}
          <Text style={{ fontWeight: "700", marginBottom: 6 }}>Fecha de nacimiento</Text>
          <TextInput
            value={birthdate}
            onChangeText={setBirthdate}
            placeholder="YYYY-MM-DD"
            keyboardType="numbers-and-punctuation"
            style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 12 }}
            placeholderTextColor="#9CA3AF"
          />
          {age !== null && (
            <Text style={{ color: "#6B7280", marginTop: 6, marginBottom: 16 }}>
              Edad: <Text style={{ fontWeight: "800", color: "#111827" }}>{age}</Text> años
            </Text>
          )}

          {/* Actividades */}
          <Text style={{ fontWeight: "700", marginBottom: 4 }}>Próximas actividades</Text>
          <Text style={{ color: "#6B7280", marginBottom: 8 }}>
            Selecciona las actividades que quieres seguir. Las que ya hayan pasado se quitarán automáticamente.
          </Text>
          {activitiesError ? (
            <Text style={{ color: "#EF4444", marginBottom: 8 }}>{activitiesError}</Text>
          ) : null}
          {availableActivities.length === 0 ? (
            <Text style={{ color: "#6B7280", marginBottom: 16 }}>
              No hay actividades futuras disponibles por ahora.
            </Text>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
              {availableActivities.map((item) => {
                const on = activities.includes(item.id);
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => toggleActivity(item.id)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: on ? "#63B32E" : "#E5E7EB",
                      backgroundColor: on ? "#E7F6DC" : "#fff",
                    }}
                  >
                    <Text style={{ color: on ? "#2A6A1B" : "#111827", fontWeight: "700" }}>
                      {formatActivityLabel(item)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Fotos (≤3) */}
          <Text style={{ fontWeight: "700", marginBottom: 8 }}>Fotos (máx. 3)</Text>
          <FlatList
            data={[...photos, ...(photos.length < 3 ? [{ id: "__add__", url: "", sortOrder: 999 } as any] : [])]}
            horizontal
            keyExtractor={(it: any) => it.id}
            contentContainerStyle={{ gap: 12 }}
            renderItem={({ item }: { item: any }) => {
              const isAdd = item.id === "__add__";
              if (isAdd) {
                return (
                  <TouchableOpacity
                    onPress={pickImage}
                    style={{
                      width: 140, height: 180, borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB",
                      alignItems: "center", justifyContent: "center", backgroundColor: "#F9FAFB",
                    }}
                  >
                    <Text style={{ fontSize: 28, fontWeight: "800", color: "#63B32E" }}>＋</Text>
                    <Text style={{ color: "#6B7280", marginTop: 6 }}>Agregar</Text>
                  </TouchableOpacity>
                );
              }

              return (
                <View style={{ width: 140, height: 180, borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: "#E5E7EB" }}>
                  <Image source={{ uri: item.url }} style={{ width: "100%", height: "100%" }} />
                  <View style={{ position: "absolute", top: 6, right: 6, flexDirection: "row", gap: 6 }}>
                    <TouchableOpacity onPress={() => removePhoto(item)} style={{ backgroundColor: "#111827CC", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                      <Text style={{ color: "#fff", fontWeight: "800" }}>✕</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ position: "absolute", bottom: 6, left: 6, flexDirection: "row", gap: 8 }}>
                    <TouchableOpacity onPress={() => movePhoto(item, -1)} style={{ backgroundColor: "#111827CC", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                      <Text style={{ color: "#fff", fontWeight: "800" }}>←</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => movePhoto(item, +1)} style={{ backgroundColor: "#111827CC", paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>
                      <Text style={{ color: "#fff", fontWeight: "800" }}>→</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            }}
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 16 }}
          />

          {/* Vista previa */}
          <Text style={{ fontWeight: "700", marginBottom: 8 }}>Vista previa</Text>
          <View style={{ borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, overflow: "hidden" }}>
            {photos[0]?.url ? (
              <Image source={{ uri: photos[0].url }} style={{ width: "100%", height: 220 }} />
            ) : (
              <View style={{ width: "100%", height: 220, backgroundColor: "#F3F4F6", alignItems: "center", justifyContent: "center" }}>
                <Text style={{ color: "#6B7280" }}>Sin foto principal</Text>
              </View>
            )}
            <View style={{ padding: 12 }}>
              <Text style={{ fontSize: 18, fontWeight: "800" }}>
                {name || "Tu nombre"}{age !== null ? ` · ${age} años` : ""}
              </Text>
              {bio ? <Text style={{ color: "#4B5563", marginTop: 4 }}>{bio}</Text> : null}
              {!!activities?.length && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  {activities.map((t) => (
                    <View key={t} style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: "#E7F6DC" }}>
                      <Text style={{ color: "#2A6A1B", fontWeight: "700" }}>{t}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>

          {/* Guardar orden (opcional visible) */}
          {photos.length > 1 && orderChanged() && (
            <TouchableOpacity
              onPress={persistOrderIfChanged}
              style={{ alignSelf: "flex-start", marginTop: 12, backgroundColor: "#f3f4f6", paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10 }}
            >
              <Text style={{ fontWeight: "800", color: "#111827" }}>Guardar orden de fotos</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
