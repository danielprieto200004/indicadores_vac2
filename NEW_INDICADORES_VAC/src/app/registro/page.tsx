import Link from "next/link";

import { RegisterForm } from "@/components/shell/register-form";
import { AuthLayout } from "@/components/shell/auth-layout";

export const metadata = { title: "Solicitar acceso" };

export default function RegistroPage() {
  return (
    <AuthLayout
      aside={
        <div className="mt-5 border-t border-border pt-5 text-center text-[13px] text-tx-2">
          ¿Ya tienes cuenta?{" "}
          <Link href="/login" className="font-medium text-azul-claro hover:underline">
            Iniciar sesión
          </Link>
        </div>
      }
    >
      <h2 className="mb-1 text-[22px] font-normal">Solicitar acceso</h2>
      <p className="mb-5 text-[13px] text-tx-2">
        Para quienes reportan indicadores de una dirección o escuela.
      </p>

      <RegisterForm />
    </AuthLayout>
  );
}
