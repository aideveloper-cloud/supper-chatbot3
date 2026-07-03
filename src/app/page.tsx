import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'K-Span Roof Systems | Supply, Install, Service',
  description:
    'K-span metal roof supply, installation, maintenance, and project support for industrial, commercial, agricultural, and storage buildings.',
};

const applications = [
  'Factories',
  'Warehouses',
  'Workshops',
  'Farms',
  'Logistics yards',
  'Machine shelters',
  'Storage sheds',
  'Commercial roofs',
];

const advantages = [
  {
    title: 'Clear-span coverage',
    body: 'Wide usable space without interior columns, ideal for equipment, vehicles, stock, and production flow.',
  },
  {
    title: 'Fast site work',
    body: 'Panels are formed and installed efficiently so your roof project can move from layout to coverage quickly.',
  },
  {
    title: 'Built for service',
    body: 'We support inspection, leak repair, panel replacement, coating, and upgrades after installation.',
  },
  {
    title: 'Project-fit options',
    body: 'Choose span, length, end walls, ventilation, skylight zones, access points, and drainage details.',
  },
];

const services = [
  {
    title: 'Supply',
    details: ['K-span panels', 'Accessories', 'End wall details', 'Project measurement'],
  },
  {
    title: 'Installation',
    details: ['Site layout', 'Panel forming', 'Roof assembly', 'Final inspection'],
  },
  {
    title: 'Service',
    details: ['Leak checks', 'Panel repair', 'Roof coating', 'Maintenance plans'],
  },
];

