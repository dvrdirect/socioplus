import LegalPage from '../components/LegalPage.jsx';

const SUMMARY = [
  'Tratamos los datos de tu cuenta, tus tickets y tus facturas para calcular tu recompensa y mostrar tu historial.',
  'El reconocimiento de texto de las fotos de tickets se hace en tu navegador.',
  'Puedes ejercer tus derechos ARCO escribiendo al correo de contacto.',
  'No vendemos tus datos personales.'
];

const SECTIONS = [
  {
    id: 'responsable',
    title: 'Responsable',
    body: (
      <p>
        El responsable del tratamiento de tus datos personales es SocioPlus. Para cualquier
        asunto relacionado con tus datos, puedes escribir al correo de soporte (por definir).
      </p>
    )
  },
  {
    id: 'datos',
    title: 'Datos que tratamos',
    body: (
      <p>
        Tratamos los datos de tu cuenta (nombre y correo), tus tickets (fotos e imágenes),
        tus facturas electrónicas en formato XML y los datos de uso de la app necesarios para
        operar el servicio.
      </p>
    )
  },
  {
    id: 'finalidades',
    title: 'Finalidades',
    body: (
      <p>
        Usamos tus datos para calcular tu recompensa, mostrar tu historial de tickets, operar
        el servicio y, en su caso, cobrar los planes. No los usamos para fines distintos sin
        tu consentimiento.
      </p>
    )
  },
  {
    id: 'procesamiento',
    title: 'Cómo se procesan los tickets',
    body: (
      <>
        <p>
          El reconocimiento de texto de las fotos de tickets corre en tu navegador. Los
          archivos XML de tus facturas ya traen los conceptos estructurados y se leen
          directamente.
        </p>
        <p>
          Si el respaldo de IA del plan de $299 procesa alguna imagen fuera de tu navegador,
          se indicará en esta sección antes de su lanzamiento.
        </p>
      </>
    )
  },
  {
    id: 'transferencias',
    title: 'Transferencias y encargados',
    body: (
      <p>
        Para operar el servicio usamos proveedores de inicio de sesión (Google y Facebook) y
        de alojamiento. Solo comparten los datos necesarios para su función y están obligados
        a protegerlos.
      </p>
    )
  },
  {
    id: 'arco',
    title: 'Derechos ARCO',
    body: (
      <p>
        Tienes derecho a acceder, rectificar, cancelar u oponerte al tratamiento de tus datos
        personales. Para ejercerlos, escríbenos al correo de soporte indicando tu solicitud y
        te responderemos conforme a la ley aplicable.
      </p>
    )
  },
  {
    id: 'conservacion',
    title: 'Conservación y eliminación',
    body: (
      <p>
        Guardamos tus datos mientras tu cuenta esté activa y por el tiempo necesario para las
        finalidades descritas. Puedes pedir la eliminación de tu cuenta y de tus datos en
        cualquier momento.
      </p>
    )
  },
  {
    id: 'cambios',
    title: 'Cambios al aviso',
    body: (
      <p>
        Cuando actualicemos este aviso, te lo notificaremos dentro de la app y la nueva
        versión entrará en vigor en la fecha indicada.
      </p>
    )
  }
];

export default function Privacidad() {
  return (
    <LegalPage
      title="Aviso de privacidad"
      summaryPoints={SUMMARY}
      sections={SECTIONS}
      crossLink={{ to: '/terminos', label: 'Ver los Términos y Condiciones' }}
    />
  );
}
