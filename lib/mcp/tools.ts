import "server-only";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { getParticipantsPage, getResultsPage, getSummary } from "@/lib/admin";
import { LiveError, parseWordList, screenView } from "@/lib/live/engine";
import { liveActionSchema } from "@/lib/live/schema";
import { getLive, runLive } from "@/lib/live/server";
import { SPONSORS } from "@/lib/live/sponsors";
import { LIVE_MODES, MODE_LABELS, WORD_MODES, type LiveAction, type LiveData } from "@/lib/live/types";
import { TeamError } from "@/lib/team-error";
import {
  adminAddMember,
  adminCancelInvite,
  adminMakeCaptain,
  adminMergeTeams,
  adminMoveMember,
  adminReleaseTeam,
  adminRemoveMember,
  adminUpdateEvent,
  getAdminMesas,
} from "@/lib/teams-admin";
import { TABLES } from "@/lib/teams-catalog";
import { emailSchema } from "@/lib/validation";

export const MCP_INSTRUCTIONS = `Servidor del panel admin de 1110 / 11Diez: el reto Ahorcadito Diario (4–14 nov 2026) y el evento presencial de lanzamiento "La Liga de las Ardillas" (5 dic 2026, Medellín), con 10 mesas de 6 personas y la mesa 11 del staff.
Tienes el mismo acceso que un administrador: ves datos personales (correo, teléfono) protegidos por la Ley 1581 de 2012, y las herramientas de escritura cambian datos reales al instante. Antes de mover, quitar o liberar personas o mesas, o de reiniciar un juego, confirma con el usuario.
El evento en vivo tiene 4 juegos: frente (Juego de la frente), ahorcadito (Ahorcadito en vivo), duelo (Duelo 1vs1) y tingo (Tingo Tingo Tango). El proyector muestra el juego elegido con "mostrar_en_pantalla"; las palabras de la frente, las respuestas del duelo y las palabras del tingo nunca salen en pantalla.
Las horas son de Colombia (UTC−5).`;

type Result = { content: { type: "text"; text: string }[]; isError?: boolean };

function ok(data: unknown): Result {
  return { content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }] };
}

async function safe(fn: () => Promise<unknown>): Promise<Result> {
  try {
    return ok(await fn());
  } catch (err) {
    const message =
      err instanceof LiveError || err instanceof TeamError
        ? err.message
        : err instanceof Error
          ? `Error inesperado: ${err.message}`
          : "Error inesperado.";
    return { content: [{ type: "text", text: message }], isError: true };
  }
}

/** Estado del evento sin el historial de deshacer (pesado y poco útil para la IA). */
function liveSummary(data: LiveData) {
   
  const { undo, ...rest } = data;
  return {
    enPantalla: data.screen,
    loQueVeElProyector: screenView(data),
    pasosParaDeshacer: undo.length,
    estado: rest,
  };
}

const READ = { readOnlyHint: true, openWorldHint: false } as const;
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: false } as const;
const DESTRUCTIVE = { readOnlyHint: false, destructiveHint: true, openWorldHint: false } as const;

const uuid = z.uuid({ message: "Id no válido." });
const iso = z.iso.datetime({ offset: true, message: "Fecha ISO con zona, ej. 2026-12-05T16:00:00-05:00." });

