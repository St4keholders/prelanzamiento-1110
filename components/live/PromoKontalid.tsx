import Image from "next/image";

const FEATURES = [
  { title: "Calendario tributario automatizado", text: "Vencimientos de todos tus clientes y municipios, con alertas automáticas." },
  { title: "Trabajo en equipo", text: "Asigna tareas, rastrea avances y coordina sin correos eternos." },
  { title: "+15 herramientas operativas", text: "Información de terceros, reuniones y más: lo que tomaba días, ahora minutos." },
  { title: "KontaCERT y Konnect", text: "Firma electrónica para entrar a la DIAN sin token y eventos de facturas electrónicas." },
];

/** Lámina de Kontalid para el proyector (16:9), con el estilo del bosque 11Diez. */
export function PromoKontalid({ code }: { code: string | null }) {
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#1E3314] px-[4vw] py-[4vh] text-left text-[#FFF4E0]">
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.12]" aria-hidden>
        <defs>
          <pattern id="kt-leaves" width="160" height="160" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
            <path d="M20 40 Q40 18 64 40 Q40 62 20 40 Z" fill="#8FA83A" />
            <path d="M100 110 Q120 88 144 110 Q120 132 100 110 Z" fill="#8FA83A" />
            <ellipse cx="110" cy="40" rx="9" ry="11" fill="#C98A45" />
            <path d="M99 33 Q110 22 121 33 Z" fill="#6B3A1E" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#kt-leaves)" />
      </svg>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[2.4vh] bg-[#8FA83A]" />

      <header className="relative flex items-center gap-[2.2vw]">
        <div className="flex h-[17vh] shrink-0 items-center rounded-[1.6vw] border-[0.5vh] border-[#FFF4E0] bg-white px-[1.4vw] py-[1vh] shadow-lg">
          <Image src="/sponsors/kontalid.png" alt="Kontalid" width={1046} height={649} unoptimized className="h-full w-auto object-contain" />
        </div>
        <div>
          <p className="font-display text-[1.5vw] font-bold uppercase tracking-[0.25em] text-[#F7A35C]">¿Qué es Kontalid?</p>
          <h2 className="font-display text-[4.4vw] font-extrabold leading-[0.95]">La navaja suiza de los contadores</h2>
          <p className="mt-[1vh] text-[1.5vw] font-semibold text-[#EAF3D9]">
            Creada por contadores para contadores: todo lo que necesitas en un solo lugar.
          </p>
        </div>
      </header>

      <div className="relative mt-[3.5vh] grid min-h-0 flex-1 grid-cols-[1.35fr_1fr] gap-[3vw]">
        <div className="grid min-h-0 grid-cols-2 gap-[1.4vw]">
          {FEATURES.map((f) => (
            <div key={f.title} className="flex flex-col rounded-[1.4vw] border-[0.4vh] border-[#8FA83A] bg-[#2E4A1E]/90 px-[1.4vw] py-[2vh]">
              <span className="mb-[1vh] h-[0.7vh] w-[3vw] rounded-full bg-[#EB5B25]" />
              <p className="font-display text-[1.7vw] font-extrabold leading-tight">{f.title}</p>
              <p className="mt-[0.8vh] text-[1.3vw] leading-snug text-[#EAF3D9]">{f.text}</p>
            </div>
          ))}
          <p className="col-span-2 self-end font-display text-[1.6vw] font-bold text-[#8FA83A]">
            Más de 6.000 contadores ya la usan · +30 % de productividad
          </p>
        </div>

        <div className="flex min-h-0 flex-col gap-[2vh]">
          <div className="flex flex-col items-center rounded-[1.6vw] border-[0.5vh] border-[#FFF4E0] bg-[#EB5B25] px-[1.6vw] py-[2.2vh] text-center shadow-xl">
            <p className="font-display text-[1.6vw] font-bold uppercase tracking-wider">Para los asistentes</p>
            <p className="font-display text-[7vw] font-extrabold leading-none">20%</p>
            <p className="font-display text-[1.8vw] font-bold uppercase">de descuento</p>
            <div className="mt-[1.6vh] w-full rounded-[1vw] border-[0.4vh] border-dashed border-[#FFF4E0] bg-white/15 px-[1vw] py-[1.2vh]">
              <p className="text-[1.1vw] font-bold uppercase tracking-[0.2em] text-[#FFE3CF]">Código de descuento</p>
              <p className="font-display text-[3vw] font-extrabold tracking-[0.08em]">{code ?? "• • • • • •"}</p>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center gap-[1.4vw] rounded-[1.6vw] border-[0.4vh] border-[#8FA83A] bg-[#2E4A1E]/90 px-[1.4vw] py-[1.4vh]">
            <div className="h-full max-h-[19vh] shrink-0 overflow-hidden rounded-[0.8vw] bg-white p-[0.5vw]">
              <Image src="/sponsors/kontalid-qr.png" alt="Código QR de Kontalid" width={1160} height={1160} unoptimized className="h-full w-auto" />
            </div>
            <p className="font-display text-[1.6vw] font-bold leading-tight">
              Escanea y conoce
              <br />
              <span className="text-[#F7A35C]">kontalid.com.co</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
