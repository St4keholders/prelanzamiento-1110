import Image from "next/image";

const PLACES = [
  { label: "Segundo lugar", pct: 40, medal: "#B8C0C8", ink: "#3E4650", height: "78%", order: "2.º" },
  { label: "Primer lugar", pct: 50, medal: "#E2B12F", ink: "#5A4208", height: "100%", order: "1.º" },
  { label: "Tercer lugar", pct: 30, medal: "#C27C3A", ink: "#4A2A12", height: "62%", order: "3.º" },
];

const STEPS = [
  <>
    Ingresar a <b className="text-[#7BE0C8]">DR210.com</b>
  </>,
  <>Elegir la(s) herramienta(s) que desea</>,
  <>
    Ingresar al momento de pagar su <b className="text-[#7BE0C8]">número de cédula</b> como código de descuento, tal como
    figura en el registro de asistencia
  </>,
];

/** Lámina de descuentos de DR210 para el proyector (16:9), con el estilo del bosque 11Diez. */
export function PromoDR210() {
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#1E3314] px-[4vw] py-[4vh] text-left text-[#FFF4E0]">
      {/* hojas y bellotas de fondo */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]" aria-hidden>
        <defs>
          <pattern id="dr-leaves" width="160" height="160" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
            <path d="M20 40 Q40 18 64 40 Q40 62 20 40 Z" fill="#8FA83A" />
            <path d="M100 110 Q120 88 144 110 Q120 132 100 110 Z" fill="#8FA83A" />
            <ellipse cx="110" cy="40" rx="9" ry="11" fill="#C98A45" />
            <path d="M99 33 Q110 22 121 33 Z" fill="#6B3A1E" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#dr-leaves)" />
      </svg>
      {/* dosel arriba */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.4vh] bg-[#8FA83A]" />

      <header className="relative flex items-center gap-[2vw]">
        <div className="h-[17vh] w-[17vh] shrink-0 overflow-hidden rounded-full border-[0.5vh] border-[#FFF4E0] bg-white shadow-lg">
          <Image src="/sponsors/dr210.png" alt="DR210" width={740} height={740} unoptimized className="h-full w-full object-contain" />
        </div>
        <div>
          <p className="font-display text-[1.5vw] font-bold uppercase tracking-[0.25em] text-[#F7A35C]">La Liga de las Ardillas</p>
          <h2 className="font-display text-[5vw] font-extrabold leading-[0.95]">Descuentos en toda la tienda</h2>
        </div>
      </header>

      <div className="relative mt-[3vh] grid min-h-0 flex-1 grid-cols-[1.25fr_1fr] gap-[3vw]">
        {/* podio */}
        <div className="flex min-h-0 flex-col gap-[2vh]">
          <div className="flex min-h-0 flex-1 items-end gap-[1.2vw]">
            {PLACES.map((p) => (
              <div
                key={p.label}
                className="flex flex-1 flex-col items-center justify-end rounded-t-[1.6vw] border-[0.4vh] px-[0.8vw] pb-[2vh] pt-[2.4vh] shadow-xl"
                style={{ height: p.height, background: p.medal, borderColor: "#FFF4E0", color: p.ink }}
              >
                <span className="font-display text-[1.6vw] font-extrabold">{p.order}</span>
                <span className="font-display text-[5.2vw] font-extrabold leading-none">{p.pct}%</span>
                <span className="mt-[0.6vh] font-display text-[1.2vw] font-bold uppercase leading-tight">de descuento</span>
                <span className="mt-[1.2vh] rounded-full bg-white/60 px-[1vw] py-[0.4vh] font-display text-[1.3vw] font-extrabold">
                  {p.label}
                </span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-[1.5vw] rounded-[1.6vw] border-[0.4vh] border-[#8FA83A] bg-[#2E4A1E] px-[2vw] py-[1.8vh]">
            <span className="font-display text-[4vw] font-extrabold leading-none text-[#F7A35C]">15%</span>
            <p className="font-display text-[1.7vw] font-bold leading-tight">
              <span className="block uppercase tracking-wider text-[#8FA83A]">Demás asistentes</span>
              de descuento por su participación
            </p>
          </div>
        </div>

        {/* cómo redimir */}
        <div className="relative flex min-h-0 flex-col rounded-[1.6vw] border-[0.4vh] border-[#8FA83A] bg-[#2E4A1E]/90 px-[2vw] py-[2.4vh]">
          <p className="font-display text-[1.9vw] font-extrabold leading-tight">
            Para hacer efectivo el descuento, cada persona debe:
          </p>
          <ol className="mt-[2.4vh] flex flex-1 flex-col justify-around gap-[2vh] pr-[6vw]">
            {STEPS.map((step, i) => (
              <li key={i} className="flex items-start gap-[1vw]">
                <span className="flex h-[6vh] w-[6vh] shrink-0 items-center justify-center rounded-full bg-[#C98A45] font-display text-[1.8vw] font-extrabold text-[#2E1A0C] shadow">
                  {i + 1}
                </span>
                <span className="pt-[0.6vh] text-[1.6vw] font-semibold leading-snug">{step}</span>
              </li>
            ))}
          </ol>
          <Image
            src="/mascot-waving.png"
            alt=""
            width={300}
            height={300}
            className="pointer-events-none absolute -bottom-[3vh] -right-[1.5vw] h-[20vh] w-auto drop-shadow-xl"
          />
        </div>
      </div>
    </div>
  );
}
