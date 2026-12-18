import { Suspense } from "react";
import { Booking } from "@/components/booking";
import { Loading } from "@/components/ui";
export const metadata = { title: "Reservar mi cita" };
export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Booking />
    </Suspense>
  );
}
