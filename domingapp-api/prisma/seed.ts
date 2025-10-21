// prisma/seed.ts
import { PrismaClient, ActivityType, PriceType } from '@prisma/client';

const prisma = new PrismaClient();

/** Devuelve el próximo día de semana dado (0=Dom, 6=Sáb) a la hora indicada. */
function nextWeekday(targetDow: number, hour = 19, minute = 0) {
  const now = new Date();
  const d = new Date(now);
  d.setSeconds(0, 0);
  const diff = (targetDow + 7 - d.getDay()) % 7 || 7; // siempre al próximo
  d.setDate(d.getDate() + diff);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** Devuelve una copia con +N minutos */
function plusMinutes(dt: Date, minutes: number) {
  const d = new Date(dt);
  d.setMinutes(d.getMinutes() + minutes);
  return d;
}

/** Catálogo de intereses */
const INTERESTS: Array<{slug: string; label: string; isOffered: boolean; groupKey?: string}> = [
  // VIGENTES
  { slug: 'gap',               label: 'GAP',                      isOffered: true,  groupKey: 'divas' },
  { slug: 'twerk',             label: 'Twerk',                    isOffered: true,  groupKey: 'divas' },
  { slug: 'funk',              label: 'Funk',                     isOffered: true,  groupKey: 'divas' },
  { slug: 'trekking',          label: 'Trekking',                 isOffered: true },
  { slug: 'salsa_bachata',     label: 'Salsa y Bachata',          isOffered: true },
  { slug: 'teatro_impro',      label: 'Teatro (Improvisación)',   isOffered: true },
  { slug: 'domingo_cultural',  label: 'Domingo cultural',         isOffered: true },
  { slug: 'fiesta_sabado',     label: 'Fiesta de sábado',         isOffered: true },

  // NO VIGENTES (guardamos para futuro; no entran en estadísticas hoy)
  { slug: 'futbol',            label: 'Fútbol',                   isOffered: false },
  { slug: 'basketball',        label: 'Basketball',               isOffered: false },
  { slug: 'tenis',             label: 'Tenis',                    isOffered: false },
  { slug: 'artes_marciales',   label: 'Artes marciales',          isOffered: false },
  { slug: 'crossfit',          label: 'Crossfit',                 isOffered: false },
  { slug: 'running',           label: 'Running',                  isOffered: false },
  { slug: 'videojuegos',       label: 'Videojuegos',              isOffered: false },
];

async function seedInterests() {
  console.log('→ Upsert de catálogo de intereses…');
  await prisma.$transaction(
    INTERESTS.map(({ slug, label, isOffered, groupKey }) =>
      prisma.interest.upsert({
        where: { slug },
        update: { label, isOffered, groupKey },
        create: { slug, label, isOffered, groupKey },
      })
    )
  );
  const c = await prisma.interest.count();
  console.log(`✓ Intereses listos (${c})`);
}

function guessInterestsFromTitle(title: string): string[] {
  const t = title.toLowerCase();
  const hits: string[] = [];
  if (t.includes('divas')) hits.push('gap', 'twerk', 'funk');
  if (t.includes('salsa')) hits.push('salsa_bachata');
  if (t.includes('bachata')) hits.push('salsa_bachata');
  if (t.includes('teatro') || t.includes('impro')) hits.push('teatro_impro');
  if (t.includes('trek')) hits.push('trekking');
  if (t.includes('domingo')) hits.push('domingo_cultural');
  if (t.includes('fiesta')) hits.push('fiesta_sabado');
  return Array.from(new Set(hits));
}

async function mapActivitiesToInterests() {
  console.log('→ Mapeando actividades ↔ intereses…');
  const acts = await prisma.activity.findMany({ select: { id: true, title: true } });
  const ops: any[] = [];
  for (const a of acts) {
    const slugs = guessInterestsFromTitle(a.title);
    for (const slug of slugs) {
      ops.push(
        prisma.activityInterest.upsert({
          where: { activityId_interestSlug: { activityId: a.id, interestSlug: slug } },
          update: {},
          create: { activityId: a.id, interestSlug: slug },
        })
      );
    }
  }
  if (ops.length) await prisma.$transaction(ops);
  const links = await prisma.activityInterest.count();
  console.log(`✓ ActivityInterest listos (${links} enlaces)`);
}

async function main() {
  console.log('→ Borrando todas las actividades…');
  await prisma.activity.deleteMany();

  // Fechas sugeridas
  const nextSaturday21 = nextWeekday(6, 21, 0); // Sábado 21:00
  const nextSunday11   = nextWeekday(0, 11, 0); // Domingo 11:00
  const nextTuesday19  = nextWeekday(2, 19, 0); // Martes 19:00
  const nextWednesday19= nextWeekday(3, 19, 0); // Miércoles 19:00
  const nextThursday19 = nextWeekday(4, 19, 0); // Jueves 19:00

  const activities = [
    // 1) Divas (GAP, FUNK, TWERK) — WORKSHOP
    {
      type: ActivityType.WORKSHOP,
      title: 'Divas: GAP · FUNK · TWERK',
      description: 'Actividades deportivas y de baile para mujeres. Clase fusión: GAP, Funk y Twerk con enfoque en energía y técnica.',
      startAt: nextTuesday19,
      endAt: plusMinutes(nextTuesday19, 90),
      location: 'Estudio Centro, Santiago',
      priceType: PriceType.ONE_TIME,
      priceAmount: 7000,
      capacity: 30,
      imageUrl: 'https://images.unsplash.com/photo-1517495306984-937b1d2d7bcd?q=80&w=1340&auto=format&fit=crop',
    },

    // 2) Trekking — WORKSHOP
    {
      type: ActivityType.WORKSHOP,
      title: 'Trekking en cerro Manquehue',
      description: 'Salida guiada de trekking nivel medio. Incluye calentamiento, hidratación y seguridad en ruta.',
      startAt: nextSunday11,
      endAt: plusMinutes(nextSunday11, 180),
      location: 'Cerro Manquehue, Vitacura',
      priceType: PriceType.FREE,
      priceAmount: null,
      capacity: 40,
      imageUrl: 'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?q=80&w=1340&auto=format&fit=crop',
    },

    // 3) Teatro improvisación — WORKSHOP
    {
      type: ActivityType.WORKSHOP,
      title: 'Taller de Teatro: Improvisación',
      description: 'Dinámicas para soltar, trabajar escucha y creatividad escénica. No se requiere experiencia previa.',
      startAt: nextWednesday19,
      endAt: plusMinutes(nextWednesday19, 120),
      location: 'Sala Negra, Providencia',
      priceType: PriceType.SUBSCRIPTION,
      priceAmount: null,
      capacity: 25,
      imageUrl: 'https://images.unsplash.com/photo-1518611012118-696072aa579a?q=80&w=1340&auto=format&fit=crop',
    },

    // 4) Salsa y Bachata — WORKSHOP
    {
      type: ActivityType.WORKSHOP,
      title: 'Salsa y Bachata para principiantes',
      description: 'Clase introductoria para aprender pasos básicos, ritmo y conexión en pareja.',
      startAt: nextThursday19,
      endAt: plusMinutes(nextThursday19, 90),
      location: 'Academia Ritmo & Sabor, Ñuñoa',
      priceType: PriceType.ONE_TIME,
      priceAmount: 6000,
      capacity: 30,
      imageUrl: 'https://images.unsplash.com/photo-1519741497674-611481863552?q=80&w=1340&auto=format&fit=crop',
    },

    // 5) Domingo cultural — WORKSHOP
    {
      type: ActivityType.WORKSHOP,
      title: 'Domingo cultural: museos y cafés',
      description: 'Recorrido cultural por museos y cafés con conversación guiada. Ideal para hacer nuevas amistades.',
      startAt: plusMinutes(nextSunday11, 240), // tarde
      endAt: plusMinutes(nextSunday11, 420),
      location: 'Centro histórico, Santiago',
      priceType: PriceType.FREE,
      priceAmount: null,
      capacity: 50,
      imageUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=1340&auto=format&fit=crop',
    },

    // 6) Fiesta de sábado — PARTY
    {
      type: ActivityType.PARTY,
      title: 'Fiesta de sábado: Latin Night',
      description: 'DJ en vivo, ritmos latinos y coctelería. Dress code: casual chic.',
      startAt: nextWeekday(6, 21, 0),
      endAt: plusMinutes(nextSaturday21, 240),
      location: 'Bar La Terraza, Bellavista',
      priceType: PriceType.ONE_TIME,
      priceAmount: 8000,
      capacity: 150,
      imageUrl: 'https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?q=80&w=1340&auto=format&fit=crop',
    },
  ];

  console.log('→ Insertando actividades…');
  await prisma.activity.createMany({
    data: activities.map(a => ({
      type: a.type,
      title: a.title,
      description: a.description,
      startAt: a.startAt,
      endAt: a.endAt,
      location: a.location,
      priceType: a.priceType,
      priceAmount: a.priceAmount,
      capacity: a.capacity,
      imageUrl: a.imageUrl,
    })),
  });

  const count = await prisma.activity.count();
  console.log(`✓ Actividades listas: ${count}`);

  // Intereses + mapeo
  await seedInterests();
  await mapActivitiesToInterests();

  console.log('✅ Seed completo.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