const process = [
  'Share roof size and location',
  'Review span, drainage, and access',
  'Receive a clear proposal',
  'Schedule supply, install, or service',
];

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f8faf7] text-[#151a1d]">
      <header className="sticky top-0 z-30 border-b border-black/10 bg-white/95 backdrop-blur">
        <div className="bg-[#24352f] px-4 py-2 text-center text-xs font-semibold uppercase tracking-[0.16em] text-white">
          K-span roof supply, installation, and service
        </div>
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-4 sm:px-6 lg:px-8">
          <a href="#" className="flex items-center gap-3" aria-label="K-Span Roof Systems home">
            <span className="grid h-11 w-11 place-items-center rounded-md bg-[#d7a441] text-base font-black text-[#17130b]">
              KS
            </span>
            <span>
              <span className="block text-lg font-black uppercase leading-none tracking-[0.08em]">
                K-Span Roof
              </span>
              <span className="block text-xs font-semibold uppercase tracking-[0.18em] text-[#65706b]">
                Systems & Service
              </span>
            </span>
          </a>
          <nav className="hidden items-center gap-7 text-sm font-bold uppercase tracking-[0.1em] text-[#38413d] lg:flex">
            <a className="hover:text-[#a87518]" href="#uses">
              Uses
            </a>
            <a className="hover:text-[#a87518]" href="#services">
              Services
            </a>
            <a className="hover:text-[#a87518]" href="#process">
              Process
            </a>
            <a className="hover:text-[#a87518]" href="#quote">
              Quote
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <a
              href="tel:+66000000000"
              className="hidden text-sm font-black uppercase tracking-[0.12em] text-[#24352f] sm:inline"
            >
              Call +66 00 000 0000
            </a>
            <a
              href="#quote"
              className="rounded-md bg-[#d7a441] px-4 py-3 text-sm font-black uppercase tracking-[0.12em] text-[#17130b] shadow-sm transition hover:bg-[#c7932b]"
            >
              Get a Quote
            </a>
          </div>
        </div>
      </header>

      <section
        className="relative isolate min-h-[calc(100svh-230px)] overflow-hidden bg-cover bg-center sm:min-h-[calc(100svh-150px)]"
        style={{
          backgroundImage:
            "linear-gradient(90deg, rgba(16,22,20,0.88) 0%, rgba(16,22,20,0.72) 38%, rgba(16,22,20,0.18) 72%), url('/kspan/hero-roof-system.png')",
        }}
      >
        <div className="mx-auto flex min-h-[calc(100svh-230px)] max-w-7xl items-center px-4 py-12 sm:min-h-[calc(100svh-150px)] sm:px-6 sm:py-16 lg:px-8">
          <div className="max-w-2xl text-white">
            <p className="mb-5 text-sm font-black uppercase tracking-[0.22em] text-[#f0c45d]">
              Metal clear-span roofing
            </p>
            <h1 className="text-4xl font-black uppercase leading-[0.96] sm:text-6xl lg:text-7xl">
              K-Span Roof Systems
            </h1>
            <p className="mt-6 max-w-xl text-lg font-medium leading-8 text-white/88">
              Sell, install, and service durable arched metal roofs for factories, warehouses,
              farms, workshops, and storage buildings.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href="#quote"
                className="rounded-md bg-[#d7a441] px-6 py-4 text-center text-sm font-black uppercase tracking-[0.14em] text-[#17130b] transition hover:bg-[#c7932b]"
              >
                Price a Roof
              </a>
              <a
                href="#services"
                className="rounded-md border border-white/55 px-6 py-4 text-center text-sm font-black uppercase tracking-[0.14em] text-white transition hover:bg-white hover:text-[#24352f]"
              >
                View Services
              </a>
            </div>
          </div>
        </div>
      </section>

      <section id="quote" className="border-y border-black/10 bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:px-8">
          <div>
            <p className="text-sm font-black uppercase tracking-[0.18em] text-[#a87518]">
              Start your project
            </p>
            <h2 className="mt-3 text-3xl font-black uppercase leading-tight text-[#24352f] sm:text-4xl">
              Get a roof estimate from real project details.
            </h2>
            <p className="mt-5 text-base leading-7 text-[#56615c]">
              Send us the span, length, site location, and whether you need supply only,
              installation, service, or a full roof package.
            </p>
          </div>
          <form className="grid gap-4 rounded-md border border-black/10 bg-[#f8faf7] p-5 shadow-sm sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-bold text-[#38413d]">
              Width / span
              <input
                className="h-12 rounded-md border border-black/15 bg-white px-4 text-base outline-none focus:border-[#d7a441]"
                name="width"
                placeholder="Example: 24 m"
              />
            </label>
            <label className="grid gap-2 text-sm font-bold text-[#38413d]">
              Length
              <input
                className="h-12 rounded-md border border-black/15 bg-white px-4 text-base outline-none focus:border-[#d7a441]"
                name="length"
                placeholder="Example: 60 m"
              />
            </label>
            <label className="grid gap-2 text-sm font-bold text-[#38413d]">
              Location
              <input
                className="h-12 rounded-md border border-black/15 bg-white px-4 text-base outline-none focus:border-[#d7a441]"
                name="location"
                placeholder="Province / city"
              />
            </label>
            <label className="grid gap-2 text-sm font-bold text-[#38413d]">
              Project type
              <select
                className="h-12 rounded-md border border-black/15 bg-white px-4 text-base outline-none focus:border-[#d7a441]"
                name="projectType"
                defaultValue=""
              >
                <option value="" disabled>
                  Choose one
                </option>
                <option>New roof supply</option>
                <option>Installation</option>
                <option>Repair or maintenance</option>
                <option>Full package</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm font-bold text-[#38413d] sm:col-span-2">
              Name and phone
              <input
                className="h-12 rounded-md border border-black/15 bg-white px-4 text-base outline-none focus:border-[#d7a441]"
                name="contact"
                placeholder="Your name and phone number"
              />
            </label>
            <button
              className="rounded-md bg-[#24352f] px-5 py-4 text-sm font-black uppercase tracking-[0.14em] text-white transition hover:bg-[#18241f] sm:col-span-2"
              type="button"
            >
              Request Estimate
            </button>
          </form>
        </div>
      </section>

      <section className="bg-[#eef1ec] px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <p className="text-sm font-black uppercase tracking-[0.18em] text-[#a87518]">
              Why K-span roofing
            </p>
            <h2 className="mt-3 text-3xl font-black uppercase text-[#24352f] sm:text-4xl">
              Practical metal roofing for large covered spaces.
            </h2>
          </div>
          <div className="mt-9 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {advantages.map((item) => (
              <article key={item.title} className="rounded-md border border-black/10 bg-white p-6 shadow-sm">
                <div className="mb-5 h-1.5 w-16 bg-[#d7a441]" />
                <h3 className="text-lg font-black uppercase text-[#24352f]">{item.title}</h3>
                <p className="mt-3 text-sm leading-6 text-[#56615c]">{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="uses" className="bg-white px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <p className="text-sm font-black uppercase tracking-[0.18em] text-[#a87518]">
                Common uses
              </p>
              <h2 className="mt-3 text-3xl font-black uppercase text-[#24352f] sm:text-4xl">
                Cover almost any operation.
              </h2>
            </div>
            <a
              href="#quote"
              className="w-fit rounded-md border border-[#24352f] px-5 py-3 text-sm font-black uppercase tracking-[0.14em] text-[#24352f] transition hover:bg-[#24352f] hover:text-white"
            >
              Discuss your use
            </a>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
            {applications.map((application) => (
              <a
                key={application}
                href="#quote"
                className="group rounded-md border border-black/10 bg-[#f8faf7] p-5 font-black uppercase tracking-[0.08em] text-[#24352f] transition hover:border-[#d7a441] hover:bg-[#fff8e8]"
              >
                <span>{application}</span>
                <span className="mt-5 block h-1 w-10 bg-[#d7a441] transition group-hover:w-16" />
              </a>
            ))}
          </div>
        </div>
      </section>

      <section id="services" className="bg-[#24352f] px-4 py-16 text-white sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <p className="text-sm font-black uppercase tracking-[0.18em] text-[#f0c45d]">
              Services
            </p>
            <h2 className="mt-3 text-3xl font-black uppercase sm:text-4xl">
              From first panel to long-term roof care.
            </h2>
          </div>
          <div className="mt-9 grid gap-4 md:grid-cols-3">
            {services.map((service) => (
              <article key={service.title} className="rounded-md border border-white/15 bg-white/8 p-6">
                <h3 className="text-2xl font-black uppercase">{service.title}</h3>
                <ul className="mt-5 grid gap-3 text-sm font-semibold text-white/82">
                  {service.details.map((detail) => (
                    <li key={detail} className="flex items-center gap-3">
                      <span className="h-2 w-2 rounded-full bg-[#d7a441]" />
                      <span>{detail}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="process" className="bg-[#f8faf7] px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="text-sm font-black uppercase tracking-[0.18em] text-[#a87518]">
              Simple process
            </p>
            <h2 className="mt-3 text-3xl font-black uppercase text-[#24352f] sm:text-4xl">
              Plan, quote, build, support.
            </h2>
            <p className="mt-5 text-base leading-7 text-[#56615c]">
              We turn rough dimensions into a practical roof plan, then support the work
              through delivery, installation, and maintenance.
            </p>
          </div>
          <ol className="grid gap-4 md:grid-cols-2">
            {process.map((step, index) => (
              <li key={step} className="rounded-md border border-black/10 bg-white p-6 shadow-sm">
                <span className="text-sm font-black uppercase tracking-[0.18em] text-[#a87518]">
                  Step {index + 1}
                </span>
                <p className="mt-3 text-xl font-black text-[#24352f]">{step}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-white px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-[1fr_1fr]">
          <article className="rounded-md border border-black/10 bg-[#f8faf7] p-7">
            <p className="text-sm font-black uppercase tracking-[0.18em] text-[#a87518]">
              Client note
            </p>
            <blockquote className="mt-4 text-2xl font-black leading-9 text-[#24352f]">
              "The team helped us understand the span, drainage, and service access before
              we ordered. The roof looks clean and the warehouse floor is fully usable."
            </blockquote>
            <p className="mt-5 text-sm font-bold uppercase tracking-[0.14em] text-[#56615c]">
              Warehouse owner
            </p>
          </article>
          <article className="rounded-md bg-[#d7a441] p-7 text-[#17130b]">
            <p className="text-sm font-black uppercase tracking-[0.18em]">Ready for pricing?</p>
            <h2 className="mt-4 text-3xl font-black uppercase leading-tight sm:text-4xl">
              Send your roof size and site location today.
            </h2>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <a
                href="#quote"
                className="rounded-md bg-[#17130b] px-5 py-4 text-center text-sm font-black uppercase tracking-[0.14em] text-white"
              >
                Price My Roof
              </a>
              <a
                href="mailto:sales@example.com"
                className="rounded-md border border-[#17130b] px-5 py-4 text-center text-sm font-black uppercase tracking-[0.14em]"
              >
                Email Drawings
              </a>
            </div>
          </article>
        </div>
      </section>

      <footer className="bg-[#151a1d] px-4 py-10 text-white sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="text-lg font-black uppercase tracking-[0.08em]">K-Span Roof Systems</p>
            <p className="mt-2 text-sm text-white/65">
              Supply, installation, repair, coating, and maintenance for metal roof projects.
            </p>
          </div>
          <div className="flex flex-col gap-2 text-sm font-bold text-white/78 sm:flex-row sm:gap-6">
            <a href="tel:+66000000000">+66 00 000 0000</a>
            <a href="mailto:sales@example.com">sales@example.com</a>
            <a href="/admin">Admin</a>
          </div>
        </div>
      </footer>
    </main>
  );
}
