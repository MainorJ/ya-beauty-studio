"use client";
import { useSalon } from "@/components/provider";
import { DataBoundary, Title } from "@/components/ui";
export default function Page() {
  const { data } = useSalon();
  return (
    <DataBoundary>
      <article className="content-page legal">
        <Title
          eyebrow="PARA UNA VISITA TRANQUILA"
          title="Privacidad y reservas"
        />
        <section className="panel">
          <h2>Tu reserva</h2>
          <p>{data?.settings.policy}</p>
          <p>
            Reserva al menos {data?.settings.min_notice_hours} horas antes y
            hasta {data?.settings.horizon_days} días hacia el futuro. La
            duración indicada corresponde a tu atención; la agenda también
            contempla el tiempo adicional de preparación que configure el salón.
            El pago se realiza directamente en el salón.
          </p>
          <h2>Uso de tus datos</h2>
          <p>
            {data?.salon.name} utiliza tu nombre, teléfono y correo opcional
            para registrar y atender tus citas, mantener el historial y
            contactarte sobre tu visita. El acceso administrativo está
            restringido a la anfitriona.
          </p>
          <h2>Consulta y gestión por teléfono</h2>
          <p>
            Esta app permite consultar, cancelar y reprogramar las citas
            asociadas a un teléfono sin verificar su titularidad. Cualquier
            persona que ingrese ese número puede acceder a esas funciones. Las
            observaciones internas de atención no se muestran en esta consulta.
          </p>
          <p>
            Si eliges recordar tu teléfono, se guarda en este navegador. Puedes
            quitarlo con “Cambiar número” en Mis citas. Si compartes el
            dispositivo, evita recordar el teléfono.
          </p>
          <h2>Fotografías y reseñas</h2>
          <p>
            Las fotografías de clientas requieren autorización para publicarse.
            Al enviar una reseña, tu nombre público elegido, calificación y
            comentario quedan visibles dentro de la app. No publiques
            información privada en el comentario.
          </p>
          <h2>Consultas y correcciones</h2>
          <p>
            Para solicitar correcciones, eliminación de información o consultar
            sobre el tratamiento de datos, contacta al salón al{" "}
            <a href={`https://wa.me/${data?.salon.phone}`}>
              +{data?.salon.phone}
            </a>
            .
          </p>
          {data?.demo && (
            <p className="demo-pin">
              Demostración: el responsable del salón deberá validar este aviso y
              definir el periodo de conservación antes del lanzamiento.
            </p>
          )}
        </section>
      </article>
    </DataBoundary>
  );
}
