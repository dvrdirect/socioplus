import LegalPage from '../components/LegalPage.jsx';

const SUMMARY = [
  'SocioPlus es una herramienta independiente, no oficial ni afiliada a ninguna tienda o cadena comercial.',
  'Los cálculos de recompensa son estimaciones informativas; las condiciones vigentes las define tu tienda.',
  'Los planes se cobran en pesos mexicanos, con periodicidad anual.',
  'Tus tickets y facturas se usan solo para calcular tu recompensa y mostrar tu historial.'
];

const SECTIONS = [
  {
    id: 'aceptacion',
    title: 'Aceptación',
    body: (
      <>
        <p>
          Estos Términos y Condiciones regulan el uso de SocioPlus. Al crear una cuenta o usar
          el servicio, aceptas estos términos en su versión vigente.
        </p>
        <p>
          El servicio está dirigido a personas que puedan contratar conforme a las leyes de
          México. Al registrarte declaras que los datos que proporcionas son veraces.
        </p>
      </>
    )
  },
  {
    id: 'que-es',
    title: 'Qué es SocioPlus',
    body: (
      <p>
        SocioPlus es una herramienta de seguimiento y cálculo para socios de tiendas de mayoreo
        por membresía. Te ayuda a registrar tus tickets, seguir tu recompensa y conocer tu
        punto de equilibrio para recuperar tu membresía.
      </p>
    )
  },
  {
    id: 'independencia',
    title: 'Independencia de marca',
    body: (
      <p>
        SocioPlus no es oficial ni está afiliada, patrocinada o respaldada por ninguna tienda o
        cadena comercial. Los nombres de las membresías se usan de forma descriptiva para que
        puedas identificar tu plan.
      </p>
    )
  },
  {
    id: 'cuenta',
    title: 'Cuenta y seguridad',
    body: (
      <p>
        Eres responsable de mantener tus credenciales en secreto y de que tu cuenta sea de uso
        personal. Si detectas un uso no autorizado, avísanos de inmediato para proteger tu
        cuenta.
      </p>
    )
  },
  {
    id: 'planes',
    title: 'Planes y pagos',
    body: (
      <p>
        Los planes se cobran en pesos mexicanos con periodicidad anual. La renovación, la
        cancelación y los reembolsos se rigen por el modelo de cobro vigente, que se confirmará
        cuando el cobro esté activo.
      </p>
    )
  },
  {
    id: 'calculos',
    title: 'Cálculos informativos',
    body: (
      <p>
        La recompensa que muestra SocioPlus es una estimación informativa calculada a partir de
        los tickets que registras. Las condiciones vigentes de tu membresía, incluyendo qué
        compras son elegibles y el tope de recompensa, las define tu tienda.
      </p>
    )
  },
  {
    id: 'contenido',
    title: 'Tickets, facturas y contenido del usuario',
    body: (
      <p>
        Al subir fotos de tickets o archivos XML de tus facturas, declaras que el contenido es
        veraz y que tienes derecho a compartirlo. Los archivos se usan para calcular tu
        recompensa y mostrar tu historial, conforme al Aviso de privacidad.
      </p>
    )
  },
  {
    id: 'uso-aceptable',
    title: 'Uso aceptable',
    body: (
      <p>
        No puedes subir contenido ajeno, intentar vulnerar el servicio, ni usarlo para fines
        distintos a los previstos. Nos reservamos el derecho de suspender cuentas que incumplan
        estas reglas.
      </p>
    )
  },
  {
    id: 'propiedad',
    title: 'Propiedad intelectual',
    body: (
      <p>
        La marca, el software y el contenido de SocioPlus son propiedad de sus titulares. No
        se concede ningún derecho de uso sobre ellos salvo el necesario para usar el servicio.
      </p>
    )
  },
  {
    id: 'disponibilidad',
    title: 'Disponibilidad y cambios',
    body: (
      <p>
        El servicio puede interrumpirse por mantenimiento o por causas fuera de nuestro
        control. También podemos modificar el servicio y los planes; los cambios relevantes se
        comunicarán con antelación.
      </p>
    )
  },
  {
    id: 'responsabilidad',
    title: 'Limitación de responsabilidad',
    body: (
      <p>
        SocioPlus ofrece estimaciones informativas. No somos responsables de las decisiones que
        tomes con base en ellas, ni de las condiciones que tu tienda aplique a tu membresía.
      </p>
    )
  },
  {
    id: 'modificaciones',
    title: 'Modificaciones a los términos',
    body: (
      <p>
        Podemos actualizar estos términos. Cuando el cambio sea relevante, te avisaremos
        dentro de la app y la nueva versión entrará en vigor en la fecha indicada.
      </p>
    )
  },
  {
    id: 'ley',
    title: 'Ley aplicable y jurisdicción',
    body: (
      <p>
        Estos términos se rigen por las leyes de México. Cualquier controversia se someterá a
        los tribunales competentes en México.
      </p>
    )
  },
  {
    id: 'contacto',
    title: 'Contacto',
    body: (
      <p>
        Para dudas o soporte sobre estos términos, escríbenos al correo de soporte (por
        definir).
      </p>
    )
  }
];

export default function Terminos() {
  return (
    <LegalPage
      title="Términos y Condiciones"
      summaryPoints={SUMMARY}
      sections={SECTIONS}
      crossLink={{ to: '/privacidad', label: 'Ver el Aviso de privacidad' }}
    />
  );
}
