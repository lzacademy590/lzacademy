import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Libros",
  description: "Los libros digitales de LainZ590: el Método 590 para vivir el inglés, en PDF.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