export function registerTools(server: McpServer) {
  // ------------------------------------------------------------------ Lectura
  server.registerTool(
    "resumen",
    {
      title: "Resumen general",
      description:
        "Datos del evento (fecha, lugar, cierre de reservas), ocupación de cada mesa y totales del reto Ahorcadito Diario.",
      inputSchema: z.object({}),
      annotations: READ,
    },
    () =>
      safe(async () => {
        const [mesas, reto] = await Promise.all([getAdminMesas(), getSummary()]);
        const seats = mesas.event.seats_per_table;
        return {
          evento: mesas.event,
          mesas: TABLES.map((t) => {
            const team = mesas.teams.find((x) => !x.staff && x.tableNumber === t.number);
            return {
              mesa: t.number,
              nombre: t.name,
              ocupados: team?.members.length ?? 0,
              libres: seats - (team?.members.length ?? 0),
            };
          }),
          personasEnMesas: mesas.teams.filter((t) => !t.staff).reduce((n, t) => n + t.members.length, 0),
          staff: mesas.teams.find((t) => t.staff)?.members.map((m) => m.name) ?? [],
          retoAhorcaditoDiario: reto,
        };
      }),
  );

  server.registerTool(
    "listar_mesas",
    {
      title: "Mesas y personas",
      description:
        "Todas las mesas con sus integrantes (id, nombre, correo, teléfono, profesión, capitán, fecha de ingreso) e invitaciones pendientes. Úsala para obtener los ids que piden las herramientas de mesas.",
      inputSchema: z.object({}),
      annotations: READ,
    },
    () => safe(getAdminMesas),
  );

  server.registerTool(
    "buscar_inscritos",
    {
      title: "Buscar inscritos",
      description: "Busca inscritos por nombre, correo o teléfono (vacío = todos). 50 por página.",
      inputSchema: z.object({
        busqueda: z.string().trim().max(120).default(""),
        pagina: z.number().int().min(1).default(1),
      }),
      annotations: READ,
    },
    ({ busqueda, pagina }) => safe(() => getParticipantsPage(busqueda, pagina)),
  );

  server.registerTool(
    "resultados_reto_diario",
    {
      title: "Resultados del Ahorcadito Diario",
      description: "Partidas de un día del reto (4 al 14 de nov de 2026), con búsqueda opcional. 50 por página.",
      inputSchema: z.object({
        fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Fecha AAAA-MM-DD." }),
        busqueda: z.string().trim().max(120).default(""),
        pagina: z.number().int().min(1).default(1),
      }),
      annotations: READ,
    },
    ({ fecha, busqueda, pagina }) => safe(() => getResultsPage(fecha, busqueda, pagina)),
  );

  // ------------------------------------------------------------ Mesas (admin)
  server.registerTool(
    "mover_persona",
    {
      title: "Mover persona de mesa",
      description: "Pasa a una persona a otro team/mesa. Pide el participantId y el id del team destino (de listar_mesas).",
      inputSchema: z.object({ participantId: uuid, teamDestinoId: uuid }),
      annotations: WRITE,
    },
    ({ participantId, teamDestinoId }) => safe(async () => {
      await adminMoveMember(participantId, teamDestinoId);
      return "Persona movida.";
    }),
  );

  server.registerTool(
    "quitar_persona",
    {
      title: "Quitar persona de su mesa",
      description: "Saca a una persona de su mesa (su puesto queda libre). Confirma antes con el usuario.",
      inputSchema: z.object({ participantId: uuid }),
      annotations: DESTRUCTIVE,
    },
    ({ participantId }) => safe(async () => {
      await adminRemoveMember(participantId);
      return "Persona quitada de la mesa.";
    }),
  );

  server.registerTool(
    "hacer_capitan",
    {
      title: "Nombrar capitán",
      description: "Vuelve capitán de su mesa a esta persona.",
      inputSchema: z.object({ participantId: uuid }),
      annotations: WRITE,
    },
    ({ participantId }) => safe(async () => {
      await adminMakeCaptain(participantId);
      return "Capitán actualizado.";
    }),
  );

  server.registerTool(
    "agregar_persona",
    {
      title: "Agregar persona a una mesa",
      description: "Agrega a una mesa a alguien ya inscrito, por su correo. Pide el id del team (de listar_mesas).",
      inputSchema: z.object({ teamId: uuid, correo: emailSchema }),
      annotations: WRITE,
    },
    ({ teamId, correo }) => safe(async () => {
      await adminAddMember(teamId, correo);
      return "Persona agregada.";
    }),
  );

  server.registerTool(
    "liberar_mesa",
    {
      title: "Liberar mesa completa",
      description: "Borra el team de una mesa y deja libres todos sus puestos. Irreversible: confirma antes con el usuario.",
      inputSchema: z.object({ teamId: uuid }),
      annotations: DESTRUCTIVE,
    },
    ({ teamId }) => safe(async () => {
      await adminReleaseTeam(teamId);
      return "Mesa liberada.";
    }),
  );

  server.registerTool(
    "unir_mesas",
    {
      title: "Unir dos mesas",
      description: "Pasa todas las personas del team origen al team destino (si caben) y libera la mesa origen. Confirma antes.",
      inputSchema: z.object({ teamOrigenId: uuid, teamDestinoId: uuid }),
      annotations: DESTRUCTIVE,
    },
    ({ teamOrigenId, teamDestinoId }) => safe(async () => {
      await adminMergeTeams(teamOrigenId, teamDestinoId);
      return "Mesas unidas.";
    }),
  );

  server.registerTool(
    "cancelar_invitacion",
    {
      title: "Cancelar invitación",
      description: "Borra una invitación pendiente (id de listar_mesas).",
      inputSchema: z.object({ inviteId: uuid }),
      annotations: WRITE,
    },
    ({ inviteId }) => safe(async () => {
      await adminCancelInvite(inviteId);
      return "Invitación cancelada.";
    }),
  );

  server.registerTool(
    "actualizar_evento",
    {
      title: "Actualizar datos del evento",
      description:
        "Cambia los datos del evento. Envía TODOS los campos: lee primero los actuales con resumen y cambia solo lo necesario. Fechas ISO con zona (-05:00).",
      inputSchema: z.object({
        titulo: z.string().trim().min(2).max(80),
        empieza: iso,
        lugar: z.string().trim().max(120),
        direccion: z.string().trim().max(200),
        enlaceMaps: z.string().trim().max(300),
        abrenReservas: iso,
        cierranReservas: iso,
        numeroMesas: z.number().int().min(1).max(50),
        puestosPorMesa: z.number().int().min(1).max(20),
      }),
      annotations: WRITE,
    },
    (i) => safe(async () => {
      await adminUpdateEvent({
        title: i.titulo,
        startsAt: i.empieza,
        placeName: i.lugar,
        address: i.direccion,
        mapsUrl: i.enlaceMaps,
        reservationsOpenAt: i.abrenReservas,
        reservationsCloseAt: i.cierranReservas,
        tableCount: i.numeroMesas,
        seatsPerTable: i.puestosPorMesa,
      });
      return "Evento actualizado.";
    }),
  );

  // --------------------------------------------------------- Evento en vivo
  server.registerTool(
    "estado_evento_en_vivo",
    {
      title: "Estado del evento en vivo",
      description:
        "Qué juego está en pantalla, qué ve el proyector y el estado completo de cada juego (listas, duelos, puntajes, palabra actual).",
      inputSchema: z.object({}),
      annotations: READ,
    },
    () => safe(async () => liveSummary(await getLive())),
  );

  server.registerTool(
    "cargar_lista_evento",
    {
      title: "Cargar palabras o preguntas de un juego",
      description: [
        "REEMPLAZA la lista completa de un juego del evento (las que ya se usaron conservan su estado si el texto es igual). Una línea por elemento:",
        "- frente: una palabra por línea.",
        "- ahorcadito: PALABRA o PALABRA | pista (solo letras, espacios, guiones o puntos; la pista sale en pantalla).",
        "- duelo: pregunta | respuesta (la respuesta nunca sale en pantalla).",
        "- tingo: palabra de arranque por línea.",
        "Para agregar sin borrar, lee la lista actual con estado_evento_en_vivo y envíala completa con las nuevas.",
      ].join("\n"),
      inputSchema: z.object({ juego: z.enum(WORD_MODES), lineas: z.string().max(40_000) }),
      annotations: WRITE,
    },
    ({ juego, lineas }) =>
      safe(async () => {
        const parsed = parseWordList(juego, lineas);
        if (parsed.errors.length) throw new LiveError(`No se guardó nada. ${parsed.errors.join(" ")}`);
        const data = await runLive({ type: "words", mode: juego, items: parsed.items });
        return { guardadas: data.words[juego].length, lista: data.words[juego] };
      }),
  );

  server.registerTool(
    "mostrar_en_pantalla",
    {
      title: "Cambiar lo que muestra el proyector",
      description: `Pone en el proyector uno de: ${LIVE_MODES.map((m) => `${m} (${MODE_LABELS[m]})`).join(", ")}. Lo ve el público al instante.`,
      inputSchema: z.object({ modo: z.enum(LIVE_MODES) }),
      annotations: WRITE,
    },
    ({ modo }) => safe(async () => {
      await runLive({ type: "screen", mode: modo });
      return `En pantalla: ${MODE_LABELS[modo]}.`;
    }),
  );

  server.registerTool(
    "accion_evento_en_vivo",
    {
      title: "Jugada del evento en vivo",
      description: [
        "Ejecuta cualquier jugada del panel Evento. 'accion' lleva un campo 'type':",
        "El cronómetro nunca arranca solo: inícialo con timer {seconds} (frente 15, ahorcadito 10, duelo 5, final 300).",
        "General: timer {seconds}, timer-stop, undo, reset {mode} (borra resultados del juego: confirma antes), tables {tables:number[]} (mesas que juegan esta noche), reset-all (resultados de los 4 juegos en cero, conserva las listas sin usar; se devuelve con undo; confirma antes), word-used {mode,id,used}.",
        "Frente: frente-sortear, frente-start {index}, frente-turn {side:'a'|'b'} (da el turno), frente-miss (se equivocó: pasa a la otra mesa), frente-word {table?} (cambiar palabra), frente-win {table}, frente-cancel, frente-unwin {index}, frente-reveal {index|null} (muestra u oculta en pantalla la palabra de un duelo ya ganado), frente-reveal-final {show}, frente-slot {index,side,table} (cambiar mesa a mano), frente-final, frente-duelos, frente-place {table}, frente-unplace.",
        "Ahorcadito: ah-start {index?}, ah-letter {letter}, ah-guess {correct}, ah-turn {table} (el admin escoge qué mesa juega; al empezar palabra y tras cada fallo el turno queda libre), ah-pass, ah-score {table,delta}. Si la letra está, la misma mesa sigue.",
        "Duelo: duelo-sortear, duelo-start {index}, duelo-question, duelo-win {table}, duelo-cancel, duelo-unwin {index}, duelo-slot {index,side,table}, duelo-resortear (re-sortea la ronda actual), duelo-score {table,delta}.",
        "Tingo: tingo-word.",
        "Devuelve el estado nuevo.",
      ].join("\n"),
      inputSchema: z.object({ accion: liveActionSchema }),
      annotations: WRITE,
    },
    ({ accion }) => safe(async () => liveSummary(await runLive(accion as LiveAction))),
  );

  server.registerTool(
    "patrocinadores",
    {
      title: "Patrocinador de cada juego",
      description: "Qué patrocinador presenta cada juego del evento.",
      inputSchema: z.object({}),
      annotations: READ,
    },
    () =>
      safe(async () =>
        WORD_MODES.map((m) => ({ juego: MODE_LABELS[m], patrocinador: SPONSORS[m].name, logoCargado: Boolean(SPONSORS[m].logo) })),
      ),
  );
}
