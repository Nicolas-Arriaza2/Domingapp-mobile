/* prisma/seed-stats.js */
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * ⚠️ IMPORTANTE
 * - Este seed asume que los modelos están tal como tu schema.
 * - Para login real, necesitarás un hash bcrypt válido. Aquí dejamos un string simple.
 *   Si tu Auth compara con bcrypt, cambia "passwordHash" por un hash real.
 */

async function main() {
  console.log('>> Seed: resetting user behavior and seeding demo data for stats...');

  // ================
  // 1) LIMPIAR DATA
  // ================
  // Si deseas borrar actividades también, descomenta la sección "wipeActivities".
  // OJO: hay onDelete: Cascade definidos, pero hacemos deleteMany en orden seguro.
  await prisma.notificationEvent.deleteMany();
  await prisma.analyticsEvent.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.passwordReset.deleteMany();
  await prisma.verificationCode.deleteMany();
  await prisma.like.deleteMany();
  await prisma.seen.deleteMany();
  await prisma.swipe.deleteMany();
  await prisma.photo.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.user.deleteMany();

  // const wipeActivities = false;
  // if (wipeActivities) {
  //   await prisma.activity.deleteMany();
  // }

  // ========================================
  // 2) ASEGURAR ACTIVIDADES TIPO WORKSHOP
  // ========================================
  // Las recreamos con upsert para que existan sí o sí.
  const workshops = [
    {
      id: 'act_divas',
      type: 'WORKSHOP',
      title: 'Divas: GAP · FUNK · TWERK',
      description: 'Clase fusión con enfoque en energía y técnica.',
      startAt: new Date(Date.now() + 2 * 24 * 3600 * 1000), // +2 días
      endAt: new Date(Date.now() + 2 * 24 * 3600 * 1000 + 2 * 3600 * 1000),
      location: 'Plaza Ñuñoa, Santiago',
      priceType: 'ONE_TIME',
      priceAmount: 7000,
      capacity: 30,
      imageUrl:
        'https://images.unsplash.com/photo-1517495306984-937b1d2d7bcd?q=80&w=1340&auto=format&fit=crop',
    },
    {
      id: 'act_teatro',
      type: 'WORKSHOP',
      title: 'Taller de Teatro: Improvisación',
      description: 'Impro desde nivel inicial a avanzado, dinámicas grupales.',
      startAt: new Date(Date.now() + 3 * 24 * 3600 * 1000),
      endAt: new Date(Date.now() + 3 * 24 * 3600 * 1000 + 2 * 3600 * 1000),
      location: 'Barrio Lastarria, Santiago',
      priceType: 'ONE_TIME',
      priceAmount: 8000,
      capacity: 25,
      imageUrl:
        'https://images.unsplash.com/photo-1523580494863-6f3031224c94?q=80&w=1280&auto=format&fit=crop',
    },
    {
      id: 'act_salsa',
      type: 'WORKSHOP',
      title: 'Salsa & Bachata',
      description: 'Clases en pareja, musicalidad y pasos básicos/intermedios.',
      startAt: new Date(Date.now() + 4 * 24 * 3600 * 1000),
      endAt: new Date(Date.now() + 4 * 24 * 3600 * 1000 + 2 * 3600 * 1000),
      location: 'Providencia, Santiago',
      priceType: 'ONE_TIME',
      priceAmount: 6000,
      capacity: 40,
      imageUrl:
        'https://images.unsplash.com/photo-1511379938547-c1f69419868d?q=80&w=1280&auto=format&fit=crop',
    },
  ];

  const activityMap = {};
  for (const a of workshops) {
    const up = await prisma.activity.upsert({
      where: { id: a.id },
      update: a,
      create: a,
    });
    activityMap[a.id] = up;
  }

  // ============================================
  // 3) CREAR USUARIOS + PERFIL + FOTO (8 usuarios)
  // ============================================
  const usersData = [
    { name: 'Alice', email: 'alice@demo.cl', gender: 'F' },
    { name: 'Bob', email: 'bob@demo.cl', gender: 'M' },
    { name: 'Carol', email: 'carol@demo.cl', gender: 'F' },
    { name: 'Diego', email: 'diego@demo.cl', gender: 'M' },
    { name: 'Eva', email: 'eva@demo.cl', gender: 'F' },
    { name: 'Felipe', email: 'felipe@demo.cl', gender: 'M' },
    { name: 'Gaby', email: 'gaby@demo.cl', gender: 'F' },
    { name: 'Hugo', email: 'hugo@demo.cl', gender: 'M' },
  ];

  // Un placeholder para el hash. Cambia por un bcrypt real si necesitas login.
  const PASSWORD_PLACEHOLDER = 'seeded-password-hash';

  const photoUrls = [
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e',
    'https://images.unsplash.com/photo-1527980965255-d3b416303d12',
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d',
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2',
    'https://images.unsplash.com/photo-1546422401-c72f190d3aed',
    'https://images.unsplash.com/photo-1547425260-76bcadfb4f2c',
    'https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91',
  ];

  /** Usuarios creados con ids */
  const createdUsers = [];
  for (let i = 0; i < usersData.length; i++) {
    const u = usersData[i];
    const user = await prisma.user.create({
      data: {
        email: u.email,
        passwordHash: PASSWORD_PLACEHOLDER,
        role: 'USER',
        profile: {
          create: {
            name: u.name,
            gender: u.gender,
            bio: `Soy ${u.name} y me encantan las actividades los domingos 😄`,
            photos: {
              create: [
                {
                  url: photoUrls[i % photoUrls.length],
                  sortOrder: 0,
                },
              ],
            },
          },
        },
      },
      include: { profile: { include: { photos: true } } },
    });
    createdUsers.push(user);
  }

  // ===================================================
  // 4) SUSCRIPCIONES ACTIVAS + TICKETS + PAYMENTS (PAID)
  // ===================================================
  // Todos los usuarios quedan "conectados" a talleres para que /stats tenga base.
  const actIds = Object.keys(activityMap);

  for (const u of createdUsers) {
    // Elegir 2 talleres por usuario (round-robin)
    const chosen = [
      activityMap[actIds[(u.id.charCodeAt(0) + 0) % actIds.length]],
      activityMap[actIds[(u.id.charCodeAt(0) + 1) % actIds.length]],
    ];

    // Subscription activa (para pruebas de stats)
    await prisma.subscription.create({
      data: {
        userId: u.id,
        status: 'ACTIVE',
        startedAt: new Date(Date.now() - 7 * 24 * 3600 * 1000),
        endsAt: new Date(Date.now() + 21 * 24 * 3600 * 1000),
        provider: 'MERCADOPAGO',
        providerRef: `sub_${u.id.slice(0, 6)}`,
        payments: {
          create: {
            provider: 'MERCADOPAGO',
            providerId: `pay_sub_${u.id.slice(0, 6)}`,
            status: 'approved',
            amount: 14990,
            currency: 'CLP',
            raw: { plan: 'mensual', note: 'Seed demo subscription' },
          },
        },
      },
    });

    // Tickets + payments pagados para cada taller elegido
    for (const a of chosen) {
      const t = await prisma.ticket.create({
        data: {
          userId: u.id,
          activityId: a.id,
          status: 'PAID',
          provider: 'MERCADOPAGO',
          providerRef: `t_${u.id.slice(0, 6)}_${a.id}`,
          payments: {
            create: {
              provider: 'MERCADOPAGO',
              providerId: `pay_${u.id.slice(0, 6)}_${a.id}`,
              status: 'approved',
              amount: a.priceAmount ?? 0,
              currency: 'CLP',
              raw: { activity: a.title, note: 'Seed demo payment' },
            },
          },
        },
      });
      // Un pequeño analytics para stats de asistencia/ventas
      await prisma.analyticsEvent.create({
        data: {
          userId: u.id,
          name: 'ticket_paid',
          props: { activityId: a.id, title: a.title },
        },
      });
    }
  }

  // =====================================
  // 5) GENERAR RELACIONES (LIKES / SWIPES)
  // =====================================
  // Creamos una malla de likes/dislikes para que STAT-01/02 tengan material.
  // Patrón intencional: más likes hacia "Divas" y "Salsa" vía perfiles populares.

  const byEmail = (email) => createdUsers.find((u) => u.email === email);

  // Parejas para LIKE (bidireccional en algunos casos para simular "match")
  const likePairs = [
    ['alice@demo.cl', 'bob@demo.cl'],
    ['bob@demo.cl', 'alice@demo.cl'], // match
    ['alice@demo.cl', 'diego@demo.cl'],
    ['carol@demo.cl', 'diego@demo.cl'],
    ['diego@demo.cl', 'carol@demo.cl'], // match
    ['eva@demo.cl', 'felipe@demo.cl'],
    ['felipe@demo.cl', 'gaby@demo.cl'],
    ['gaby@demo.cl', 'hugo@demo.cl'],
    ['hugo@demo.cl', 'eva@demo.cl'],
    ['alice@demo.cl', 'carol@demo.cl'],
    ['carol@demo.cl', 'alice@demo.cl'], // match
  ];

  // Dislikes unidireccionales para ruido estadístico
  const dislikePairs = [
    ['bob@demo.cl', 'diego@demo.cl'],
    ['felipe@demo.cl', 'hugo@demo.cl'],
    ['gaby@demo.cl', 'bob@demo.cl'],
  ];

  // Seen (feed visto)
  const seenPairs = [
    ['alice@demo.cl', 'felipe@demo.cl'],
    ['alice@demo.cl', 'gaby@demo.cl'],
    ['bob@demo.cl', 'carol@demo.cl'],
    ['carol@demo.cl', 'hugo@demo.cl'],
    ['diego@demo.cl', 'eva@demo.cl'],
  ];

  // Persistir Likes + Swipes + Seen
  for (const [from, to] of likePairs) {
    const fromU = byEmail(from);
    const toU = byEmail(to);
    if (!fromU || !toU) continue;

    await prisma.like.create({
      data: {
        fromUserId: fromU.id,
        toUserId: toU.id,
        value: 'LIKE',
      },
    });
    await prisma.swipe.create({
      data: {
        userId: fromU.id,
        targetId: toU.id,
        value: 'LIKE',
      },
    });
    await prisma.seen.create({
      data: {
        userId: fromU.id,
        seenUserId: toU.id,
      },
    });
  }

  for (const [from, to] of dislikePairs) {
    const fromU = byEmail(from);
    const toU = byEmail(to);
    if (!fromU || !toU) continue;

    await prisma.swipe.create({
      data: {
        userId: fromU.id,
        targetId: toU.id,
        value: 'DISLIKE',
      },
    });
    await prisma.seen.create({
      data: {
        userId: fromU.id,
        seenUserId: toU.id,
      },
    });
  }

  // Seen adicionales (sin swipe) para simular "scroll"
  for (const [from, to] of seenPairs) {
    const fromU = byEmail(from);
    const toU = byEmail(to);
    if (!fromU || !toU) continue;

    await prisma.seen.create({
      data: { userId: fromU.id, seenUserId: toU.id },
    });
  }

  // Notificaciones de pago aprobado para ruido útil de stats
  for (const u of createdUsers) {
    await prisma.notificationEvent.create({
      data: {
        userId: u.id,
        type: 'PAYMENT_APPROVED',
        dedupKey: `paid_${u.id}`,
        payload: { message: 'Pago aprobado seed' },
        sentAt: new Date(),
      },
    });
  }
