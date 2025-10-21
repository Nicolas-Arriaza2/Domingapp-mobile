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

async function main() {
  console.log('→ Borrando todas las actividades…');
  await prisma.activity.deleteMany();

  // Fechas sugeridas
  const nextSaturday21 = nextWeekday(6, 21, 0); // Sábado 21:00
  const nextSunday11   = nextWeekday(0, 11, 0); // Domingo 11:00
  const nextTuesday19  = nextWeekday(2, 19, 0); // Martes 19:00
  const nextWednesday19= nextWeekday(3, 19, 0); // Miércoles 19:00
  const nextThursday19 = nextWeekday(4, 19, 0); // Jueves 19:00
  const nextFriday19   = nextWeekday(5, 19, 0); // Viernes 19:00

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

    // 5) Actividad cultural de domingo — WORKSHOP
    {
      type: ActivityType.WORKSHOP,
      title: 'Domingo cultural: museos y cafés',
      description: 'Recorrido cultural por museos y cafés con conversación guiada. Ideal para hacer nuevas amistades.',
      startAt: plusMinutes(nextSunday11, 240), // mismo domingo, tarde
      endAt: plusMinutes(nextSunday11, 420),
      location: 'Centro histórico, Santiago',
      priceType: PriceType.FREE,
      priceAmount: null,
      capacity: 50,
      imageUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=1340&auto=format&fit=crop',
    },

    // 6) Fiesta de sábado en la noche — PARTY
    {
      type: ActivityType.PARTY,
      title: 'Fiesta de sábado: Latin Night',
      description: 'DJ en vivo, ritmos latinos y coctelería. Dress code: casual chic.',
      startAt: nextSaturday21,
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
  console.log(`✓ Listo. Total actividades: ${count}`);
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
