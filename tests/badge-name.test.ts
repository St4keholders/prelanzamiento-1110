import { describe, expect, it } from "vitest";
import { badgeName } from "@/lib/badge-name";

describe("badgeName", () => {
  it("toma primer nombre y primer apellido", () => {
    expect(badgeName("Valentina Mosquera Palacio")).toBe("Valentina Mosquera");
    expect(badgeName("JUAN ANDRÉS VARGAS MUÑOZ")).toBe("Juan Vargas");
    expect(badgeName("lina  hoyos")).toBe("Lina Hoyos");
    expect(badgeName("Carolina")).toBe("Carolina");
  });
  it("respeta apellidos compuestos", () => {
    expect(badgeName("María Fernanda de la Torre Gómez")).toBe("María de la Torre");
    expect(badgeName("Pedro del Río")).toBe("Pedro del Río");
  });
});
