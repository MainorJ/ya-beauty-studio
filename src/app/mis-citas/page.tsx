import { MyAppointments } from "@/components/appointments";
export const metadata = {
  title: "Mis citas",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <MyAppointments />;
}
