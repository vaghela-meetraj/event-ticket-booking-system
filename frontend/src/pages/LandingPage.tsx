import { CalendarDays, CheckCircle2, ShieldCheck, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';

const FEATURES = [
  {
    title: 'Discover Upcoming Events',
    description:
      'Filter live concerts, conferences, sports, theatre, and community workshops by venue, date, or INR price range.',
    icon: CalendarDays,
  },
  {
    title: 'Instant Booking & Transparent ₹ Pricing',
    description:
      'See real-time seat availability, compute live INR totals before checkout, and receive locked-in ticket confirmations.',
    icon: Ticket,
  },
  {
    title: 'Flexible Self-Service Cancellation',
    description:
      'Manage your confirmed bookings from one dashboard and release seats cleanly anytime before the event starts.',
    icon: CheckCircle2,
  },
  {
    title: 'Role-Based Admin Control',
    description:
      'Admins publish new events, create custom categories, add capacity atomically, and inspect historical schedules.',
    icon: ShieldCheck,
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Ticket className="h-5 w-5" />
            </span>
            <span>EventPass</span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 transition"
            >
              Create Account
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 py-14 sm:px-6">
        <section className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            Real-Time Seat Inventory • INR (₹) Ticketing
          </span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Book live events without overselling surprises.
          </h1>
          <p className="mt-4 text-base text-slate-600 sm:text-lg">
            Browse curated upcoming events, lock in verified seats with transparent ₹ pricing, and
            manage bookings or cancellations effortlessly.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/login"
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition"
            >
              Sign In to Browse Events
            </Link>
            <Link
              to="/register"
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition"
            >
              Create Free Account
            </Link>
          </div>
        </section>

        <section className="mt-14 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ title, description, icon: Icon }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Icon className="h-5 w-5" />
              </div>
              <h2 className="mt-4 text-base font-bold text-slate-900">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
