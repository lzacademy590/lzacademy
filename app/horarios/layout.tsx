import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Horarios de clase",
  description:
    "Horarios de las clases en vivo de LainZ 590 por nivel y fecha de inicio, en la hora de tu país.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
