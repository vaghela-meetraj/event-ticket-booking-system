import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/utils/password';

const prisma = new PrismaClient();

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function main(): Promise<void> {
  const adminEmail = (process.env.SEED_ADMIN_EMAIL ?? 'admin@eventbook.local').trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'AdminPass123!';
  const adminName = process.env.SEED_ADMIN_NAME ?? 'Platform Admin';

  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existing) {
    const passwordHash = await hashPassword(adminPassword);
    await prisma.user.create({
      data: {
        name: adminName,
        email: adminEmail,
        passwordHash,
        role: 'ADMIN',
      },
    });
    console.log(`Seeded admin account: ${adminEmail}`);
  } else {
    console.log(`Admin account already exists: ${adminEmail}`);
  }

  const sampleEvents = [
    {
      eventCode: 'EVT-CONCERT-01',
      name: 'Indie Lights Live',
      venue: 'Grand Civic Arena',
      category: 'concert',
      dateTime: daysFromNow(7),
      ticketPrice: 59.99,
      seatsAvailable: 120,
    },
    {
      eventCode: 'EVT-CONF-02',
      name: 'Full-Stack Engineering Summit',
      venue: 'Tech Hub Convention Center',
      category: 'conference',
      dateTime: daysFromNow(14),
      ticketPrice: 149.0,
      seatsAvailable: 200,
    },
    {
      eventCode: 'EVT-SPORTS-03',
      name: 'City Championship Derby',
      venue: 'National Stadium',
      category: 'sports',
      dateTime: daysFromNow(21),
      ticketPrice: 85.0,
      seatsAvailable: 75,
    },
    {
      eventCode: 'EVT-THEATRE-04',
      name: 'The Midnight Play',
      venue: 'Royal Opera House',
      category: 'theatre',
      dateTime: daysFromNow(30),
      ticketPrice: 45.0,
      seatsAvailable: 0,
    },
  ];

  for (const event of sampleEvents) {
    await prisma.event.upsert({
      where: { eventCode: event.eventCode },
      update: {},
      create: event,
    });
  }
  console.log(`Seeded ${sampleEvents.length} sample upcoming events.`);
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
