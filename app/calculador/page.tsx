import { Shell } from "../../src/ui/Shell";
import { WORKSHOP_SERVICES, serviceLabel } from "../../src/domain/types";

export const dynamic = "force-dynamic";

export default function CalculatorPage() {
  return (
    <Shell>
      <section className="hero">
        <div>
          <h1>Calculador de costos</h1>
          <p>
            Vista previa del alcance. Todavía no calcula precios. Los servicios del taller ya quedan listados para cuando se desarrolle.
          </p>
        </div>
        <span className="pending-badge">Pendiente de desarrollo</span>
      </section>
      <ul className="service-list">
        {WORKSHOP_SERVICES.map((service) => (
          <li key={service}>{serviceLabel(service)}</li>
        ))}
      </ul>
      <section className="panel roadmap">
        <p className="soon-inline">Próximamente</p>
        <h2>Qué va a calcular</h2>
        <ul>
          <li>Calcos y vinilos / ploteos: metros, corte y material.</li>
          <li>Impresión 3D (@fastprint_3d): gramos de filamento, horas de máquina y color.</li>
          <li>Sublimación, estampados y lonas: superficie, tinta y mano de obra.</li>
          <li>Desgaste de máquina, energía y margen sugerido sobre el costo.</li>
        </ul>
        <p className="note">
          Hasta que esté desarrollado, los presupuestos se siguen armando a mano. Esta pantalla no muestra fórmulas ni precios.
        </p>
      </section>
    </Shell>
  );
}
